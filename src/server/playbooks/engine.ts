import type {
  PlaybookScenario,
  PlaybookStageRecord,
} from "@/types/platform";

export interface StageTransitionResult {
  allowed: boolean;
  reason?: string;
  nextStage: PlaybookStageRecord | null;
  nextStatus: "in_progress" | "awaiting_approval" | "completed" | "halted";
  missingInputs: string[];
}

export function assertPlaybookActionAllowed(
  stage: PlaybookStageRecord,
  actionName: string
): { allowed: boolean; reason?: string } {
  const prohibited = new Set(stage.prohibited_actions ?? []);
  if (prohibited.has(actionName)) {
    return {
      allowed: false,
      reason: `Action "${actionName}" is explicitly prohibited in stage "${stage.name}" (${stage.stage_key}).`,
    };
  }

  if (
    stage.allowed_actions &&
    stage.allowed_actions.length > 0 &&
    !stage.allowed_actions.includes(actionName)
  ) {
    return {
      allowed: false,
      reason: `Action "${actionName}" is not in the allowed actions list for stage "${stage.name}".`,
    };
  }

  return { allowed: true };
}

export function findMissingStageInputs(
  stage: PlaybookStageRecord,
  stageData: Record<string, unknown>
): string[] {
  const missing: string[] = [];
  for (const key of stage.required_inputs ?? []) {
    const val = stageData[key];
    if (
      val === undefined ||
      val === null ||
      (typeof val === "string" && val.trim().length === 0)
    ) {
      missing.push(key);
    }
  }
  return missing;
}

export function validateStageTransition(params: {
  stages: PlaybookStageRecord[];
  currentStage: PlaybookStageRecord;
  targetStageKey?: string;
  scenario?: PlaybookScenario;
  stageData: Record<string, unknown>;
  hasHumanApproval: boolean;
  isAiActor: boolean;
}): StageTransitionResult {
  const ordered = [...params.stages].sort(
    (a, b) => a.stage_order - b.stage_order
  );

  // Determine target stage from explicit branch scenario or targetStageKey
  let resolvedTargetKey = params.targetStageKey;
  if (!resolvedTargetKey && params.scenario) {
    const rule = params.currentStage.branch_rules?.[params.scenario];
    if (rule?.next_stage) {
      resolvedTargetKey = rule.next_stage;
    }
  }

  if (!resolvedTargetKey) {
    const nextSequential = ordered.find(
      (s) => s.stage_order === params.currentStage.stage_order + 1
    );
    if (!nextSequential) {
      // Completing final stage
      const missing = findMissingStageInputs(
        params.currentStage,
        params.stageData
      );
      if (missing.length > 0) {
        return {
          allowed: false,
          reason: `Missing required inputs for "${params.currentStage.name}": ${missing.join(", ")}`,
          nextStage: params.currentStage,
          nextStatus: "in_progress",
          missingInputs: missing,
        };
      }
      if (params.currentStage.requires_approval && !params.hasHumanApproval) {
        return {
          allowed: false,
          reason: `Stage "${params.currentStage.name}" requires explicit human approval before completion.`,
          nextStage: params.currentStage,
          nextStatus: "awaiting_approval",
          missingInputs: [],
        };
      }
      return {
        allowed: true,
        nextStage: params.currentStage,
        nextStatus: "completed",
        missingInputs: [],
      };
    }
    resolvedTargetKey = nextSequential.stage_key;
  }

  if (resolvedTargetKey === "halted") {
    return {
      allowed: true,
      nextStage: params.currentStage,
      nextStatus: "halted",
      missingInputs: [],
    };
  }

  const targetStage = ordered.find((s) => s.stage_key === resolvedTargetKey);
  if (!targetStage) {
    return {
      allowed: false,
      reason: `Target stage "${resolvedTargetKey}" does not exist in this playbook version.`,
      nextStage: null,
      nextStatus: "in_progress",
      missingInputs: [],
    };
  }

  // Prevent skipping stages forward (e.g. connection_accepted -> confirmed_partnership)
  if (
    targetStage.stage_order > params.currentStage.stage_order + 1 &&
    targetStage.stage_key !==
      params.currentStage.branch_rules?.[params.scenario ?? "positive"]
        ?.next_stage
  ) {
    return {
      allowed: false,
      reason: `Cannot skip intermediate stage(s) from "${params.currentStage.name}" directly to "${targetStage.name}".`,
      nextStage: null,
      nextStatus: "in_progress",
      missingInputs: [],
    };
  }

  // Enforce required inputs on current stage before advancing forward
  if (targetStage.stage_order > params.currentStage.stage_order) {
    const missing = findMissingStageInputs(
      params.currentStage,
      params.stageData
    );
    if (missing.length > 0) {
      return {
        allowed: false,
        reason: `Missing required inputs to leave "${params.currentStage.name}": ${missing.join(", ")}`,
        nextStage: params.currentStage,
        nextStatus: "in_progress",
        missingInputs: missing,
      };
    }
  }

  // Enforce human approval gates (AI must never bypass approval gates or confirmed_partnership)
  const needsApprovalGate =
    (params.currentStage.requires_approval &&
      targetStage.stage_order > params.currentStage.stage_order) ||
    targetStage.stage_key === "confirmed_partnership" ||
    (targetStage.requires_approval &&
      targetStage.stage_order > params.currentStage.stage_order);

  if (needsApprovalGate && (params.isAiActor || !params.hasHumanApproval)) {
    return {
      allowed: false,
      reason: params.isAiActor
        ? `AI is prohibited from bypassing human approval gate for "${targetStage.name}".`
        : `Transition to "${targetStage.name}" requires explicit human approval.`,
      nextStage: params.currentStage,
      nextStatus: "awaiting_approval",
      missingInputs: [],
    };
  }

  return {
    allowed: true,
    nextStage: targetStage,
    nextStatus: "in_progress",
    missingInputs: [],
  };
}
