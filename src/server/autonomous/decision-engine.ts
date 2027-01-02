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

export const ALL_APPROVAL_REQUIRED_CATEGORIES = [
  "financial_commitment",
  "contract",
  "legal_obligation",
  "significant_negotiation",
  "sensitive_disclosure",
  "unusual_request",
  "high_impact_decision",
  "uncertain_communication",
  "partnership_confirmation",
  "external_outreach_send",
] as const;

export const DEFAULT_AUTONOMY_POLICY_VALUES = {
  mode: "supervised" as const,
  allow_autonomous_research: true,
  allow_autonomous_drafting: true,
  allow_autonomous_outreach_send: false,
  allow_autonomous_routine_reply: false,
  allow_autonomous_followup: false,
  max_emails_per_assignment: 15,
  max_emails_per_day: 50,
  max_followups_per_lead: 2,
  min_compatibility_score: 65,
  min_email_confidence: 0.6,
  require_verified_email_source: true,
  require_human_approval_for: [...ALL_APPROVAL_REQUIRED_CATEGORIES] as string[],
  blocked_domains: [] as string[],
  allowed_recipient_domains: [] as string[],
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
    category: "significant_negotiation",
    pattern:
      /\b(equity|revenue share|royalty|equity stake|discount terms|exclusive rights|counter[- ]?offer|commercial terms|procurement tender)\b/i,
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
  {
    category: "unusual_request",
    pattern:
      /\b(urgent wire|gift card|personal phone|whatsapp only|bypass procurement|off[- ]?book|third[- ]?party beneficiary)\b/i,
  },
  {
    category: "high_impact_decision",
    pattern:
      /\b(press release|public announcement|joint statement|policy change|clinical trial launch|national rollout)\b/i,
  },
];

const OPT_OUT_PATTERN =
  /\b(unsubscribe|stop emailing|do not contact|remove me|opt[- ]?out|not interested|cease)\b/i;

const RESERVED_OR_SYNTHETIC_DOMAINS = new Set([
  "localhost",
  "example.com",
  "example.org",
  "example.net",
  "test.com",
  "mailinator.com",
  "guerrillamail.com",
  "tempmail.com",
]);

export function detectSensitiveEscalation(
  text: string,
  requiredCategories?: readonly string[]
): {
  isSensitive: boolean;
  isOptOut: boolean;
  categories: string[];
} {
  const allowedSet = requiredCategories ? new Set(requiredCategories) : null;
  const categories: string[] = [];
  for (const item of SENSITIVE_ESCALATION_PATTERNS) {
    if (allowedSet && !allowedSet.has(item.category)) continue;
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

export function extractDomainFromEmail(
  email: string | null | undefined
): string | null {
  if (!email) return null;
  const idx = email.indexOf("@");
  if (idx === -1) return null;
  return email.slice(idx + 1).trim().toLowerCase() || null;
}

export function validateOutreachRecipient(params: {
  email: string | null | undefined;
  blockedDomains?: readonly string[];
  allowedDomains?: readonly string[];
}): { valid: boolean; normalized: string | null; reason?: string; code?: string } {
  const raw = (params.email ?? "").trim().toLowerCase();
  if (!raw || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(raw)) {
    return {
      valid: false,
      normalized: null,
      code: "INVALID_FORMAT",
      reason: "Recipient email address is missing or malformed.",
    };
  }

  const domain = extractDomainFromEmail(raw);
  if (!domain) {
    return {
      valid: false,
      normalized: null,
      code: "INVALID_DOMAIN",
      reason: "Recipient domain could not be resolved.",
    };
  }

  if (
    domain.endsWith(".local") ||
    domain.endsWith(".internal") ||
    domain.endsWith(".invalid") ||
    domain.endsWith(".test")
  ) {
    return {
      valid: false,
      normalized: raw,
      code: "RESERVED_DOMAIN",
      reason: `Domain "${domain}" is a reserved internal/test TLD.`,
    };
  }

  const allowedSet = new Set(
    (params.allowedDomains ?? []).map((d) => d.trim().toLowerCase()).filter(Boolean)
  );
  const blockedSet = new Set(
    (params.blockedDomains ?? []).map((d) => d.trim().toLowerCase()).filter(Boolean)
  );

  if (blockedSet.has(domain)) {
    return {
      valid: false,
      normalized: raw,
      code: "BLOCKED_DOMAIN",
      reason: `Domain "${domain}" is in the organisation blocked_domains policy.`,
    };
  }

  if (RESERVED_OR_SYNTHETIC_DOMAINS.has(domain) && !allowedSet.has(domain)) {
    return {
      valid: false,
      normalized: raw,
      code: "SYNTHETIC_OR_DISPOSABLE_DOMAIN",
      reason: `Domain "${domain}" is blocked as a placeholder or disposable email domain unless explicitly allowlisted.`,
    };
  }

  if (allowedSet.size > 0 && !allowedSet.has(domain)) {
    return {
      valid: false,
      normalized: raw,
      code: "NOT_IN_ALLOWLIST",
      reason: `Domain "${domain}" is outside the organisation allowed_recipient_domains policy.`,
    };
  }

  return { valid: true, normalized: raw };
}

export type AutonomousActionClass =
  | "research"
  | "analysis"
  | "planning"
  | "reporting"
  | "drafting"
  | "outreach_send"
  | "followup_send"
  | "inbound_classification"
  | "routine_reply";

export function assertAutonomousActionAllowed(params: {
  policy: AutonomyPolicyRecord;
  actionClass: AutonomousActionClass;
  roleKey: string;
  rolePermissions: readonly string[];
}): { allowed: boolean; reason: string } {
  if (params.policy.mode === "manual_only") {
    return {
      allowed: false,
      reason: "Organisation autonomy policy is set to manual_only.",
    };
  }

  switch (params.actionClass) {
    case "research":
    case "analysis":
    case "planning":
    case "reporting":
      if (!params.policy.allow_autonomous_research) {
        return {
          allowed: false,
          reason: "Autonomous research & analysis is disabled by policy.",
        };
      }
      if (
        !hasPermission(params.roleKey, params.rolePermissions, "leads.manage") &&
        !hasPermission(params.roleKey, params.rolePermissions, "campaigns.manage")
      ) {
        return {
          allowed: false,
          reason: "Missing leads.manage or campaigns.manage permission.",
        };
      }
      return { allowed: true, reason: "Permitted autonomous intelligence action." };

    case "drafting":
    case "inbound_classification":
      if (!params.policy.allow_autonomous_drafting) {
        return {
          allowed: false,
          reason: "Autonomous drafting is disabled by policy.",
        };
      }
      if (
        !hasPermission(params.roleKey, params.rolePermissions, "campaigns.manage") &&
        !hasPermission(params.roleKey, params.rolePermissions, "leads.manage")
      ) {
        return {
          allowed: false,
          reason: "Missing campaigns.manage or leads.manage permission.",
        };
      }
      return { allowed: true, reason: "Permitted autonomous drafting/triage action." };

    case "outreach_send":
      if (
        params.policy.mode !== "policy_autonomous" ||
        !params.policy.allow_autonomous_outreach_send
      ) {
        return {
          allowed: false,
          reason: "Autonomous outreach sending is not enabled in policy.",
        };
      }
      if (!hasPermission(params.roleKey, params.rolePermissions, "campaigns.send")) {
        return { allowed: false, reason: "Missing campaigns.send permission." };
      }
      return { allowed: true, reason: "Permitted autonomous outreach send." };

    case "followup_send":
      if (
        params.policy.mode !== "policy_autonomous" ||
        !params.policy.allow_autonomous_followup
      ) {
        return {
          allowed: false,
          reason: "Autonomous follow-up sending is not enabled in policy.",
        };
      }
      if (!hasPermission(params.roleKey, params.rolePermissions, "campaigns.send")) {
        return { allowed: false, reason: "Missing campaigns.send permission." };
      }
      return { allowed: true, reason: "Permitted autonomous follow-up send." };

    case "routine_reply":
      if (
        params.policy.mode !== "policy_autonomous" ||
        !params.policy.allow_autonomous_routine_reply
      ) {
        return {
          allowed: false,
          reason: "Autonomous routine reply sending is not enabled in policy.",
        };
      }
      if (!hasPermission(params.roleKey, params.rolePermissions, "campaigns.send")) {
        return { allowed: false, reason: "Missing campaigns.send permission." };
      }
      return { allowed: true, reason: "Permitted autonomous routine reply." };
  }
}

export async function countOrgOutboundEmailsToday(
  supabase: SupabaseClient,
  organisationId: string
): Promise<number> {
  const since = new Date(Date.now() - 24 * 3600_000).toISOString();
  const { count } = await supabase
    .from("outreach_messages")
    .select("id", { count: "exact", head: true })
    .eq("organisation_id", organisationId)
    .eq("direction", "outbound")
    .eq("status", "sent")
    .gte("sent_at", since);

  return count ?? 0;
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
    max_emails_per_day: Number(row.max_emails_per_day ?? 50),
    max_followups_per_lead: Number(row.max_followups_per_lead ?? 2),
    min_compatibility_score: Number(row.min_compatibility_score ?? 65),
    min_email_confidence: Number(row.min_email_confidence ?? 0.6),
    require_human_approval_for: Array.isArray(row.require_human_approval_for)
      ? (row.require_human_approval_for as string[])
      : DEFAULT_AUTONOMY_POLICY_VALUES.require_human_approval_for,
    blocked_domains: Array.isArray(row.blocked_domains)
      ? (row.blocked_domains as string[]).map((d) => String(d).toLowerCase())
      : [],
    allowed_recipient_domains: Array.isArray(row.allowed_recipient_domains)
      ? (row.allowed_recipient_domains as string[]).map((d) =>
          String(d).toLowerCase()
        )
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
    max_emails_per_day?: number;
    max_followups_per_lead?: number;
    min_compatibility_score?: number;
    min_email_confidence?: number;
    require_verified_email_source?: boolean;
    require_human_approval_for?: string[];
    blocked_domains?: string[];
    allowed_recipient_domains?: string[];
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
    max_emails_per_day:
      input.max_emails_per_day ?? current.max_emails_per_day,
    max_followups_per_lead:
      input.max_followups_per_lead ?? current.max_followups_per_lead,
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
    allowed_recipient_domains: (
      input.allowed_recipient_domains ?? current.allowed_recipient_domains
    ).map((d) => d.trim().toLowerCase()),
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
      project_id: payload.project_id,
      mode: payload.mode,
      allow_autonomous_outreach_send: payload.allow_autonomous_outreach_send,
      allow_autonomous_routine_reply: payload.allow_autonomous_routine_reply,
      allow_autonomous_followup: payload.allow_autonomous_followup,
      max_emails_per_day: payload.max_emails_per_day,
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
 * Deterministic policy & permission evaluator for external outreach & follow-up sends.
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
  emailsSentTodayInOrg?: number;
  hasConnectedEmailAccount: boolean;
  actionClass?: "outreach_send" | "followup_send";
}): OutboundDecisionResult {
  const recipientCheck = validateOutreachRecipient({
    email: params.message.recipient_email || params.lead.public_email,
    blockedDomains: params.policy.blocked_domains,
    allowedDomains: params.policy.allowed_recipient_domains,
  });

  if (!recipientCheck.valid || !recipientCheck.normalized) {
    return {
      decision: "skip",
      reason: `Skipped ${params.lead.company_name}: ${recipientCheck.reason}`,
      riskCategory: recipientCheck.code?.toLowerCase() ?? "invalid_recipient",
    };
  }

  if (params.lead.verification_status === "rejected") {
    return {
      decision: "skip",
      reason: `Skipped ${params.lead.company_name}: lead is marked rejected / opted out.`,
      riskCategory: "rejected_lead",
    };
  }

  if (params.policy.require_verified_email_source && !params.lead.email_source) {
    return {
      decision: "queue_approval",
      reason: `Queued for human review: ${recipientCheck.normalized} lacks a recorded verified source URL.`,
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

  if (
    typeof params.emailsSentTodayInOrg === "number" &&
    params.emailsSentTodayInOrg >= params.policy.max_emails_per_day
  ) {
    return {
      decision: "queue_approval",
      reason: `Organisation daily send limit reached (${params.emailsSentTodayInOrg}/${params.policy.max_emails_per_day}); queued for human approval.`,
      riskCategory: "org_daily_rate_limit",
    };
  }

  const sensitive = detectSensitiveEscalation(
    `${params.message.subject}\n${params.message.body_text}`,
    params.policy.require_human_approval_for
  );
  if (sensitive.isSensitive) {
    return {
      decision: "queue_approval",
      reason: `Contains sensitive or consequential topic (${sensitive.categories.join(", ")}); human approval required.`,
      riskCategory: sensitive.categories[0] ?? "sensitive_disclosure",
    };
  }

  const actionClass = params.actionClass ?? "outreach_send";
  const permCheck = assertAutonomousActionAllowed({
    policy: params.policy,
    actionClass,
    roleKey: params.roleKey,
    rolePermissions: params.rolePermissions,
  });

  if (!params.hasConnectedEmailAccount || !params.assignment.email_account_id) {
    return {
      decision: "queue_approval",
      reason:
        "No connected Gmail sender account is linked to this assignment; drafted & queued for approval once Gmail is connected.",
      riskCategory: "email_account_unconnected",
    };
  }

  const autoSendAuthorised =
    permCheck.allowed &&
    params.assignment.autonomy_mode === "policy_autonomous" &&
    params.assignment.allow_auto_send;

  if (!autoSendAuthorised) {
    return {
      decision: "queue_approval",
      reason: permCheck.allowed
        ? "Supervised assignment mode: personalised draft prepared and queued for human sign-off prior to sending."
        : `${permCheck.reason} Draft queued for human review.`,
      riskCategory: "external_outreach_send",
    };
  }

  return {
    decision: "execute_now",
    reason:
      "Authorised by policy_autonomous mode, RBAC campaigns.send, recipient validation, rate caps, and verified email source.",
    riskCategory:
      actionClass === "followup_send" ? "routine_followup" : "routine_outreach",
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
