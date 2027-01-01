import { beforeEach, describe, expect, it } from "@/test-utils/test-runner";
import {
  checkOrganisationRateLimit,
  resetRateLimiterForTests,
  routeModelForTask,
} from "../gemini/service";
import {
  assertPlaybookActionAllowed,
  validateStageTransition,
} from "../playbooks/engine";
import type { PlaybookStageRecord } from "../../types/platform";

const MEDIX_STAGES: PlaybookStageRecord[] = [
  {
    id: "s1",
    organisation_id: "org1",
    playbook_version_id: "v1",
    stage_order: 1,
    stage_key: "research_qualification",
    name: "Research & Qualification",
    instructions: "Verify clinic.",
    required_inputs: ["company_name"],
    allowed_actions: ["research_company"],
    prohibited_actions: ["claim_partnership"],
    requires_approval: false,
    completion_conditions: [],
    branch_rules: {
      positive: { next_stage: "connection_accepted", guidance: "Proceed." },
      negative: { next_stage: "halted", guidance: "Stop." },
    },
    created_at: "",
    updated_at: "",
  },
  {
    id: "s2",
    organisation_id: "org1",
    playbook_version_id: "v1",
    stage_order: 2,
    stage_key: "connection_accepted",
    name: "Connection Accepted",
    instructions: "Educational outreach only.",
    required_inputs: ["contact_acknowledged"],
    allowed_actions: ["send_intro_context"],
    prohibited_actions: ["claim_confirmed_partnership", "send_contract"],
    requires_approval: false,
    completion_conditions: [],
    branch_rules: {
      positive: { next_stage: "expressed_interest", guidance: "Advance." },
      negative: { next_stage: "halted", guidance: "Archive." },
    },
    created_at: "",
    updated_at: "",
  },
  {
    id: "s3",
    organisation_id: "org1",
    playbook_version_id: "v1",
    stage_order: 3,
    stage_key: "expressed_interest",
    name: "Expressed Interest",
    instructions: "Scope pilot.",
    required_inputs: ["interest_evidence"],
    allowed_actions: ["prepare_pilot_scope"],
    prohibited_actions: ["claim_confirmed_partnership"],
    requires_approval: true,
    completion_conditions: [],
    branch_rules: {
      positive: { next_stage: "confirmed_partnership", guidance: "Confirm." },
      request_for_information: {
        next_stage: "expressed_interest",
        guidance: "Provide grounded info.",
      },
    },
    created_at: "",
    updated_at: "",
  },
  {
    id: "s4",
    organisation_id: "org1",
    playbook_version_id: "v1",
    stage_order: 4,
    stage_key: "confirmed_partnership",
    name: "Confirmed Partnership",
    instructions: "Signed partnership.",
    required_inputs: ["signed_agreement_ref"],
    allowed_actions: ["onboarding_kickoff"],
    prohibited_actions: [],
    requires_approval: true,
    completion_conditions: [],
    branch_rules: {},
    created_at: "",
    updated_at: "",
  },
];

describe("Phase 3 Central Gemini routing and rate limiter", () => {
  beforeEach(() => {
    resetRateLimiterForTests();
  });

  it("routes tasks to economical vs reasoning/frontier models", () => {
    expect(routeModelForTask("classification")).toBe("gemini-3.5-flash-lite");
    expect(routeModelForTask("chat_routine")).toBe("gemini-helium");
    expect(routeModelForTask("grant_answer")).toBe("gemini-4-neon");
    expect(routeModelForTask("consistency_audit")).toBe("gemini-4-carbon");
    expect(routeModelForTask("chat_routine", "frontier")).toBe(
      "gemini-4-carbon"
    );
  });

  it("enforces per-organisation burst rate limiting", () => {
    for (let i = 0; i < 3; i++) {
      expect(checkOrganisationRateLimit("org-rate", 3).allowed).toBe(true);
    }
    const blocked = checkOrganisationRateLimit("org-rate", 3);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterMs).toBeGreaterThan(0);
    // Different org remains unaffected
    expect(checkOrganisationRateLimit("org-other", 3).allowed).toBe(true);
  });
});

describe("Phase 3 MedixDeck Playbook Stage-Gate Engine", () => {
  it("prohibits partnership claims during connection_accepted", () => {
    const res = assertPlaybookActionAllowed(
      MEDIX_STAGES[1],
      "claim_confirmed_partnership"
    );
    expect(res.allowed).toBe(false);
  });

  it("blocks skipping connection_accepted directly to confirmed_partnership", () => {
    const res = validateStageTransition({
      stages: MEDIX_STAGES,
      currentStage: MEDIX_STAGES[1],
      targetStageKey: "confirmed_partnership",
      stageData: { contact_acknowledged: "yes" },
      hasHumanApproval: true,
      isAiActor: false,
    });
    expect(res.allowed).toBe(false);
    expect(res.reason).toContain("Cannot skip intermediate stage");
  });

  it("blocks advancing when required stage inputs are missing", () => {
    const res = validateStageTransition({
      stages: MEDIX_STAGES,
      currentStage: MEDIX_STAGES[1],
      scenario: "positive",
      stageData: {},
      hasHumanApproval: false,
      isAiActor: false,
    });
    expect(res.allowed).toBe(false);
    expect(res.missingInputs).toContain("contact_acknowledged");
  });

  it("prevents AI from bypassing human approval gate into confirmed_partnership", () => {
    const aiAttempt = validateStageTransition({
      stages: MEDIX_STAGES,
      currentStage: MEDIX_STAGES[2],
      scenario: "positive",
      stageData: { interest_evidence: "Requested pilot" },
      hasHumanApproval: true,
      isAiActor: true,
    });
    expect(aiAttempt.allowed).toBe(false);
    expect(aiAttempt.nextStatus).toBe("awaiting_approval");
  });

  it("allows expressed_interest -> confirmed_partnership with inputs and human approval", () => {
    const humanApproved = validateStageTransition({
      stages: MEDIX_STAGES,
      currentStage: MEDIX_STAGES[2],
      scenario: "positive",
      stageData: { interest_evidence: "Signed pilot LOI" },
      hasHumanApproval: true,
      isAiActor: false,
    });
    expect(humanApproved.allowed).toBe(true);
    expect(humanApproved.nextStage?.stage_key).toBe("confirmed_partnership");
  });

  it("routes negative scenario cleanly to halted", () => {
    const halted = validateStageTransition({
      stages: MEDIX_STAGES,
      currentStage: MEDIX_STAGES[1],
      scenario: "negative",
      stageData: { contact_acknowledged: "yes" },
      hasHumanApproval: false,
      isAiActor: false,
    });
    expect(halted.allowed).toBe(true);
    expect(halted.nextStatus).toBe("halted");
  });
});
