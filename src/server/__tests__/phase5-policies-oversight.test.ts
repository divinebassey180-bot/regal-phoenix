import { describe, expect, it } from "@/test-utils/test-runner";
import {
  batchDecideApprovalSchema,
  decideApprovalSchema,
  updateAutonomyPolicySchema,
} from "@/lib/validation/autonomous";
import {
  ALL_APPROVAL_REQUIRED_CATEGORIES,
  assertAutonomousActionAllowed,
  DEFAULT_AUTONOMY_POLICY_VALUES,
  detectSensitiveEscalation,
  evaluateOutboundActionDecision,
  validateOutreachRecipient,
} from "@/server/autonomous/decision-engine";
import type { AutonomyPolicyRecord } from "@/types/platform";

const BASE_POLICY: AutonomyPolicyRecord = {
  id: "pol-p5-1",
  organisation_id: "org-medixdeck",
  project_id: null,
  ...DEFAULT_AUTONOMY_POLICY_VALUES,
  updated_by: null,
  created_at: "2027-01-01T00:00:00Z",
  updated_at: "2027-01-01T00:00:00Z",
};

describe("Phase 5 Autonomy Policies and Human Oversight", () => {
  it("validates single edit-before-approve, batch oversight, and policy guardrail schemas", () => {
    const editedDecision = decideApprovalSchema.safeParse({
      decision: "approved",
      executeNow: true,
      note: "Verified recipient and updated greeting.",
      editedSubject: "Partnership Proposal: MedixDeck x Hospital Network",
      editedBodyText:
        "Dear Dr. Adeyemi,\n\nWe would welcome an exploratory call next week.",
    });
    expect(editedDecision.success).toBe(true);

    const batchValid = batchDecideApprovalSchema.safeParse({
      approvalIds: [
        "11111111-1111-4111-8111-111111111111",
        "22222222-2222-4222-8222-222222222222",
      ],
      decision: "approved",
      executeNow: true,
    });
    expect(batchValid.success).toBe(true);

    const batchEmpty = batchDecideApprovalSchema.safeParse({
      approvalIds: [],
      decision: "rejected",
    });
    expect(batchEmpty.success).toBe(false);

    const policyUpdate = updateAutonomyPolicySchema.safeParse({
      projectId: "33333333-3333-4333-8333-333333333333",
      mode: "policy_autonomous",
      max_emails_per_day: 25,
      max_followups_per_lead: 2,
      allowed_recipient_domains: ["lagoshealth.gov.ng", "clinic.ng"],
      require_human_approval_for: [...ALL_APPROVAL_REQUIRED_CATEGORIES],
    });
    expect(policyUpdate.success).toBe(true);
  });

  it("validates outreach recipients against syntax, reserved TLDs, synthetic domains, blocklists, and allowlists", () => {
    expect(validateOutreachRecipient({ email: "" }).valid).toBe(false);
    expect(validateOutreachRecipient({ email: "not-an-email" }).code).toBe(
      "INVALID_FORMAT"
    );
    expect(
      validateOutreachRecipient({ email: "cto@service.internal" }).code
    ).toBe("RESERVED_DOMAIN");
    expect(validateOutreachRecipient({ email: "ceo@example.com" }).code).toBe(
      "SYNTHETIC_OR_DISPOSABLE_DOMAIN"
    );
    expect(
      validateOutreachRecipient({
        email: "ceo@example.com",
        allowedDomains: ["example.com"],
      }).valid
    ).toBe(true);
    expect(
      validateOutreachRecipient({
        email: "info@competitor.ng",
        blockedDomains: ["competitor.ng"],
      }).code
    ).toBe("BLOCKED_DOMAIN");
    expect(
      validateOutreachRecipient({
        email: "partner@otherclinic.ng",
        allowedDomains: ["luth.org.ng"],
      }).code
    ).toBe("NOT_IN_ALLOWLIST");
    expect(
      validateOutreachRecipient({
        email: "  Partnerships@LUTH.org.ng ",
        allowedDomains: ["luth.org.ng"],
      })
    ).toEqual({
      valid: true,
      normalized: "partnerships@luth.org.ng",
    });
  });

  it("enforces deterministic RBAC and policy action gates", () => {
    expect(
      assertAutonomousActionAllowed({
        policy: { ...BASE_POLICY, mode: "manual_only" },
        actionClass: "research",
        roleKey: "owner",
        rolePermissions: ["*"],
      }).allowed
    ).toBe(false);

    expect(
      assertAutonomousActionAllowed({
        policy: { ...BASE_POLICY, mode: "policy_autonomous" },
        actionClass: "outreach_send",
        roleKey: "viewer",
        rolePermissions: ["documents.read"],
      }).allowed
    ).toBe(false);

    expect(
      assertAutonomousActionAllowed({
        policy: {
          ...BASE_POLICY,
          mode: "policy_autonomous",
          allow_autonomous_outreach_send: true,
          allow_autonomous_followup: false,
        },
        actionClass: "followup_send",
        roleKey: "admin",
        rolePermissions: ["campaigns.send", "leads.manage"],
      }).allowed
    ).toBe(false);

    expect(
      assertAutonomousActionAllowed({
        policy: {
          ...BASE_POLICY,
          mode: "policy_autonomous",
          allow_autonomous_followup: true,
        },
        actionClass: "followup_send",
        roleKey: "member",
        rolePermissions: ["campaigns.send"],
      }).allowed
    ).toBe(true);
  });

  it("detects all consequential escalation categories and opt-outs deterministically", () => {
    const financial = detectSensitiveEscalation(
      "Please send an invoice and bank account details for wire transfer."
    );
    expect(financial.isSensitive).toBe(true);
    expect(financial.categories).toContain("financial_commitment");

    const contract = detectSensitiveEscalation(
      "Attached is our signed Memorandum of Understanding for review."
    );
    expect(contract.categories).toContain("contract");

    const legal = detectSensitiveEscalation(
      "Our legal attorney requested a GDPR & NDPR compliance audit."
    );
    expect(legal.categories).toContain("legal_obligation");

    const negotiation = detectSensitiveEscalation(
      "We propose a 12% revenue share and exclusive rights counter-offer."
    );
    expect(negotiation.categories).toContain("significant_negotiation");

    const disclosure = detectSensitiveEscalation(
      "Please share your patient data schema and production API key."
    );
    expect(disclosure.categories).toContain("sensitive_disclosure");

    const unusual = detectSensitiveEscalation(
      "Can you bypass procurement and reach us on WhatsApp only?"
    );
    expect(unusual.categories).toContain("unusual_request");

    const highImpact = detectSensitiveEscalation(
      "We want to coordinate a joint public announcement and national rollout."
    );
    expect(highImpact.categories).toContain("high_impact_decision");

    const optOut = detectSensitiveEscalation(
      "Please unsubscribe me and do not contact this address again."
    );
    expect(optOut.isOptOut).toBe(true);
  });

  it("enforces org-wide daily rate limits, follow-up toggles, and domain restrictions in outbound decisions", () => {
    const baseInput = {
      policy: {
        ...BASE_POLICY,
        mode: "policy_autonomous" as const,
        allow_autonomous_outreach_send: true,
        allow_autonomous_followup: false,
        max_emails_per_day: 10,
      },
      assignment: {
        autonomy_mode: "policy_autonomous" as const,
        allow_auto_send: true,
        email_account_id: "acct-1",
      },
      roleKey: "admin",
      rolePermissions: ["campaigns.send"],
      lead: {
        company_name: "Lagos Health Systems",
        public_email: "partnerships@lagoshealth.ng",
        email_source: "https://lagoshealth.ng/contact",
        confidence: 0.9,
        compatibility_score: 88,
        verification_status: "verified" as const,
      },
      message: {
        subject: "Clinical documentation partnership",
        body_text: "Hello Lagos Health team, we would love to connect.",
        recipient_email: "partnerships@lagoshealth.ng",
      },
      emailsSentInAssignment: 1,
      emailsSentTodayInOrg: 9,
      hasConnectedEmailAccount: true,
    };

    // Under daily cap -> executes
    expect(evaluateOutboundActionDecision(baseInput).decision).toBe(
      "execute_now"
    );

    // At daily cap -> queues for approval with org_daily_rate_limit
    const atDailyCap = evaluateOutboundActionDecision({
      ...baseInput,
      emailsSentTodayInOrg: 10,
    });
    expect(atDailyCap.decision).toBe("queue_approval");
    expect(atDailyCap.riskCategory).toBe("org_daily_rate_limit");

    // Follow-up respects allow_autonomous_followup=false even when outreach auto-send is true
    const followupBlocked = evaluateOutboundActionDecision({
      ...baseInput,
      actionClass: "followup_send",
    });
    expect(followupBlocked.decision).toBe("queue_approval");
    expect(followupBlocked.riskCategory).toBe("external_outreach_send");
    expect(followupBlocked.reason.toLowerCase()).toContain("follow-up");

    // Follow-up executes when allow_autonomous_followup=true
    const followupAllowed = evaluateOutboundActionDecision({
      ...baseInput,
      actionClass: "followup_send",
      policy: {
        ...baseInput.policy,
        allow_autonomous_followup: true,
      },
    });
    expect(followupAllowed.decision).toBe("execute_now");

    // Outside allowed_recipient_domains -> skipped
    const outsideAllowlist = evaluateOutboundActionDecision({
      ...baseInput,
      policy: {
        ...baseInput.policy,
        allowed_recipient_domains: ["approved-hospital.ng"],
      },
    });
    expect(outsideAllowlist.decision).toBe("skip");
    expect(outsideAllowlist.riskCategory).toBe("not_in_allowlist");
  });
});
