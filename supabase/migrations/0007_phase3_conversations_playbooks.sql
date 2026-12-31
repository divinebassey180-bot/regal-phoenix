-- Phase 3: Persistent Conversations, Versioned Playbooks, Stages & Execution Runs

-- 1. Conversations
CREATE TABLE IF NOT EXISTS public.conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  project_id uuid REFERENCES public.projects(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL DEFAULT 'New Conversation',
  model_tier text NOT NULL DEFAULT 'routine' CHECK (model_tier IN ('routine', 'reasoning', 'frontier')),
  last_interaction_id text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS conversations_org_user_idx
  ON public.conversations (organisation_id, user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS conversations_project_idx
  ON public.conversations (project_id) WHERE project_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS conversations_user_idx
  ON public.conversations (user_id);

DROP TRIGGER IF EXISTS trg_conversations_updated_at ON public.conversations;
CREATE TRIGGER trg_conversations_updated_at
  BEFORE UPDATE ON public.conversations
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 2. Conversation Messages
CREATE TABLE IF NOT EXISTS public.conversation_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  project_id uuid REFERENCES public.projects(id) ON DELETE CASCADE,
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
  content text NOT NULL,
  model text,
  interaction_id text,
  citations jsonb NOT NULL DEFAULT '[]'::jsonb,
  input_tokens int NOT NULL DEFAULT 0 CHECK (input_tokens >= 0),
  output_tokens int NOT NULL DEFAULT 0 CHECK (output_tokens >= 0),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS conv_messages_conv_created_idx
  ON public.conversation_messages (conversation_id, created_at ASC);
CREATE INDEX IF NOT EXISTS conv_messages_org_idx
  ON public.conversation_messages (organisation_id);
CREATE INDEX IF NOT EXISTS conv_messages_project_idx
  ON public.conversation_messages (project_id) WHERE project_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS conv_messages_created_by_idx
  ON public.conversation_messages (created_by);

-- 3. Playbooks
CREATE TABLE IF NOT EXISTS public.playbooks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  name text NOT NULL,
  slug text NOT NULL,
  description text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'operations' CHECK (
    category IN ('outreach', 'partnership', 'grant', 'research', 'operations')
  ),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('draft', 'active', 'archived')),
  current_version_id uuid,
  version_count int NOT NULL DEFAULT 1 CHECK (version_count >= 1),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organisation_id, slug)
);

CREATE INDEX IF NOT EXISTS playbooks_org_status_idx
  ON public.playbooks (organisation_id, status);
CREATE INDEX IF NOT EXISTS playbooks_project_idx
  ON public.playbooks (project_id) WHERE project_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS playbooks_created_by_idx
  ON public.playbooks (created_by);

DROP TRIGGER IF EXISTS trg_playbooks_updated_at ON public.playbooks;
CREATE TRIGGER trg_playbooks_updated_at
  BEFORE UPDATE ON public.playbooks
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 4. Playbook Versions
CREATE TABLE IF NOT EXISTS public.playbook_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  playbook_id uuid NOT NULL REFERENCES public.playbooks(id) ON DELETE CASCADE,
  version_number int NOT NULL CHECK (version_number >= 1),
  summary text NOT NULL DEFAULT '',
  is_published boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (playbook_id, version_number)
);

CREATE INDEX IF NOT EXISTS playbook_versions_org_idx
  ON public.playbook_versions (organisation_id);
CREATE INDEX IF NOT EXISTS playbook_versions_playbook_idx
  ON public.playbook_versions (playbook_id, version_number DESC);
CREATE INDEX IF NOT EXISTS playbook_versions_created_by_idx
  ON public.playbook_versions (created_by);

ALTER TABLE public.playbooks
  DROP CONSTRAINT IF EXISTS playbooks_current_version_id_fkey;
ALTER TABLE public.playbooks
  ADD CONSTRAINT playbooks_current_version_id_fkey
  FOREIGN KEY (current_version_id)
  REFERENCES public.playbook_versions(id)
  ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS playbooks_current_version_idx
  ON public.playbooks (current_version_id);

-- 5. Playbook Stages
CREATE TABLE IF NOT EXISTS public.playbook_stages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  playbook_version_id uuid NOT NULL REFERENCES public.playbook_versions(id) ON DELETE CASCADE,
  stage_order int NOT NULL CHECK (stage_order >= 1),
  stage_key text NOT NULL,
  name text NOT NULL,
  instructions text NOT NULL DEFAULT '',
  required_inputs jsonb NOT NULL DEFAULT '[]'::jsonb,
  allowed_actions jsonb NOT NULL DEFAULT '[]'::jsonb,
  prohibited_actions jsonb NOT NULL DEFAULT '[]'::jsonb,
  requires_approval boolean NOT NULL DEFAULT false,
  completion_conditions jsonb NOT NULL DEFAULT '[]'::jsonb,
  branch_rules jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (playbook_version_id, stage_order),
  UNIQUE (playbook_version_id, stage_key)
);

CREATE INDEX IF NOT EXISTS playbook_stages_org_idx
  ON public.playbook_stages (organisation_id);
CREATE INDEX IF NOT EXISTS playbook_stages_version_order_idx
  ON public.playbook_stages (playbook_version_id, stage_order ASC);

DROP TRIGGER IF EXISTS trg_playbook_stages_updated_at ON public.playbook_stages;
CREATE TRIGGER trg_playbook_stages_updated_at
  BEFORE UPDATE ON public.playbook_stages
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 6. Playbook Execution Runs (tracks stage progression & human approvals server-side)
CREATE TABLE IF NOT EXISTS public.playbook_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  playbook_id uuid NOT NULL REFERENCES public.playbooks(id) ON DELETE CASCADE,
  playbook_version_id uuid NOT NULL REFERENCES public.playbook_versions(id) ON DELETE RESTRICT,
  current_stage_id uuid REFERENCES public.playbook_stages(id) ON DELETE SET NULL,
  target_label text NOT NULL,
  status text NOT NULL DEFAULT 'in_progress' CHECK (
    status IN ('in_progress', 'awaiting_approval', 'completed', 'halted')
  ),
  stage_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  history jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS playbook_runs_org_idx
  ON public.playbook_runs (organisation_id, created_at DESC);
CREATE INDEX IF NOT EXISTS playbook_runs_project_idx
  ON public.playbook_runs (project_id) WHERE project_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS playbook_runs_playbook_idx
  ON public.playbook_runs (playbook_id);
CREATE INDEX IF NOT EXISTS playbook_runs_version_idx
  ON public.playbook_runs (playbook_version_id);
CREATE INDEX IF NOT EXISTS playbook_runs_stage_idx
  ON public.playbook_runs (current_stage_id);
CREATE INDEX IF NOT EXISTS playbook_runs_created_by_idx
  ON public.playbook_runs (created_by);

DROP TRIGGER IF EXISTS trg_playbook_runs_updated_at ON public.playbook_runs;
CREATE TRIGGER trg_playbook_runs_updated_at
  BEFORE UPDATE ON public.playbook_runs
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 7. RLS Policies

-- conversations
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own conversations in accessible org/project"
  ON public.conversations FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    AND (SELECT private.is_org_member(organisation_id))
    AND (project_id IS NULL OR (SELECT private.can_access_project(organisation_id, project_id)))
  );

CREATE POLICY "Users create own conversations in accessible org/project"
  ON public.conversations FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND (SELECT private.is_org_member(organisation_id))
    AND (project_id IS NULL OR (SELECT private.can_access_project(organisation_id, project_id)))
  );

CREATE POLICY "Users update own conversations"
  ON public.conversations FOR UPDATE TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    AND (SELECT private.is_org_member(organisation_id))
  )
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND (SELECT private.is_org_member(organisation_id))
  );

CREATE POLICY "Users delete own conversations"
  ON public.conversations FOR DELETE TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    AND (SELECT private.is_org_member(organisation_id))
  );

-- conversation_messages
ALTER TABLE public.conversation_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view messages of own conversations"
  ON public.conversation_messages FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_id
        AND c.user_id = (SELECT auth.uid())
        AND (SELECT private.is_org_member(c.organisation_id))
    )
  );

CREATE POLICY "Users insert messages into own conversations"
  ON public.conversation_messages FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_id
        AND c.user_id = (SELECT auth.uid())
        AND c.organisation_id = organisation_id
        AND (SELECT private.is_org_member(c.organisation_id))
    )
  );

-- playbooks
ALTER TABLE public.playbooks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members view accessible playbooks"
  ON public.playbooks FOR SELECT TO authenticated
  USING (
    (SELECT private.is_org_member(organisation_id))
    AND (project_id IS NULL OR (SELECT private.can_access_project(organisation_id, project_id)))
  );

CREATE POLICY "Authorized members insert playbooks"
  ON public.playbooks FOR INSERT TO authenticated
  WITH CHECK (
    (
      (SELECT private.has_org_permission(organisation_id, 'campaigns.manage'))
      OR (SELECT private.has_org_permission(organisation_id, 'org.manage'))
    )
    AND (project_id IS NULL OR (SELECT private.can_access_project(organisation_id, project_id)))
  );

CREATE POLICY "Authorized members update playbooks"
  ON public.playbooks FOR UPDATE TO authenticated
  USING (
    (SELECT private.has_org_permission(organisation_id, 'campaigns.manage'))
    OR (SELECT private.has_org_permission(organisation_id, 'org.manage'))
  )
  WITH CHECK (
    (SELECT private.has_org_permission(organisation_id, 'campaigns.manage'))
    OR (SELECT private.has_org_permission(organisation_id, 'org.manage'))
  );

CREATE POLICY "Authorized members delete playbooks"
  ON public.playbooks FOR DELETE TO authenticated
  USING (
    (SELECT private.has_org_permission(organisation_id, 'campaigns.manage'))
    OR (SELECT private.has_org_permission(organisation_id, 'org.manage'))
  );

-- playbook_versions
ALTER TABLE public.playbook_versions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members view playbook versions"
  ON public.playbook_versions FOR SELECT TO authenticated
  USING ((SELECT private.is_org_member(organisation_id)));

CREATE POLICY "Authorized members insert playbook versions"
  ON public.playbook_versions FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT private.has_org_permission(organisation_id, 'campaigns.manage'))
    OR (SELECT private.has_org_permission(organisation_id, 'org.manage'))
  );

CREATE POLICY "Authorized members update playbook versions"
  ON public.playbook_versions FOR UPDATE TO authenticated
  USING (
    (SELECT private.has_org_permission(organisation_id, 'campaigns.manage'))
    OR (SELECT private.has_org_permission(organisation_id, 'org.manage'))
  )
  WITH CHECK (
    (SELECT private.has_org_permission(organisation_id, 'campaigns.manage'))
    OR (SELECT private.has_org_permission(organisation_id, 'org.manage'))
  );

-- playbook_stages
ALTER TABLE public.playbook_stages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members view playbook stages"
  ON public.playbook_stages FOR SELECT TO authenticated
  USING ((SELECT private.is_org_member(organisation_id)));

CREATE POLICY "Authorized members insert playbook stages"
  ON public.playbook_stages FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT private.has_org_permission(organisation_id, 'campaigns.manage'))
    OR (SELECT private.has_org_permission(organisation_id, 'org.manage'))
  );

CREATE POLICY "Authorized members update playbook stages"
  ON public.playbook_stages FOR UPDATE TO authenticated
  USING (
    (SELECT private.has_org_permission(organisation_id, 'campaigns.manage'))
    OR (SELECT private.has_org_permission(organisation_id, 'org.manage'))
  )
  WITH CHECK (
    (SELECT private.has_org_permission(organisation_id, 'campaigns.manage'))
    OR (SELECT private.has_org_permission(organisation_id, 'org.manage'))
  );

CREATE POLICY "Authorized members delete playbook stages"
  ON public.playbook_stages FOR DELETE TO authenticated
  USING (
    (SELECT private.has_org_permission(organisation_id, 'campaigns.manage'))
    OR (SELECT private.has_org_permission(organisation_id, 'org.manage'))
  );

-- playbook_runs
ALTER TABLE public.playbook_runs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members view accessible playbook runs"
  ON public.playbook_runs FOR SELECT TO authenticated
  USING (
    (SELECT private.is_org_member(organisation_id))
    AND (project_id IS NULL OR (SELECT private.can_access_project(organisation_id, project_id)))
  );

CREATE POLICY "Org members create playbook runs"
  ON public.playbook_runs FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT private.is_org_member(organisation_id))
    AND (project_id IS NULL OR (SELECT private.can_access_project(organisation_id, project_id)))
  );

CREATE POLICY "Org members update playbook runs"
  ON public.playbook_runs FOR UPDATE TO authenticated
  USING (
    (SELECT private.is_org_member(organisation_id))
    AND (project_id IS NULL OR (SELECT private.can_access_project(organisation_id, project_id)))
  )
  WITH CHECK (
    (SELECT private.is_org_member(organisation_id))
    AND (project_id IS NULL OR (SELECT private.can_access_project(organisation_id, project_id)))
  );
