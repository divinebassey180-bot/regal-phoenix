import { describe, expect, it } from "@/test-utils/test-runner";
import {
  assignmentActionSchema,
  createAutonomousAssignmentSchema,
  decideApprovalSchema,
  updateAutonomyPolicySchema,
} from "@/lib/validation/autonomous";
import {
  computeReadyTaskKeys,
  DEFAULT_AUTONOMY_POLICY_VALUES,
  detectSensitiveEscalation,
  evaluateOutboundActionDecision,
} from "@/server/autonomous/decision-engine";
import {
  buildDeterministicFallbackPlan,
  extractExplicitUrls,
  inferTargetLeadCount,
  sanitizeExecutionPlanSubtasks,
} from "@/server/autonomous/planner";
import { resolveConfiguredSearchAdapter } from "@/server/leads/search-adapter";
import type { AutonomyPolicyRecord } from "@/types/platform";

const BASE_POLICY: AutonomyPolicyRecord = {
  id: "pol-1",
  organisation_id: "org-1",
  project_id: null,
  ...DEFAULT_AUTONOMY_POLICY_VALUES,
  updated_by: null,
  created_at: "2027-01-01T00:00:00Z",
  updated_at: "2027-01-01T00:00:00Z",
};

describe("Phase 3 Autonomous Operations Engine", () => {
  it("validates assignment, action, approval, and policy schemas", () => {
    const validAssign = createAutonomousAssignmentSchema.safeParse({
      objective:
        "Research 10 institutional partners for MedixDeck in Nigeria and prepare personalised outreach.",
      autonomyMode: "supervised",
      allowAutoSend: false,
      targetLeadCount: 10,
    });
    expect(validAssign.success).toBe(true);

    const shortAssign = createAutonomousAssignmentSchema.safeParse({
      objective: "too short",
    });
    expect(shortAssign.success).toBe(false);

    expect(assignmentActionSchema.safeParse({ action: "run_step", maxSteps: 3 }).success).toBe(
      true
    );
    expect(assignmentActionSchema.safeParse({ action: "cancel" }).success).toBe(true);
    expect(decideApprovalSchema.safeParse({ decision: "approved", executeNow: true }).success).toBe(
      true
    );
    expect(
      updateAutonomyPolicySchema.safeParse({
        mode: "policy_autonomous",
        allow_autonomous_outreach_send: true,
        min_compatibility_score: 75,
      }).success
    ).toBe(true);
  });

  it("extracts target counts, explicit URLs, and builds full DAG plan deterministically", () => {
    const objective =
      "Research 10 potential institutional partners for MedixDeck in Nigeria (see https://medixdeck.example.org/about). Identify organisations, verify contacts, draft emails, send outreach, monitor incoming replies, and produce a final report.";
    expect(inferTargetLeadCount(objective)).toBe(10);
    expect(extractExplicitUrls(objective)).toEqual([
      "https://medixdeck.example.org/about",
    ]);

    const plan = buildDeterministicFallbackPlan({
      objective,
      organisationName: "MedixDeck",
      projectName: "Clinical Network",
    });
    expect(plan.target_lead_count).toBe(10);
    expect(plan.requires_outreach).toBe(true);
    expect(plan.requires_inbox_monitoring).toBe(true);
    expect(plan.subtasks.map((s) => s.task_type)).toEqual([
      "discover_leads",
      "verify_and_score_leads",
      "reassess_plan",
      "prepare_campaign",
      "draft_outreach",
      "execute_outreach",
      "sync_inbox",
      "evaluate_followups",
      "compile_report",
    ]);
  });

  it("sanitizes DAG task keys to eliminate cycles and always end with compile_report", () => {
    const cleaned = sanitizeExecutionPlanSubtasks([
      {
        task_key: "Discover Leads!",
        task_type: "discover_leads",
        title: "Discover",
        instructions: "Search web",
        depends_on_keys: ["future_step", "missing_key"],
        required_tools: ["search"],
      },
      {
        task_key: "verify_leads",
        task_type: "verify_and_score_leads",
        title: "Verify",
        instructions: "Score leads",
        depends_on_keys: ["discover_leads"],
        required_tools: ["scoring"],
      },
    ]);

    expect(cleaned[0].task_key).toBe("discover_leads");
    expect(cleaned[0].depends_on_keys).toEqual([]);
    expect(cleaned[1].depends_on_keys).toEqual(["discover_leads"]);
    expect(cleaned[cleaned.length - 1].task_type).toBe("compile_report");
  });

  it("computes DAG ready tasks while respecting dependencies and retry backoff", () => {
    const now = Date.parse("2027-01-01T12:00:00Z");
    const ready = computeReadyTaskKeys(
      [
        {
          task_key: "discover_leads",
          status: "completed",
          depends_on_keys: [],
          next_retry_at: null,
          scheduled_for: "2027-01-01T11:50:00Z",
        },
        {
          task_key: "verify_leads",
          status: "pending",
          depends_on_keys: ["discover_leads"],
          next_retry_at: null,
          scheduled_for: "2027-01-01T11:55:00Z",
        },
        {
          task_key: "draft_outreach",
          status: "pending",
          depends_on_keys: ["verify_leads"],
          next_retry_at: null,
          scheduled_for: "2027-01-01T11:55:00Z",
        },
        {
          task_key: "retry_blocked",
          status: "ready",
          depends_on_keys: [],
          next_retry_at: "2027-01-01T12:05:00Z",
          scheduled_for: "2027-01-01T11:55:00Z",
        },
      ],
      now
    );
    expect(ready).toEqual(["verify_leads"]);
  });

  it("enforces deterministic outbound decision guardrails (never depends solely on LLM)", () => {
    const validLead = {
      company_name: "Lagoon Hospital",
      public_email: "partnerships@lagoonhospitals.com",
      email_source: "https://lagoonhospitals.com/contact",
      confidence: 0.9,
      compatibility_score: 84,
      verification_status: "qualified" as const,
    };
    const validMessage = {
      recipient_email: "partnerships@lagoonhospitals.com",
      subject: "MedixDeck Institutional Collaboration",
      body_text: "Hello team, we would love to explore a pilot collaboration.",
    };

    // Supervised mode always queues for approval
    const supervisedRes = evaluateOutboundActionDecision({
      policy: BASE_POLICY,
      assignment: {
        autonomy_mode: "supervised",
        allow_auto_send: false,
        email_account_id: "acct-1",
      },
      roleKey: "owner",
      rolePermissions: ["*"],
      lead: validLead,
      message: validMessage,
      emailsSentInAssignment: 0,
      hasConnectedEmailAccount: true,
    });
    expect(supervisedRes.decision).toBe("queue_approval");

    // Policy-autonomous mode sends verified routine messages when all criteria pass
    const autoPolicy: AutonomyPolicyRecord = {
      ...BASE_POLICY,
      mode: "policy_autonomous",
      allow_autonomous_outreach_send: true,
    };
    const autoRes = evaluateOutboundActionDecision({
      policy: autoPolicy,
      assignment: {
        autonomy_mode: "policy_autonomous",
        allow_auto_send: true,
        email_account_id: "acct-1",
      },
      roleKey: "operator",
      rolePermissions: ["leads.manage", "campaigns.send"],
      lead: validLead,
      message: validMessage,
      emailsSentInAssignment: 2,
      hasConnectedEmailAccount: true,
    });
    expect(autoRes.decision).toBe("execute_now");

    // Sensitive contract / financial wording forces approval queue even in policy_autonomous
    const sensitiveRes = evaluateOutboundActionDecision({
      policy: autoPolicy,
      assignment: {
        autonomy_mode: "policy_autonomous",
        allow_auto_send: true,
        email_account_id: "acct-1",
      },
      roleKey: "owner",
      rolePermissions: ["*"],
      lead: validLead,
      message: {
        ...validMessage,
        body_text: "Please sign the attached MOU and review the $25,000 invoice.",
      },
      emailsSentInAssignment: 0,
      hasConnectedEmailAccount: true,
    });
    expect(sensitiveRes.decision).toBe("queue_approval");

    // Blocked domain or missing email is skipped
    const blockedRes = evaluateOutboundActionDecision({
      policy: { ...autoPolicy, blocked_domains: ["lagoonhospitals.com"] },
      assignment: {
        autonomy_mode: "policy_autonomous",
        allow_auto_send: true,
        email_account_id: "acct-1",
      },
      roleKey: "owner",
      rolePermissions: ["*"],
      lead: validLead,
      message: validMessage,
      emailsSentInAssignment: 0,
      hasConnectedEmailAccount: true,
    });
    expect(blockedRes.decision).toBe("skip");

    // Unverified email source queues for review
    const unverifiedRes = evaluateOutboundActionDecision({
      policy: autoPolicy,
      assignment: {
        autonomy_mode: "policy_autonomous",
        allow_auto_send: true,
        email_account_id: "acct-1",
      },
      roleKey: "owner",
      rolePermissions: ["*"],
      lead: { ...validLead, email_source: null },
      message: validMessage,
      emailsSentInAssignment: 0,
      hasConnectedEmailAccount: true,
    });
    expect(unverifiedRes.decision).toBe("queue_approval");
    expect(unverifiedRes.riskCategory).toBe("unverified_email_source");
  });

  it("detects sensitive escalation categories and opt-out requests", () => {
    const escalation = detectSensitiveEscalation(
      "We confirm partnership once you send wire transfer details and signed contract."
    );
    expect(escalation.isSensitive).toBe(true);
    expect(escalation.categories).toContain("financial_commitment");
    expect(escalation.categories).toContain("contract");
    expect(escalation.categories).toContain("partnership_confirmation");

    const optOut = detectSensitiveEscalation(
      "Please unsubscribe and remove me from your outreach list."
    );
    expect(optOut.isOptOut).toBe(true);
  });

  it("resolves search adapter priority with Gemini Google Search fallback", () => {
    const prevTavily = process.env.TAVILY_API_KEY;
    const prevSerper = process.env.SERPER_API_KEY;
    const prevGemini = process.env.GEMINI_API_KEY;
    try {
      delete process.env.TAVILY_API_KEY;
      delete process.env.SERPER_API_KEY;
      process.env.GEMINI_API_KEY = "test-gemini-key";
      expect(resolveConfiguredSearchAdapter()?.providerName).toBe(
        "gemini_google_search"
      );

      process.env.SERPER_API_KEY = "test-serper";
      expect(resolveConfiguredSearchAdapter()?.providerName).toBe("serper");

      process.env.TAVILY_API_KEY = "test-tavily";
      expect(resolveConfiguredSearchAdapter()?.providerName).toBe("tavily");
    } finally {
      if (prevTavily !== undefined) process.env.TAVILY_API_KEY = prevTavily;
      else delete process.env.TAVILY_API_KEY;
      if (prevSerper !== undefined) process.env.SERPER_API_KEY = prevSerper;
      else delete process.env.SERPER_API_KEY;
      if (prevGemini !== undefined) process.env.GEMINI_API_KEY = prevGemini;
      else delete process.env.GEMINI_API_KEY;
    }
  });
});
