-- Seed initial profiles, organisations (MedixDeck, Dovoix Foundation, Gen-GPT),
-- owner memberships (bootstrapped via trigger), and initial active projects.

-- 1. Backfill profiles for any existing auth.users
INSERT INTO public.profiles (id, email, full_name)
SELECT
  u.id,
  COALESCE(u.email, ''),
  COALESCE(u.raw_user_meta_data ->> 'full_name', '')
FROM auth.users u
ON CONFLICT (id) DO UPDATE
  SET email = EXCLUDED.email;

-- 2. Seed the three primary organisations (trigger creates roles, theme_settings, integrations, owner membership)
DO $$
DECLARE
  v_admin_user_id uuid;
  v_medixdeck_id uuid;
  v_dovoix_id uuid;
  v_gengpt_id uuid;
BEGIN
  SELECT user_id INTO v_admin_user_id
  FROM public.admin_users
  ORDER BY created_at ASC
  LIMIT 1;

  INSERT INTO public.organisations (name, slug, description, created_by)
  VALUES
    (
      'MedixDeck',
      'medixdeck',
      'Healthcare technology, clinical workflow intelligence, partnerships, and venture operations.',
      v_admin_user_id
    ),
    (
      'Dovoix Foundation',
      'dovoix-foundation',
      'Non-profit social impact, institutional grants, partnerships, and community initiatives.',
      v_admin_user_id
    ),
    (
      'Gen-GPT',
      'gen-gpt',
      'Applied AI research, product development, accelerator applications, and business development.',
      v_admin_user_id
    )
  ON CONFLICT (slug) DO NOTHING;

  SELECT id INTO v_medixdeck_id FROM public.organisations WHERE slug = 'medixdeck';
  SELECT id INTO v_dovoix_id FROM public.organisations WHERE slug = 'dovoix-foundation';
  SELECT id INTO v_gengpt_id FROM public.organisations WHERE slug = 'gen-gpt';

  -- Ensure default_organisation_id is populated on owner profile
  IF v_admin_user_id IS NOT NULL AND v_medixdeck_id IS NOT NULL THEN
    UPDATE public.profiles
    SET default_organisation_id = COALESCE(default_organisation_id, v_medixdeck_id)
    WHERE id = v_admin_user_id;
  END IF;

  -- Seed one initial active workspace project per organisation
  INSERT INTO public.projects (organisation_id, name, slug, description, status, visibility, created_by)
  VALUES
    (
      v_medixdeck_id,
      'MedixDeck Core Operations',
      'medixdeck-core',
      'Primary project workspace for MedixDeck partnerships, product intelligence, and accelerator applications.',
      'active',
      'organisation',
      v_admin_user_id
    ),
    (
      v_dovoix_id,
      'Dovoix Grants & Impact',
      'dovoix-grants',
      'Primary project workspace for Dovoix Foundation grant proposals, institutional outreach, and reporting.',
      'active',
      'organisation',
      v_admin_user_id
    ),
    (
      v_gengpt_id,
      'Gen-GPT Platform Growth',
      'gen-gpt-growth',
      'Primary project workspace for Gen-GPT R&D documentation, customer discovery, and fundraising.',
      'active',
      'organisation',
      v_admin_user_id
    )
  ON CONFLICT (organisation_id, slug) DO NOTHING;
END;
$$;
