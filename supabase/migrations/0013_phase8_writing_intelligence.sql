-- Phase 8: Writing Style & Communication Intelligence Module

-- 1. Writing Profiles
CREATE TABLE IF NOT EXISTS public.writing_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  owner_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  scope_type text NOT NULL DEFAULT 'organisation' CHECK (
    scope_type IN ('personal', 'organisation', 'project', 'campaign', 'correspondence_type')
  ),
  scope_entity_id uuid,
  correspondence_type text CHECK (
    correspondence_type IS NULL OR correspondence_type IN (
      'email', 'follow_up', 'partnership_proposal', 'grant_application',
      'accelerator_application', 'customer_correspondence', 'positive_response',
      'negative_response', 'objection_handling', 'letter', 'report', 'internal'
    )
  ),
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  plain_text_instructions text NOT NULL DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  current_version int NOT NULL DEFAULT 1 CHECK (current_version >= 1),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS writing_profiles_org_active_idx
  ON public.writing_profiles (organisation_id, is_active, updated_at DESC);
CREATE INDEX IF NOT EXISTS writing_profiles_owner_idx
  ON public.writing_profiles (owner_user_id) WHERE owner_user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS writing_profiles_created_by_idx
  ON public.writing_profiles (created_by) WHERE created_by IS NOT NULL;

DROP TRIGGER IF EXISTS trg_writing_profiles_updated_at ON public.writing_profiles;
CREATE TRIGGER trg_writing_profiles_updated_at
  BEFORE UPDATE ON public.writing_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 2. Writing Profile Reference Documents (PDF, DOCX, TXT, MD)
CREATE TABLE IF NOT EXISTS public.writing_profile_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  writing_profile_id uuid NOT NULL REFERENCES public.writing_profiles(id) ON DELETE CASCADE,
  file_name text NOT NULL,
  mime_type text NOT NULL,
  file_format text NOT NULL CHECK (file_format IN ('pdf', 'docx', 'markdown', 'text')),
  storage_bucket text NOT NULL DEFAULT 'writing-samples',
  storage_path text NOT NULL,
  byte_size bigint NOT NULL CHECK (byte_size > 0),
  sha256 text NOT NULL,
  extracted_text text NOT NULL DEFAULT '',
  extraction_status text NOT NULL DEFAULT 'pending' CHECK (
    extraction_status IN ('pending', 'completed', 'failed')
  ),
  extraction_error text,
  uploaded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS writing_profile_docs_profile_idx
  ON public.writing_profile_documents (writing_profile_id, created_at DESC);
CREATE INDEX IF NOT EXISTS writing_profile_docs_org_idx
  ON public.writing_profile_documents (organisation_id);
CREATE INDEX IF NOT EXISTS writing_profile_docs_uploaded_by_idx
  ON public.writing_profile_documents (uploaded_by) WHERE uploaded_by IS NOT NULL;

-- 3. Writing Profile Samples (pasted or extracted approved writing samples)
CREATE TABLE IF NOT EXISTS public.writing_profile_samples (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  writing_profile_id uuid NOT NULL REFERENCES public.writing_profiles(id) ON DELETE CASCADE,
  source_document_id uuid REFERENCES public.writing_profile_documents(id) ON DELETE SET NULL,
  title text NOT NULL,
  sample_text text NOT NULL,
  sample_type text NOT NULL DEFAULT 'general' CHECK (
    sample_type IN ('approved_email', 'proposal', 'grant_answer', 'letter', 'report', 'general')
  ),
  word_count int NOT NULL DEFAULT 0 CHECK (word_count >= 0),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS writing_profile_samples_profile_idx
  ON public.writing_profile_samples (writing_profile_id, created_at DESC);
CREATE INDEX IF NOT EXISTS writing_profile_samples_org_idx
  ON public.writing_profile_samples (organisation_id);
CREATE INDEX IF NOT EXISTS writing_profile_samples_doc_idx
  ON public.writing_profile_samples (source_document_id) WHERE source_document_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS writing_profile_samples_created_by_idx
  ON public.writing_profile_samples (created_by) WHERE created_by IS NOT NULL;

-- 4. Writing Profile Rules
CREATE TABLE IF NOT EXISTS public.writing_profile_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  writing_profile_id uuid NOT NULL REFERENCES public.writing_profiles(id) ON DELETE CASCADE,
  rule_category text NOT NULL CHECK (
    rule_category IN ('prefer', 'avoid', 'formatting', 'terminology', 'greeting', 'closing')
  ),
  rule_text text NOT NULL,
  is_enabled boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS writing_profile_rules_profile_idx
  ON public.writing_profile_rules (writing_profile_id, created_at ASC);
CREATE INDEX IF NOT EXISTS writing_profile_rules_org_idx
  ON public.writing_profile_rules (organisation_id);
CREATE INDEX IF NOT EXISTS writing_profile_rules_created_by_idx
  ON public.writing_profile_rules (created_by) WHERE created_by IS NOT NULL;

-- 5. Writing Profile Analysis (15 structured linguistic & style dimensions; supports manual editing)
CREATE TABLE IF NOT EXISTS public.writing_profile_analysis (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  writing_profile_id uuid NOT NULL REFERENCES public.writing_profiles(id) ON DELETE CASCADE,
  version_number int NOT NULL DEFAULT 1 CHECK (version_number >= 1),
  vocabulary jsonb NOT NULL DEFAULT '[]'::jsonb,
  sentence_length text NOT NULL DEFAULT '',
  sentence_complexity text NOT NULL DEFAULT '',
  formality text NOT NULL DEFAULT '',
  tone text NOT NULL DEFAULT '',
  directness text NOT NULL DEFAULT '',
  paragraph_structure text NOT NULL DEFAULT '',
  terminology jsonb NOT NULL DEFAULT '[]'::jsonb,
  greetings jsonb NOT NULL DEFAULT '[]'::jsonb,
  closings jsonb NOT NULL DEFAULT '[]'::jsonb,
  examples_usage text NOT NULL DEFAULT '',
  case_scenarios text NOT NULL DEFAULT '',
  spelling_conventions text NOT NULL DEFAULT 'British English',
  preferred_formatting jsonb NOT NULL DEFAULT '[]'::jsonb,
  expressions_to_avoid jsonb NOT NULL DEFAULT '[]'::jsonb,
  summary text NOT NULL DEFAULT '',
  raw_analysis jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_manually_edited boolean NOT NULL DEFAULT false,
  model text,
  analyzed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (writing_profile_id)
);

CREATE INDEX IF NOT EXISTS writing_profile_analysis_org_idx
  ON public.writing_profile_analysis (organisation_id);
CREATE INDEX IF NOT EXISTS writing_profile_analysis_analyzed_by_idx
  ON public.writing_profile_analysis (analyzed_by) WHERE analyzed_by IS NOT NULL;

DROP TRIGGER IF EXISTS trg_writing_profile_analysis_updated_at ON public.writing_profile_analysis;
CREATE TRIGGER trg_writing_profile_analysis_updated_at
  BEFORE UPDATE ON public.writing_profile_analysis
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 6. Writing Profile Assignments
CREATE TABLE IF NOT EXISTS public.writing_profile_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  writing_profile_id uuid NOT NULL REFERENCES public.writing_profiles(id) ON DELETE CASCADE,
  scope_type text NOT NULL CHECK (
    scope_type IN ('personal', 'organisation', 'project', 'campaign', 'correspondence_type')
  ),
  target_project_id uuid REFERENCES public.projects(id) ON DELETE CASCADE,
  target_campaign_id uuid REFERENCES public.campaigns(id) ON DELETE CASCADE,
  target_user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  correspondence_type text,
  is_default boolean NOT NULL DEFAULT true,
  assigned_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS writing_profile_assign_org_idx
  ON public.writing_profile_assignments (organisation_id, scope_type);
CREATE INDEX IF NOT EXISTS writing_profile_assign_profile_idx
  ON public.writing_profile_assignments (writing_profile_id);
CREATE INDEX IF NOT EXISTS writing_profile_assign_project_idx
  ON public.writing_profile_assignments (target_project_id) WHERE target_project_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS writing_profile_assign_campaign_idx
  ON public.writing_profile_assignments (target_campaign_id) WHERE target_campaign_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS writing_profile_assign_user_idx
  ON public.writing_profile_assignments (target_user_id) WHERE target_user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS writing_profile_assign_by_idx
  ON public.writing_profile_assignments (assigned_by) WHERE assigned_by IS NOT NULL;

DROP TRIGGER IF EXISTS trg_writing_profile_assign_updated_at ON public.writing_profile_assignments;
CREATE TRIGGER trg_writing_profile_assign_updated_at
  BEFORE UPDATE ON public.writing_profile_assignments
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 7. Writing Profile Versions
CREATE TABLE IF NOT EXISTS public.writing_profile_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  writing_profile_id uuid NOT NULL REFERENCES public.writing_profiles(id) ON DELETE CASCADE,
  version_number int NOT NULL CHECK (version_number >= 1),
  snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  change_summary text NOT NULL DEFAULT '',
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (writing_profile_id, version_number)
);

CREATE INDEX IF NOT EXISTS writing_profile_versions_profile_idx
  ON public.writing_profile_versions (writing_profile_id, version_number DESC);
CREATE INDEX IF NOT EXISTS writing_profile_versions_org_idx
  ON public.writing_profile_versions (organisation_id);
CREATE INDEX IF NOT EXISTS writing_profile_versions_created_by_idx
  ON public.writing_profile_versions (created_by) WHERE created_by IS NOT NULL;

-- 8. Private Storage Bucket for Writing Samples (<organisation_id>/<writing_profile_id>/<filename>)
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('writing-samples', 'writing-samples', false, 15728640)
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = 15728640;

CREATE OR REPLACE FUNCTION private.can_manage_writing_profile(p_org_id uuid, p_profile_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT (SELECT private.has_org_permission(p_org_id, 'writing.manage'))
    OR EXISTS (
      SELECT 1
      FROM public.writing_profiles wp
      WHERE wp.id = p_profile_id
        AND wp.organisation_id = p_org_id
        AND wp.scope_type = 'personal'
        AND wp.owner_user_id = (SELECT auth.uid())
    );
$$;

REVOKE ALL ON FUNCTION private.can_manage_writing_profile(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.can_manage_writing_profile(uuid, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION private.can_access_writing_sample(p_object_name text, p_require_manage boolean DEFAULT false)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_parts text[];
  v_org_id uuid;
  v_profile_id uuid;
BEGIN
  v_parts := string_to_array(p_object_name, '/');
  IF array_length(v_parts, 1) < 3 THEN
    RETURN false;
  END IF;
  BEGIN
    v_org_id := v_parts[1]::uuid;
    v_profile_id := v_parts[2]::uuid;
  EXCEPTION WHEN invalid_text_representation THEN
    RETURN false;
  END;

  IF p_require_manage THEN
    RETURN (SELECT private.can_manage_writing_profile(v_org_id, v_profile_id));
  END IF;
  RETURN (SELECT private.is_org_member(v_org_id));
END;
$$;

REVOKE ALL ON FUNCTION private.can_access_writing_sample(text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.can_access_writing_sample(text, boolean) TO authenticated;

DROP POLICY IF EXISTS "Members read private writing samples" ON storage.objects;
CREATE POLICY "Members read private writing samples"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'writing-samples' AND (SELECT private.can_access_writing_sample(name, false)));
DROP POLICY IF EXISTS "Writing managers upload private writing samples" ON storage.objects;
CREATE POLICY "Writing managers upload private writing samples"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'writing-samples' AND (SELECT private.can_access_writing_sample(name, true)));
DROP POLICY IF EXISTS "Writing managers delete private writing samples" ON storage.objects;
CREATE POLICY "Writing managers delete private writing samples"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'writing-samples' AND (SELECT private.can_access_writing_sample(name, true)));

-- 9. RLS Policies (respecting personal profile privacy + org isolation + non-overlapping SELECT/write policies)

ALTER TABLE public.writing_profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org members view org or own personal writing profiles"
  ON public.writing_profiles FOR SELECT TO authenticated
  USING (
    (SELECT private.is_org_member(organisation_id))
    AND (
      scope_type <> 'personal'
      OR owner_user_id = (SELECT auth.uid())
      OR owner_user_id IS NULL
    )
  );
CREATE POLICY "Writing managers or personal owners insert writing profiles"
  ON public.writing_profiles FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT private.is_org_member(organisation_id))
    AND (
      (scope_type = 'personal' AND owner_user_id = (SELECT auth.uid()))
      OR (SELECT private.has_org_permission(organisation_id, 'writing.manage'))
    )
  );
CREATE POLICY "Writing managers or personal owners update writing profiles"
  ON public.writing_profiles FOR UPDATE TO authenticated
  USING (
    (SELECT private.is_org_member(organisation_id))
    AND (
      (scope_type = 'personal' AND owner_user_id = (SELECT auth.uid()))
      OR (SELECT private.has_org_permission(organisation_id, 'writing.manage'))
    )
  )
  WITH CHECK (
    (SELECT private.is_org_member(organisation_id))
    AND (
      (scope_type = 'personal' AND owner_user_id = (SELECT auth.uid()))
      OR (SELECT private.has_org_permission(organisation_id, 'writing.manage'))
    )
  );
CREATE POLICY "Writing managers or personal owners delete writing profiles"
  ON public.writing_profiles FOR DELETE TO authenticated
  USING (
    (SELECT private.is_org_member(organisation_id))
    AND (
      (scope_type = 'personal' AND owner_user_id = (SELECT auth.uid()))
      OR (SELECT private.has_org_permission(organisation_id, 'writing.manage'))
    )
  );

ALTER TABLE public.writing_profile_documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org members view writing profile documents"
  ON public.writing_profile_documents FOR SELECT TO authenticated
  USING ((SELECT private.is_org_member(organisation_id)));
CREATE POLICY "Authorized users insert writing profile documents"
  ON public.writing_profile_documents FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.can_manage_writing_profile(organisation_id, writing_profile_id)));
CREATE POLICY "Authorized users update writing profile documents"
  ON public.writing_profile_documents FOR UPDATE TO authenticated
  USING ((SELECT private.can_manage_writing_profile(organisation_id, writing_profile_id)))
  WITH CHECK ((SELECT private.can_manage_writing_profile(organisation_id, writing_profile_id)));
CREATE POLICY "Authorized users delete writing profile documents"
  ON public.writing_profile_documents FOR DELETE TO authenticated
  USING ((SELECT private.can_manage_writing_profile(organisation_id, writing_profile_id)));

ALTER TABLE public.writing_profile_samples ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org members view writing profile samples"
  ON public.writing_profile_samples FOR SELECT TO authenticated
  USING ((SELECT private.is_org_member(organisation_id)));
CREATE POLICY "Authorized users insert writing profile samples"
  ON public.writing_profile_samples FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.can_manage_writing_profile(organisation_id, writing_profile_id)));
CREATE POLICY "Authorized users delete writing profile samples"
  ON public.writing_profile_samples FOR DELETE TO authenticated
  USING ((SELECT private.can_manage_writing_profile(organisation_id, writing_profile_id)));

ALTER TABLE public.writing_profile_rules ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org members view writing profile rules"
  ON public.writing_profile_rules FOR SELECT TO authenticated
  USING ((SELECT private.is_org_member(organisation_id)));
CREATE POLICY "Authorized users insert writing profile rules"
  ON public.writing_profile_rules FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.can_manage_writing_profile(organisation_id, writing_profile_id)));
CREATE POLICY "Authorized users update writing profile rules"
  ON public.writing_profile_rules FOR UPDATE TO authenticated
  USING ((SELECT private.can_manage_writing_profile(organisation_id, writing_profile_id)))
  WITH CHECK ((SELECT private.can_manage_writing_profile(organisation_id, writing_profile_id)));
CREATE POLICY "Authorized users delete writing profile rules"
  ON public.writing_profile_rules FOR DELETE TO authenticated
  USING ((SELECT private.can_manage_writing_profile(organisation_id, writing_profile_id)));

ALTER TABLE public.writing_profile_analysis ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org members view writing profile analysis"
  ON public.writing_profile_analysis FOR SELECT TO authenticated
  USING ((SELECT private.is_org_member(organisation_id)));
CREATE POLICY "Authorized users insert writing profile analysis"
  ON public.writing_profile_analysis FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.can_manage_writing_profile(organisation_id, writing_profile_id)));
CREATE POLICY "Authorized users update writing profile analysis"
  ON public.writing_profile_analysis FOR UPDATE TO authenticated
  USING ((SELECT private.can_manage_writing_profile(organisation_id, writing_profile_id)))
  WITH CHECK ((SELECT private.can_manage_writing_profile(organisation_id, writing_profile_id)));

ALTER TABLE public.writing_profile_assignments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org members view writing profile assignments"
  ON public.writing_profile_assignments FOR SELECT TO authenticated
  USING ((SELECT private.is_org_member(organisation_id)));
CREATE POLICY "Authorized users insert writing profile assignments"
  ON public.writing_profile_assignments FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.can_manage_writing_profile(organisation_id, writing_profile_id)));
CREATE POLICY "Authorized users update writing profile assignments"
  ON public.writing_profile_assignments FOR UPDATE TO authenticated
  USING ((SELECT private.can_manage_writing_profile(organisation_id, writing_profile_id)))
  WITH CHECK ((SELECT private.can_manage_writing_profile(organisation_id, writing_profile_id)));
CREATE POLICY "Authorized users delete writing profile assignments"
  ON public.writing_profile_assignments FOR DELETE TO authenticated
  USING ((SELECT private.can_manage_writing_profile(organisation_id, writing_profile_id)));

ALTER TABLE public.writing_profile_versions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org members view writing profile versions"
  ON public.writing_profile_versions FOR SELECT TO authenticated
  USING ((SELECT private.is_org_member(organisation_id)));
CREATE POLICY "Authorized users insert writing profile versions"
  ON public.writing_profile_versions FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.can_manage_writing_profile(organisation_id, writing_profile_id)));
