import type {
  OutreachMessageRecord,
  PlaybookStageRecord,
} from "@/types/platform";

export interface StageBlueprint {
  stage_order: number;
  stage_key: string;
  name: string;
  instructions: string;
  requires_approval: boolean;
}

export function buildDefaultCampaignStages(
  playbookStages?: PlaybookStageRecord[]
): StageBlueprint[] {
  if (playbookStages && playbookStages.length > 0) {
    return playbookStages.map((s) => ({
      stage_order: s.stage_order,
      stage_key: s.stage_key,
      name: s.name,
      instructions: s.instructions,
      requires_approval: s.requires_approval,
    }));
  }

  return [
    {
      stage_order: 1,
      stage_key: "initial_outreach",
      name: "Initial Outreach",
      instructions:
        "Draft a personalised, evidence-backed introduction for human review. Never fabricate metrics or partnerships.",
      requires_approval: true,
    },
    {
      stage_order: 2,
      stage_key: "follow_up",
      name: "Follow-Up",
      instructions:
        "Send a concise follow-up if no reply is received within 3–5 business days, referencing specific relevance.",
      requires_approval: true,
    },
    {
      stage_order: 3,
      stage_key: "interest_qualification",
      name: "Interest & Discovery",
      instructions:
        "Handle questions, objections, or information requests. Preserve distinction between expressed interest and confirmed partnership.",
      requires_approval: true,
    },
    {
      stage_order: 4,
      stage_key: "confirmed_next_steps",
      name: "Confirmed Next Steps",
      instructions:
        "Confirm formal scheduling or partnership terms only after explicit human approval and verified lead commitment.",
      requires_approval: true,
    },
  ];
}

export type SendPreconditionResult =
  | { ok: true }
  | { ok: false; code: "ALREADY_SENT" | "NOT_APPROVED" | "MISSING_RECIPIENT" | "INVALID_DIRECTION" | "MISSING_CONFIRMATION" | "MISSING_IDEMPOTENCY_KEY"; reason: string };

export function evaluateSendPreconditions(params: {
  message: Pick<
    OutreachMessageRecord,
    "direction" | "status" | "approved_at" | "recipient_email" | "gmail_message_id"
  >;
  confirmSend: boolean;
  idempotencyKey: string;
}): SendPreconditionResult {
  if (!params.confirmSend) {
    return {
      ok: false,
      code: "MISSING_CONFIRMATION",
      reason: "Explicit human confirmation (confirm_send: true) is required before sending any email.",
    };
  }
  if (!params.idempotencyKey || params.idempotencyKey.trim().length < 8) {
    return {
      ok: false,
      code: "MISSING_IDEMPOTENCY_KEY",
      reason: "A valid idempotency_key (>= 8 chars) is required to prevent duplicate sends.",
    };
  }
  if (params.message.direction !== "outbound") {
    return {
      ok: false,
      code: "INVALID_DIRECTION",
      reason: "Only outbound outreach messages can be sent.",
    };
  }
  if (params.message.status === "sent" || params.message.gmail_message_id) {
    return {
      ok: false,
      code: "ALREADY_SENT",
      reason: "This outreach message has already been sent via Gmail.",
    };
  }
  if (params.message.status !== "approved" && !params.message.approved_at) {
    return {
      ok: false,
      code: "NOT_APPROVED",
      reason: "Message must be explicitly approved by a human reviewer before sending.",
    };
  }
  if (!params.message.recipient_email || !params.message.recipient_email.includes("@")) {
    return {
      ok: false,
      code: "MISSING_RECIPIENT",
      reason: "A valid recipient email address is required before sending.",
    };
  }
  return { ok: true };
}
