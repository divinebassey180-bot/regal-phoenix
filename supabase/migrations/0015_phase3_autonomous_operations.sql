-- Phase 3: Native Autonomous Operations Engine
-- Durable assignments, task DAG, checkpoints, autonomy policies, and approval queue

-- 1. Autonomy Policies (organisation-wide and optional project-level guardrails)
CREATE TABLE IF NOT EXISTS public.autonomy_policies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  project_id uuid REFERENCES public.projects(id) ON DELETE CASCADE,
  mode text NOT NULL DEFAULT 'supervised' CHECK (
    mode IN ('manual_only', 'supervised', 'policy_autonomous')
  ),
  allow_autonomous_research boolean NOT NULL DEFAULT true,
  allow_autonomous_drafting boolean NOT NULL DEFAULT true,
  allow_autonomous_outreach_send boolean NOT NULL DEFAULT false,
  allow_autonomous_routine_reply boolean NOT NULL DEFAULT false,
  allow_autonomous_followup boolean NOT NULL DEFAULT false,
  max_emails_per_assignment int NOT NULL DEFAULT 15 CHECK (
    max_emails_per_assignment >= 0 AND max_emails_per_assignment <= 200
  ),
  min_compatibility_score numeric(5, 2) NOT NULL DEFAULT 65.00 CHECK (
    min_compatibility_score >= 0 AND min_compatibility_score <= 100
  ),
  min_email_confidence numeric(4, 3) NOT NULL DEFAULT 0.600 CHECK (
    min_email_confidence >= 0 AND min_email_confidence <= 1
  ),
  require_verified_email_source boolean NOT NULL DEFAULT true,
  require_human_approval_for jsonb NOT NULL DEFAULT '[
    "financial_commitment",
    "contract",
    "legal_obligation",
    "partnership_confirmation",
    "sensitive_disclosure",
    "unusual_request",
    "external_outreach_send"
  ]'::jsonb,
  blocked_domains jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS autonomy_policies_org_default_uidx
  ON public.autonomy_policies (organisation_id)
  WHERE project_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS autonomy_policies_org_project_uidx
  ON public.autonomy_policies (organisation_id, project_id)
  WHERE project_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS autonomy_policies_org_idx
  ON public.autonomy_policies (organisation_id);

DROP TRIGGER IF EXISTS trg_autonomy_policies_updated_at ON public.autonomy_policies;
CREATE TRIGGER trg_autonomy_policies_updated_at
  BEFORE UPDATE ON public.autonomy_policies
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 2. Autonomous Assignments (durable top-level instructions & memory)
CREATE TABLE IF NOT EXISTS public.autonomous_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  objective text NOT NULL,
  constraints jsonb NOT NULL DEFAULT '{}'::jsonb,
  autonomy_mode text NOT NULL DEFAULT 'supervised' CHECK (
    autonomy_mode IN ('supervised', 'policy_autonomous')
  ),
  allow_auto_send boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'planning' CHECK (
    status IN ('planning', 'queued', 'running', 'awaiting_approval', 'completed', 'failed', 'cancelled')
  ),
  campaign_id uuid REFERENCES public.campaigns(id) ON DELETE SET NULL,
  playbook_id uuid REFERENCES public.playbooks(id) ON DELETE SET NULL,
  email_account_id uuid REFERENCES public.email_accounts(id) ON DELETE SET NULL,
  execution_plan jsonb NOT NULL DEFAULT '{}'::jsonb,
  memory jsonb NOT NULL DEFAULT '{}'::jsonb,
  final_report text,
  error_message text,
  replan_count int NOT NULL DEFAULT 0 CHECK (replan_count >= 0),
  progress_pct int NOT NULL DEFAULT 0 CHECK (progress_pct >= 0 AND progress_pct <= 100),
  started_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  last_heartbeat_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS autonomous_assignments_org_status_idx
  ON public.autonomous_assignments (organisation_id, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS autonomous_assignments_status_hb_idx
  ON public.autonomous_assignments (status, last_heartbeat_at)
  WHERE status IN ('queued', 'running');
CREATE INDEX IF NOT EXISTS autonomous_assignments_project_idx
  ON public.autonomous_assignments (project_id)
  WHERE project_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS autonomous_assignments_campaign_idx
  ON public.autonomous_assignments (campaign_id)
  WHERE campaign_id IS NOT NULL;

DROP TRIGGER IF EXISTS trg_autonomous_assignments_updated_at ON public.autonomous_assignments;
CREATE TRIGGER trg_autonomous_assignments_updated_at
  BEFORE UPDATE ON public.autonomous_assignments
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 3. Autonomous Tasks (dependency-aware subtasks with leases, retries & idempotency)
CREATE TABLE IF NOT EXISTS public.autonomous_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  assignment_id uuid NOT NULL REFERENCES public.autonomous_assignments(id) ON DELETE CASCADE,
  task_key text NOT NULL,
  parent_task_id uuid REFERENCES public.autonomous_tasks(id) ON DELETE SET NULL,
  sequence_order int NOT NULL CHECK (sequence_order >= 1),
  task_type text NOT NULL CHECK (
    task_type IN (
      'plan_objective',
      'discover_leads',
      'verify_and_score_leads',
      'prepare_campaign',
      'draft_outreach',
      'execute_outreach',
      'sync_inbox',
      'evaluate_followups',
      'reassess_plan',
      'compile_report'
    )
  ),
  title text NOT NULL,
  instructions text NOT NULL DEFAULT '',
  depends_on_keys jsonb NOT NULL DEFAULT '[]'::jsonb,
  required_tools jsonb NOT NULL DEFAULT '[]'::jsonb,
  input_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  output_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'pending' CHECK (
    status IN (
      'pending',
      'ready',
      'running',
      'awaiting_approval',
      'completed',
      'failed',
      'cancelled',
      'skipped'
    )
  ),
  attempt_count int NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  max_attempts int NOT NULL DEFAULT 3 CHECK (max_attempts >= 1 AND max_attempts <= 10),
  scheduled_for timestamptz NOT NULL DEFAULT now(),
  next_retry_at timestamptz,
  worker_id text,
  lease_expires_at timestamptz,
  idempotency_key text UNIQUE,
  last_error text,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (assignment_id, task_key)
);

CREATE INDEX IF NOT EXISTS autonomous_tasks_assignment_seq_idx
  ON public.autonomous_tasks (assignment_id, sequence_order ASC);
CREATE INDEX IF NOT EXISTS autonomous_tasks_worker_queue_idx
  ON public.autonomous_tasks (status, scheduled_for, next_retry_at)
  WHERE status IN ('pending', 'ready', 'running');
CREATE INDEX IF NOT EXISTS autonomous_tasks_org_idx
  ON public.autonomous_tasks (organisation_id);

DROP TRIGGER IF EXISTS trg_autonomous_tasks_updated_at ON public.autonomous_tasks;
CREATE TRIGGER trg_autonomous_tasks_updated_at
  BEFORE UPDATE ON public.autonomous_tasks
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 4. Autonomous Task Checkpoints (persistent execution & decision memory)
CREATE TABLE IF NOT EXISTS public.autonomous_task_checkpoints (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  assignment_id uuid NOT NULL REFERENCES public.autonomous_assignments(id) ON DELETE CASCADE,
  task_id uuid REFERENCES public.autonomous_tasks(id) ON DELETE CASCADE,
  checkpoint_key text NOT NULL,
  phase text NOT NULL,
  decision_type text NOT NULL,
  state_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  evidence_refs jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (assignment_id, checkpoint_key)
);

CREATE INDEX IF NOT EXISTS autonomous_checkpoints_assignment_idx
  ON public.autonomous_task_checkpoints (assignment_id, created_at DESC);
CREATE INDEX IF NOT EXISTS autonomous_checkpoints_org_idx
  ON public.autonomous_task_checkpoints (organisation_id);

-- 5. Autonomous Approval Queue (consequential action oversight)
CREATE TABLE IF NOT EXISTS public.autonomous_approval_queue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  assignment_id uuid REFERENCES public.autonomous_assignments(id) ON DELETE CASCADE,
  task_id uuid REFERENCES public.autonomous_tasks(id) ON DELETE SET NULL,
  action_type text NOT NULL CHECK (
    action_type IN (
      'send_outreach_email',
      'send_routine_reply',
      'send_followup_email',
      'escalation_decision',
      'replan_scope',
      'partnership_confirmation'
    )
  ),
  risk_category text NOT NULL DEFAULT 'external_communication',
  title text NOT NULL,
  summary text NOT NULL DEFAULT '',
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'approved', 'rejected', 'executed', 'cancelled')
  ),
  requested_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  decided_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  decided_at timestamptz,
  decision_note text,
  idempotency_key text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS autonomous_approval_org_status_idx
  ON public.autonomous_approval_queue (organisation_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS autonomous_approval_assignment_idx
  ON public.autonomous_approval_queue (assignment_id)
  WHERE assignment_id IS NOT NULL;

DROP TRIGGER IF EXISTS trg_autonomous_approval_queue_updated_at ON public.autonomous_approval_queue;
CREATE TRIGGER trg_autonomous_approval_queue_updated_at
  BEFORE UPDATE ON public.autonomous_approval_queue
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 6. Seed default autonomy policies for existing organisations idempotently
INSERT INTO public.autonomy_policies (organisation_id, mode)
SELECT id, 'supervised'
FROM public.organisations
ON CONFLICT DO NOTHING;

-- 7. Row-Level Security Policies
ALTER TABLE public.autonomy_policies ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Org members can view autonomy policies" ON public.autonomy_policies;
CREATE POLICY "Org members can view autonomy policies"
  ON public.autonomy_policies FOR SELECT TO authenticated
  USING (
    (SELECT private.is_org_member(organisation_id))
    AND (project_id IS NULL OR (SELECT private.can_access_project(organisation_id, project_id)))
  );

DROP POLICY IF EXISTS "Org managers can insert autonomy policies" ON public.autonomy_policies;
CREATE POLICY "Org managers can insert autonomy policies"
  ON public.autonomy_policies FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT private.has_org_permission(organisation_id, 'org.manage'))
    OR (SELECT private.has_org_permission(organisation_id, 'campaigns.manage'))
  );

DROP POLICY IF EXISTS "Org managers can update autonomy policies" ON public.autonomy_policies;
CREATE POLICY "Org managers can update autonomy policies"
  ON public.autonomy_policies FOR UPDATE TO authenticated
  USING (
    (SELECT private.has_org_permission(organisation_id, 'org.manage'))
    OR (SELECT private.has_org_permission(organisation_id, 'campaigns.manage'))
  )
  WITH CHECK (
    (SELECT private.has_org_permission(organisation_id, 'org.manage'))
    OR (SELECT private.has_org_permission(organisation_id, 'campaigns.manage'))
  );

ALTER TABLE public.autonomous_assignments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Org members view accessible assignments" ON public.autonomous_assignments;
CREATE POLICY "Org members view accessible assignments"
  ON public.autonomous_assignments FOR SELECT TO authenticated
  USING (
    (SELECT private.is_org_member(organisation_id))
    AND (project_id IS NULL OR (SELECT private.can_access_project(organisation_id, project_id)))
  );

DROP POLICY IF EXISTS "Authorized members create assignments" ON public.autonomous_assignments;
CREATE POLICY "Authorized members create assignments"
  ON public.autonomous_assignments FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT private.is_org_member(organisation_id))
    AND created_by = (SELECT auth.uid())
    AND (project_id IS NULL OR (SELECT private.can_access_project(organisation_id, project_id)))
    AND (
      (SELECT private.has_org_permission(organisation_id, 'leads.manage'))
      OR (SELECT private.has_org_permission(organisation_id, 'campaigns.manage'))
    )
  );

DROP POLICY IF EXISTS "Authorized members update assignments" ON public.autonomous_assignments;
CREATE POLICY "Authorized members update assignments"
  ON public.autonomous_assignments FOR UPDATE TO authenticated
  USING (
    (SELECT private.is_org_member(organisation_id))
    AND (project_id IS NULL OR (SELECT private.can_access_project(organisation_id, project_id)))
    AND (
      (SELECT private.has_org_permission(organisation_id, 'leads.manage'))
      OR (SELECT private.has_org_permission(organisation_id, 'campaigns.manage'))
    )
  )
  WITH CHECK (
    (SELECT private.is_org_member(organisation_id))
    AND (project_id IS NULL OR (SELECT private.can_access_project(organisation_id, project_id)))
  );

ALTER TABLE public.autonomous_tasks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Org members view autonomous tasks" ON public.autonomous_tasks;
CREATE POLICY "Org members view autonomous tasks"
  ON public.autonomous_tasks FOR SELECT TO authenticated
  USING ((SELECT private.is_org_member(organisation_id)));

DROP POLICY IF EXISTS "Authorized members manage autonomous tasks" ON public.autonomous_tasks;
CREATE POLICY "Authorized members manage autonomous tasks"
  ON public.autonomous_tasks FOR ALL TO authenticated
  USING (
    (SELECT private.has_org_permission(organisation_id, 'leads.manage'))
    OR (SELECT private.has_org_permission(organisation_id, 'campaigns.manage'))
  )
  WITH CHECK (
    (SELECT private.has_org_permission(organisation_id, 'leads.manage'))
    OR (SELECT private.has_org_permission(organisation_id, 'campaigns.manage'))
  );

ALTER TABLE public.autonomous_task_checkpoints ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Org members view checkpoints" ON public.autonomous_task_checkpoints;
CREATE POLICY "Org members view checkpoints"
  ON public.autonomous_task_checkpoints FOR SELECT TO authenticated
  USING ((SELECT private.is_org_member(organisation_id)));

DROP POLICY IF EXISTS "Authorized members insert checkpoints" ON public.autonomous_task_checkpoints;
CREATE POLICY "Authorized members insert checkpoints"
  ON public.autonomous_task_checkpoints FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT private.has_org_permission(organisation_id, 'leads.manage'))
    OR (SELECT private.has_org_permission(organisation_id, 'campaigns.manage'))
  );

DROP POLICY IF EXISTS "Authorized members update checkpoints" ON public.autonomous_task_checkpoints;
CREATE POLICY "Authorized members update checkpoints"
  ON public.autonomous_task_checkpoints FOR UPDATE TO authenticated
  USING (
    (SELECT private.has_org_permission(organisation_id, 'leads.manage'))
    OR (SELECT private.has_org_permission(organisation_id, 'campaigns.manage'))
  )
  WITH CHECK (
    (SELECT private.has_org_permission(organisation_id, 'leads.manage'))
    OR (SELECT private.has_org_permission(organisation_id, 'campaigns.manage'))
  );

ALTER TABLE public.autonomous_approval_queue ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Org members view approval queue" ON public.autonomous_approval_queue;
CREATE POLICY "Org members view approval queue"
  ON public.autonomous_approval_queue FOR SELECT TO authenticated
  USING (
    (SELECT private.is_org_member(organisation_id))
    AND (project_id IS NULL OR (SELECT private.can_access_project(organisation_id, project_id)))
  );

DROP POLICY IF EXISTS "Authorized members insert approvals" ON public.autonomous_approval_queue;
CREATE POLICY "Authorized members insert approvals"
  ON public.autonomous_approval_queue FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT private.has_org_permission(organisation_id, 'leads.manage'))
    OR (SELECT private.has_org_permission(organisation_id, 'campaigns.manage'))
  );

DROP POLICY IF EXISTS "Approvers decide approval queue items" ON public.autonomous_approval_queue;
CREATE POLICY "Approvers decide approval queue items"
  ON public.autonomous_approval_queue FOR UPDATE TO authenticated
  USING (
    (SELECT private.has_org_permission(organisation_id, 'campaigns.send'))
    OR (SELECT private.has_org_permission(organisation_id, 'org.manage'))
  )
  WITH CHECK (
    (SELECT private.has_org_permission(organisation_id, 'campaigns.send'))
    OR (SELECT private.has_org_permission(organisation_id, 'org.manage'))
  );
