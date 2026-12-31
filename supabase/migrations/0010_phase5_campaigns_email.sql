-- Phase 5: Campaigns, Outreach Stages, Email Accounts, Messages, Events & Follow-Up Tasks

-- 1. Email Accounts (OAuth metadata; encrypted tokens live in email_account_secrets)
CREATE TABLE IF NOT EXISTS public.email_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  provider text NOT NULL DEFAULT 'gmail' CHECK (provider IN ('gmail')),
  email_address text NOT NULL,
  scopes jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'disconnected' CHECK (status IN ('disconnected', 'connected', 'error')),
  token_expires_at timestamptz,
  last_synced_at timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organisation_id, user_id, provider, email_address)
);

CREATE INDEX IF NOT EXISTS email_accounts_org_user_idx
  ON public.email_accounts (organisation_id, user_id);
CREATE INDEX IF NOT EXISTS email_accounts_user_idx
  ON public.email_accounts (user_id);

DROP TRIGGER IF EXISTS trg_email_accounts_updated_at ON public.email_accounts;
CREATE TRIGGER trg_email_accounts_updated_at
  BEFORE UPDATE ON public.email_accounts
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Encrypted OAuth tokens (AES-256-GCM ciphertext; strictly owner-only RLS)
CREATE TABLE IF NOT EXISTS public.email_account_secrets (
  email_account_id uuid PRIMARY KEY REFERENCES public.email_accounts(id) ON DELETE CASCADE,
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  encrypted_tokens text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS email_account_secrets_org_idx
  ON public.email_account_secrets (organisation_id);
CREATE INDEX IF NOT EXISTS email_account_secrets_user_idx
  ON public.email_account_secrets (user_id);

-- 2. Campaigns
CREATE TABLE IF NOT EXISTS public.campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  playbook_id uuid REFERENCES public.playbooks(id) ON DELETE SET NULL,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  goal text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'paused', 'completed', 'archived')),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS campaigns_org_status_idx
  ON public.campaigns (organisation_id, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS campaigns_project_idx
  ON public.campaigns (project_id) WHERE project_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS campaigns_playbook_idx
  ON public.campaigns (playbook_id) WHERE playbook_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS campaigns_created_by_idx
  ON public.campaigns (created_by);

DROP TRIGGER IF EXISTS trg_campaigns_updated_at ON public.campaigns;
CREATE TRIGGER trg_campaigns_updated_at
  BEFORE UPDATE ON public.campaigns
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 3. Outreach Stages
CREATE TABLE IF NOT EXISTS public.outreach_stages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  campaign_id uuid NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  stage_order int NOT NULL CHECK (stage_order >= 1),
  stage_key text NOT NULL,
  name text NOT NULL,
  instructions text NOT NULL DEFAULT '',
  requires_approval boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (campaign_id, stage_order),
  UNIQUE (campaign_id, stage_key)
);

CREATE INDEX IF NOT EXISTS outreach_stages_org_idx
  ON public.outreach_stages (organisation_id);
CREATE INDEX IF NOT EXISTS outreach_stages_campaign_idx
  ON public.outreach_stages (campaign_id, stage_order ASC);

-- 4. Campaign Leads
CREATE TABLE IF NOT EXISTS public.campaign_leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  campaign_id uuid NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  lead_id uuid NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  current_stage_key text NOT NULL DEFAULT 'initial_outreach',
  status text NOT NULL DEFAULT 'assigned' CHECK (
    status IN ('assigned', 'drafted', 'approved', 'sent', 'replied', 'qualified', 'declined', 'completed')
  ),
  last_contacted_at timestamptz,
  next_follow_up_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (campaign_id, lead_id)
);

CREATE INDEX IF NOT EXISTS campaign_leads_org_idx
  ON public.campaign_leads (organisation_id);
CREATE INDEX IF NOT EXISTS campaign_leads_campaign_idx
  ON public.campaign_leads (campaign_id, status);
CREATE INDEX IF NOT EXISTS campaign_leads_lead_idx
  ON public.campaign_leads (lead_id);

DROP TRIGGER IF EXISTS trg_campaign_leads_updated_at ON public.campaign_leads;
CREATE TRIGGER trg_campaign_leads_updated_at
  BEFORE UPDATE ON public.campaign_leads
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 5. Outreach Messages (human-reviewed drafts + idempotent confirmed sends + inbound replies)
CREATE TABLE IF NOT EXISTS public.outreach_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  campaign_id uuid REFERENCES public.campaigns(id) ON DELETE CASCADE,
  campaign_lead_id uuid REFERENCES public.campaign_leads(id) ON DELETE CASCADE,
  lead_id uuid REFERENCES public.leads(id) ON DELETE CASCADE,
  email_account_id uuid REFERENCES public.email_accounts(id) ON DELETE SET NULL,
  direction text NOT NULL DEFAULT 'outbound' CHECK (direction IN ('outbound', 'inbound')),
  sender_email text,
  recipient_email text,
  subject text NOT NULL DEFAULT '',
  body_text text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'draft' CHECK (
    status IN ('draft', 'gmail_draft_created', 'approved', 'sending', 'sent', 'failed', 'received')
  ),
  idempotency_key text UNIQUE,
  gmail_draft_id text,
  gmail_message_id text,
  gmail_thread_id text,
  approved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  approved_at timestamptz,
  sent_at timestamptz,
  provider_error text,
  writing_profile_id uuid,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS outreach_messages_org_idx
  ON public.outreach_messages (organisation_id, created_at DESC);
CREATE INDEX IF NOT EXISTS outreach_messages_campaign_idx
  ON public.outreach_messages (campaign_id, created_at DESC) WHERE campaign_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS outreach_messages_campaign_lead_idx
  ON public.outreach_messages (campaign_lead_id) WHERE campaign_lead_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS outreach_messages_lead_idx
  ON public.outreach_messages (lead_id) WHERE lead_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS outreach_messages_project_idx
  ON public.outreach_messages (project_id) WHERE project_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS outreach_messages_email_acct_idx
  ON public.outreach_messages (email_account_id) WHERE email_account_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS outreach_messages_approved_by_idx
  ON public.outreach_messages (approved_by) WHERE approved_by IS NOT NULL;
CREATE INDEX IF NOT EXISTS outreach_messages_created_by_idx
  ON public.outreach_messages (created_by) WHERE created_by IS NOT NULL;
CREATE INDEX IF NOT EXISTS outreach_messages_gmail_msg_idx
  ON public.outreach_messages (organisation_id, gmail_message_id) WHERE gmail_message_id IS NOT NULL;

DROP TRIGGER IF EXISTS trg_outreach_messages_updated_at ON public.outreach_messages;
CREATE TRIGGER trg_outreach_messages_updated_at
  BEFORE UPDATE ON public.outreach_messages
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 6. Email Events (immutable provider & classification log)
CREATE TABLE IF NOT EXISTS public.email_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  campaign_id uuid REFERENCES public.campaigns(id) ON DELETE SET NULL,
  lead_id uuid REFERENCES public.leads(id) ON DELETE SET NULL,
  outreach_message_id uuid REFERENCES public.outreach_messages(id) ON DELETE CASCADE,
  email_account_id uuid REFERENCES public.email_accounts(id) ON DELETE SET NULL,
  event_type text NOT NULL CHECK (
    event_type IN ('draft_created', 'approved', 'sent', 'send_failed', 'inbound_reply', 'classified')
  ),
  gmail_message_id text,
  gmail_thread_id text,
  sentiment text CHECK (sentiment IN ('positive', 'neutral', 'negative', 'objection', 'info_request')),
  intent text,
  recommended_action text,
  recommended_draft_subject text,
  recommended_draft_body text,
  raw_metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS email_events_org_idx
  ON public.email_events (organisation_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS email_events_campaign_idx
  ON public.email_events (campaign_id) WHERE campaign_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS email_events_lead_idx
  ON public.email_events (lead_id) WHERE lead_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS email_events_msg_idx
  ON public.email_events (outreach_message_id) WHERE outreach_message_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS email_events_acct_idx
  ON public.email_events (email_account_id) WHERE email_account_id IS NOT NULL;

-- 7. Follow-Up Tasks
CREATE TABLE IF NOT EXISTS public.follow_up_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  campaign_id uuid REFERENCES public.campaigns(id) ON DELETE CASCADE,
  lead_id uuid REFERENCES public.leads(id) ON DELETE CASCADE,
  assigned_to uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  title text NOT NULL,
  due_at timestamptz NOT NULL DEFAULT (now() + interval '3 days'),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'cancelled')),
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS follow_up_tasks_org_status_idx
  ON public.follow_up_tasks (organisation_id, status, due_at ASC);
CREATE INDEX IF NOT EXISTS follow_up_tasks_project_idx
  ON public.follow_up_tasks (project_id) WHERE project_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS follow_up_tasks_campaign_idx
  ON public.follow_up_tasks (campaign_id) WHERE campaign_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS follow_up_tasks_lead_idx
  ON public.follow_up_tasks (lead_id) WHERE lead_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS follow_up_tasks_assigned_idx
  ON public.follow_up_tasks (assigned_to) WHERE assigned_to IS NOT NULL;

DROP TRIGGER IF EXISTS trg_follow_up_tasks_updated_at ON public.follow_up_tasks;
CREATE TRIGGER trg_follow_up_tasks_updated_at
  BEFORE UPDATE ON public.follow_up_tasks
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 8. RLS Policies

ALTER TABLE public.email_accounts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org members view org email accounts"
  ON public.email_accounts FOR SELECT TO authenticated
  USING ((SELECT private.is_org_member(organisation_id)));
CREATE POLICY "Users manage own email accounts in org"
  ON public.email_accounts FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()) AND (SELECT private.is_org_member(organisation_id)));
CREATE POLICY "Users update own email accounts"
  ON public.email_accounts FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()) AND (SELECT private.is_org_member(organisation_id)))
  WITH CHECK (user_id = (SELECT auth.uid()) AND (SELECT private.is_org_member(organisation_id)));
CREATE POLICY "Users delete own email accounts"
  ON public.email_accounts FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()) AND (SELECT private.is_org_member(organisation_id)));

ALTER TABLE public.email_account_secrets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own email secrets"
  ON public.email_account_secrets FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) AND (SELECT private.is_org_member(organisation_id)));
CREATE POLICY "Users insert own email secrets"
  ON public.email_account_secrets FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()) AND (SELECT private.is_org_member(organisation_id)));
CREATE POLICY "Users update own email secrets"
  ON public.email_account_secrets FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()) AND (SELECT private.is_org_member(organisation_id)))
  WITH CHECK (user_id = (SELECT auth.uid()) AND (SELECT private.is_org_member(organisation_id)));
CREATE POLICY "Users delete own email secrets"
  ON public.email_account_secrets FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()) AND (SELECT private.is_org_member(organisation_id)));

ALTER TABLE public.campaigns ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org members view accessible campaigns"
  ON public.campaigns FOR SELECT TO authenticated
  USING (
    (SELECT private.is_org_member(organisation_id))
    AND (project_id IS NULL OR (SELECT private.can_access_project(organisation_id, project_id)))
  );
CREATE POLICY "Campaign managers insert campaigns"
  ON public.campaigns FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT private.has_org_permission(organisation_id, 'campaigns.manage'))
    AND (project_id IS NULL OR (SELECT private.can_access_project(organisation_id, project_id)))
  );
CREATE POLICY "Campaign managers update campaigns"
  ON public.campaigns FOR UPDATE TO authenticated
  USING (
    (SELECT private.has_org_permission(organisation_id, 'campaigns.manage'))
    AND (project_id IS NULL OR (SELECT private.can_access_project(organisation_id, project_id)))
  )
  WITH CHECK (
    (SELECT private.has_org_permission(organisation_id, 'campaigns.manage'))
    AND (project_id IS NULL OR (SELECT private.can_access_project(organisation_id, project_id)))
  );
CREATE POLICY "Campaign managers delete campaigns"
  ON public.campaigns FOR DELETE TO authenticated
  USING ((SELECT private.has_org_permission(organisation_id, 'campaigns.manage')));

ALTER TABLE public.outreach_stages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org members view outreach stages"
  ON public.outreach_stages FOR SELECT TO authenticated
  USING ((SELECT private.is_org_member(organisation_id)));
CREATE POLICY "Campaign managers insert outreach stages"
  ON public.outreach_stages FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.has_org_permission(organisation_id, 'campaigns.manage')));
CREATE POLICY "Campaign managers update outreach stages"
  ON public.outreach_stages FOR UPDATE TO authenticated
  USING ((SELECT private.has_org_permission(organisation_id, 'campaigns.manage')))
  WITH CHECK ((SELECT private.has_org_permission(organisation_id, 'campaigns.manage')));
CREATE POLICY "Campaign managers delete outreach stages"
  ON public.outreach_stages FOR DELETE TO authenticated
  USING ((SELECT private.has_org_permission(organisation_id, 'campaigns.manage')));

ALTER TABLE public.campaign_leads ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org members view campaign leads"
  ON public.campaign_leads FOR SELECT TO authenticated
  USING ((SELECT private.is_org_member(organisation_id)));
CREATE POLICY "Campaign managers insert campaign leads"
  ON public.campaign_leads FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.has_org_permission(organisation_id, 'campaigns.manage')));
CREATE POLICY "Campaign managers update campaign leads"
  ON public.campaign_leads FOR UPDATE TO authenticated
  USING ((SELECT private.has_org_permission(organisation_id, 'campaigns.manage')))
  WITH CHECK ((SELECT private.has_org_permission(organisation_id, 'campaigns.manage')));
CREATE POLICY "Campaign managers delete campaign leads"
  ON public.campaign_leads FOR DELETE TO authenticated
  USING ((SELECT private.has_org_permission(organisation_id, 'campaigns.manage')));

ALTER TABLE public.outreach_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org members view outreach messages"
  ON public.outreach_messages FOR SELECT TO authenticated
  USING (
    (SELECT private.is_org_member(organisation_id))
    AND (project_id IS NULL OR (SELECT private.can_access_project(organisation_id, project_id)))
  );
CREATE POLICY "Campaign operators insert outreach messages"
  ON public.outreach_messages FOR INSERT TO authenticated
  WITH CHECK (
    (
      (SELECT private.has_org_permission(organisation_id, 'campaigns.manage'))
      OR (SELECT private.has_org_permission(organisation_id, 'campaigns.send'))
    )
    AND (project_id IS NULL OR (SELECT private.can_access_project(organisation_id, project_id)))
  );
CREATE POLICY "Campaign operators and approvers update outreach messages"
  ON public.outreach_messages FOR UPDATE TO authenticated
  USING (
    (SELECT private.has_org_permission(organisation_id, 'campaigns.manage'))
    OR (SELECT private.has_org_permission(organisation_id, 'campaigns.send'))
  )
  WITH CHECK (
    (SELECT private.has_org_permission(organisation_id, 'campaigns.manage'))
    OR (SELECT private.has_org_permission(organisation_id, 'campaigns.send'))
  );

ALTER TABLE public.email_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org members view email events"
  ON public.email_events FOR SELECT TO authenticated
  USING ((SELECT private.is_org_member(organisation_id)));
CREATE POLICY "Authorized members insert email events"
  ON public.email_events FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT private.has_org_permission(organisation_id, 'campaigns.manage'))
    OR (SELECT private.has_org_permission(organisation_id, 'campaigns.send'))
  );

ALTER TABLE public.follow_up_tasks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org members view follow up tasks"
  ON public.follow_up_tasks FOR SELECT TO authenticated
  USING ((SELECT private.is_org_member(organisation_id)));
CREATE POLICY "Org members insert follow up tasks"
  ON public.follow_up_tasks FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.is_org_member(organisation_id)));
CREATE POLICY "Org members update follow up tasks"
  ON public.follow_up_tasks FOR UPDATE TO authenticated
  USING ((SELECT private.is_org_member(organisation_id)))
  WITH CHECK ((SELECT private.is_org_member(organisation_id)));
CREATE POLICY "Org members delete follow up tasks"
  ON public.follow_up_tasks FOR DELETE TO authenticated
  USING ((SELECT private.is_org_member(organisation_id)));
