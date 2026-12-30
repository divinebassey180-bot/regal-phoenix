-- Regal Phoenix: Initial Schema, RLS, Storage & Seed Data

-- 1. Admin users allow-list
CREATE TABLE IF NOT EXISTS public.admin_users (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admin users can view own membership"
  ON public.admin_users
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

-- Helper function for RLS (SECURITY INVOKER with locked search_path)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.admin_users
    WHERE user_id = (select auth.uid())
  );
$$;

-- Updated-at trigger function
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- 2. Site profile (single-row configuration)
CREATE TABLE IF NOT EXISTS public.site_profile (
  id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  brand_name text NOT NULL DEFAULT 'REGAL PHOENIX',
  tagline text NOT NULL DEFAULT 'An evolving record of ideas, projects, experiences and milestones.',
  hero_intro text NOT NULL DEFAULT 'A personal digital archive documenting projects, intellectual pursuits, leadership, and milestones as they unfold.',
  about_heading text NOT NULL DEFAULT 'Pharmacy Student, Builder & Founder of Gen-GPT',
  about_body text NOT NULL DEFAULT 'I am a pharmacy student and the founder of Gen-GPT, building at the intersection of technology, systems thinking, and real-world impact. Regal Phoenix serves as my living professional archive—a deliberate space to document what I build, learn, and contribute over time.',
  roles jsonb NOT NULL DEFAULT '["Pharmacy Student", "Founder, Gen-GPT"]'::jsonb,
  email text NOT NULL DEFAULT 'divinebassey180@gmail.com',
  linkedin_url text NOT NULL DEFAULT '',
  github_url text NOT NULL DEFAULT '',
  x_url text NOT NULL DEFAULT '',
  location text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.site_profile ENABLE ROW LEVEL SECURITY;

CREATE TRIGGER trg_site_profile_updated_at
  BEFORE UPDATE ON public.site_profile
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE POLICY "Public can read site profile"
  ON public.site_profile
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "Admins can insert site profile"
  ON public.site_profile
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins can update site profile"
  ON public.site_profile
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins can delete site profile"
  ON public.site_profile
  FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- 3. Categories
CREATE TABLE IF NOT EXISTS public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  slug text NOT NULL UNIQUE,
  section_group text NOT NULL DEFAULT 'general'
    CHECK (section_group IN ('projects', 'achievements', 'experience', 'general')),
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public can read categories"
  ON public.categories
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "Admins can insert categories"
  ON public.categories
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins can update categories"
  ON public.categories
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins can delete categories"
  ON public.categories
  FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- 4. Entries (projects, achievements, experiences)
CREATE TABLE IF NOT EXISTS public.entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  slug text NOT NULL UNIQUE,
  summary text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  category_id uuid REFERENCES public.categories(id) ON DELETE SET NULL,
  section text NOT NULL
    CHECK (section IN ('projects', 'achievements', 'experience')),
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'published')),
  project_status text,
  entry_date date,
  cover_image_url text,
  cover_storage_path text,
  external_links jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_featured boolean NOT NULL DEFAULT false,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS entries_status_section_sort_idx
  ON public.entries (status, section, sort_order, entry_date DESC NULLS LAST);

CREATE INDEX IF NOT EXISTS entries_category_id_idx
  ON public.entries (category_id);

ALTER TABLE public.entries ENABLE ROW LEVEL SECURITY;

CREATE TRIGGER trg_entries_updated_at
  BEFORE UPDATE ON public.entries
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE POLICY "Public reads published entries; admins read all"
  ON public.entries
  FOR SELECT
  TO anon, authenticated
  USING (status = 'published' OR public.is_admin());

CREATE POLICY "Admins can insert entries"
  ON public.entries
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins can update entries"
  ON public.entries
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins can delete entries"
  ON public.entries
  FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- 5. Entry media (additional photos & videos)
CREATE TABLE IF NOT EXISTS public.entry_media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_id uuid NOT NULL REFERENCES public.entries(id) ON DELETE CASCADE,
  media_type text NOT NULL CHECK (media_type IN ('image', 'video')),
  source_type text NOT NULL CHECK (source_type IN ('upload', 'external')),
  url text NOT NULL,
  storage_path text,
  caption text,
  show_in_gallery boolean NOT NULL DEFAULT true,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS entry_media_entry_id_sort_idx
  ON public.entry_media (entry_id, sort_order);

ALTER TABLE public.entry_media ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public reads media of published entries; admins read all"
  ON public.entry_media
  FOR SELECT
  TO anon, authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1
      FROM public.entries e
      WHERE e.id = entry_id AND e.status = 'published'
    )
  );

CREATE POLICY "Admins can insert entry media"
  ON public.entry_media
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins can update entry media"
  ON public.entry_media
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins can delete entry media"
  ON public.entry_media
  FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- 6. Storage bucket & RLS for portfolio-media
INSERT INTO storage.buckets (id, name, public)
VALUES ('portfolio-media', 'portfolio-media', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Public can view portfolio media"
  ON storage.objects
  FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'portfolio-media');

CREATE POLICY "Admins can upload portfolio media"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'portfolio-media' AND public.is_admin());

CREATE POLICY "Admins can update portfolio media"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (bucket_id = 'portfolio-media' AND public.is_admin())
  WITH CHECK (bucket_id = 'portfolio-media' AND public.is_admin());

CREATE POLICY "Admins can delete portfolio media"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (bucket_id = 'portfolio-media' AND public.is_admin());

-- 7. Seed initial profile & 10 flexible categories
INSERT INTO public.site_profile (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.categories (name, slug, section_group, sort_order)
VALUES
  ('Projects', 'projects', 'projects', 1),
  ('Products', 'products', 'projects', 2),
  ('Professional achievements', 'professional-achievements', 'achievements', 3),
  ('Academic achievements', 'academic-achievements', 'achievements', 4),
  ('Certifications', 'certifications', 'achievements', 5),
  ('Experiences', 'experiences', 'experience', 6),
  ('Leadership', 'leadership', 'experience', 7),
  ('Events', 'events', 'experience', 8),
  ('Publications', 'publications', 'achievements', 9),
  ('Personal milestones', 'personal-milestones', 'achievements', 10)
ON CONFLICT (slug) DO NOTHING;
