-- ============================================================================
-- Phase 8 Hardening: Enforce personal writing profile privacy across child
-- tables and private storage objects so members cannot read another user's
-- personal profile samples, documents, rules, analysis, or version history.
-- ============================================================================

CREATE OR REPLACE FUNCTION private.can_view_writing_profile(p_org_id uuid, p_profile_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT (SELECT private.is_org_member(p_org_id))
    AND EXISTS (
      SELECT 1
      FROM public.writing_profiles wp
      WHERE wp.id = p_profile_id
        AND wp.organisation_id = p_org_id
        AND (
          wp.scope_type <> 'personal'
          OR wp.owner_user_id = (SELECT auth.uid())
          OR wp.owner_user_id IS NULL
        )
    );
$$;

REVOKE ALL ON FUNCTION private.can_view_writing_profile(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.can_view_writing_profile(uuid, uuid) TO authenticated;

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
  RETURN (SELECT private.can_view_writing_profile(v_org_id, v_profile_id));
END;
$$;

DROP POLICY IF EXISTS "Org members view writing profile documents" ON public.writing_profile_documents;
CREATE POLICY "Org members view writing profile documents"
  ON public.writing_profile_documents FOR SELECT TO authenticated
  USING ((SELECT private.can_view_writing_profile(organisation_id, writing_profile_id)));

DROP POLICY IF EXISTS "Org members view writing profile samples" ON public.writing_profile_samples;
CREATE POLICY "Org members view writing profile samples"
  ON public.writing_profile_samples FOR SELECT TO authenticated
  USING ((SELECT private.can_view_writing_profile(organisation_id, writing_profile_id)));

DROP POLICY IF EXISTS "Org members view writing profile rules" ON public.writing_profile_rules;
CREATE POLICY "Org members view writing profile rules"
  ON public.writing_profile_rules FOR SELECT TO authenticated
  USING ((SELECT private.can_view_writing_profile(organisation_id, writing_profile_id)));

DROP POLICY IF EXISTS "Org members view writing profile analysis" ON public.writing_profile_analysis;
CREATE POLICY "Org members view writing profile analysis"
  ON public.writing_profile_analysis FOR SELECT TO authenticated
  USING ((SELECT private.can_view_writing_profile(organisation_id, writing_profile_id)));

DROP POLICY IF EXISTS "Org members view writing profile assignments" ON public.writing_profile_assignments;
CREATE POLICY "Org members view writing profile assignments"
  ON public.writing_profile_assignments FOR SELECT TO authenticated
  USING ((SELECT private.can_view_writing_profile(organisation_id, writing_profile_id)));

DROP POLICY IF EXISTS "Org members view writing profile versions" ON public.writing_profile_versions;
CREATE POLICY "Org members view writing profile versions"
  ON public.writing_profile_versions FOR SELECT TO authenticated
  USING ((SELECT private.can_view_writing_profile(organisation_id, writing_profile_id)));
