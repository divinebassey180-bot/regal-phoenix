-- Phase 4: Persistent Gmail Inbox Monitoring (Pub/Sub Push, Watch Renewal & Resilient Polling)

-- 1. Gmail Watch Subscriptions & Polling Cursors
CREATE TABLE IF NOT EXISTS public.gmail_watch_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  email_account_id uuid NOT NULL UNIQUE REFERENCES public.email_accounts(id) ON DELETE CASCADE,
  pubsub_topic text,
  watch_mode text NOT NULL DEFAULT 'polling' CHECK (watch_mode IN ('pubsub_push', 'polling')),
  status text NOT NULL DEFAULT 'inactive' CHECK (
    status IN ('inactive', 'active', 'expiring_soon', 'expired', 'error')
  ),
  last_history_id text,
  watch_expires_at timestamptz,
  last_notification_at timestamptz,
  last_polled_at timestamptz,
  last_renewed_at timestamptz,
  consecutive_failures int NOT NULL DEFAULT 0 CHECK (consecutive_failures >= 0),
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS gmail_watch_subs_org_idx
  ON public.gmail_watch_subscriptions (organisation_id, status);
CREATE INDEX IF NOT EXISTS gmail_watch_subs_expiry_idx
  ON public.gmail_watch_subscriptions (watch_expires_at)
  WHERE watch_mode = 'pubsub_push';

DROP TRIGGER IF EXISTS trg_gmail_watch_subscriptions_updated_at ON public.gmail_watch_subscriptions;
CREATE TRIGGER trg_gmail_watch_subscriptions_updated_at
  BEFORE UPDATE ON public.gmail_watch_subscriptions
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 2. Idempotent Gmail Pub/Sub Push Delivery Ledger
CREATE TABLE IF NOT EXISTS public.gmail_push_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid REFERENCES public.organisations(id) ON DELETE CASCADE,
  email_account_id uuid REFERENCES public.email_accounts(id) ON DELETE CASCADE,
  pubsub_message_id text NOT NULL UNIQUE,
  email_address text NOT NULL,
  history_id text,
  status text NOT NULL DEFAULT 'received' CHECK (
    status IN ('received', 'processing', 'processed', 'failed', 'ignored')
  ),
  messages_processed int NOT NULL DEFAULT 0 CHECK (messages_processed >= 0),
  error_message text,
  received_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz
);

CREATE INDEX IF NOT EXISTS gmail_push_events_org_idx
  ON public.gmail_push_events (organisation_id, received_at DESC)
  WHERE organisation_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS gmail_push_events_acct_idx
  ON public.gmail_push_events (email_account_id, received_at DESC)
  WHERE email_account_id IS NOT NULL;

-- 3. Associate email_events cleanly with autonomous_assignments & prevent duplicate inbound/outbound gmail_message_id
ALTER TABLE public.email_events
  ADD COLUMN IF NOT EXISTS assignment_id uuid REFERENCES public.autonomous_assignments(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS email_events_assignment_idx
  ON public.email_events (assignment_id)
  WHERE assignment_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS outreach_messages_org_dir_gmail_msg_uidx
  ON public.outreach_messages (organisation_id, direction, gmail_message_id)
  WHERE gmail_message_id IS NOT NULL;

-- 4. Expand email_events event_type check cleanly to record auto_reply_sent and follow_up_cancelled
DO $$
DECLARE
  constraint_name text;
BEGIN
  SELECT c.conname INTO constraint_name
  FROM pg_constraint c
  WHERE c.conrelid = 'public.email_events'::regclass
    AND c.contype = 'c'
    AND pg_get_constraintdef(c.oid) LIKE '%event_type%';
  IF constraint_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.email_events DROP CONSTRAINT %I', constraint_name);
  END IF;
END $$;

ALTER TABLE public.email_events
  ADD CONSTRAINT email_events_event_type_check CHECK (
    event_type IN (
      'draft_created',
      'approved',
      'sent',
      'send_failed',
      'inbound_reply',
      'classified',
      'auto_reply_sent',
      'escalated',
      'follow_up_cancelled'
    )
  );

-- 5. Backfill watch rows for existing connected accounts
INSERT INTO public.gmail_watch_subscriptions (organisation_id, email_account_id, watch_mode, status)
SELECT organisation_id, id, 'polling', CASE WHEN status = 'connected' THEN 'active' ELSE 'inactive' END
FROM public.email_accounts
ON CONFLICT (email_account_id) DO NOTHING;

-- 6. Row-Level Security
ALTER TABLE public.gmail_watch_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Org members view gmail watch subscriptions" ON public.gmail_watch_subscriptions;
CREATE POLICY "Org members view gmail watch subscriptions"
  ON public.gmail_watch_subscriptions FOR SELECT TO authenticated
  USING ((SELECT private.is_org_member(organisation_id)));

DROP POLICY IF EXISTS "Managers manage gmail watch subscriptions" ON public.gmail_watch_subscriptions;
CREATE POLICY "Managers manage gmail watch subscriptions"
  ON public.gmail_watch_subscriptions FOR ALL TO authenticated
  USING (
    (SELECT private.has_org_permission(organisation_id, 'campaigns.manage'))
    OR (SELECT private.has_org_permission(organisation_id, 'org.manage'))
  )
  WITH CHECK (
    (SELECT private.has_org_permission(organisation_id, 'campaigns.manage'))
    OR (SELECT private.has_org_permission(organisation_id, 'org.manage'))
  );

ALTER TABLE public.gmail_push_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Org members view gmail push events" ON public.gmail_push_events;
CREATE POLICY "Org members view gmail push events"
  ON public.gmail_push_events FOR SELECT TO authenticated
  USING (
    organisation_id IS NOT NULL
    AND (SELECT private.is_org_member(organisation_id))
  );
