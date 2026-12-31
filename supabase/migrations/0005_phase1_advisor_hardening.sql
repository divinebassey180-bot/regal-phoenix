-- Phase 1 Advisor Hardening:
-- 1. Move handle_new_user_profile trigger function into non-exposed private schema.
-- 2. Add covering indexes for all remaining foreign keys flagged by performance advisor.

CREATE OR REPLACE FUNCTION private.handle_new_user_profile()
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
  EXECUTE FUNCTION private.handle_new_user_profile();

DROP FUNCTION IF EXISTS public.handle_new_user_profile();

CREATE INDEX IF NOT EXISTS activity_logs_actor_user_id_idx ON public.activity_logs (actor_user_id);
CREATE INDEX IF NOT EXISTS ai_usage_records_user_id_idx ON public.ai_usage_records (user_id);
CREATE INDEX IF NOT EXISTS org_integrations_updated_by_idx ON public.organisation_integrations (updated_by);
CREATE INDEX IF NOT EXISTS org_invitations_accepted_by_idx ON public.organisation_invitations (accepted_by);
CREATE INDEX IF NOT EXISTS org_invitations_invited_by_idx ON public.organisation_invitations (invited_by);
CREATE INDEX IF NOT EXISTS org_invitations_role_id_idx ON public.organisation_invitations (role_id);
CREATE INDEX IF NOT EXISTS org_members_invited_by_idx ON public.organisation_members (invited_by);
CREATE INDEX IF NOT EXISTS project_members_org_id_idx ON public.project_members (organisation_id);
CREATE INDEX IF NOT EXISTS theme_settings_updated_by_idx ON public.theme_settings (updated_by);
