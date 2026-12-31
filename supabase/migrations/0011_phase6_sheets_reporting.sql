-- Phase 6: Google OAuth App Configs, Google Sheets Sync, Import/Export Jobs & Reporting Readiness

-- 1. Organisation-level encrypted OAuth App Credentials (optional override / UI config when global env vars are unset)
CREATE TABLE IF NOT EXISTS public.oauth_app_configs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  provider text NOT NULL DEFAULT 'google' CHECK (provider IN ('google')),
  client_id text NOT NULL,
  encrypted_client_secret text NOT NULL,
  redirect_uri_override text,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organisation_id, provider)
);

CREATE INDEX IF NOT EXISTS oauth_app_configs_org_idx
  ON public.oauth_app_configs (organisation_id);
CREATE INDEX IF NOT EXISTS oauth_app_configs_updated_by_idx
  ON public.oauth_app_configs (updated_by) WHERE updated_by IS NOT NULL;

DROP TRIGGER IF EXISTS trg_oauth_app_configs_updated_at ON public.oauth_app_configs;
CREATE TRIGGER trg_oauth_app_configs_updated_at
  BEFORE UPDATE ON public.oauth_app_configs
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 2. Registered Google Spreadsheets per Organisation
CREATE TABLE IF NOT EXISTS public.spreadsheets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  email_account_id uuid REFERENCES public.email_accounts(id) ON DELETE SET NULL,
  google_spreadsheet_id text NOT NULL,
  title text NOT NULL,
  spreadsheet_url text NOT NULL DEFAULT '',
  sheet_names jsonb NOT NULL DEFAULT '[]'::jsonb,
  selected_sheet text,
  last_synced_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organisation_id, google_spreadsheet_id)
);

CREATE INDEX IF NOT EXISTS spreadsheets_org_idx
  ON public.spreadsheets (organisation_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS spreadsheets_project_idx
  ON public.spreadsheets (project_id) WHERE project_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS spreadsheets_email_acct_idx
  ON public.spreadsheets (email_account_id) WHERE email_account_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS spreadsheets_created_by_idx
  ON public.spreadsheets (created_by) WHERE created_by IS NOT NULL;

DROP TRIGGER IF EXISTS trg_spreadsheets_updated_at ON public.spreadsheets;
CREATE TRIGGER trg_spreadsheets_updated_at
  BEFORE UPDATE ON public.spreadsheets
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 3. Sheet Import Jobs (Preview -> Validation & Deduplication -> Approved Import)
CREATE TABLE IF NOT EXISTS public.import_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  spreadsheet_id uuid REFERENCES public.spreadsheets(id) ON DELETE SET NULL,
  sheet_name text NOT NULL,
  target_entity text NOT NULL DEFAULT 'leads' CHECK (target_entity IN ('leads')),
  column_mapping jsonb NOT NULL DEFAULT '{}'::jsonb,
  preview_summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  staged_rows jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'previewed' CHECK (status IN ('previewed', 'importing', 'completed', 'failed', 'cancelled')),
  total_rows int NOT NULL DEFAULT 0 CHECK (total_rows >= 0),
  inserted_count int NOT NULL DEFAULT 0 CHECK (inserted_count >= 0),
  updated_count int NOT NULL DEFAULT 0 CHECK (updated_count >= 0),
  skipped_count int NOT NULL DEFAULT 0 CHECK (skipped_count >= 0),
  error_count int NOT NULL DEFAULT 0 CHECK (error_count >= 0),
  error_details jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  approved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);

CREATE INDEX IF NOT EXISTS import_jobs_org_idx
  ON public.import_jobs (organisation_id, created_at DESC);
CREATE INDEX IF NOT EXISTS import_jobs_project_idx
  ON public.import_jobs (project_id) WHERE project_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS import_jobs_spreadsheet_idx
  ON public.import_jobs (spreadsheet_id) WHERE spreadsheet_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS import_jobs_created_by_idx
  ON public.import_jobs (created_by) WHERE created_by IS NOT NULL;
CREATE INDEX IF NOT EXISTS import_jobs_approved_by_idx
  ON public.import_jobs (approved_by) WHERE approved_by IS NOT NULL;

-- 4. Sheet & CSV Export Jobs
CREATE TABLE IF NOT EXISTS public.export_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  spreadsheet_id uuid REFERENCES public.spreadsheets(id) ON DELETE SET NULL,
  sheet_name text,
  export_type text NOT NULL CHECK (export_type IN ('leads', 'campaigns', 'followups', 'reports', 'csv')),
  format text NOT NULL CHECK (format IN ('google_sheets', 'csv')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'failed')),
  row_count int NOT NULL DEFAULT 0 CHECK (row_count >= 0),
  target_url text,
  error_message text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);

CREATE INDEX IF NOT EXISTS export_jobs_org_idx
  ON public.export_jobs (organisation_id, created_at DESC);
CREATE INDEX IF NOT EXISTS export_jobs_project_idx
  ON public.export_jobs (project_id) WHERE project_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS export_jobs_spreadsheet_idx
  ON public.export_jobs (spreadsheet_id) WHERE spreadsheet_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS export_jobs_created_by_idx
  ON public.export_jobs (created_by) WHERE created_by IS NOT NULL;

-- 5. RLS Policies (strict separation of SELECT vs write policies to avoid overlap)

ALTER TABLE public.oauth_app_configs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org managers view oauth app configs"
  ON public.oauth_app_configs FOR SELECT TO authenticated
  USING ((SELECT private.has_org_permission(organisation_id, 'org.manage')));
CREATE POLICY "Org managers insert oauth app configs"
  ON public.oauth_app_configs FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.has_org_permission(organisation_id, 'org.manage')));
CREATE POLICY "Org managers update oauth app configs"
  ON public.oauth_app_configs FOR UPDATE TO authenticated
  USING ((SELECT private.has_org_permission(organisation_id, 'org.manage')))
  WITH CHECK ((SELECT private.has_org_permission(organisation_id, 'org.manage')));
CREATE POLICY "Org managers delete oauth app configs"
  ON public.oauth_app_configs FOR DELETE TO authenticated
  USING ((SELECT private.has_org_permission(organisation_id, 'org.manage')));

ALTER TABLE public.spreadsheets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org members view accessible spreadsheets"
  ON public.spreadsheets FOR SELECT TO authenticated
  USING (
    (SELECT private.is_org_member(organisation_id))
    AND (project_id IS NULL OR (SELECT private.can_access_project(organisation_id, project_id)))
  );
CREATE POLICY "Authorized members insert spreadsheets"
  ON public.spreadsheets FOR INSERT TO authenticated
  WITH CHECK (
    (
      (SELECT private.has_org_permission(organisation_id, 'leads.manage'))
      OR (SELECT private.has_org_permission(organisation_id, 'campaigns.manage'))
      OR (SELECT private.has_org_permission(organisation_id, 'reports.view'))
    )
    AND (project_id IS NULL OR (SELECT private.can_access_project(organisation_id, project_id)))
  );
CREATE POLICY "Authorized members update spreadsheets"
  ON public.spreadsheets FOR UPDATE TO authenticated
  USING (
    (
      (SELECT private.has_org_permission(organisation_id, 'leads.manage'))
      OR (SELECT private.has_org_permission(organisation_id, 'campaigns.manage'))
      OR (SELECT private.has_org_permission(organisation_id, 'reports.view'))
    )
    AND (project_id IS NULL OR (SELECT private.can_access_project(organisation_id, project_id)))
  )
  WITH CHECK (
    (
      (SELECT private.has_org_permission(organisation_id, 'leads.manage'))
      OR (SELECT private.has_org_permission(organisation_id, 'campaigns.manage'))
      OR (SELECT private.has_org_permission(organisation_id, 'reports.view'))
    )
    AND (project_id IS NULL OR (SELECT private.can_access_project(organisation_id, project_id)))
  );
CREATE POLICY "Authorized members delete spreadsheets"
  ON public.spreadsheets FOR DELETE TO authenticated
  USING (
    (SELECT private.has_org_permission(organisation_id, 'leads.manage'))
    OR (SELECT private.has_org_permission(organisation_id, 'org.manage'))
  );

ALTER TABLE public.import_jobs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org members view accessible import jobs"
  ON public.import_jobs FOR SELECT TO authenticated
  USING (
    (SELECT private.is_org_member(organisation_id))
    AND (project_id IS NULL OR (SELECT private.can_access_project(organisation_id, project_id)))
  );
CREATE POLICY "Lead managers insert import jobs"
  ON public.import_jobs FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT private.has_org_permission(organisation_id, 'leads.manage'))
    AND (project_id IS NULL OR (SELECT private.can_access_project(organisation_id, project_id)))
  );
CREATE POLICY "Lead managers update import jobs"
  ON public.import_jobs FOR UPDATE TO authenticated
  USING (
    (SELECT private.has_org_permission(organisation_id, 'leads.manage'))
    AND (project_id IS NULL OR (SELECT private.can_access_project(organisation_id, project_id)))
  )
  WITH CHECK (
    (SELECT private.has_org_permission(organisation_id, 'leads.manage'))
    AND (project_id IS NULL OR (SELECT private.can_access_project(organisation_id, project_id)))
  );

ALTER TABLE public.export_jobs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org members view accessible export jobs"
  ON public.export_jobs FOR SELECT TO authenticated
  USING (
    (SELECT private.is_org_member(organisation_id))
    AND (project_id IS NULL OR (SELECT private.can_access_project(organisation_id, project_id)))
  );
CREATE POLICY "Authorized members insert export jobs"
  ON public.export_jobs FOR INSERT TO authenticated
  WITH CHECK (
    (
      (SELECT private.has_org_permission(organisation_id, 'leads.manage'))
      OR (SELECT private.has_org_permission(organisation_id, 'reports.view'))
    )
    AND (project_id IS NULL OR (SELECT private.can_access_project(organisation_id, project_id)))
  );
CREATE POLICY "Authorized members update export jobs"
  ON public.export_jobs FOR UPDATE TO authenticated
  USING (
    (
      (SELECT private.has_org_permission(organisation_id, 'leads.manage'))
      OR (SELECT private.has_org_permission(organisation_id, 'reports.view'))
    )
    AND (project_id IS NULL OR (SELECT private.can_access_project(organisation_id, project_id)))
  )
  WITH CHECK (
    (
      (SELECT private.has_org_permission(organisation_id, 'leads.manage'))
      OR (SELECT private.has_org_permission(organisation_id, 'reports.view'))
    )
    AND (project_id IS NULL OR (SELECT private.can_access_project(organisation_id, project_id)))
  );
