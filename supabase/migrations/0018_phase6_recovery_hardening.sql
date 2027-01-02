-- Phase 6: Persistent Memory and Execution Recovery Hardening
-- Adds recovery attempt counters, error timestamps, and fast recovery indexes

ALTER TABLE public.autonomous_assignments
  ADD COLUMN IF NOT EXISTS recovery_attempts int NOT NULL DEFAULT 0 CHECK (recovery_attempts >= 0),
  ADD COLUMN IF NOT EXISTS last_recovery_at timestamptz;

ALTER TABLE public.autonomous_tasks
  ADD COLUMN IF NOT EXISTS recovery_count int NOT NULL DEFAULT 0 CHECK (recovery_count >= 0),
  ADD COLUMN IF NOT EXISTS last_error_at timestamptz;

CREATE INDEX IF NOT EXISTS autonomous_tasks_running_lease_idx
  ON public.autonomous_tasks (status, lease_expires_at)
  WHERE status = 'running';

CREATE INDEX IF NOT EXISTS autonomous_task_checkpoints_assign_created_idx
  ON public.autonomous_task_checkpoints (assignment_id, created_at DESC);

CREATE INDEX IF NOT EXISTS outreach_messages_org_status_updated_idx
  ON public.outreach_messages (organisation_id, status, updated_at)
  WHERE direction = 'outbound';
