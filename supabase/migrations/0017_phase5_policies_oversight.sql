-- Phase 5: Autonomy Policies, Org-Wide Rate Limits & Human Oversight Controls

-- 1. Extend autonomy_policies with daily org-wide send caps, follow-up caps & domain allowlist
ALTER TABLE public.autonomy_policies
  ADD COLUMN IF NOT EXISTS max_emails_per_day int NOT NULL DEFAULT 50 CHECK (
    max_emails_per_day >= 0 AND max_emails_per_day <= 1000
  ),
  ADD COLUMN IF NOT EXISTS max_followups_per_lead int NOT NULL DEFAULT 2 CHECK (
    max_followups_per_lead >= 0 AND max_followups_per_lead <= 10
  ),
  ADD COLUMN IF NOT EXISTS allowed_recipient_domains jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.autonomy_policies
  ALTER COLUMN require_human_approval_for SET DEFAULT '[
    "financial_commitment",
    "contract",
    "legal_obligation",
    "significant_negotiation",
    "sensitive_disclosure",
    "unusual_request",
    "high_impact_decision",
    "uncertain_communication",
    "partnership_confirmation",
    "external_outreach_send"
  ]'::jsonb;

-- 2. Add fast sliding-window index for org-wide daily send cap checks (avoids full-table scans)
CREATE INDEX IF NOT EXISTS outreach_messages_org_sent_day_idx
  ON public.outreach_messages (organisation_id, sent_at DESC)
  WHERE direction = 'outbound' AND status = 'sent' AND sent_at IS NOT NULL;

-- 3. Add optional review metadata on approval queue items
ALTER TABLE public.autonomous_approval_queue
  ADD COLUMN IF NOT EXISTS expires_at timestamptz;

CREATE INDEX IF NOT EXISTS autonomous_approval_org_risk_idx
  ON public.autonomous_approval_queue (organisation_id, risk_category, status);
