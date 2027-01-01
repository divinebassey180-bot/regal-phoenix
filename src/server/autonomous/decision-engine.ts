import type { SupabaseClient } from "@supabase/supabase-js";
import { ForbiddenError, type WorkspaceContext } from "@/server/auth/context";
import { recordAuditLog } from "@/server/security/audit";
import { hasPermission } from "@/server/security/rbac";
import type {
  AutonomousAssignmentRecord,
  AutonomousTaskRecord,
  AutonomyPolicyRecord,
  LeadRecord,
  OutreachMessageRecord,
} from "@/types/platform";

export const DEFAULT_AUTONOMY_POLICY_VALUES = {
  mode: "supervised" as const,
  allow_autonomous_research: true,
  allow_autonomous_drafting: true,
  allow_autonomous_outreach_send: false,
  allow_autonomous_routine_reply: false,
  allow_autonomous_followup: false,
  max_emails_per_assignment: 15,
  min_compatibility_score: 65,
  min_email_confidence: 0.6,
  require_verified_email_source: true,
  require_human_approval_for: [
    "financial_commitment",
    "contract",
    "legal_obligation",
    "partnership_confirmation",
    "sensitive_disclosure",
    "unusual_request",
    "external_outreach_send",
  ],
  blocked_domains: [] as string[],
};

const SENSITIVE_ESCALATION_PATTERNS: Array<{
  category: string;
  pattern: RegExp;
}> = [
  {
    category: "financial_commitment",
    pattern:
      /\b(invoice|wire transfer|bank account|grant amount|funding commitment|budget allocation|payment terms|pricing agreement|\$[0-9]+|ngn\s*[0-9]+)\b/i,
  },
  {
    category: "contract",
    pattern:
      /\b(sign(?:ed)?\s+(?:mou|nda|contract|agreement)|memorandum of understanding|terms and conditions|indemnity|liability)\b/i,
  },
  {
    category: "legal_obligation",
    pattern:
      /\b(legal|regulatory|compliance audit|gdpr|ndpr|hipaa|subpoena|court|attorney|lawyer|licensing fee)\b/i,
  },
  {
    category: "partnership_confirmation",
    pattern:
      /\b(confirm(?:ed)? partnership|we agree to partner|formal partnership|exclusive partner|board approval)\b/i,
  },
  {
    category: "sensitive_disclosure",
    pattern:
      /\b(confidential|proprietary source|api key|credential|patient data|phi|pii|financial statement|cap table)\b/i,
  },
];

const OPT_OUT_PATTERN =
  /\b(unsubscribe|stop emailing|do not contact|remove me|opt[- ]?out|not interested|cease)\b/i;

export function detectSensitiveEscalation(text: string): {
  isSensitive: boolean;
  isOptOut: boolean;
  categories: string[];
} {
  const categories: string[] = [];
  for (const item of SENSITIVE_ESCALATION_PATTERNS) {
    if (item.pattern.test(text)) {
      categories.push(item.category);
    }
  }
  const isOptOut = OPT_OUT_PATTERN.test(text);
  return {
    isSensitive: categories.length > 0,
    isOptOut,
    categories,
  };
}

export function extractDomainFromEmail(email: string | null | undefined): string | null {
  if (!email) return null;
  const idx = email.indexOf("@");
  if (idx === -1) return null;
  return email.slice(idx + 1).trim().toLowerCase() || null;
}

export async function getEffectiveAutonomyPolicy(
  supabase: SupabaseClient,
  organisationId: string,
  projectId?: string | null
): Promise<AutonomyPolicyRecord> {
  if (projectId) {
    const { data: projectPolicy } = await supabase
      .from("autonomy_policies")
      .select("*")
      .eq("organisation_id", organisationId)
      .eq("project_id", projectId)
      .maybeSingle();
    if (projectPolicy) {
      return normalizePolicyRow(projectPolicy);
    }
  }

  const { data: orgPolicy } = await supabase
    .from("autonomy_policies")
    .select("*")
    .eq("organisation_id", organisationId)
    .is("project_id", null)
    .maybeSingle();

  if (orgPolicy) {
    return normalizePolicyRow(orgPolicy);
  }

  const { data: inserted } = await supabase
    .from("autonomy_policies")
    .insert({
      organisation_id: organisationId,
      project_id: null,
      ...DEFAULT_AUTONOMY_POLICY_VALUES,
    })
    .select("*")
    .maybeSingle();

  if (inserted) {
    return normalizePolicyRow(inserted);
  }

  const now = new Date().toISOString();
  return {
    id: `fallback-${organisationId}`,
    organisation_id: organisationId,
    project_id: null,
    ...DEFAULT_AUTONOMY_POLICY_VALUES,
    updated_by: null,
    created_at: now,
    updated_at: now,
  };
}

function normalizePolicyRow(row: Record<string, unknown>): AutonomyPolicyRecord {
  return {
    ...(row as unknown as AutonomyPolicyRecord),
    max_emails_per_assignment: Number(row.max_emails_per_assignment ?? 15),
    min_compatibility_score: Number(row.min_compatibility_score ?? 65),
    min_email_confidence: Number(row.min_email_confidence ?? 0.6),
    require_human_approval_for: Array.isArray(row.require_human_approval_for)
      ? (row.require_human_approval_for as string[])
      : DEFAULT_AUTONOMY_POLICY_VALUES.require_human_approval_for,
    blocked_domains: Array.isArray(row.blocked_domains)
      ? (row.blocked_domains as string[]).map((d) => String(d).toLowerCase())
      : [],
  };
}

export async function upsertAutonomyPolicy(
  ctx: WorkspaceContext,
  input: {
    projectId?: string | null;
    mode?: AutonomyPolicyRecord["mode"];
    allow_autonomous_research?: boolean;
    allow_autonomous_drafting?: boolean;
    allow_autonomous_outreach_send?: boolean;
    allow_autonomous_routine_reply?: boolean;
    allow_autonomous_followup?: boolean;
    max_emails_per_assignment?: number;
    min_compatibility_score?: number;
    min_email_confidence?: number;
    require_verified_email_source?: boolean;
    require_human_approval_for?: string[];
    blocked_domains?: string[];
  }
): Promise<AutonomyPolicyRecord> {
  const canManage =
    hasPermission(ctx.role.key, ctx.role.permissions, "org.manage") ||
    hasPermission(ctx.role.key, ctx.role.permissions, "campaigns.manage");
  if (!canManage) {
    throw new ForbiddenError(
      "Permission org.manage or campaigns.manage is required to modify autonomy policies."
    );
  }

  const current = await getEffectiveAutonomyPolicy(
    ctx.supabase,
    ctx.organisation.id,
    input.projectId
  );

  const payload = {
    organisation_id: ctx.organisation.id,
    project_id: input.projectId ?? null,
    mode: input.mode ?? current.mode,
    allow_autonomous_research:
      input.allow_autonomous_research ?? current.allow_autonomous_research,
    allow_autonomous_drafting:
      input.allow_autonomous_drafting ?? current.allow_autonomous_drafting,
    allow_autonomous_outreach_send:
      input.allow_autonomous_outreach_send ??
      current.allow_autonomous_outreach_send,
    allow_autonomous_routine_reply:
      input.allow_autonomous_routine_reply ??
      current.allow_autonomous_routine_reply,
    allow_autonomous_followup:
      input.allow_autonomous_followup ?? current.allow_autonomous_followup,
    max_emails_per_assignment:
      input.max_emails_per_assignment ?? current.max_emails_per_assignment,
    min_compatibility_score:
      input.min_compatibility_score ?? current.min_compatibility_score,
    min_email_confidence:
      input.min_email_confidence ?? current.min_email_confidence,
    require_verified_email_source:
      input.require_verified_email_source ??
      current.require_verified_email_source,
    require_human_approval_for:
      input.require_human_approval_for ?? current.require_human_approval_for,
    blocked_domains: (input.blocked_domains ?? current.blocked_domains).map(
      (d) => d.trim().toLowerCase()
    ),
    updated_by: ctx.user.id,
  };

  let existingQuery = ctx.supabase
    .from("autonomy_policies")
    .select("id")
    .eq("organisation_id", ctx.organisation.id);

  existingQuery = input.projectId
    ? existingQuery.eq("project_id", input.projectId)
    : existingQuery.is("project_id", null);

  const { data: existingRow } = await existingQuery.maybeSingle();

  let savedRow: Record<string, unknown> | null = null;
  if (existingRow?.id) {
    const { data, error } = await ctx.supabase
      .from("autonomy_policies")
      .update(payload)
      .eq("id", existingRow.id)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    savedRow = data;
  } else {
    const { data, error } = await ctx.supabase
      .from("autonomy_policies")
      .insert(payload)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    savedRow = data;
  }

  await recordAuditLog(ctx.supabase, {
    organisationId: ctx.organisation.id,
    actorUserId: ctx.user.id,
    eventType: "autonomy_policy.updated",
    resourceType: "autonomy_policies",
    resourceId: String(savedRow?.id ?? ""),
    details: {
      mode: payload.mode,
      allow_autonomous_outreach_send: payload.allow_autonomous_outreach_send,
      allow_autonomous_routine_reply: payload.allow_autonomous_routine_reply,
    },
  });

  return normalizePolicyRow(savedRow ?? {});
}

export interface OutboundDecisionResult {
  decision: "execute_now" | "queue_approval" | "skip";
  reason: string;
  riskCategory: string;
}

/**
 * Deterministic policy & permission evaluator for external outreach actions.
 * Consequential send decisions never depend solely on LLM judgment.
 */
export function evaluateOutboundActionDecision(params: {
  policy: AutonomyPolicyRecord;
  assignment: Pick<
    AutonomousAssignmentRecord,
    "autonomy_mode" | "allow_auto_send" | "email_account_id"
  >;
  roleKey: string;
  rolePermissions: readonly string[];
  lead: Pick<
    LeadRecord,
    | "company_name"
    | "public_email"
    | "email_source"
    | "confidence"
    | "compatibility_score"
    | "verification_status"
  >;
  message: Pick<OutreachMessageRecord, "subject" | "body_text" | "recipient_email">;
  emailsSentInAssignment: number;
  hasConnectedEmailAccount: boolean;
}): OutboundDecisionResult {
  const recipient = (
    params.message.recipient_email ||
    params.lead.public_email ||
    ""
  )
    .trim()
    .toLowerCase();

  if (!recipient || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
    return {
      decision: "skip",
      reason: `Skipped ${params.lead.company_name}: no verified public email address available.`,
      riskCategory: "missing_verified_recipient",
    };
  }

  if (params.lead.verification_status === "rejected") {
    return {
      decision: "skip",
      reason: `Skipped ${params.lead.company_name}: lead is marked rejected / opted out.`,
      riskCategory: "rejected_lead",
    };
  }

  const domain = extractDomainFromEmail(recipient);
  if (domain && params.policy.blocked_domains.includes(domain)) {
    return {
      decision: "skip",
      reason: `Skipped ${recipient}: domain "${domain}" is in the organisation blocked_domains policy.`,
      riskCategory: "blocked_domain",
    };
  }

  if (params.policy.require_verified_email_source && !params.lead.email_source) {
    return {
      decision: "queue_approval",
      reason: `Queued for human review: ${recipient} lacks a recorded verified source URL.`,
      riskCategory: "unverified_email_source",
    };
  }

  const score = Number(params.lead.compatibility_score ?? 0);
  if (score < params.policy.min_compatibility_score) {
    return {
      decision: "queue_approval",
      reason: `Compatibility score (${score}/100) is below auto-send threshold (${params.policy.min_compatibility_score}).`,
      riskCategory: "low_compatibility_score",
    };
  }

  const confidence = Number(params.lead.confidence ?? 0);
  if (confidence < params.policy.min_email_confidence) {
    return {
      decision: "queue_approval",
      reason: `Lead confidence (${confidence.toFixed(2)}) is below threshold (${params.policy.min_email_confidence.toFixed(2)}).`,
      riskCategory: "low_confidence",
    };
  }

  if (params.emailsSentInAssignment >= params.policy.max_emails_per_assignment) {
    return {
      decision: "queue_approval",
      reason: `Assignment send cap reached (${params.policy.max_emails_per_assignment}); remaining outreach queued for human approval.`,
      riskCategory: "rate_limit_cap",
    };
  }

  const sensitive = detectSensitiveEscalation(
    `${params.message.subject}\n${params.message.body_text}`
  );
  if (sensitive.isSensitive) {
    return {
      decision: "queue_approval",
      reason: `Contains sensitive commitments (${sensitive.categories.join(", ")}); human approval required.`,
      riskCategory: sensitive.categories[0] ?? "sensitive_disclosure",
    };
  }

  const canSendPermission = hasPermission(
    params.roleKey,
    params.rolePermissions,
    "campaigns.send"
  );
  if (!canSendPermission) {
    return {
      decision: "queue_approval",
      reason:
        "Assignment creator lacks campaigns.send permission; queued for an authorised approver.",
      riskCategory: "permission_required",
    };
  }

  if (!params.hasConnectedEmailAccount || !params.assignment.email_account_id) {
    return {
      decision: "queue_approval",
      reason:
        "No connected Gmail sender account is linked to this assignment; drafted & queued for approval once Gmail is connected.",
      riskCategory: "email_account_unconnected",
    };
  }

  const autoSendAuthorised =
    params.policy.mode === "policy_autonomous" &&
    params.policy.allow_autonomous_outreach_send &&
    params.assignment.autonomy_mode === "policy_autonomous" &&
    params.assignment.allow_auto_send;

  if (!autoSendAuthorised) {
    return {
      decision: "queue_approval",
      reason:
        "Supervised autonomy mode: personalised draft prepared and queued for human sign-off prior to sending.",
      riskCategory: "external_outreach_send",
    };
  }

  return {
    decision: "execute_now",
    reason:
      "Authorised by policy_autonomous mode, RBAC campaigns.send, verified email source, and compatibility thresholds.",
    riskCategory: "routine_outreach",
  };
}

/**
 * Pure DAG readiness evaluator: returns task keys whose dependencies are all completed
 * and which are eligible for execution now (respecting retry backoff).
 */
export function computeReadyTaskKeys(
  tasks: Array<
    Pick<
      AutonomousTaskRecord,
      "task_key" | "status" | "depends_on_keys" | "next_retry_at" | "scheduled_for"
    >
  >,
  nowMs = Date.now()
): string[] {
  const statusByKey = new Map<string, AutonomousTaskRecord["status"]>();
  for (const t of tasks) {
    statusByKey.set(t.task_key, t.status);
  }

  const readyKeys: string[] = [];
  for (const t of tasks) {
    if (t.status !== "pending" && t.status !== "ready") continue;
    const scheduledMs = t.scheduled_for ? Date.parse(t.scheduled_for) : 0;
    if (Number.isFinite(scheduledMs) && scheduledMs > nowMs) continue;

    if (t.next_retry_at) {
      const retryMs = Date.parse(t.next_retry_at);
      if (Number.isFinite(retryMs) && retryMs > nowMs) continue;
    }

    const deps = Array.isArray(t.depends_on_keys) ? t.depends_on_keys : [];
    const depsSatisfied = deps.every((depKey) => {
      const depStatus = statusByKey.get(depKey);
      return depStatus === "completed" || depStatus === "skipped";
    });

    if (depsSatisfied) {
      readyKeys.push(t.task_key);
    }
  }
  return readyKeys;
}
