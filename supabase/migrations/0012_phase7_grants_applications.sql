-- Phase 7: Grants & Accelerator Application Intelligence Module

-- 1. Application Programmes (grants, accelerators, incubators, funding, competitions, sponsorships)
CREATE TABLE IF NOT EXISTS public.application_programmes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  name text NOT NULL,
  programme_type text NOT NULL DEFAULT 'grant' CHECK (
    programme_type IN ('grant', 'accelerator', 'incubator', 'funding', 'competition', 'sponsorship', 'institutional')
  ),
  official_url text,
  description text NOT NULL DEFAULT '',
  eligibility_notes text NOT NULL DEFAULT '',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organisation_id, name)
);

CREATE INDEX IF NOT EXISTS app_programmes_org_idx
  ON public.application_programmes (organisation_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS app_programmes_created_by_idx
  ON public.application_programmes (created_by) WHERE created_by IS NOT NULL;

DROP TRIGGER IF EXISTS trg_application_programmes_updated_at ON public.application_programmes;
CREATE TRIGGER trg_application_programmes_updated_at
  BEFORE UPDATE ON public.application_programmes
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 2. Applications
CREATE TABLE IF NOT EXISTS public.applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  programme_id uuid REFERENCES public.application_programmes(id) ON DELETE SET NULL,
  programme_name text NOT NULL DEFAULT 'Unidentified Programme',
  programme_type text NOT NULL DEFAULT 'grant' CHECK (
    programme_type IN ('grant', 'accelerator', 'incubator', 'funding', 'competition', 'sponsorship', 'institutional')
  ),
  identification_confidence numeric(4, 3) CHECK (identification_confidence >= 0 AND identification_confidence <= 1),
  identification_source text NOT NULL DEFAULT 'manual' CHECK (
    identification_source IN ('screenshot', 'prompt', 'manual', 'url')
  ),
  identification_notes text NOT NULL DEFAULT '',
  application_url text,
  status text NOT NULL DEFAULT 'researching' CHECK (
    status IN (
      'researching',
      'screenshots_uploaded',
      'questions_extracted',
      'drafting',
      'awaiting_information',
      'under_review',
      'ready_for_submission',
      'submitted',
      'successful',
      'unsuccessful',
      'withdrawn'
    )
  ),
  consistency_report jsonb NOT NULL DEFAULT '{}'::jsonb,
  working_facts jsonb NOT NULL DEFAULT '{}'::jsonb,
  version_number int NOT NULL DEFAULT 1 CHECK (version_number >= 1),
  submitted_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS applications_org_status_idx
  ON public.applications (organisation_id, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS applications_project_idx
  ON public.applications (project_id) WHERE project_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS applications_programme_idx
  ON public.applications (programme_id) WHERE programme_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS applications_created_by_idx
  ON public.applications (created_by) WHERE created_by IS NOT NULL;

DROP TRIGGER IF EXISTS trg_applications_updated_at ON public.applications;
CREATE TRIGGER trg_applications_updated_at
  BEFORE UPDATE ON public.applications
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 3. Application Screenshots
CREATE TABLE IF NOT EXISTS public.application_screenshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  application_id uuid NOT NULL REFERENCES public.applications(id) ON DELETE CASCADE,
  storage_bucket text NOT NULL DEFAULT 'app-screenshots',
  storage_path text NOT NULL,
  file_name text NOT NULL,
  mime_type text NOT NULL CHECK (mime_type IN ('image/png', 'image/jpeg', 'image/webp')),
  byte_size bigint NOT NULL CHECK (byte_size > 0),
  sha256 text NOT NULL,
  display_order int NOT NULL DEFAULT 1 CHECK (display_order >= 1),
  is_duplicate boolean NOT NULL DEFAULT false,
  duplicate_of_id uuid REFERENCES public.application_screenshots(id) ON DELETE SET NULL,
  ocr_status text NOT NULL DEFAULT 'pending' CHECK (ocr_status IN ('pending', 'processing', 'completed', 'failed')),
  raw_ocr_text text NOT NULL DEFAULT '',
  corrected_ocr_text text,
  detected_programme_name text,
  extracted_metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  ocr_error text,
  uploaded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS app_screenshots_app_order_idx
  ON public.application_screenshots (application_id, display_order ASC);
CREATE INDEX IF NOT EXISTS app_screenshots_org_idx
  ON public.application_screenshots (organisation_id);
CREATE INDEX IF NOT EXISTS app_screenshots_project_idx
  ON public.application_screenshots (project_id) WHERE project_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS app_screenshots_dup_idx
  ON public.application_screenshots (duplicate_of_id) WHERE duplicate_of_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS app_screenshots_uploaded_by_idx
  ON public.application_screenshots (uploaded_by) WHERE uploaded_by IS NOT NULL;

DROP TRIGGER IF EXISTS trg_application_screenshots_updated_at ON public.application_screenshots;
CREATE TRIGGER trg_application_screenshots_updated_at
  BEFORE UPDATE ON public.application_screenshots
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 4. Application Questions
CREATE TABLE IF NOT EXISTS public.application_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  application_id uuid NOT NULL REFERENCES public.applications(id) ON DELETE CASCADE,
  screenshot_id uuid REFERENCES public.application_screenshots(id) ON DELETE SET NULL,
  page_number int,
  section_name text NOT NULL DEFAULT '',
  question_order int NOT NULL DEFAULT 1 CHECK (question_order >= 1),
  question_text text NOT NULL,
  instructions text NOT NULL DEFAULT '',
  word_limit int CHECK (word_limit IS NULL OR word_limit > 0),
  character_limit int CHECK (character_limit IS NULL OR character_limit > 0),
  is_required boolean NOT NULL DEFAULT true,
  multiple_choice_options jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS app_questions_app_order_idx
  ON public.application_questions (application_id, question_order ASC);
CREATE INDEX IF NOT EXISTS app_questions_org_idx
  ON public.application_questions (organisation_id);
CREATE INDEX IF NOT EXISTS app_questions_screenshot_idx
  ON public.application_questions (screenshot_id) WHERE screenshot_id IS NOT NULL;

DROP TRIGGER IF EXISTS trg_application_questions_updated_at ON public.application_questions;
CREATE TRIGGER trg_application_questions_updated_at
  BEFORE UPDATE ON public.application_questions
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 5. Application Answers
CREATE TABLE IF NOT EXISTS public.application_answers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  application_id uuid NOT NULL REFERENCES public.applications(id) ON DELETE CASCADE,
  question_id uuid NOT NULL REFERENCES public.application_questions(id) ON DELETE CASCADE UNIQUE,
  proposed_answer text NOT NULL DEFAULT '',
  final_answer text NOT NULL DEFAULT '',
  word_count int NOT NULL DEFAULT 0 CHECK (word_count >= 0),
  character_count int NOT NULL DEFAULT 0 CHECK (character_count >= 0),
  within_limits boolean NOT NULL DEFAULT true,
  confidence numeric(4, 3) CHECK (confidence IS NULL OR (confidence >= 0 AND confidence <= 1)),
  evidence_sufficiency text NOT NULL DEFAULT 'insufficient' CHECK (
    evidence_sufficiency IN ('sufficient', 'partial', 'insufficient')
  ),
  unsupported_flags jsonb NOT NULL DEFAULT '[]'::jsonb,
  missing_info_summary text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'needs_info', 'edited', 'approved')),
  model text,
  writing_profile_id uuid,
  approved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS app_answers_app_idx
  ON public.application_answers (application_id);
CREATE INDEX IF NOT EXISTS app_answers_org_idx
  ON public.application_answers (organisation_id);
CREATE INDEX IF NOT EXISTS app_answers_project_idx
  ON public.application_answers (project_id) WHERE project_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS app_answers_approved_by_idx
  ON public.application_answers (approved_by) WHERE approved_by IS NOT NULL;

DROP TRIGGER IF EXISTS trg_application_answers_updated_at ON public.application_answers;
CREATE TRIGGER trg_application_answers_updated_at
  BEFORE UPDATE ON public.application_answers
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 6. Application Evidence Citations
CREATE TABLE IF NOT EXISTS public.application_evidence (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  application_id uuid NOT NULL REFERENCES public.applications(id) ON DELETE CASCADE,
  answer_id uuid NOT NULL REFERENCES public.application_answers(id) ON DELETE CASCADE,
  document_id uuid REFERENCES public.documents(id) ON DELETE SET NULL,
  document_version_id uuid REFERENCES public.document_versions(id) ON DELETE SET NULL,
  chunk_id uuid REFERENCES public.document_chunks(id) ON DELETE SET NULL,
  document_title text NOT NULL DEFAULT '',
  page_number int,
  section_title text,
  excerpt text NOT NULL DEFAULT '',
  similarity numeric(5, 4),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS app_evidence_answer_idx
  ON public.application_evidence (answer_id);
CREATE INDEX IF NOT EXISTS app_evidence_app_idx
  ON public.application_evidence (application_id);
CREATE INDEX IF NOT EXISTS app_evidence_org_idx
  ON public.application_evidence (organisation_id);
CREATE INDEX IF NOT EXISTS app_evidence_project_idx
  ON public.application_evidence (project_id) WHERE project_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS app_evidence_doc_idx
  ON public.application_evidence (document_id) WHERE document_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS app_evidence_doc_ver_idx
  ON public.application_evidence (document_version_id) WHERE document_version_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS app_evidence_chunk_idx
  ON public.application_evidence (chunk_id) WHERE chunk_id IS NOT NULL;

-- 7. Application Missing Information Workflow
CREATE TABLE IF NOT EXISTS public.application_missing_information (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  application_id uuid NOT NULL REFERENCES public.applications(id) ON DELETE CASCADE,
  question_id uuid REFERENCES public.application_questions(id) ON DELETE CASCADE,
  missing_fact_key text NOT NULL,
  targeted_question text NOT NULL,
  explanation text NOT NULL DEFAULT '',
  resolution_type text CHECK (resolution_type IN ('answered', 'no', 'not_applicable')),
  user_response text,
  reusable_within_app boolean NOT NULL DEFAULT true,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  resolved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS app_missing_info_app_status_idx
  ON public.application_missing_information (application_id, status);
CREATE INDEX IF NOT EXISTS app_missing_info_org_idx
  ON public.application_missing_information (organisation_id);
CREATE INDEX IF NOT EXISTS app_missing_info_project_idx
  ON public.application_missing_information (project_id) WHERE project_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS app_missing_info_question_idx
  ON public.application_missing_information (question_id) WHERE question_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS app_missing_info_resolved_by_idx
  ON public.application_missing_information (resolved_by) WHERE resolved_by IS NOT NULL;

DROP TRIGGER IF EXISTS trg_application_missing_info_updated_at ON public.application_missing_information;
CREATE TRIGGER trg_application_missing_info_updated_at
  BEFORE UPDATE ON public.application_missing_information
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 8. Application Reviews
CREATE TABLE IF NOT EXISTS public.application_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  application_id uuid NOT NULL REFERENCES public.applications(id) ON DELETE CASCADE,
  reviewer_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  review_type text NOT NULL CHECK (review_type IN ('answer_review', 'batch_approval', 'consistency_check')),
  decision text NOT NULL CHECK (decision IN ('approved', 'changes_requested', 'flagged')),
  notes text NOT NULL DEFAULT '',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS app_reviews_app_idx
  ON public.application_reviews (application_id, created_at DESC);
CREATE INDEX IF NOT EXISTS app_reviews_org_idx
  ON public.application_reviews (organisation_id);
CREATE INDEX IF NOT EXISTS app_reviews_reviewer_idx
  ON public.application_reviews (reviewer_id) WHERE reviewer_id IS NOT NULL;

-- 9. Application History
CREATE TABLE IF NOT EXISTS public.application_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  application_id uuid NOT NULL REFERENCES public.applications(id) ON DELETE CASCADE,
  actor_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  event_type text NOT NULL,
  from_status text,
  to_status text,
  summary text NOT NULL,
  snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS app_history_app_idx
  ON public.application_history (application_id, created_at DESC);
CREATE INDEX IF NOT EXISTS app_history_org_idx
  ON public.application_history (organisation_id);
CREATE INDEX IF NOT EXISTS app_history_actor_idx
  ON public.application_history (actor_user_id) WHERE actor_user_id IS NOT NULL;

-- 10. Private Storage Bucket for Application Screenshots (<organisation_id>/<scope>/<application_id>/<filename>)
-- scope is either <project_id> uuid or 'org-wide'
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('app-screenshots', 'app-screenshots', false, 15728640)
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = 15728640;

CREATE OR REPLACE FUNCTION private.can_access_app_screenshot(p_object_name text, p_require_manage boolean DEFAULT false)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_parts text[];
  v_org_id uuid;
  v_proj_id uuid;
BEGIN
  v_parts := string_to_array(p_object_name, '/');
  IF array_length(v_parts, 1) < 3 THEN
    RETURN false;
  END IF;

  BEGIN
    v_org_id := v_parts[1]::uuid;
  EXCEPTION WHEN invalid_text_representation THEN
    RETURN false;
  END;

  IF v_parts[2] = 'org-wide' THEN
    IF p_require_manage THEN
      RETURN (SELECT private.has_org_permission(v_org_id, 'grants.manage'));
    END IF;
    RETURN (SELECT private.is_org_member(v_org_id));
  END IF;

  BEGIN
    v_proj_id := v_parts[2]::uuid;
  EXCEPTION WHEN invalid_text_representation THEN
    RETURN false;
  END;

  IF p_require_manage THEN
    RETURN (SELECT private.has_org_permission(v_org_id, 'grants.manage'))
       AND (SELECT private.can_access_project(v_org_id, v_proj_id));
  END IF;

  RETURN (SELECT private.can_access_project(v_org_id, v_proj_id));
END;
$$;

REVOKE ALL ON FUNCTION private.can_access_app_screenshot(text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.can_access_app_screenshot(text, boolean) TO authenticated;

DROP POLICY IF EXISTS "Members read private app screenshots" ON storage.objects;
CREATE POLICY "Members read private app screenshots"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'app-screenshots'
    AND (SELECT private.can_access_app_screenshot(name, false))
  );

DROP POLICY IF EXISTS "Grant managers upload private app screenshots" ON storage.objects;
CREATE POLICY "Grant managers upload private app screenshots"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'app-screenshots'
    AND (SELECT private.can_access_app_screenshot(name, true))
  );

DROP POLICY IF EXISTS "Grant managers update private app screenshots" ON storage.objects;
CREATE POLICY "Grant managers update private app screenshots"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'app-screenshots'
    AND (SELECT private.can_access_app_screenshot(name, true))
  )
  WITH CHECK (
    bucket_id = 'app-screenshots'
    AND (SELECT private.can_access_app_screenshot(name, true))
  );

DROP POLICY IF EXISTS "Grant managers delete private app screenshots" ON storage.objects;
CREATE POLICY "Grant managers delete private app screenshots"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'app-screenshots'
    AND (SELECT private.can_access_app_screenshot(name, true))
  );

-- 11. Table RLS Policies (strict separation of SELECT vs write policies)

ALTER TABLE public.application_programmes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org members view application programmes"
  ON public.application_programmes FOR SELECT TO authenticated
  USING ((SELECT private.is_org_member(organisation_id)));
CREATE POLICY "Grant managers insert application programmes"
  ON public.application_programmes FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.has_org_permission(organisation_id, 'grants.manage')));
CREATE POLICY "Grant managers update application programmes"
  ON public.application_programmes FOR UPDATE TO authenticated
  USING ((SELECT private.has_org_permission(organisation_id, 'grants.manage')))
  WITH CHECK ((SELECT private.has_org_permission(organisation_id, 'grants.manage')));
CREATE POLICY "Grant managers delete application programmes"
  ON public.application_programmes FOR DELETE TO authenticated
  USING ((SELECT private.has_org_permission(organisation_id, 'grants.manage')));

ALTER TABLE public.applications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org members view accessible applications"
  ON public.applications FOR SELECT TO authenticated
  USING (
    (SELECT private.is_org_member(organisation_id))
    AND (project_id IS NULL OR (SELECT private.can_access_project(organisation_id, project_id)))
  );
CREATE POLICY "Grant managers insert applications"
  ON public.applications FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT private.has_org_permission(organisation_id, 'grants.manage'))
    AND (project_id IS NULL OR (SELECT private.can_access_project(organisation_id, project_id)))
  );
CREATE POLICY "Grant managers and approvers update applications"
  ON public.applications FOR UPDATE TO authenticated
  USING (
    (
      (SELECT private.has_org_permission(organisation_id, 'grants.manage'))
      OR (SELECT private.has_org_permission(organisation_id, 'grants.approve'))
    )
    AND (project_id IS NULL OR (SELECT private.can_access_project(organisation_id, project_id)))
  )
  WITH CHECK (
    (
      (SELECT private.has_org_permission(organisation_id, 'grants.manage'))
      OR (SELECT private.has_org_permission(organisation_id, 'grants.approve'))
    )
    AND (project_id IS NULL OR (SELECT private.can_access_project(organisation_id, project_id)))
  );
CREATE POLICY "Grant managers delete applications"
  ON public.applications FOR DELETE TO authenticated
  USING ((SELECT private.has_org_permission(organisation_id, 'grants.manage')));

ALTER TABLE public.application_screenshots ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org members view accessible screenshots"
  ON public.application_screenshots FOR SELECT TO authenticated
  USING (
    (SELECT private.is_org_member(organisation_id))
    AND (project_id IS NULL OR (SELECT private.can_access_project(organisation_id, project_id)))
  );
CREATE POLICY "Grant managers insert screenshots"
  ON public.application_screenshots FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT private.has_org_permission(organisation_id, 'grants.manage'))
    AND (project_id IS NULL OR (SELECT private.can_access_project(organisation_id, project_id)))
  );
CREATE POLICY "Grant managers update screenshots"
  ON public.application_screenshots FOR UPDATE TO authenticated
  USING ((SELECT private.has_org_permission(organisation_id, 'grants.manage')))
  WITH CHECK ((SELECT private.has_org_permission(organisation_id, 'grants.manage')));
CREATE POLICY "Grant managers delete screenshots"
  ON public.application_screenshots FOR DELETE TO authenticated
  USING ((SELECT private.has_org_permission(organisation_id, 'grants.manage')));

ALTER TABLE public.application_questions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org members view application questions"
  ON public.application_questions FOR SELECT TO authenticated
  USING ((SELECT private.is_org_member(organisation_id)));
CREATE POLICY "Grant managers insert application questions"
  ON public.application_questions FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.has_org_permission(organisation_id, 'grants.manage')));
CREATE POLICY "Grant managers update application questions"
  ON public.application_questions FOR UPDATE TO authenticated
  USING ((SELECT private.has_org_permission(organisation_id, 'grants.manage')))
  WITH CHECK ((SELECT private.has_org_permission(organisation_id, 'grants.manage')));
CREATE POLICY "Grant managers delete application questions"
  ON public.application_questions FOR DELETE TO authenticated
  USING ((SELECT private.has_org_permission(organisation_id, 'grants.manage')));

ALTER TABLE public.application_answers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org members view accessible answers"
  ON public.application_answers FOR SELECT TO authenticated
  USING (
    (SELECT private.is_org_member(organisation_id))
    AND (project_id IS NULL OR (SELECT private.can_access_project(organisation_id, project_id)))
  );
CREATE POLICY "Grant managers insert application answers"
  ON public.application_answers FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT private.has_org_permission(organisation_id, 'grants.manage'))
    AND (project_id IS NULL OR (SELECT private.can_access_project(organisation_id, project_id)))
  );
CREATE POLICY "Grant managers and approvers update application answers"
  ON public.application_answers FOR UPDATE TO authenticated
  USING (
    (SELECT private.has_org_permission(organisation_id, 'grants.manage'))
    OR (SELECT private.has_org_permission(organisation_id, 'grants.approve'))
  )
  WITH CHECK (
    (SELECT private.has_org_permission(organisation_id, 'grants.manage'))
    OR (SELECT private.has_org_permission(organisation_id, 'grants.approve'))
  );
CREATE POLICY "Grant managers delete application answers"
  ON public.application_answers FOR DELETE TO authenticated
  USING ((SELECT private.has_org_permission(organisation_id, 'grants.manage')));

ALTER TABLE public.application_evidence ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org members view accessible evidence"
  ON public.application_evidence FOR SELECT TO authenticated
  USING (
    (SELECT private.is_org_member(organisation_id))
    AND (project_id IS NULL OR (SELECT private.can_access_project(organisation_id, project_id)))
  );
CREATE POLICY "Grant managers insert application evidence"
  ON public.application_evidence FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.has_org_permission(organisation_id, 'grants.manage')));
CREATE POLICY "Grant managers delete application evidence"
  ON public.application_evidence FOR DELETE TO authenticated
  USING ((SELECT private.has_org_permission(organisation_id, 'grants.manage')));

ALTER TABLE public.application_missing_information ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org members view accessible missing info"
  ON public.application_missing_information FOR SELECT TO authenticated
  USING (
    (SELECT private.is_org_member(organisation_id))
    AND (project_id IS NULL OR (SELECT private.can_access_project(organisation_id, project_id)))
  );
CREATE POLICY "Grant managers insert missing info"
  ON public.application_missing_information FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.has_org_permission(organisation_id, 'grants.manage')));
CREATE POLICY "Grant managers update missing info"
  ON public.application_missing_information FOR UPDATE TO authenticated
  USING ((SELECT private.has_org_permission(organisation_id, 'grants.manage')))
  WITH CHECK ((SELECT private.has_org_permission(organisation_id, 'grants.manage')));
CREATE POLICY "Grant managers delete missing info"
  ON public.application_missing_information FOR DELETE TO authenticated
  USING ((SELECT private.has_org_permission(organisation_id, 'grants.manage')));

ALTER TABLE public.application_reviews ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org members view application reviews"
  ON public.application_reviews FOR SELECT TO authenticated
  USING ((SELECT private.is_org_member(organisation_id)));
CREATE POLICY "Grant reviewers insert reviews"
  ON public.application_reviews FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT private.has_org_permission(organisation_id, 'grants.manage'))
    OR (SELECT private.has_org_permission(organisation_id, 'grants.approve'))
  );

ALTER TABLE public.application_history ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org members view application history"
  ON public.application_history FOR SELECT TO authenticated
  USING ((SELECT private.is_org_member(organisation_id)));
CREATE POLICY "Grant managers and approvers insert history"
  ON public.application_history FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT private.has_org_permission(organisation_id, 'grants.manage'))
    OR (SELECT private.has_org_permission(organisation_id, 'grants.approve'))
  );
