-- Phase 4: Lead Discovery, External Research, Caching, Deduplication & Compatibility Scoring

-- 1. Research Cache (24h TTL per org + provider + query hash)
CREATE TABLE IF NOT EXISTS public.research_cache (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  provider text NOT NULL,
  query_hash text NOT NULL,
  query text NOT NULL,
  results jsonb NOT NULL DEFAULT '[]'::jsonb,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '24 hours'),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organisation_id, provider, query_hash)
);

CREATE INDEX IF NOT EXISTS research_cache_expires_idx
  ON public.research_cache (expires_at);

-- 2. Leads
CREATE TABLE IF NOT EXISTS public.leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  company_name text NOT NULL,
  normalized_domain text,
  website text,
  description text NOT NULL DEFAULT '',
  industry text NOT NULL DEFAULT '',
  location text NOT NULL DEFAULT '',
  public_email text,
  email_source text,
  opportunity text NOT NULL DEFAULT '',
  decision_maker_info jsonb NOT NULL DEFAULT '[]'::jsonb,
  research_date timestamptz,
  confidence numeric(4, 3) NOT NULL DEFAULT 0.000 CHECK (confidence >= 0 AND confidence <= 1),
  verification_status text NOT NULL DEFAULT 'unverified' CHECK (
    verification_status IN ('unverified', 'researched', 'verified', 'qualified', 'rejected')
  ),
  dedup_key text NOT NULL,
  compatibility_score numeric(5, 2) CHECK (compatibility_score IS NULL OR (compatibility_score >= 0 AND compatibility_score <= 100)),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organisation_id, dedup_key)
);

CREATE INDEX IF NOT EXISTS leads_org_status_score_idx
  ON public.leads (organisation_id, verification_status, compatibility_score DESC NULLS LAST);
CREATE INDEX IF NOT EXISTS leads_project_idx
  ON public.leads (project_id) WHERE project_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS leads_domain_idx
  ON public.leads (organisation_id, normalized_domain) WHERE normalized_domain IS NOT NULL;
CREATE INDEX IF NOT EXISTS leads_created_by_idx
  ON public.leads (created_by);

DROP TRIGGER IF EXISTS trg_leads_updated_at ON public.leads;
CREATE TRIGGER trg_leads_updated_at
  BEFORE UPDATE ON public.leads
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 3. Lead Sources (provenance URLs & research snippets)
CREATE TABLE IF NOT EXISTS public.lead_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  lead_id uuid NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  provider text NOT NULL,
  query text NOT NULL DEFAULT '',
  source_url text NOT NULL,
  title text NOT NULL DEFAULT '',
  snippet text NOT NULL DEFAULT '',
  raw_metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  researched_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (lead_id, source_url)
);

CREATE INDEX IF NOT EXISTS lead_sources_org_idx
  ON public.lead_sources (organisation_id);
CREATE INDEX IF NOT EXISTS lead_sources_lead_idx
  ON public.lead_sources (lead_id, researched_at DESC);

-- 4. Lead Assessments (explainable compatibility scoring)
CREATE TABLE IF NOT EXISTS public.lead_assessments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  lead_id uuid NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  overall_score numeric(5, 2) NOT NULL CHECK (overall_score >= 0 AND overall_score <= 100),
  weights jsonb NOT NULL,
  score_breakdown jsonb NOT NULL DEFAULT '[]'::jsonb,
  supporting_evidence jsonb NOT NULL DEFAULT '[]'::jsonb,
  opportunities jsonb NOT NULL DEFAULT '[]'::jsonb,
  risks jsonb NOT NULL DEFAULT '[]'::jsonb,
  missing_information jsonb NOT NULL DEFAULT '[]'::jsonb,
  next_actions jsonb NOT NULL DEFAULT '[]'::jsonb,
  model text NOT NULL,
  assessed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS lead_assessments_org_idx
  ON public.lead_assessments (organisation_id);
CREATE INDEX IF NOT EXISTS lead_assessments_project_idx
  ON public.lead_assessments (project_id) WHERE project_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS lead_assessments_lead_created_idx
  ON public.lead_assessments (lead_id, created_at DESC);
CREATE INDEX IF NOT EXISTS lead_assessments_assessed_by_idx
  ON public.lead_assessments (assessed_by);

-- 5. RLS Policies
ALTER TABLE public.research_cache ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members view research cache"
  ON public.research_cache FOR SELECT TO authenticated
  USING ((SELECT private.is_org_member(organisation_id)));

CREATE POLICY "Lead managers insert research cache"
  ON public.research_cache FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.has_org_permission(organisation_id, 'leads.manage')));

CREATE POLICY "Lead managers update research cache"
  ON public.research_cache FOR UPDATE TO authenticated
  USING ((SELECT private.has_org_permission(organisation_id, 'leads.manage')))
  WITH CHECK ((SELECT private.has_org_permission(organisation_id, 'leads.manage')));

CREATE POLICY "Lead managers delete research cache"
  ON public.research_cache FOR DELETE TO authenticated
  USING ((SELECT private.has_org_permission(organisation_id, 'leads.manage')));

ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members view accessible leads"
  ON public.leads FOR SELECT TO authenticated
  USING (
    (SELECT private.is_org_member(organisation_id))
    AND (project_id IS NULL OR (SELECT private.can_access_project(organisation_id, project_id)))
  );

CREATE POLICY "Lead managers insert leads"
  ON public.leads FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT private.has_org_permission(organisation_id, 'leads.manage'))
    AND (project_id IS NULL OR (SELECT private.can_access_project(organisation_id, project_id)))
  );

CREATE POLICY "Lead managers update leads"
  ON public.leads FOR UPDATE TO authenticated
  USING (
    (SELECT private.has_org_permission(organisation_id, 'leads.manage'))
    AND (project_id IS NULL OR (SELECT private.can_access_project(organisation_id, project_id)))
  )
  WITH CHECK (
    (SELECT private.has_org_permission(organisation_id, 'leads.manage'))
    AND (project_id IS NULL OR (SELECT private.can_access_project(organisation_id, project_id)))
  );

CREATE POLICY "Lead managers delete leads"
  ON public.leads FOR DELETE TO authenticated
  USING (
    (SELECT private.has_org_permission(organisation_id, 'leads.manage'))
    AND (project_id IS NULL OR (SELECT private.can_access_project(organisation_id, project_id)))
  );

ALTER TABLE public.lead_sources ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members view lead sources"
  ON public.lead_sources FOR SELECT TO authenticated
  USING ((SELECT private.is_org_member(organisation_id)));

CREATE POLICY "Lead managers insert lead sources"
  ON public.lead_sources FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.has_org_permission(organisation_id, 'leads.manage')));

CREATE POLICY "Lead managers update lead sources"
  ON public.lead_sources FOR UPDATE TO authenticated
  USING ((SELECT private.has_org_permission(organisation_id, 'leads.manage')))
  WITH CHECK ((SELECT private.has_org_permission(organisation_id, 'leads.manage')));

CREATE POLICY "Lead managers delete lead sources"
  ON public.lead_sources FOR DELETE TO authenticated
  USING ((SELECT private.has_org_permission(organisation_id, 'leads.manage')));

ALTER TABLE public.lead_assessments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members view lead assessments"
  ON public.lead_assessments FOR SELECT TO authenticated
  USING (
    (SELECT private.is_org_member(organisation_id))
    AND (project_id IS NULL OR (SELECT private.can_access_project(organisation_id, project_id)))
  );

CREATE POLICY "Lead managers insert lead assessments"
  ON public.lead_assessments FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT private.has_org_permission(organisation_id, 'leads.manage'))
    AND (project_id IS NULL OR (SELECT private.can_access_project(organisation_id, project_id)))
  );

CREATE POLICY "Lead managers delete lead assessments"
  ON public.lead_assessments FOR DELETE TO authenticated
  USING (
    (SELECT private.has_org_permission(organisation_id, 'leads.manage'))
    AND (project_id IS NULL OR (SELECT private.can_access_project(organisation_id, project_id)))
  );
