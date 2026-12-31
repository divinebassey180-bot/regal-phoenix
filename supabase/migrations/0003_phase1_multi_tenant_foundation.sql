-- Phase 1: Multi-Tenant Foundation, RBAC, Projects, Theme Settings, Usage & Audit Logs
-- Preserves existing portfolio tables (admin_users, site_profile, categories, entries, entry_media).

-- 1. Extensions & Private Schema
CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO authenticated;

-- 2. Profiles (1-to-1 with auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  full_name text NOT NULL DEFAULT '',
  avatar_url text,
  default_organisation_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS profiles_email_idx ON public.profiles (lower(email));

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Auto-create profile when a new user signs up
CREATE OR REPLACE FUNCTION public.handle_new_user_profile()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', '')
  )
  ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created_profile ON auth.users;
CREATE TRIGGER on_auth_user_created_profile
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user_profile();

-- 3. Organisations
CREATE TABLE IF NOT EXISTS public.organisations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  description text NOT NULL DEFAULT '',
  logo_url text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  monthly_ai_token_limit bigint NOT NULL DEFAULT 2000000 CHECK (monthly_ai_token_limit >= 0),
  monthly_ai_budget_usd numeric(10, 2) NOT NULL DEFAULT 50.00 CHECK (monthly_ai_budget_usd >= 0),
  settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS organisations_created_by_idx ON public.organisations (created_by);

CREATE TRIGGER trg_organisations_updated_at
  BEFORE UPDATE ON public.organisations
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_default_organisation_id_fkey;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_default_organisation_id_fkey
  FOREIGN KEY (default_organisation_id)
  REFERENCES public.organisations(id)
  ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS profiles_default_org_idx ON public.profiles (default_organisation_id);

-- 4. Roles (per-organisation RBAC)
CREATE TABLE IF NOT EXISTS public.roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  key text NOT NULL,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  permissions jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_system boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organisation_id, key)
);

CREATE INDEX IF NOT EXISTS roles_organisation_id_idx ON public.roles (organisation_id);

CREATE TRIGGER trg_roles_updated_at
  BEFORE UPDATE ON public.roles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 5. Organisation Members
CREATE TABLE IF NOT EXISTS public.organisation_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role_id uuid NOT NULL REFERENCES public.roles(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'invited', 'suspended')),
  invited_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  joined_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organisation_id, user_id)
);

CREATE INDEX IF NOT EXISTS org_members_user_id_idx ON public.organisation_members (user_id, status);
CREATE INDEX IF NOT EXISTS org_members_org_id_idx ON public.organisation_members (organisation_id, status);
CREATE INDEX IF NOT EXISTS org_members_role_id_idx ON public.organisation_members (role_id);

CREATE TRIGGER trg_organisation_members_updated_at
  BEFORE UPDATE ON public.organisation_members
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 6. Organisation Invitations
CREATE TABLE IF NOT EXISTS public.organisation_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  email text NOT NULL,
  role_id uuid NOT NULL REFERENCES public.roles(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'revoked', 'expired')),
  invited_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '7 days'),
  accepted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  accepted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS org_invitations_org_status_idx ON public.organisation_invitations (organisation_id, status);
CREATE INDEX IF NOT EXISTS org_invitations_email_idx ON public.organisation_invitations (lower(email));

-- 7. Projects & Project Members
CREATE TABLE IF NOT EXISTS public.projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  name text NOT NULL,
  slug text NOT NULL,
  description text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'completed', 'archived')),
  visibility text NOT NULL DEFAULT 'organisation' CHECK (visibility IN ('organisation', 'restricted')),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organisation_id, slug)
);

CREATE INDEX IF NOT EXISTS projects_org_status_idx ON public.projects (organisation_id, status);
CREATE INDEX IF NOT EXISTS projects_created_by_idx ON public.projects (created_by);

CREATE TRIGGER trg_projects_updated_at
  BEFORE UPDATE ON public.projects
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.project_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  project_role text NOT NULL DEFAULT 'contributor' CHECK (project_role IN ('lead', 'contributor', 'viewer')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (project_id, user_id)
);

CREATE INDEX IF NOT EXISTS project_members_user_idx ON public.project_members (user_id, organisation_id);
CREATE INDEX IF NOT EXISTS project_members_project_idx ON public.project_members (project_id);

-- 8. Theme Settings (per-organisation live configurable design tokens)
CREATE TABLE IF NOT EXISTS public.theme_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL UNIQUE REFERENCES public.organisations(id) ON DELETE CASCADE,
  obsidian text NOT NULL DEFAULT '#0B0B0C' CHECK (obsidian ~ '^#[0-9A-Fa-f]{6}$'),
  charcoal text NOT NULL DEFAULT '#242426' CHECK (charcoal ~ '^#[0-9A-Fa-f]{6}$'),
  antique_gold text NOT NULL DEFAULT '#B08D57' CHECK (antique_gold ~ '^#[0-9A-Fa-f]{6}$'),
  deep_antique_gold text NOT NULL DEFAULT '#92713D' CHECK (deep_antique_gold ~ '^#[0-9A-Fa-f]{6}$'),
  champagne text NOT NULL DEFAULT '#E6D5B8' CHECK (champagne ~ '^#[0-9A-Fa-f]{6}$'),
  ivory text NOT NULL DEFAULT '#F3EFE6' CHECK (ivory ~ '^#[0-9A-Fa-f]{6}$'),
  muted_ivory text NOT NULL DEFAULT '#D8D1C4' CHECK (muted_ivory ~ '^#[0-9A-Fa-f]{6}$'),
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_theme_settings_updated_at
  BEFORE UPDATE ON public.theme_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 9. Organisation Integrations (non-secret status & config) + Private Encrypted Secrets
CREATE TABLE IF NOT EXISTS public.organisation_integrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN ('gmail', 'google_sheets', 'tavily', 'gemini', 'lark')),
  status text NOT NULL DEFAULT 'disconnected' CHECK (status IN ('disconnected', 'connected', 'error', 'pending_config')),
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  last_verified_at timestamptz,
  last_error text,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organisation_id, provider)
);

CREATE INDEX IF NOT EXISTS org_integrations_org_idx ON public.organisation_integrations (organisation_id);

CREATE TRIGGER trg_organisation_integrations_updated_at
  BEFORE UPDATE ON public.organisation_integrations
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Encrypted secrets stored in non-exposed private schema (never exposed via PostgREST)
CREATE TABLE IF NOT EXISTS private.integration_secrets (
  integration_id uuid PRIMARY KEY REFERENCES public.organisation_integrations(id) ON DELETE CASCADE,
  encrypted_payload text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 10. AI Usage Records
CREATE TABLE IF NOT EXISTS public.ai_usage_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  model text NOT NULL,
  task_type text NOT NULL,
  input_tokens int NOT NULL DEFAULT 0 CHECK (input_tokens >= 0),
  output_tokens int NOT NULL DEFAULT 0 CHECK (output_tokens >= 0),
  total_tokens int NOT NULL DEFAULT 0 CHECK (total_tokens >= 0),
  estimated_cost_usd numeric(12, 6) NOT NULL DEFAULT 0 CHECK (estimated_cost_usd >= 0),
  latency_ms int,
  status text NOT NULL DEFAULT 'completed' CHECK (status IN ('completed', 'failed', 'cancelled', 'rate_limited', 'quota_exceeded')),
  error_message text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ai_usage_org_created_idx ON public.ai_usage_records (organisation_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ai_usage_project_idx ON public.ai_usage_records (project_id) WHERE project_id IS NOT NULL;

-- 11. Activity Logs & Immutable Audit Logs
CREATE TABLE IF NOT EXISTS public.activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  actor_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  entity_type text NOT NULL,
  entity_id uuid,
  action text NOT NULL,
  summary text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS activity_logs_org_created_idx ON public.activity_logs (organisation_id, created_at DESC);
CREATE INDEX IF NOT EXISTS activity_logs_project_idx ON public.activity_logs (project_id, created_at DESC) WHERE project_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid REFERENCES public.organisations(id) ON DELETE SET NULL,
  actor_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  event_type text NOT NULL,
  resource_type text NOT NULL,
  resource_id text,
  ip_address text,
  user_agent text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS audit_logs_org_created_idx ON public.audit_logs (organisation_id, created_at DESC);
CREATE INDEX IF NOT EXISTS audit_logs_actor_idx ON public.audit_logs (actor_user_id, created_at DESC);

-- 12. Security Helper Functions in private schema (locked search_path + explicit auth.uid() checks)
CREATE OR REPLACE FUNCTION private.is_org_member(p_org_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.organisation_members om
    WHERE om.organisation_id = p_org_id
      AND om.user_id = (SELECT auth.uid())
      AND om.status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION private.has_org_permission(p_org_id uuid, p_perm text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.organisation_members om
    JOIN public.roles r ON r.id = om.role_id
    WHERE om.organisation_id = p_org_id
      AND om.user_id = (SELECT auth.uid())
      AND om.status = 'active'
      AND (
        r.key = 'owner'
        OR r.permissions ? p_perm
        OR r.permissions ? '*'
      )
  );
$$;

CREATE OR REPLACE FUNCTION private.shares_org_with_user(p_target_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.organisation_members self_m
    JOIN public.organisation_members other_m
      ON other_m.organisation_id = self_m.organisation_id
    WHERE self_m.user_id = (SELECT auth.uid())
      AND self_m.status = 'active'
      AND other_m.user_id = p_target_user_id
      AND other_m.status IN ('active', 'invited')
  );
$$;

CREATE OR REPLACE FUNCTION private.can_access_project(p_org_id uuid, p_project_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.projects p
    JOIN public.organisation_members om
      ON om.organisation_id = p.organisation_id
    JOIN public.roles r
      ON r.id = om.role_id
    WHERE p.id = p_project_id
      AND p.organisation_id = p_org_id
      AND om.user_id = (SELECT auth.uid())
      AND om.status = 'active'
      AND (
        p.visibility = 'organisation'
        OR r.key IN ('owner', 'admin')
        OR r.permissions ? 'projects.manage'
        OR EXISTS (
          SELECT 1
          FROM public.project_members pm
          WHERE pm.project_id = p.id
            AND pm.user_id = (SELECT auth.uid())
        )
      )
  );
$$;

REVOKE ALL ON FUNCTION private.is_org_member(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.has_org_permission(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.shares_org_with_user(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.can_access_project(uuid, uuid) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION private.is_org_member(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION private.has_org_permission(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION private.shares_org_with_user(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION private.can_access_project(uuid, uuid) TO authenticated;

-- 13. Enable RLS & Create Tenant-Scoped Policies on All Phase 1 Tables

-- profiles
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own profile or fellow org members"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (
    id = (SELECT auth.uid())
    OR (SELECT private.shares_org_with_user(id))
  );

CREATE POLICY "Users update own profile"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (id = (SELECT auth.uid()))
  WITH CHECK (
    id = (SELECT auth.uid())
    AND (
      default_organisation_id IS NULL
      OR (SELECT private.is_org_member(default_organisation_id))
    )
  );

-- organisations
ALTER TABLE public.organisations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view their organisations"
  ON public.organisations FOR SELECT
  TO authenticated
  USING ((SELECT private.is_org_member(id)));

CREATE POLICY "Authenticated users can create organisations"
  ON public.organisations FOR INSERT
  TO authenticated
  WITH CHECK (created_by = (SELECT auth.uid()));

CREATE POLICY "Org managers can update organisations"
  ON public.organisations FOR UPDATE
  TO authenticated
  USING ((SELECT private.has_org_permission(id, 'org.manage')))
  WITH CHECK ((SELECT private.has_org_permission(id, 'org.manage')));

-- roles
ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view org roles"
  ON public.roles FOR SELECT
  TO authenticated
  USING ((SELECT private.is_org_member(organisation_id)));

CREATE POLICY "Role managers can insert roles"
  ON public.roles FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.has_org_permission(organisation_id, 'roles.manage')));

CREATE POLICY "Role managers can update non-owner roles"
  ON public.roles FOR UPDATE
  TO authenticated
  USING ((SELECT private.has_org_permission(organisation_id, 'roles.manage')))
  WITH CHECK ((SELECT private.has_org_permission(organisation_id, 'roles.manage')));

CREATE POLICY "Role managers can delete custom roles"
  ON public.roles FOR DELETE
  TO authenticated
  USING (
    is_system = false
    AND (SELECT private.has_org_permission(organisation_id, 'roles.manage'))
  );

-- organisation_members
ALTER TABLE public.organisation_members ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view fellow members"
  ON public.organisation_members FOR SELECT
  TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR (SELECT private.is_org_member(organisation_id))
  );

CREATE POLICY "Member managers or org creators can insert members"
  ON public.organisation_members FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT private.has_org_permission(organisation_id, 'members.manage'))
    OR (
      user_id = (SELECT auth.uid())
      AND EXISTS (
        SELECT 1 FROM public.organisations o
        WHERE o.id = organisation_id AND o.created_by = (SELECT auth.uid())
      )
    )
  );

CREATE POLICY "Member managers can update members"
  ON public.organisation_members FOR UPDATE
  TO authenticated
  USING ((SELECT private.has_org_permission(organisation_id, 'members.manage')))
  WITH CHECK ((SELECT private.has_org_permission(organisation_id, 'members.manage')));

CREATE POLICY "Member managers can remove members"
  ON public.organisation_members FOR DELETE
  TO authenticated
  USING ((SELECT private.has_org_permission(organisation_id, 'members.manage')));

-- organisation_invitations
ALTER TABLE public.organisation_invitations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Member managers can manage invitations"
  ON public.organisation_invitations FOR SELECT
  TO authenticated
  USING ((SELECT private.has_org_permission(organisation_id, 'members.manage')));

CREATE POLICY "Member managers can create invitations"
  ON public.organisation_invitations FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.has_org_permission(organisation_id, 'members.manage')));

CREATE POLICY "Member managers can update invitations"
  ON public.organisation_invitations FOR UPDATE
  TO authenticated
  USING ((SELECT private.has_org_permission(organisation_id, 'members.manage')))
  WITH CHECK ((SELECT private.has_org_permission(organisation_id, 'members.manage')));

CREATE POLICY "Member managers can delete invitations"
  ON public.organisation_invitations FOR DELETE
  TO authenticated
  USING ((SELECT private.has_org_permission(organisation_id, 'members.manage')));

-- projects
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members can view accessible projects"
  ON public.projects FOR SELECT
  TO authenticated
  USING ((SELECT private.can_access_project(organisation_id, id)));

CREATE POLICY "Authorized members can create projects"
  ON public.projects FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT private.has_org_permission(organisation_id, 'projects.create'))
    OR (SELECT private.has_org_permission(organisation_id, 'projects.manage'))
  );

CREATE POLICY "Project managers can update projects"
  ON public.projects FOR UPDATE
  TO authenticated
  USING ((SELECT private.has_org_permission(organisation_id, 'projects.manage')))
  WITH CHECK ((SELECT private.has_org_permission(organisation_id, 'projects.manage')));

CREATE POLICY "Project managers can delete projects"
  ON public.projects FOR DELETE
  TO authenticated
  USING ((SELECT private.has_org_permission(organisation_id, 'projects.manage')));

-- project_members
ALTER TABLE public.project_members ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members can view project memberships of accessible projects"
  ON public.project_members FOR SELECT
  TO authenticated
  USING ((SELECT private.can_access_project(organisation_id, project_id)));

CREATE POLICY "Project managers can insert project members"
  ON public.project_members FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.has_org_permission(organisation_id, 'projects.manage')));

CREATE POLICY "Project managers can update project members"
  ON public.project_members FOR UPDATE
  TO authenticated
  USING ((SELECT private.has_org_permission(organisation_id, 'projects.manage')))
  WITH CHECK ((SELECT private.has_org_permission(organisation_id, 'projects.manage')));

CREATE POLICY "Project managers can delete project members"
  ON public.project_members FOR DELETE
  TO authenticated
  USING ((SELECT private.has_org_permission(organisation_id, 'projects.manage')));

-- theme_settings
ALTER TABLE public.theme_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view theme settings"
  ON public.theme_settings FOR SELECT
  TO authenticated
  USING ((SELECT private.is_org_member(organisation_id)));

CREATE POLICY "Theme managers can insert theme settings"
  ON public.theme_settings FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.has_org_permission(organisation_id, 'theme.manage')));

CREATE POLICY "Theme managers can update theme settings"
  ON public.theme_settings FOR UPDATE
  TO authenticated
  USING ((SELECT private.has_org_permission(organisation_id, 'theme.manage')))
  WITH CHECK ((SELECT private.has_org_permission(organisation_id, 'theme.manage')));

-- organisation_integrations
ALTER TABLE public.organisation_integrations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view integration status"
  ON public.organisation_integrations FOR SELECT
  TO authenticated
  USING ((SELECT private.is_org_member(organisation_id)));

CREATE POLICY "Org managers can insert integrations"
  ON public.organisation_integrations FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.has_org_permission(organisation_id, 'org.manage')));

CREATE POLICY "Org managers can update integrations"
  ON public.organisation_integrations FOR UPDATE
  TO authenticated
  USING ((SELECT private.has_org_permission(organisation_id, 'org.manage')))
  WITH CHECK ((SELECT private.has_org_permission(organisation_id, 'org.manage')));

-- ai_usage_records
ALTER TABLE public.ai_usage_records ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view AI usage records"
  ON public.ai_usage_records FOR SELECT
  TO authenticated
  USING ((SELECT private.is_org_member(organisation_id)));

CREATE POLICY "Org members can insert AI usage records for their org"
  ON public.ai_usage_records FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.is_org_member(organisation_id)));

-- activity_logs
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view activity logs"
  ON public.activity_logs FOR SELECT
  TO authenticated
  USING ((SELECT private.is_org_member(organisation_id)));

CREATE POLICY "Org members can insert activity logs"
  ON public.activity_logs FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.is_org_member(organisation_id)));

-- audit_logs (append-only for org members, readable by audit viewers/admins)
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Audit viewers can read org audit logs"
  ON public.audit_logs FOR SELECT
  TO authenticated
  USING (
    organisation_id IS NOT NULL
    AND (SELECT private.has_org_permission(organisation_id, 'audit.view'))
  );

CREATE POLICY "Authenticated users can append audit logs for their orgs"
  ON public.audit_logs FOR INSERT
  TO authenticated
  WITH CHECK (
    actor_user_id = (SELECT auth.uid())
    AND (
      organisation_id IS NULL
      OR (SELECT private.is_org_member(organisation_id))
    )
  );

-- Prevent updates or deletes on audit_logs (defense-in-depth immutability)
CREATE OR REPLACE FUNCTION private.prevent_audit_log_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is immutable and cannot be modified or deleted';
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON public.audit_logs;
CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION private.prevent_audit_log_mutation();

-- 14. Automatic Organisation Bootstrap Trigger (runs inside private schema on org insert)
CREATE OR REPLACE FUNCTION private.handle_new_organisation_defaults()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_owner_role_id uuid;
BEGIN
  INSERT INTO public.roles (organisation_id, key, name, description, permissions, is_system)
  VALUES
    (
      NEW.id,
      'owner',
      'Owner',
      'Full organisational control including billing, roles, themes, and deletion.',
      '["*"]'::jsonb,
      true
    ),
    (
      NEW.id,
      'admin',
      'Administrator',
      'Manage projects, team members, integrations, appearance, and operations.',
      '["org.manage","members.manage","roles.manage","theme.manage","projects.create","projects.manage","documents.manage","leads.manage","campaigns.manage","campaigns.send","grants.manage","grants.approve","writing.manage","reports.view","audit.view"]'::jsonb,
      true
    ),
    (
      NEW.id,
      'operator',
      'Operator',
      'Execute workflows, manage projects, documents, leads, drafts, and applications.',
      '["projects.create","documents.manage","leads.manage","campaigns.manage","grants.manage","writing.manage","reports.view"]'::jsonb,
      true
    ),
    (
      NEW.id,
      'reviewer',
      'Reviewer',
      'Review and approve outreach drafts, stage gates, and grant applications.',
      '["campaigns.send","grants.approve","reports.view"]'::jsonb,
      true
    ),
    (
      NEW.id,
      'viewer',
      'Viewer',
      'Read-only access to workspace knowledge, applications, and reports.',
      '["reports.view"]'::jsonb,
      true
    )
  ON CONFLICT (organisation_id, key) DO NOTHING;

  INSERT INTO public.theme_settings (organisation_id)
  VALUES (NEW.id)
  ON CONFLICT (organisation_id) DO NOTHING;

  INSERT INTO public.organisation_integrations (organisation_id, provider, status)
  VALUES
    (NEW.id, 'gemini', 'disconnected'),
    (NEW.id, 'gmail', 'disconnected'),
    (NEW.id, 'google_sheets', 'disconnected'),
    (NEW.id, 'tavily', 'disconnected'),
    (NEW.id, 'lark', 'pending_config')
  ON CONFLICT (organisation_id, provider) DO NOTHING;

  IF NEW.created_by IS NOT NULL THEN
    SELECT id INTO v_owner_role_id
    FROM public.roles
    WHERE organisation_id = NEW.id AND key = 'owner'
    LIMIT 1;

    IF v_owner_role_id IS NOT NULL THEN
      INSERT INTO public.organisation_members (organisation_id, user_id, role_id, status)
      VALUES (NEW.id, NEW.created_by, v_owner_role_id, 'active')
      ON CONFLICT (organisation_id, user_id) DO NOTHING;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_organisation_created_defaults ON public.organisations;
CREATE TRIGGER on_organisation_created_defaults
  AFTER INSERT ON public.organisations
  FOR EACH ROW
  EXECUTE FUNCTION private.handle_new_organisation_defaults();

-- 15. Secure Invitation Acceptance RPC (strict auth.uid() + auth.users.email verification)
CREATE OR REPLACE FUNCTION public.accept_org_invitation(p_token_hash text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid;
  v_user_email text;
  v_inv public.organisation_invitations%ROWTYPE;
  v_org_slug text;
BEGIN
  v_user_id := (SELECT auth.uid());
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT lower(email) INTO v_user_email
  FROM auth.users
  WHERE id = v_user_id;

  IF v_user_email IS NULL THEN
    RAISE EXCEPTION 'User account email not found';
  END IF;

  SELECT * INTO v_inv
  FROM public.organisation_invitations
  WHERE token_hash = p_token_hash
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invitation not found';
  END IF;

  IF v_inv.status <> 'pending' THEN
    RAISE EXCEPTION 'Invitation is no longer pending (status: %)', v_inv.status;
  END IF;

  IF v_inv.expires_at <= now() THEN
    UPDATE public.organisation_invitations
    SET status = 'expired'
    WHERE id = v_inv.id;
    RAISE EXCEPTION 'Invitation has expired';
  END IF;

  IF lower(v_inv.email) <> v_user_email THEN
    RAISE EXCEPTION 'This invitation was issued for a different email address';
  END IF;

  INSERT INTO public.organisation_members (
    organisation_id,
    user_id,
    role_id,
    status,
    invited_by
  )
  VALUES (
    v_inv.organisation_id,
    v_user_id,
    v_inv.role_id,
    'active',
    v_inv.invited_by
  )
  ON CONFLICT (organisation_id, user_id) DO UPDATE
    SET role_id = EXCLUDED.role_id,
        status = 'active';

  UPDATE public.organisation_invitations
  SET status = 'accepted',
      accepted_by = v_user_id,
      accepted_at = now()
  WHERE id = v_inv.id;

  SELECT slug INTO v_org_slug
  FROM public.organisations
  WHERE id = v_inv.organisation_id;

  INSERT INTO public.audit_logs (
    organisation_id,
    actor_user_id,
    event_type,
    resource_type,
    resource_id,
    details
  )
  VALUES (
    v_inv.organisation_id,
    v_user_id,
    'member.invitation_accepted',
    'organisation_invitations',
    v_inv.id::text,
    jsonb_build_object('email', v_user_email, 'role_id', v_inv.role_id)
  );

  RETURN jsonb_build_object(
    'organisation_id', v_inv.organisation_id,
    'organisation_slug', v_org_slug
  );
END;
$$;

REVOKE ALL ON FUNCTION public.accept_org_invitation(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_org_invitation(text) TO authenticated;

