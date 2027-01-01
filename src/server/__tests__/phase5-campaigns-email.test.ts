import { describe, expect, it } from "@/test-utils/test-runner";
import {
  buildMimeEmail,
  buildGoogleOAuthUrl,
  decodeBase64Url,
  extractEmailAddress,
  extractGmailMessageDetails,
  getGoogleOAuthReadiness,
  GoogleOAuthConfigError,
} from "@/server/email/gmail-adapter";
import {
  buildDefaultCampaignStages,
  evaluateSendPreconditions,
} from "@/server/campaigns/guardrails";
import { getLarkAdapter } from "@/server/integrations/lark";
import { confirmSendMessageSchema } from "@/lib/validation/phase5";

describe("Phase 5: Gmail Adapter & MIME Security", () => {
  it("builds RFC2822 MIME message and strips header injection CRLF", () => {
    const raw = buildMimeEmail({
      from: "ops@medixdeck.io",
      to: "lead@hospital.org\r\nBcc: attacker@evil.com",
      subject: "Pilot\nX-Injected: yes",
      bodyText: "Hello team,\n\nSharing our overview.",
    });

    const decoded = decodeBase64Url(raw);
    expect(decoded).toContain("From: ops@medixdeck.io");
    expect(decoded).toContain("To: lead@hospital.org Bcc: attacker@evil.com");
    expect(decoded).not.toContain("\r\nBcc:");
    expect(decoded).not.toContain("\nX-Injected:");
    expect(decoded).toContain("Hello team,\n\nSharing our overview.");
  });

  it("extracts normalized sender and body from Gmail API payload", () => {
    const encodedBody = Buffer.from("We would love a clinical demo next week.", "utf8")
      .toString("base64")
      .replace(/\+/g, "-")
      .replace(/\//g, "_");

    const parsed = extractGmailMessageDetails({
      id: "msg_123",
      threadId: "thr_456",
      internalDate: "1767200000000",
      payload: {
        mimeType: "multipart/alternative",
        headers: [
          { name: "From", value: "Dr. Ada <Ada@Hospital.ORG>" },
          { name: "To", value: "team@medixdeck.io" },
          { name: "Subject", value: "Re: MedixDeck Pilot" },
        ],
        parts: [
          {
            mimeType: "text/plain",
            body: { data: encodedBody },
          },
        ],
      },
    });

    expect(parsed.fromEmail).toBe("ada@hospital.org");
    expect(parsed.subject).toBe("Re: MedixDeck Pilot");
    expect(parsed.bodyText).toBe("We would love a clinical demo next week.");
    expect(extractEmailAddress("Partner <hello@dovoix.org>")).toBe("hello@dovoix.org");
  });

  it("honestly reports missing Google OAuth env credentials", () => {
    const prevId = process.env.GOOGLE_CLIENT_ID;
    const prevSecret = process.env.GOOGLE_CLIENT_SECRET;
    delete process.env.GOOGLE_CLIENT_ID;
    delete process.env.GOOGLE_CLIENT_SECRET;

    try {
      const readiness = getGoogleOAuthReadiness("https://app.example.com");
      expect(readiness.configured).toBe(false);
      expect(readiness.missing).toContain("GOOGLE_CLIENT_ID");
      expect(readiness.missing).toContain("GOOGLE_CLIENT_SECRET");
      expect(readiness.redirectUri).toBe(
        "https://app.example.com/api/auth/google/callback"
      );

      expect(() =>
        buildGoogleOAuthUrl({
          state: "test-state",
          redirectUri: readiness.redirectUri,
        })
      ).toThrow(GoogleOAuthConfigError);
    } finally {
      if (prevId !== undefined) process.env.GOOGLE_CLIENT_ID = prevId;
      if (prevSecret !== undefined) process.env.GOOGLE_CLIENT_SECRET = prevSecret;
    }
  });
});

describe("Phase 5: Send Confirmation, Idempotency & Stage Guardrails", () => {
  it("rejects unconfirmed sends, unapproved drafts, and already-sent messages", () => {
    const baseMsg = {
      direction: "outbound" as const,
      status: "approved" as const,
      approved_at: new Date().toISOString(),
      recipient_email: "partner@hospital.org",
      gmail_message_id: null,
    };

    expect(
      evaluateSendPreconditions({
        message: baseMsg,
        confirmSend: false,
        idempotencyKey: "12345678-key",
      })
    ).toMatchObject({ ok: false, code: "MISSING_CONFIRMATION" });

    expect(
      evaluateSendPreconditions({
        message: { ...baseMsg, status: "draft", approved_at: null },
        confirmSend: true,
        idempotencyKey: "12345678-key",
      })
    ).toMatchObject({ ok: false, code: "NOT_APPROVED" });

    expect(
      evaluateSendPreconditions({
        message: { ...baseMsg, status: "sent", gmail_message_id: "gm_1" },
        confirmSend: true,
        idempotencyKey: "12345678-key",
      })
    ).toMatchObject({ ok: false, code: "ALREADY_SENT" });

    expect(
      evaluateSendPreconditions({
        message: { ...baseMsg, recipient_email: null },
        confirmSend: true,
        idempotencyKey: "12345678-key",
      })
    ).toMatchObject({ ok: false, code: "MISSING_RECIPIENT" });

    expect(
      evaluateSendPreconditions({
        message: baseMsg,
        confirmSend: true,
        idempotencyKey: "valid-idempotency-key-001",
      })
    ).toEqual({ ok: true });
  });

  it("enforces confirm_send: true at Zod validation boundary", () => {
    const bad = confirmSendMessageSchema.safeParse({
      action: "send",
      emailAccountId: "00000000-0000-4000-8000-000000000001",
      confirm_send: false,
      idempotency_key: "key-12345678",
    });
    expect(bad.success).toBe(false);

    const good = confirmSendMessageSchema.safeParse({
      action: "send",
      emailAccountId: "00000000-0000-4000-8000-000000000001",
      confirm_send: true,
      idempotency_key: "key-12345678",
    });
    expect(good.success).toBe(true);
  });

  it("provides default 4-stage campaign blueprint preserving approval gates", () => {
    const stages = buildDefaultCampaignStages();
    expect(stages).toHaveLength(4);
    expect(stages.every((s) => s.requires_approval)).toBe(true);
    expect(stages[0].stage_key).toBe("initial_outreach");
  });
});

describe("Phase 5: Extensible Lark Adapter Boundary", () => {
  it("reports disconnected and unimplemented honestly without faking sends", async () => {
    const lark = getLarkAdapter();
    const status = await lark.getStatus("org-1");
    expect(status.connected).toBe(false);
    expect(status.implemented).toBe(false);

    const res = await lark.sendMessage({
      organisationId: "org-1",
      recipientId: "ou_123",
      title: "Test",
      content: "Hello",
    });
    expect(res.sent).toBe(false);
  });
});
