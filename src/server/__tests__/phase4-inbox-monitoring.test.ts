import { describe, expect, it } from "@/test-utils/test-runner";
import { DEFAULT_AUTONOMY_POLICY_VALUES } from "@/server/autonomous/decision-engine";
import {
  decodePubSubPushNotification,
  encodeBase64Url,
  extractGmailMessageDetails,
} from "@/server/email/gmail-adapter";
import { evaluateInboundReplyPolicy } from "@/server/email/inbox-monitor";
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

describe("Phase 4 — Persistent Gmail Inbox Monitoring & Reply Policy", () => {
  it("decodes valid Google Pub/Sub Gmail push payloads and rejects malformed packets", () => {
    const encoded = Buffer.from(
      JSON.stringify({
        emailAddress: "Partnerships@MedixDeck.com",
        historyId: 987654321,
      }),
      "utf8"
    ).toString("base64");

    const decoded = decodePubSubPushNotification({
      message: {
        messageId: "pubsub-msg-001",
        data: encoded,
      },
      subscription: "projects/demo/subscriptions/gmail-push",
    });

    expect(decoded.pubsubMessageId).toBe("pubsub-msg-001");
    expect(decoded.emailAddress).toBe("partnerships@medixdeck.com");
    expect(decoded.historyId).toBe("987654321");

    expect(() => decodePubSubPushNotification({ message: {} })).toThrow();
  });

  it("extracts Message-ID, In-Reply-To, threadId, and body from Gmail API payload", () => {
    const details = extractGmailMessageDetails({
      id: "gmail-123",
      threadId: "thread-abc",
      payload: {
        headers: [
          { name: "From", value: "Dr. Ada Obi <ada@clinic.ng>" },
          { name: "To", value: "team@medixdeck.com" },
          { name: "Subject", value: "Re: MedixDeck Partnership" },
          { name: "Message-ID", value: "<msg-123@clinic.ng>" },
          { name: "In-Reply-To", value: "<orig-100@medixdeck.com>" },
        ],
        body: {
          data: encodeBase64Url("We would like to learn more about onboarding."),
        },
      },
    });

    expect(details.gmailMessageId).toBe("gmail-123");
    expect(details.gmailThreadId).toBe("thread-abc");
    expect(details.fromEmail).toBe("ada@clinic.ng");
    expect(details.messageIdHeader).toBe("<msg-123@clinic.ng>");
    expect(details.inReplyToHeader).toBe("<orig-100@medixdeck.com>");
    expect(details.bodyText).toContain("onboarding");
  });

  it("evaluates inbound reply policies deterministically across auto-reply, escalation, opt-out, and loop protection", () => {
    const common = {
      policy: BASE_POLICY,
      roleKey: "owner",
      rolePermissions: ["*"],
      senderEmail: "director@lagoonhospital.ng",
      subject: "Re: MedixDeck Clinical Integration",
      bodyText: "Thanks for reaching out. Could you share your product brochure?",
      sentiment: "info_request" as const,
      intent: "Requesting product information",
      recommendedAction: "Send overview deck and schedule intro",
      recommendedDraftSubject: "Re: MedixDeck Clinical Integration",
      recommendedDraftBody: "Thank you for your reply. Please find attached our overview.",
      autoRepliesAlreadySentInThread: 0,
      hasConnectedEmailAccount: true,
      isMatchedCampaignOrAssignment: true,
    };

    // 1. Supervised mode queues routine enquiry for human approval
    expect(evaluateInboundReplyPolicy(common).action).toBe("queue_approval");

    // 2. Policy-autonomous + allow_autonomous_routine_reply auto-replies cleanly
    const autoPolicy: AutonomyPolicyRecord = {
      ...BASE_POLICY,
      mode: "policy_autonomous",
      allow_autonomous_routine_reply: true,
    };
    expect(
      evaluateInboundReplyPolicy({ ...common, policy: autoPolicy }).action
    ).toBe("auto_reply");

    // 3. Sensitive financial/contractual content always escalates even under autonomous policy
    expect(
      evaluateInboundReplyPolicy({
        ...common,
        policy: autoPolicy,
        bodyText:
          "Please send your signed MOU contract and bank account wire transfer invoice.",
      }).action
    ).toBe("escalate");

    // 4. Objection sentiment always escalates
    expect(
      evaluateInboundReplyPolicy({
        ...common,
        policy: autoPolicy,
        sentiment: "objection",
      }).action
    ).toBe("escalate");

    // 5. Negative or opt-out halts outreach & follow-ups
    expect(
      evaluateInboundReplyPolicy({
        ...common,
        policy: autoPolicy,
        sentiment: "negative",
        bodyText: "Please unsubscribe me from further outreach.",
      }).action
    ).toBe("opt_out_halt");

    // 6. Auto-reply thread cap (>= 2) prevents email loops
    expect(
      evaluateInboundReplyPolicy({
        ...common,
        policy: autoPolicy,
        autoRepliesAlreadySentInThread: 2,
      }).action
    ).toBe("escalate");

    // 7. Automated no-reply addresses never trigger outbound replies
    expect(
      evaluateInboundReplyPolicy({
        ...common,
        policy: autoPolicy,
        senderEmail: "no-reply@hospital-system.ng",
      }).action
    ).toBe("record_only");

    // 8. Unmatched non-campaign inbox mail is recorded without auto-reply
    expect(
      evaluateInboundReplyPolicy({
        ...common,
        policy: autoPolicy,
        isMatchedCampaignOrAssignment: false,
      }).action
    ).toBe("record_only");
  });
});
