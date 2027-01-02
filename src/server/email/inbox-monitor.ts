import type { SupabaseClient, User } from "@supabase/supabase-js";
import { mergeThemeWithDefaults } from "@/lib/theme/tokens";
import type { WorkspaceContext } from "@/server/auth/context";
import {
  approveOutreachMessage,
  processInboundEmail,
  sendOutreachMessageConfirmed,
} from "@/server/campaigns/service";
import {
  detectSensitiveEscalation,
  getEffectiveAutonomyPolicy,
} from "@/server/autonomous/decision-engine";
import {
  getGmailMessage,
  getGmailProfile,
  getValidGmailAccessToken,
  HistoryIdExpiredError,
  listGmailHistoryMessages,
  listInboundGmailMessages,
  stopGmailWatch,
  watchGmailInbox,
  extractGmailMessageDetails,
  type DecodedGmailPushPayload,
} from "@/server/email/gmail-adapter";
import { recordActivityLog, recordAuditLog } from "@/server/security/audit";
import { hasPermission } from "@/server/security/rbac";
import type {
  AutonomyPolicyRecord,
  EmailAccountRecord,
  EmailEventRecord,
  GmailWatchSubscriptionRecord,
  InboundSentiment,
  Organisation,
  Profile,
  Role,
} from "@/types/platform";

const AUTOMATED_SENDER_PATTERN =
  /^(noreply|no-reply|mailer-daemon|postmaster|bounce|notifications?|donotreply)@/i;

export interface InboundReplyPolicyDecision {
  action:
    | "auto_reply"
    | "queue_approval"
    | "escalate"
    | "opt_out_halt"
    | "record_only";
  riskCategory: string;
  reason: string;
}

/**
 * Deterministic policy evaluator for incoming emails.
 * Protects against auto-responder loops, opt-out violations, and unapproved commitments.
 */
export function evaluateInboundReplyPolicy(params: {
  policy: AutonomyPolicyRecord;
  roleKey: string;
  rolePermissions: readonly string[];
  senderEmail: string;
  subject: string;
  bodyText: string;
  sentiment: InboundSentiment;
  intent: string;
  recommendedAction: string;
  recommendedDraftSubject: string;
  recommendedDraftBody: string;
  autoRepliesAlreadySentInThread: number;
  hasConnectedEmailAccount: boolean;
  isMatchedCampaignOrAssignment: boolean;
}): InboundReplyPolicyDecision {
  const sender = params.senderEmail.trim().toLowerCase();
  if (!sender || AUTOMATED_SENDER_PATTERN.test(sender)) {
    return {
      action: "record_only",
      riskCategory: "automated_sender",
      reason: `Automated or no-reply sender (${sender}); recorded without generating outbound reply.`,
    };
  }

  const combinedText = [
    params.subject,
    params.bodyText,
    params.intent,
    params.recommendedAction,
    params.recommendedDraftSubject,
    params.recommendedDraftBody,
  ].join("\n");

  const escalation = detectSensitiveEscalation(combinedText);
  if (params.sentiment === "negative" || escalation.isOptOut) {
    return {
      action: "opt_out_halt",
      riskCategory: "opt_out_or_negative",
      reason: `Negative or opt-out response detected from ${sender}; follow-ups halted and no reply queued.`,
    };
  }

  if (escalation.isSensitive || params.sentiment === "objection") {
    return {
      action: "escalate",
      riskCategory: escalation.categories[0] ?? "objection_escalation",
      reason: escalation.isSensitive
        ? `Sensitive topic (${escalation.categories.join(", ")}) requires human approval.`
        : "Prospect raised an objection requiring human review before responding.",
    };
  }

  if (!params.isMatchedCampaignOrAssignment) {
    return {
      action: "record_only",
      riskCategory: "unmatched_inbox_message",
      reason:
        "Message is not tied to an active LeadHuntr X campaign or assignment thread; classified without auto-reply.",
    };
  }

  if (params.autoRepliesAlreadySentInThread >= 2) {
    return {
      action: "escalate",
      riskCategory: "thread_auto_reply_cap",
      reason:
        "Thread reached autonomous reply limit (2 auto-replies); escalated for human continuation.",
    };
  }

  const canSend = hasPermission(
    params.roleKey,
    params.rolePermissions,
    "campaigns.send"
  );
  const autoReplyAuthorised =
    params.policy.mode === "policy_autonomous" &&
    params.policy.allow_autonomous_routine_reply &&
    canSend &&
    params.hasConnectedEmailAccount &&
    (params.sentiment === "positive" ||
      params.sentiment === "info_request" ||
      params.sentiment === "neutral");

  if (autoReplyAuthorised) {
    return {
      action: "auto_reply",
      riskCategory: "routine_enquiry_response",
      reason:
        "Routine matched enquiry authorised for automatic reply under policy_autonomous rules.",
    };
  }

  return {
    action: "queue_approval",
    riskCategory: "routine_reply_review",
    reason:
      "Context-aware reply drafted; queued in Approval Queue for human confirmation prior to dispatch.",
  };
}

export async function buildAccountWorkspaceContext(
  supabase: SupabaseClient,
  organisationId: string,
  userId: string
): Promise<WorkspaceContext> {
  const [orgRes, memberRes, profileRes, themeRes] = await Promise.all([
    supabase.from("organisations").select("*").eq("id", organisationId).single(),
    supabase
      .from("organisation_members")
      .select("status, role:roles(*)")
      .eq("organisation_id", organisationId)
      .eq("user_id", userId)
      .eq("status", "active")
      .maybeSingle(),
    supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
    supabase
      .from("theme_settings")
      .select("*")
      .eq("organisation_id", organisationId)
      .maybeSingle(),
  ]);

  if (orgRes.error || !orgRes.data) {
    throw new Error("Organisation not found for Gmail account.");
  }
  const roleRaw = memberRes.data?.role;
  const roleObj = (Array.isArray(roleRaw) ? roleRaw[0] : roleRaw) as Role | null;
  if (!memberRes.data || !roleObj) {
    throw new Error("Gmail account owner is no longer an active org member.");
  }

  const org = orgRes.data as Organisation;
  const profile = (profileRes.data as Profile | null) ?? null;

  const syntheticUser = {
    id: userId,
    email: profile?.email ?? "",
    app_metadata: {},
    user_metadata: {},
    aud: "authenticated",
    created_at: org.created_at,
  } as User;

  return {
    supabase,
    user: syntheticUser,
    profile,
    organisation: {
      ...org,
      monthly_ai_token_limit: Number(org.monthly_ai_token_limit),
      monthly_ai_budget_usd: Number(org.monthly_ai_budget_usd),
    },
    role: {
      ...roleObj,
      permissions: Array.isArray(roleObj.permissions) ? roleObj.permissions : [],
    },
    theme: mergeThemeWithDefaults(themeRes.data),
    organisations: [],
  };
}

export async function listWatchSubscriptions(
  ctx: WorkspaceContext
): Promise<GmailWatchSubscriptionRecord[]> {
  const { data, error } = await ctx.supabase
    .from("gmail_watch_subscriptions")
    .select("*")
    .eq("organisation_id", ctx.organisation.id)
    .order("updated_at", { ascending: false });

  if (error) throw new Error(error.message);
  return (data ?? []) as GmailWatchSubscriptionRecord[];
}

export async function ensureOrRenewGmailWatch(params: {
  ctx: WorkspaceContext;
  emailAccountId: string;
}): Promise<GmailWatchSubscriptionRecord> {
  const { ctx, emailAccountId } = params;
  const { accessToken } = await getValidGmailAccessToken({
    supabase: ctx.supabase,
    emailAccountId,
    organisationId: ctx.organisation.id,
  });

  const pubsubTopic = process.env.GMAIL_PUBSUB_TOPIC?.trim() || null;
  const nowIso = new Date().toISOString();

  if (pubsubTopic) {
    const watchRes = await watchGmailInbox({
      accessToken,
      topicName: pubsubTopic,
      labelIds: ["INBOX"],
    });

    const { data, error } = await ctx.supabase
      .from("gmail_watch_subscriptions")
      .upsert(
        {
          organisation_id: ctx.organisation.id,
          email_account_id: emailAccountId,
          pubsub_topic: pubsubTopic,
          watch_mode: "pubsub_push",
          status: "active",
          last_history_id: watchRes.historyId,
          watch_expires_at: watchRes.expirationIso,
          last_renewed_at: nowIso,
          consecutive_failures: 0,
          last_error: null,
        },
        { onConflict: "email_account_id" }
      )
      .select("*")
      .single();

    if (error || !data) {
      throw new Error(error?.message || "Failed to save Gmail watch state.");
    }

    await recordAuditLog(ctx.supabase, {
      organisationId: ctx.organisation.id,
      actorUserId: ctx.user.id,
      eventType: "gmail_watch.activated",
      resourceType: "gmail_watch_subscriptions",
      resourceId: data.id,
      details: {
        mode: "pubsub_push",
        expires_at: watchRes.expirationIso,
      },
    });

    return data as GmailWatchSubscriptionRecord;
  }

  // Fallback resilient polling registration using Gmail profile historyId cursor
  const profile = await getGmailProfile({ accessToken });
  const { data, error } = await ctx.supabase
    .from("gmail_watch_subscriptions")
    .upsert(
      {
        organisation_id: ctx.organisation.id,
        email_account_id: emailAccountId,
        pubsub_topic: null,
        watch_mode: "polling",
        status: "active",
        last_history_id: profile.historyId,
        watch_expires_at: null,
        last_renewed_at: nowIso,
        consecutive_failures: 0,
        last_error: null,
      },
      { onConflict: "email_account_id" }
    )
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(error?.message || "Failed to initialize polling cursor.");
  }

  return data as GmailWatchSubscriptionRecord;
}

export async function stopEmailAccountWatch(params: {
  ctx: WorkspaceContext;
  emailAccountId: string;
}): Promise<GmailWatchSubscriptionRecord> {
  const { ctx, emailAccountId } = params;
  const { accessToken } = await getValidGmailAccessToken({
    supabase: ctx.supabase,
    emailAccountId,
    organisationId: ctx.organisation.id,
  });

  await stopGmailWatch({ accessToken }).catch(() => {
    // Gmail /stop returns 204 or 404 if not watching; safe to continue deactivation
  });

  const { data, error } = await ctx.supabase
    .from("gmail_watch_subscriptions")
    .upsert(
      {
        organisation_id: ctx.organisation.id,
        email_account_id: emailAccountId,
        watch_mode: "polling",
        status: "inactive",
        watch_expires_at: null,
      },
      { onConflict: "email_account_id" }
    )
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(error?.message || "Failed to deactivate watch.");
  }

  return data as GmailWatchSubscriptionRecord;
}

export interface PersistentSyncResult {
  mode: "history_delta" | "fallback_poll";
  fetched: number;
  processed: number;
  autoRepliesSent: number;
  approvalsQueued: number;
  escalationsQueued: number;
  latestHistoryId: string | null;
  events: EmailEventRecord[];
}

export async function syncAccountInboxPersistent(params: {
  ctx: WorkspaceContext;
  emailAccountId: string;
  startHistoryId?: string | null;
  maxResults?: number;
}): Promise<PersistentSyncResult> {
  const { ctx, emailAccountId } = params;
  const maxResults = params.maxResults ?? 15;

  const { data: subRow } = await ctx.supabase
    .from("gmail_watch_subscriptions")
    .select("*")
    .eq("email_account_id", emailAccountId)
    .eq("organisation_id", ctx.organisation.id)
    .maybeSingle();

  const { accessToken, emailAddress } = await getValidGmailAccessToken({
    supabase: ctx.supabase,
    emailAccountId,
    organisationId: ctx.organisation.id,
  });

  const cursorHistoryId =
    subRow?.last_history_id ?? params.startHistoryId ?? null;

  let syncMode: "history_delta" | "fallback_poll" = "fallback_poll";
  let refs: Array<{ id: string; threadId?: string }> = [];
  let latestHistoryId: string | null = cursorHistoryId;

  try {
    if (cursorHistoryId) {
      try {
        const delta = await listGmailHistoryMessages({
          accessToken,
          startHistoryId: cursorHistoryId,
          labelId: "INBOX",
          maxResults,
        });
        refs = delta.messageRefs;
        latestHistoryId = delta.latestHistoryId;
        syncMode = "history_delta";
      } catch (err) {
        if (!(err instanceof HistoryIdExpiredError)) {
          throw err;
        }
        // Gracefully recover expired cursor with full recent inbox poll
        refs = await listInboundGmailMessages({ accessToken, maxResults });
        const profile = await getGmailProfile({ accessToken });
        latestHistoryId = profile.historyId ?? latestHistoryId;
        syncMode = "fallback_poll";
      }
    } else {
      refs = await listInboundGmailMessages({ accessToken, maxResults });
      const profile = await getGmailProfile({ accessToken });
      latestHistoryId = profile.historyId ?? latestHistoryId;
      syncMode = "fallback_poll";
    }

    const policy = await getEffectiveAutonomyPolicy(
      ctx.supabase,
      ctx.organisation.id
    );

    const events: EmailEventRecord[] = [];
    let autoRepliesSent = 0;
    let approvalsQueued = 0;
    let escalationsQueued = 0;

    for (const ref of refs) {
      const { data: existing } = await ctx.supabase
        .from("outreach_messages")
        .select("id")
        .eq("organisation_id", ctx.organisation.id)
        .eq("direction", "inbound")
        .eq("gmail_message_id", ref.id)
        .maybeSingle();

      if (existing) continue;

      const fullMsg = await getGmailMessage({ accessToken, messageId: ref.id });
      const parsed = extractGmailMessageDetails(fullMsg);
      if (!parsed.fromEmail || parsed.fromEmail === emailAddress.toLowerCase()) {
        continue;
      }

      const processed = await processInboundEmail(ctx, {
        fromEmail: parsed.fromEmail,
        subject: parsed.subject,
        bodyText: parsed.bodyText || "(Empty body)",
        emailAccountId,
        gmailMessageId: parsed.gmailMessageId,
        gmailThreadId: parsed.gmailThreadId,
      });

      if (processed.duplicate) continue;
      events.push(processed.event);

      // Count previous auto-replies sent on this thread to prevent email loops
      let autoRepliesInThread = 0;
      if (parsed.gmailThreadId) {
        const { count } = await ctx.supabase
          .from("email_events")
          .select("id", { count: "exact", head: true })
          .eq("organisation_id", ctx.organisation.id)
          .eq("gmail_thread_id", parsed.gmailThreadId)
          .eq("event_type", "auto_reply_sent");
        autoRepliesInThread = count ?? 0;
      }

      const decision = evaluateInboundReplyPolicy({
        policy,
        roleKey: ctx.role.key,
        rolePermissions: ctx.role.permissions,
        senderEmail: parsed.fromEmail,
        subject: parsed.subject,
        bodyText: parsed.bodyText,
        sentiment: processed.event.sentiment ?? "neutral",
        intent: processed.event.intent ?? "",
        recommendedAction: processed.event.recommended_action ?? "",
        recommendedDraftSubject:
          processed.event.recommended_draft_subject ?? `Re: ${parsed.subject}`,
        recommendedDraftBody: processed.event.recommended_draft_body ?? "",
        autoRepliesAlreadySentInThread: autoRepliesInThread,
        hasConnectedEmailAccount: true,
        isMatchedCampaignOrAssignment: Boolean(
          processed.event.campaign_id || processed.assignmentId
        ),
      });

      if (decision.action === "auto_reply" && processed.recommendedDraft) {
        await approveOutreachMessage(ctx, processed.recommendedDraft.id);
        const sent = await sendOutreachMessageConfirmed(
          ctx,
          processed.recommendedDraft.id,
          {
            emailAccountId,
            confirm_send: true,
            idempotency_key: `auto-reply:${processed.inboundMessage.id}`,
          }
        );

        await ctx.supabase.from("email_events").insert({
          organisation_id: ctx.organisation.id,
          campaign_id: processed.event.campaign_id,
          assignment_id: processed.assignmentId,
          lead_id: processed.event.lead_id,
          outreach_message_id: sent.message.id,
          email_account_id: emailAccountId,
          event_type: "auto_reply_sent",
          gmail_message_id: sent.message.gmail_message_id,
          gmail_thread_id: sent.message.gmail_thread_id,
          raw_metadata: {
            inbound_message_id: processed.inboundMessage.id,
            reason: decision.reason,
          },
        });

        autoRepliesSent += 1;
      } else if (decision.action === "escalate") {
        const idemKey = `inbound-esc:${processed.inboundMessage.id}`;
        const { data: dupApp } = await ctx.supabase
          .from("autonomous_approval_queue")
          .select("id")
          .eq("idempotency_key", idemKey)
          .maybeSingle();

        if (!dupApp) {
          await ctx.supabase.from("autonomous_approval_queue").insert({
            organisation_id: ctx.organisation.id,
            project_id: processed.inboundMessage.project_id,
            assignment_id: processed.assignmentId,
            action_type: "escalation_decision",
            risk_category: decision.riskCategory,
            title: `Escalation: ${parsed.fromEmail} — ${parsed.subject.slice(0, 60)}`,
            summary: `${decision.reason} Recommended action: ${processed.event.recommended_action ?? "Human review"}`,
            payload: {
              outreach_message_id: processed.recommendedDraft?.id ?? null,
              inbound_message_id: processed.inboundMessage.id,
              email_event_id: processed.event.id,
              email_account_id: emailAccountId,
              recipient_email: parsed.fromEmail,
              subject: processed.event.recommended_draft_subject,
              body_preview: processed.event.recommended_draft_body?.slice(0, 600),
            },
            status: "pending",
            requested_by: ctx.user.id,
            idempotency_key: idemKey,
          });

          await ctx.supabase.from("email_events").insert({
            organisation_id: ctx.organisation.id,
            campaign_id: processed.event.campaign_id,
            assignment_id: processed.assignmentId,
            lead_id: processed.event.lead_id,
            outreach_message_id: processed.inboundMessage.id,
            email_account_id: emailAccountId,
            event_type: "escalated",
            gmail_thread_id: parsed.gmailThreadId,
            raw_metadata: {
              risk_category: decision.riskCategory,
              reason: decision.reason,
            },
          });
          escalationsQueued += 1;
        }
      } else if (
        decision.action === "queue_approval" &&
        processed.recommendedDraft
      ) {
        const idemKey = `inbound-reply:${processed.inboundMessage.id}`;
        const { data: dupApp } = await ctx.supabase
          .from("autonomous_approval_queue")
          .select("id")
          .eq("idempotency_key", idemKey)
          .maybeSingle();

        if (!dupApp) {
          await ctx.supabase.from("autonomous_approval_queue").insert({
            organisation_id: ctx.organisation.id,
            project_id: processed.inboundMessage.project_id,
            assignment_id: processed.assignmentId,
            action_type: "send_outreach_email",
            risk_category: decision.riskCategory,
            title: `Approve reply to ${parsed.fromEmail}`,
            summary: `${decision.reason} Intent: ${processed.event.intent ?? "Inbound enquiry"}`,
            payload: {
              outreach_message_id: processed.recommendedDraft.id,
              inbound_message_id: processed.inboundMessage.id,
              email_event_id: processed.event.id,
              email_account_id: emailAccountId,
              recipient_email: parsed.fromEmail,
              subject: processed.recommendedDraft.subject,
              body_preview: processed.recommendedDraft.body_text.slice(0, 600),
            },
            status: "pending",
            requested_by: ctx.user.id,
            idempotency_key: idemKey,
          });
          approvalsQueued += 1;
        }
      }

      if (processed.assignmentId) {
        await ctx.supabase.from("autonomous_task_checkpoints").upsert(
          {
            organisation_id: ctx.organisation.id,
            assignment_id: processed.assignmentId,
            task_id: null,
            checkpoint_key: `inbound:${processed.inboundMessage.id}`,
            phase: "inbox_monitoring",
            decision_type: `inbound_${decision.action}`,
            state_snapshot: {
              from: parsed.fromEmail,
              sentiment: processed.event.sentiment,
              action: decision.action,
              reason: decision.reason,
            },
            evidence_refs: [{ email_event_id: processed.event.id }],
          },
          { onConflict: "assignment_id,checkpoint_key" }
        );
      }
    }

    const nowIso = new Date().toISOString();
    await Promise.all([
      ctx.supabase
        .from("email_accounts")
        .update({ last_synced_at: nowIso, last_error: null })
        .eq("id", emailAccountId)
        .eq("organisation_id", ctx.organisation.id),
      ctx.supabase.from("gmail_watch_subscriptions").upsert(
        {
          organisation_id: ctx.organisation.id,
          email_account_id: emailAccountId,
          watch_mode: subRow?.watch_mode ?? "polling",
          status:
            subRow?.watch_mode === "pubsub_push" &&
            subRow.watch_expires_at &&
            Date.parse(subRow.watch_expires_at) - Date.now() < 24 * 3600_000
              ? "expiring_soon"
              : "active",
          last_history_id: latestHistoryId,
          last_polled_at: nowIso,
          consecutive_failures: 0,
          last_error: null,
        },
        { onConflict: "email_account_id" }
      ),
    ]);

    return {
      mode: syncMode,
      fetched: refs.length,
      processed: events.length,
      autoRepliesSent,
      approvalsQueued,
      escalationsQueued,
      latestHistoryId,
      events,
    };
  } catch (err) {
    const errMsg =
      err instanceof Error ? err.message : "Persistent inbox sync failed.";
    await ctx.supabase.from("gmail_watch_subscriptions").upsert(
      {
        organisation_id: ctx.organisation.id,
        email_account_id: emailAccountId,
        watch_mode: subRow?.watch_mode ?? "polling",
        status: "error",
        consecutive_failures: (subRow?.consecutive_failures ?? 0) + 1,
        last_error: errMsg.slice(0, 500),
      },
      { onConflict: "email_account_id" }
    );
    throw err;
  }
}

export async function processGmailPubSubPush(params: {
  supabase: SupabaseClient;
  payload: DecodedGmailPushPayload;
}): Promise<{
  duplicate: boolean;
  accountsSynced: number;
  messagesProcessed: number;
}> {
  const { supabase, payload } = params;

  // Idempotency check on Pub/Sub messageId
  const { data: existingPush } = await supabase
    .from("gmail_push_events")
    .select("id, status, messages_processed")
    .eq("pubsub_message_id", payload.pubsubMessageId)
    .maybeSingle();

  if (existingPush) {
    return {
      duplicate: true,
      accountsSynced: 0,
      messagesProcessed: Number(existingPush.messages_processed ?? 0),
    };
  }

  const { data: accounts } = await supabase
    .from("email_accounts")
    .select("*")
    .eq("provider", "gmail")
    .eq("status", "connected")
    .ilike("email_address", payload.emailAddress);

  const matchedAccounts = (accounts ?? []) as EmailAccountRecord[];
  const firstAcct = matchedAccounts[0] ?? null;

  const { data: pushRow, error: insErr } = await supabase
    .from("gmail_push_events")
    .insert({
      organisation_id: firstAcct?.organisation_id ?? null,
      email_account_id: firstAcct?.id ?? null,
      pubsub_message_id: payload.pubsubMessageId,
      email_address: payload.emailAddress,
      history_id: payload.historyId,
      status: matchedAccounts.length > 0 ? "processing" : "ignored",
    })
    .select("id")
    .single();

  if (insErr) {
    // Concurrent push race check
    return { duplicate: true, accountsSynced: 0, messagesProcessed: 0 };
  }

  if (matchedAccounts.length === 0) {
    await supabase
      .from("gmail_push_events")
      .update({
        status: "ignored",
        processed_at: new Date().toISOString(),
        error_message: "No connected email_accounts row matched this address.",
      })
      .eq("id", pushRow.id);
    return { duplicate: false, accountsSynced: 0, messagesProcessed: 0 };
  }

  let totalMessages = 0;
  let syncedCount = 0;
  const errors: string[] = [];

  for (const acct of matchedAccounts) {
    try {
      const ctx = await buildAccountWorkspaceContext(
        supabase,
        acct.organisation_id,
        acct.user_id
      );
      const syncRes = await syncAccountInboxPersistent({
        ctx,
        emailAccountId: acct.id,
        startHistoryId: payload.historyId,
        maxResults: 20,
      });

      await supabase
        .from("gmail_watch_subscriptions")
        .update({ last_notification_at: new Date().toISOString() })
        .eq("email_account_id", acct.id);

      totalMessages += syncRes.processed;
      syncedCount += 1;
    } catch (err) {
      errors.push(err instanceof Error ? err.message : "Account sync failed");
    }
  }

  await supabase
    .from("gmail_push_events")
    .update({
      status: errors.length > 0 && syncedCount === 0 ? "failed" : "processed",
      messages_processed: totalMessages,
      error_message: errors.length > 0 ? errors.join(" | ").slice(0, 500) : null,
      processed_at: new Date().toISOString(),
    })
    .eq("id", pushRow.id);

  return {
    duplicate: false,
    accountsSynced: syncedCount,
    messagesProcessed: totalMessages,
  };
}

export async function runScheduledInboxMaintenance(params: {
  supabase: SupabaseClient;
  maxAccounts?: number;
}): Promise<{
  accountsChecked: number;
  watchesRenewed: number;
  messagesProcessed: number;
  errors: string[];
}> {
  const limit = params.maxAccounts ?? 15;
  const { data: accounts } = await params.supabase
    .from("email_accounts")
    .select("*")
    .eq("provider", "gmail")
    .eq("status", "connected")
    .order("last_synced_at", { ascending: true, nullsFirst: true })
    .limit(limit);

  const accountList = (accounts ?? []) as EmailAccountRecord[];
  const pubsubTopic = process.env.GMAIL_PUBSUB_TOPIC?.trim() || null;

  let watchesRenewed = 0;
  let messagesProcessed = 0;
  const errors: string[] = [];

  for (const acct of accountList) {
    try {
      const ctx = await buildAccountWorkspaceContext(
        params.supabase,
        acct.organisation_id,
        acct.user_id
      );

      const { data: sub } = await params.supabase
        .from("gmail_watch_subscriptions")
        .select("*")
        .eq("email_account_id", acct.id)
        .maybeSingle();

      // Renew expiring or broken Pub/Sub watch subscriptions automatically
      const needsWatchRenewal =
        Boolean(pubsubTopic) &&
        (!sub ||
          sub.watch_mode !== "pubsub_push" ||
          sub.status === "expired" ||
          sub.status === "expiring_soon" ||
          !sub.watch_expires_at ||
          Date.parse(sub.watch_expires_at) - Date.now() < 24 * 3600_000);

      if (needsWatchRenewal) {
        await ensureOrRenewGmailWatch({ ctx, emailAccountId: acct.id });
        watchesRenewed += 1;
      }

      const syncRes = await syncAccountInboxPersistent({
        ctx,
        emailAccountId: acct.id,
        maxResults: 15,
      });
      messagesProcessed += syncRes.processed;

      await recordActivityLog(ctx.supabase, {
        organisationId: ctx.organisation.id,
        actorUserId: ctx.user.id,
        entityType: "inbox_monitor",
        entityId: acct.id,
        action: "polled",
        summary: `Persistent inbox sync (${acct.email_address}): ${syncRes.processed} new message(s), ${syncRes.autoRepliesSent} auto-reply, ${syncRes.escalationsQueued} escalated`,
      });
    } catch (err) {
      errors.push(
        `${acct.email_address}: ${err instanceof Error ? err.message : "Sync failed"}`
      );
    }
  }

  return {
    accountsChecked: accountList.length,
    watchesRenewed,
    messagesProcessed,
    errors,
  };
}
