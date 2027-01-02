"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Inbox,
  Mail,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  UserPlus,
  X,
} from "lucide-react";
import type { CampaignLeadWithLead } from "@/server/campaigns/service";
import type { LarkAdapterStatus } from "@/server/integrations/lark";
import {
  GoogleOAuthSetupCard,
  type GoogleAccountWithScopes,
} from "@/components/workspace/GoogleOAuthSetupCard";
import type {
  CampaignRecord,
  EmailAccountRecord,
  EmailEventRecord,
  FollowUpTaskRecord,
  GmailWatchSubscriptionRecord,
  GoogleOAuthConfigSummary,
  LeadRecord,
  OutreachMessageRecord,
  OutreachStageRecord,
  PlaybookRecord,
  Project,
  WritingProfileRecord,
} from "@/types/platform";

interface CampaignDetailState {
  campaign: CampaignRecord;
  stages: OutreachStageRecord[];
  campaignLeads: CampaignLeadWithLead[];
  messages: OutreachMessageRecord[];
  events: EmailEventRecord[];
  followUps: FollowUpTaskRecord[];
}

export function CampaignsClient({
  orgSlug,
  organisationName,
  initialCampaigns,
  initialEmailAccounts,
  initialFollowUps,
  initialWatchSubscriptions = [],
  pubsubConfigured = false,
  projects,
  playbooks,
  leads,
  writingProfiles = [],
  googleOAuth,
  larkStatus,
  canManage,
  canSend,
  canManageOrg = false,
  oauthCallbackStatus = null,
  oauthCallbackError = null,
}: {
  orgSlug: string;
  organisationName: string;
  initialCampaigns: CampaignRecord[];
  initialEmailAccounts: EmailAccountRecord[];
  initialFollowUps: FollowUpTaskRecord[];
  initialWatchSubscriptions?: GmailWatchSubscriptionRecord[];
  pubsubConfigured?: boolean;
  projects: Project[];
  playbooks: PlaybookRecord[];
  leads: LeadRecord[];
  writingProfiles?: WritingProfileRecord[];
  googleOAuth: GoogleOAuthConfigSummary;
  larkStatus: LarkAdapterStatus;
  canManage: boolean;
  canSend: boolean;
  canManageOrg?: boolean;
  oauthCallbackStatus?: string | null;
  oauthCallbackError?: string | null;
}) {
  const router = useRouter();
  const [campaigns, setCampaigns] =
    useState<CampaignRecord[]>(initialCampaigns);
  const [emailAccounts, setEmailAccounts] = useState<GoogleAccountWithScopes[]>(
    initialEmailAccounts
  );
  const [followUps, setFollowUps] =
    useState<FollowUpTaskRecord[]>(initialFollowUps);
  const [watchSubscriptions, setWatchSubscriptions] = useState<
    GmailWatchSubscriptionRecord[]
  >(initialWatchSubscriptions);
  const [managingWatch, setManagingWatch] = useState(false);
  const [selectedAccountId, setSelectedAccountId] = useState<string>(
    initialEmailAccounts.find((a) => a.status === "connected")?.id ?? ""
  );

  const [detail, setDetail] = useState<CampaignDetailState | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Create campaign modal
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [goal, setGoal] = useState("");
  const [description, setDescription] = useState("");
  const [projectId, setProjectId] = useState(projects[0]?.id ?? "");
  const [playbookId, setPlaybookId] = useState(playbooks[0]?.id ?? "");
  const [creating, setCreating] = useState(false);

  // Assign lead & draft state
  const [selectedLeadIds, setSelectedLeadIds] = useState<string[]>([]);
  const [assigning, setAssigning] = useState(false);
  const [draftInstructions, setDraftInstructions] = useState("");
  const [selectedWritingProfileId, setSelectedWritingProfileId] =
    useState<string>("");
  const [draftingLeadId, setDraftingLeadId] = useState<string | null>(null);

  // Message editing & confirmation state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editSubject, setEditSubject] = useState("");
  const [editBody, setEditBody] = useState("");
  const [editRecipient, setEditRecipient] = useState("");
  const [confirmSendId, setConfirmSendId] = useState<string | null>(null);
  const [busyMessageId, setBusyMessageId] = useState<string | null>(null);

  // Inbound email intake / Gmail sync state
  const [inboundOpen, setInboundOpen] = useState(false);
  const [inboundFrom, setInboundFrom] = useState("");
  const [inboundSubject, setInboundSubject] = useState("");
  const [inboundBody, setInboundBody] = useState("");
  const [processingInbound, setProcessingInbound] = useState(false);
  const [syncingGmail, setSyncingGmail] = useState(false);

  const [error, setError] = useState<string | null>(oauthCallbackError);
  const [notice, setNotice] = useState<string | null>(
    oauthCallbackStatus === "connected"
      ? "Google OAuth connected successfully (Gmail & Google Sheets ready)."
      : null
  );

  async function loadCampaign(campaignId: string) {
    setLoadingDetail(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/workspace/${orgSlug}/campaigns/${campaignId}`
      );
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to load campaign details.");
        setLoadingDetail(false);
        return;
      }
      setDetail(json as CampaignDetailState);
      setLoadingDetail(false);
    } catch {
      setError("Network error while loading campaign.");
      setLoadingDetail(false);
    }
  }

  async function handleCreateCampaign(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/workspace/${orgSlug}/campaigns`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          goal,
          description,
          projectId: projectId || null,
          playbookId: playbookId || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to create campaign.");
        setCreating(false);
        return;
      }
      setCampaigns((prev) => [json.campaign, ...prev]);
      setCreateOpen(false);
      setName("");
      setGoal("");
      setDescription("");
      setCreating(false);
      await loadCampaign(json.campaign.id);
      router.refresh();
    } catch {
      setError("Network error creating campaign.");
      setCreating(false);
    }
  }

  async function handleAssignLeads() {
    if (!detail || selectedLeadIds.length === 0) return;
    setAssigning(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/workspace/${orgSlug}/campaigns/${detail.campaign.id}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "assign_leads",
            leadIds: selectedLeadIds,
          }),
        }
      );
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to assign leads.");
        setAssigning(false);
        return;
      }
      setSelectedLeadIds([]);
      setAssigning(false);
      await loadCampaign(detail.campaign.id);
      setNotice("Assigned selected leads to campaign.");
    } catch {
      setError("Network error assigning leads.");
      setAssigning(false);
    }
  }

  async function handleGenerateDraft(campaignLeadId: string) {
    if (!detail) return;
    setDraftingLeadId(campaignLeadId);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/workspace/${orgSlug}/campaigns/${detail.campaign.id}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "generate_draft",
            campaignLeadId,
            emailAccountId: selectedAccountId || null,
            instructions: draftInstructions,
            writingProfileId: selectedWritingProfileId || null,
          }),
        }
      );
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to generate email draft.");
        setDraftingLeadId(null);
        return;
      }
      setDraftingLeadId(null);
      setNotice("Generated human-reviewed draft. Review before approval.");
      await loadCampaign(detail.campaign.id);
    } catch {
      setError("Network error generating draft.");
      setDraftingLeadId(null);
    }
  }

  async function handleMessageAction(
    messageId: string,
    payload: Record<string, unknown>,
    successMsg: string
  ) {
    setBusyMessageId(messageId);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/workspace/${orgSlug}/campaigns/messages/${messageId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Action failed.");
        setBusyMessageId(null);
        return;
      }
      setBusyMessageId(null);
      setEditingId(null);
      setConfirmSendId(null);
      setNotice(
        json.duplicatePrevented
          ? "Idempotency check: email was already sent earlier."
          : successMsg
      );
      if (detail) {
        await loadCampaign(detail.campaign.id);
      }
      router.refresh();
    } catch {
      setError("Network error updating outreach message.");
      setBusyMessageId(null);
    }
  }

  async function handleSyncGmailInbox() {
    if (!selectedAccountId) {
      setError("Select a connected Gmail account first.");
      return;
    }
    setSyncingGmail(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/workspace/${orgSlug}/email/inbound`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "sync_gmail",
          emailAccountId: selectedAccountId,
          maxResults: 15,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to sync Gmail inbox.");
        setSyncingGmail(false);
        return;
      }
      setSyncingGmail(false);
      setNotice(
        `Inbox sync (${json.mode ?? "poll"}): inspected ${json.fetched}, processed ${json.processed} new reply(ies), auto-replied ${json.autoRepliesSent ?? 0}, queued ${json.approvalsQueued ?? 0} approval(s), escalated ${json.escalationsQueued ?? 0}.`
      );
      if (detail) await loadCampaign(detail.campaign.id);
      router.refresh();
    } catch {
      setError("Network error syncing Gmail.");
      setSyncingGmail(false);
    }
  }

  async function handleWatchAction(action: "enable_or_renew" | "stop") {
    if (!selectedAccountId) {
      setError("Select a connected Gmail account first.");
      return;
    }
    setManagingWatch(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/workspace/${orgSlug}/email/watch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          emailAccountId: selectedAccountId,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to update Gmail monitor subscription.");
        setManagingWatch(false);
        return;
      }
      if (json.subscription) {
        setWatchSubscriptions((prev) => {
          const others = prev.filter(
            (s) => s.email_account_id !== json.subscription.email_account_id
          );
          return [json.subscription, ...others];
        });
      }
      setManagingWatch(false);
      setNotice(
        action === "enable_or_renew"
          ? `Persistent inbox monitor active (${json.subscription?.watch_mode ?? "polling"}${
              json.subscription?.last_history_id
                ? ` · historyId ${json.subscription.last_history_id}`
                : ""
            }).`
          : "Paused Gmail watch subscription."
      );
    } catch {
      setError("Network error managing Gmail watch subscription.");
      setManagingWatch(false);
    }
  }

  async function handleProcessInboundReply(e: React.FormEvent) {
    e.preventDefault();
    setProcessingInbound(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/workspace/${orgSlug}/email/inbound`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "ingest_reply",
          fromEmail: inboundFrom,
          subject: inboundSubject,
          bodyText: inboundBody,
          campaignId: detail?.campaign.id ?? null,
          emailAccountId: selectedAccountId || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to classify inbound email.");
        setProcessingInbound(false);
        return;
      }
      setProcessingInbound(false);
      setInboundOpen(false);
      setInboundFrom("");
      setInboundSubject("");
      setInboundBody("");
      setNotice(
        `Classified inbound email as "${json.event.sentiment}". Recommended action: ${json.event.recommended_action}`
      );
      if (detail) await loadCampaign(detail.campaign.id);
      router.refresh();
    } catch {
      setError("Network error processing inbound reply.");
      setProcessingInbound(false);
    }
  }

  async function handleToggleFollowUp(
    taskId: string,
    status: FollowUpTaskRecord["status"]
  ) {
    const res = await fetch(`/api/workspace/${orgSlug}/followups`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: taskId, status }),
    });
    const json = await res.json();
    if (res.ok && json.task) {
      setFollowUps((prev) =>
        prev.map((t) => (t.id === taskId ? json.task : t))
      );
      if (detail) await loadCampaign(detail.campaign.id);
    }
  }

  return (
    <div className="space-y-8">
      <header className="flex flex-col justify-between gap-4 border-b border-[var(--charcoal)] pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-medium tracking-[0.22em] text-[var(--antique-gold)] uppercase">
            Campaigns, Gmail &amp; Inbound Intelligence
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold text-[var(--ivory)]">
            Outreach &amp; Communications — {organisationName}
          </h1>
          <p className="mt-1 text-xs text-[var(--muted-ivory)]/75">
            Human-reviewed drafts, Gmail OAuth draft/send with idempotency
            controls, inbound reply triage, and follow-up tasks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canManage && (
            <>
              <button
                type="button"
                onClick={() => setInboundOpen(true)}
                className="inline-flex min-h-[44px] items-center gap-2 border border-[var(--charcoal)] bg-[var(--charcoal)]/40 px-3 py-2 text-xs tracking-[0.1em] text-[var(--champagne)] uppercase hover:border-[var(--antique-gold)]"
              >
                <Inbox className="h-3.5 w-3.5" />
                Triage Inbound Email
              </button>
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="inline-flex min-h-[44px] items-center gap-2 border border-[var(--antique-gold)] bg-[var(--antique-gold)]/15 px-4 py-2 text-xs font-medium tracking-[0.12em] text-[var(--champagne)] uppercase hover:bg-[var(--antique-gold)]/25"
              >
                <Plus className="h-3.5 w-3.5" />
                New Campaign
              </button>
            </>
          )}
        </div>
      </header>

      {error && (
        <div className="flex items-start gap-2 border border-red-900/60 bg-red-950/30 p-3 text-xs text-red-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="flex items-start gap-2 border border-emerald-900/60 bg-emerald-950/30 p-3 text-xs text-emerald-200">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
          <span>{notice}</span>
        </div>
      )}

      {/* Email & Adapter Integration Bar */}
      <section className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3">
          <GoogleOAuthSetupCard
            orgSlug={orgSlug}
            initialOAuth={googleOAuth}
            initialAccounts={emailAccounts}
            returnTo="campaigns"
            canManageOrg={canManageOrg}
            canManageOutreach={canManage}
            onAccountsChange={(next) => {
              setEmailAccounts(next);
              if (!next.some((a) => a.id === selectedAccountId)) {
                setSelectedAccountId(next[0]?.id ?? "");
              }
            }}
          />
          {emailAccounts.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 border border-[var(--charcoal)] bg-[var(--obsidian)]/60 p-3">
              <Mail className="h-3.5 w-3.5 shrink-0 text-[var(--antique-gold)]" />
              <select
                value={selectedAccountId}
                onChange={(e) => setSelectedAccountId(e.target.value)}
                className="min-h-[44px] min-w-0 flex-1 border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-2 text-xs text-[var(--ivory)]"
              >
                <option value="">Select active Gmail sender...</option>
                {emailAccounts.map((acct) => (
                  <option key={acct.id} value={acct.id}>
                    {acct.email_address} ({acct.status})
                  </option>
                ))}
              </select>
              {selectedAccountId && canManage && (
                <button
                  type="button"
                  onClick={handleSyncGmailInbox}
                  disabled={syncingGmail}
                  className="inline-flex min-h-[44px] items-center gap-1.5 border border-[var(--charcoal)] px-3 py-2 text-[11px] text-[var(--champagne)] uppercase hover:border-[var(--antique-gold)] disabled:opacity-50"
                >
                  <RefreshCw className="h-3 w-3" />
                  {syncingGmail ? "Syncing..." : "Sync Inbox"}
                </button>
              )}
            </div>
          )}

          {selectedAccountId && (
            <div className="border border-[var(--charcoal)] bg-[var(--obsidian)]/60 p-3.5 text-xs">
              {(() => {
                const activeSub = watchSubscriptions.find(
                  (s) => s.email_account_id === selectedAccountId
                );
                return (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold tracking-[0.12em] text-[var(--champagne)] uppercase">
                        Persistent Inbox Monitor
                      </span>
                      <span className="border border-[var(--charcoal)] px-2 py-0.5 text-[10px] tracking-[0.08em] text-[var(--ivory)] uppercase">
                        {activeSub
                          ? `${activeSub.watch_mode} · ${activeSub.status}`
                          : pubsubConfigured
                            ? "Ready (Pub/Sub Push)"
                            : "Ready (Resilient Polling)"}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--muted-ivory)]/75">
                      {activeSub?.last_history_id
                        ? `Cursor historyId: ${activeSub.last_history_id}`
                        : "No historyId cursor recorded yet."}
                      {activeSub?.watch_expires_at
                        ? ` · Watch expires ${new Date(
                            activeSub.watch_expires_at
                          ).toLocaleString()}`
                        : ""}
                    </p>
                    {activeSub?.last_error && (
                      <p className="text-[11px] text-red-300">
                        Monitor error: {activeSub.last_error}
                      </p>
                    )}
                    {canManage && (
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={managingWatch}
                          onClick={() => handleWatchAction("enable_or_renew")}
                          className="inline-flex min-h-[44px] items-center gap-1.5 border border-[var(--antique-gold)]/50 bg-[var(--antique-gold)]/10 px-3 py-1.5 text-[11px] text-[var(--champagne)] uppercase hover:bg-[var(--antique-gold)]/20 disabled:opacity-50"
                        >
                          {managingWatch
                            ? "Updating..."
                            : activeSub?.status === "active"
                              ? "Renew Monitor"
                              : "Activate Monitor"}
                        </button>
                        {activeSub && activeSub.status !== "inactive" && (
                          <button
                            type="button"
                            disabled={managingWatch}
                            onClick={() => handleWatchAction("stop")}
                            className="inline-flex min-h-[44px] items-center border border-[var(--charcoal)] px-3 py-1.5 text-[11px] text-[var(--muted-ivory)] uppercase hover:border-red-500/40"
                          >
                            Pause Monitor
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          )}
        </div>

        <div className="border border-[var(--charcoal)] bg-[var(--obsidian)]/60 p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[var(--muted-ivory)]/60" />
              <h2 className="text-xs font-semibold tracking-[0.14em] text-[var(--champagne)] uppercase">
                Lark Adapter Interface
              </h2>
            </div>
            <span className="border border-[var(--charcoal)] px-2 py-0.5 text-[10px] tracking-[0.1em] text-[var(--muted-ivory)]/70 uppercase">
              Disconnected
            </span>
          </div>
          <p className="mt-2 text-xs text-[var(--muted-ivory)]/75">
            {larkStatus.message}
          </p>
        </div>
      </section>

      {/* Main Split: Campaigns List & Active Workspace */}
      <section className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-4">
          <h2 className="text-xs font-semibold tracking-[0.16em] text-[var(--antique-gold)] uppercase">
            Organisational Campaigns ({campaigns.length})
          </h2>
          {campaigns.length === 0 ? (
            <div className="border border-dashed border-[var(--charcoal)] p-6 text-center text-xs text-[var(--muted-ivory)]/70">
              No campaigns yet. Create one to assign leads and draft outreach.
            </div>
          ) : (
            <div className="space-y-2">
              {campaigns.map((camp) => {
                const active = detail?.campaign.id === camp.id;
                return (
                  <button
                    key={camp.id}
                    type="button"
                    onClick={() => loadCampaign(camp.id)}
                    className={`w-full border p-3.5 text-left transition ${
                      active
                        ? "border-[var(--antique-gold)] bg-[var(--antique-gold)]/10"
                        : "border-[var(--charcoal)] bg-[var(--obsidian)]/40 hover:border-[var(--antique-gold)]/50"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-[var(--ivory)]">
                        {camp.name}
                      </span>
                      <span className="border border-[var(--charcoal)] px-1.5 py-0.5 text-[10px] text-[var(--champagne)] uppercase">
                        {camp.status}
                      </span>
                    </div>
                    {camp.goal && (
                      <p className="mt-1 line-clamp-2 text-xs text-[var(--muted-ivory)]/70">
                        {camp.goal}
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* Pending Follow-Up Tasks */}
          <div className="pt-4">
            <h3 className="text-xs font-semibold tracking-[0.16em] text-[var(--antique-gold)] uppercase">
              Follow-Up Tasks ({followUps.filter((f) => f.status === "pending").length} due)
            </h3>
            <div className="mt-2 space-y-2">
              {followUps.length === 0 ? (
                <p className="text-xs text-[var(--muted-ivory)]/60">
                  No follow-up tasks scheduled.
                </p>
              ) : (
                followUps.slice(0, 8).map((task) => (
                  <div
                    key={task.id}
                    className="border border-[var(--charcoal)] bg-[var(--obsidian)]/50 p-3 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-medium text-[var(--ivory)]">
                        {task.title}
                      </span>
                      <span className="text-[10px] text-[var(--champagne)] uppercase">
                        {task.status}
                      </span>
                    </div>
                    <p className="mt-1 flex items-center gap-1 text-[11px] text-[var(--muted-ivory)]/65">
                      <Clock className="h-3 w-3" />
                      Due {new Date(task.due_at).toLocaleDateString()}
                    </p>
                    {task.status === "pending" && canManage && (
                      <div className="mt-2 flex gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            handleToggleFollowUp(task.id, "completed")
                          }
                          className="border border-emerald-800 px-2 py-0.5 text-[10px] text-emerald-200 uppercase hover:bg-emerald-950"
                        >
                          Complete
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleToggleFollowUp(task.id, "cancelled")
                          }
                          className="border border-[var(--charcoal)] px-2 py-0.5 text-[10px] text-[var(--muted-ivory)] uppercase"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Active Campaign Detail */}
        <div className="lg:col-span-8">
          {loadingDetail ? (
            <div className="border border-[var(--charcoal)] p-8 text-center text-xs text-[var(--muted-ivory)]">
              Loading campaign intelligence...
            </div>
          ) : !detail ? (
            <div className="border border-dashed border-[var(--charcoal)] p-10 text-center text-xs text-[var(--muted-ivory)]/70">
              Select a campaign on the left to manage leads, review drafts, push
              to Gmail, or execute approved sends.
            </div>
          ) : (
            <div className="space-y-6">
              <div className="border border-[var(--charcoal)] bg-[var(--obsidian)]/60 p-5">
                <h2 className="font-display text-lg font-semibold text-[var(--ivory)]">
                  {detail.campaign.name}
                </h2>
                <p className="mt-1 text-xs text-[var(--muted-ivory)]/80">
                  {detail.campaign.goal || detail.campaign.description}
                </p>

                {/* Outreach Stages */}
                <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                  {detail.stages.map((st) => (
                    <div
                      key={st.id}
                      className="border border-[var(--charcoal)] bg-[var(--obsidian)] p-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between text-[10px] text-[var(--antique-gold)] uppercase">
                        <span>Stage {st.stage_order}</span>
                        {st.requires_approval && <span>Gate</span>}
                      </div>
                      <div className="mt-1 font-medium text-[var(--ivory)]">
                        {st.name}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Assign Leads & Generate Drafts */}
              <div className="border border-[var(--charcoal)] bg-[var(--obsidian)]/60 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold tracking-[0.14em] text-[var(--champagne)] uppercase">
                    Campaign Leads ({detail.campaignLeads.length})
                  </h3>
                  {canManage && leads.length > 0 && (
                    <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
                      <select
                        multiple
                        value={selectedLeadIds}
                        onChange={(e) =>
                          setSelectedLeadIds(
                            Array.from(e.target.selectedOptions).map(
                              (o) => o.value
                            )
                          )
                        }
                        className="h-24 w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-1.5 text-xs text-[var(--ivory)] sm:h-16 sm:w-auto sm:min-w-52"
                      >
                        {leads.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.company_name}{" "}
                            {l.public_email ? `(${l.public_email})` : "(no email)"}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={handleAssignLeads}
                        disabled={assigning || selectedLeadIds.length === 0}
                        className="inline-flex min-h-[44px] items-center justify-center gap-1.5 border border-[var(--antique-gold)] px-3 py-2 text-[11px] text-[var(--champagne)] uppercase disabled:opacity-50"
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        {assigning ? "Assigning..." : "Assign Selected"}
                      </button>
                    </div>
                  )}
                </div>

                {canManage && (
                  <div className="grid gap-2 md:grid-cols-2">
                    <select
                      aria-label="Writing Style Profile"
                      value={selectedWritingProfileId}
                      onChange={(e) =>
                        setSelectedWritingProfileId(e.target.value)
                      }
                      className="min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-3 py-2 text-xs text-[var(--ivory)]"
                    >
                      <option value="">
                        Writing Style: Auto-resolve (Priority Chain)
                      </option>
                      {writingProfiles.map((wp) => (
                        <option key={wp.id} value={wp.id}>
                          Override: {wp.name} ({wp.scope_type})
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={draftInstructions}
                      onChange={(e) => setDraftInstructions(e.target.value)}
                      placeholder="Optional task-level instruction (highest priority)..."
                      className="min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-3 py-2 text-xs text-[var(--ivory)] placeholder:text-[var(--muted-ivory)]/40"
                    />
                  </div>
                )}

                {detail.campaignLeads.length === 0 ? (
                  <p className="text-xs text-[var(--muted-ivory)]/65">
                    No leads assigned yet. Select discovered leads above to
                    start drafting.
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--charcoal)] border border-[var(--charcoal)]">
                    {detail.campaignLeads.map((cl) => (
                      <div
                        key={cl.id}
                        className="flex flex-wrap items-center justify-between gap-3 p-3 text-xs"
                      >
                        <div>
                          <div className="font-medium text-[var(--ivory)]">
                            {cl.lead?.company_name ?? "Lead"}
                          </div>
                          <div className="text-[11px] text-[var(--muted-ivory)]/70">
                            {cl.lead?.public_email || "No verified public email"}{" "}
                            • Stage: {cl.current_stage_key} • Status: {cl.status}
                          </div>
                        </div>
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => handleGenerateDraft(cl.id)}
                            disabled={draftingLeadId === cl.id}
                            className="inline-flex items-center gap-1.5 border border-[var(--antique-gold)]/70 bg-[var(--antique-gold)]/10 px-3 py-1.5 text-[11px] text-[var(--champagne)] uppercase hover:bg-[var(--antique-gold)]/20 disabled:opacity-50"
                          >
                            <Sparkles className="h-3.5 w-3.5" />
                            {draftingLeadId === cl.id
                              ? "Drafting..."
                              : "Draft with Gemini"}
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Outreach Messages Review Queue */}
              <div className="border border-[var(--charcoal)] bg-[var(--obsidian)]/60 p-5 space-y-4">
                <h3 className="text-xs font-semibold tracking-[0.14em] text-[var(--champagne)] uppercase">
                  Human-Reviewed Outreach Queue ({detail.messages.length})
                </h3>

                {detail.messages.length === 0 ? (
                  <p className="text-xs text-[var(--muted-ivory)]/65">
                    No messages drafted or received yet.
                  </p>
                ) : (
                  <div className="space-y-4">
                    {detail.messages.map((msg) => {
                      const isEditing = editingId === msg.id;
                      const isConfirming = confirmSendId === msg.id;
                      const isSent = msg.status === "sent";
                      const isInbound = msg.direction === "inbound";

                      return (
                        <div
                          key={msg.id}
                          className="border border-[var(--charcoal)] bg-[var(--obsidian)] p-4 text-xs space-y-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <span className="mr-2 border border-[var(--charcoal)] px-1.5 py-0.5 text-[10px] text-[var(--antique-gold)] uppercase">
                                {msg.direction}
                              </span>
                              <span className="border border-[var(--charcoal)] px-1.5 py-0.5 text-[10px] text-[var(--champagne)] uppercase">
                                {msg.status}
                              </span>
                              {msg.writing_profile_id && (
                                <span className="ml-2 border border-[var(--antique-gold)]/50 px-1.5 py-0.5 text-[10px] text-[var(--antique-gold)] uppercase">
                                  Style:{" "}
                                  {writingProfiles.find(
                                    (wp) => wp.id === msg.writing_profile_id
                                  )?.name ?? "Profile"}
                                </span>
                              )}
                              <span className="ml-2 text-[var(--muted-ivory)]/75">
                                {isInbound
                                  ? `From: ${msg.sender_email ?? "Unknown"}`
                                  : `To: ${msg.recipient_email ?? "Missing recipient email"}`}
                              </span>
                            </div>
                            <span className="text-[11px] text-[var(--muted-ivory)]/55">
                              {new Date(msg.created_at).toLocaleString()}
                            </span>
                          </div>

                          {isEditing ? (
                            <div className="space-y-2">
                              <input
                                type="email"
                                value={editRecipient}
                                onChange={(e) =>
                                  setEditRecipient(e.target.value)
                                }
                                placeholder="Recipient email"
                                className="w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-1.5 text-xs text-[var(--ivory)]"
                              />
                              <input
                                type="text"
                                value={editSubject}
                                onChange={(e) => setEditSubject(e.target.value)}
                                placeholder="Subject"
                                className="w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-1.5 text-xs text-[var(--ivory)]"
                              />
                              <textarea
                                rows={6}
                                value={editBody}
                                onChange={(e) => setEditBody(e.target.value)}
                                className="w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-1.5 text-xs text-[var(--ivory)]"
                              />
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  disabled={busyMessageId === msg.id}
                                  onClick={() =>
                                    handleMessageAction(
                                      msg.id,
                                      {
                                        action: "edit",
                                        subject: editSubject,
                                        bodyText: editBody,
                                        ...(editRecipient
                                          ? { recipientEmail: editRecipient }
                                          : {}),
                                      },
                                      "Saved draft changes (re-approval required)."
                                    )
                                  }
                                  className="border border-[var(--antique-gold)] px-3 py-1 text-[11px] text-[var(--champagne)] uppercase"
                                >
                                  Save Draft
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingId(null)}
                                  className="border border-[var(--charcoal)] px-3 py-1 text-[11px] text-[var(--muted-ivory)] uppercase"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <>
                              <div className="font-medium text-[var(--ivory)]">
                                {msg.subject}
                              </div>
                              <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-[var(--muted-ivory)]">
                                {msg.body_text}
                              </pre>
                            </>
                          )}

                          {msg.gmail_draft_id && (
                            <div className="text-[11px] text-[var(--muted-ivory)]/70">
                              Gmail Draft ID:{" "}
                              <code className="text-[var(--champagne)]">
                                {msg.gmail_draft_id}
                              </code>
                            </div>
                          )}
                          {msg.gmail_message_id && (
                            <div className="text-[11px] text-emerald-300">
                              Confirmed Gmail Message ID:{" "}
                              <code>{msg.gmail_message_id}</code>
                              {msg.sent_at
                                ? ` at ${new Date(msg.sent_at).toLocaleString()}`
                                : ""}
                            </div>
                          )}
                          {msg.provider_error && (
                            <div className="text-[11px] text-red-300">
                              Provider error: {msg.provider_error}
                            </div>
                          )}

                          {!isInbound && !isSent && !isEditing && (
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              {canManage && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingId(msg.id);
                                    setEditSubject(msg.subject);
                                    setEditBody(msg.body_text);
                                    setEditRecipient(msg.recipient_email ?? "");
                                  }}
                                  className="border border-[var(--charcoal)] px-2.5 py-1 text-[11px] text-[var(--ivory)] uppercase hover:border-[var(--antique-gold)]"
                                >
                                  Edit Draft
                                </button>
                              )}

                              {canSend && msg.status !== "approved" && (
                                <button
                                  type="button"
                                  disabled={busyMessageId === msg.id}
                                  onClick={() =>
                                    handleMessageAction(
                                      msg.id,
                                      { action: "approve" },
                                      "Message approved for send."
                                    )
                                  }
                                  className="border border-emerald-800 bg-emerald-950/30 px-2.5 py-1 text-[11px] text-emerald-200 uppercase hover:bg-emerald-900/40"
                                >
                                  Approve
                                </button>
                              )}

                              {canManage && selectedAccountId && (
                                <button
                                  type="button"
                                  disabled={busyMessageId === msg.id}
                                  onClick={() =>
                                    handleMessageAction(
                                      msg.id,
                                      {
                                        action: "push_gmail_draft",
                                        emailAccountId: selectedAccountId,
                                      },
                                      "Created Gmail draft via OAuth."
                                    )
                                  }
                                  className="border border-[var(--charcoal)] px-2.5 py-1 text-[11px] text-[var(--champagne)] uppercase hover:border-[var(--antique-gold)]"
                                >
                                  Create Gmail Draft
                                </button>
                              )}

                              {canSend &&
                                msg.status === "approved" &&
                                selectedAccountId &&
                                !isConfirming && (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmSendId(msg.id)}
                                    className="inline-flex items-center gap-1 border border-[var(--antique-gold)] bg-[var(--antique-gold)]/20 px-2.5 py-1 text-[11px] text-[var(--champagne)] uppercase"
                                  >
                                    <Send className="h-3 w-3" />
                                    Send via Gmail
                                  </button>
                                )}
                            </div>
                          )}

                          {isConfirming && (
                            <div className="border border-amber-800/70 bg-amber-950/30 p-3 space-y-2">
                              <p className="text-[11px] text-amber-100">
                                Explicit Confirmation: Send &ldquo;{msg.subject}
                                &rdquo; to{" "}
                                <strong>{msg.recipient_email}</strong> via real
                                Gmail API? Status only becomes &ldquo;sent&rdquo;
                                on provider confirmation.
                              </p>
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  disabled={busyMessageId === msg.id}
                                  onClick={() =>
                                    handleMessageAction(
                                      msg.id,
                                      {
                                        action: "send",
                                        emailAccountId: selectedAccountId,
                                        confirm_send: true,
                                        idempotency_key: crypto.randomUUID(),
                                      },
                                      "Email sent via Gmail API and logged."
                                    )
                                  }
                                  className="border border-amber-500 bg-amber-600/30 px-3 py-1 text-[11px] font-medium text-amber-100 uppercase"
                                >
                                  {busyMessageId === msg.id
                                    ? "Sending..."
                                    : "Confirm & Send"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmSendId(null)}
                                  className="border border-[var(--charcoal)] px-3 py-1 text-[11px] text-[var(--muted-ivory)] uppercase"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Email Events & Inbound Intelligence Log */}
              <div className="border border-[var(--charcoal)] bg-[var(--obsidian)]/60 p-5 space-y-3">
                <h3 className="text-xs font-semibold tracking-[0.14em] text-[var(--champagne)] uppercase">
                  Email Events &amp; Inbound Intelligence ({detail.events.length})
                </h3>
                {detail.events.length === 0 ? (
                  <p className="text-xs text-[var(--muted-ivory)]/65">
                    No provider or classification events recorded yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {detail.events.map((evt) => (
                      <div
                        key={evt.id}
                        className="border border-[var(--charcoal)] bg-[var(--obsidian)] p-3 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-[var(--champagne)] uppercase">
                            {evt.event_type}
                            {evt.sentiment ? ` • ${evt.sentiment}` : ""}
                          </span>
                          <span className="text-[11px] text-[var(--muted-ivory)]/55">
                            {new Date(evt.occurred_at).toLocaleString()}
                          </span>
                        </div>
                        {evt.intent && (
                          <p className="mt-1 text-[var(--ivory)]">
                            Intent: {evt.intent}
                          </p>
                        )}
                        {evt.recommended_action && (
                          <p className="mt-1 text-[var(--antique-gold)]">
                            Next Action: {evt.recommended_action}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Create Campaign Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90dvh] w-full max-w-lg space-y-4 overflow-y-auto border border-[var(--antique-gold)]/35 bg-[var(--obsidian)] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6">
            <div className="flex items-center justify-between border-b border-[var(--charcoal)] pb-3">
              <h2 className="font-display text-lg font-semibold text-[var(--ivory)]">
                Create Campaign
              </h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Close create campaign dialog"
                className="flex h-11 w-11 items-center justify-center text-[var(--muted-ivory)] hover:text-[var(--ivory)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateCampaign} className="space-y-3 text-xs">
              <div>
                <label className="mb-1 block text-[var(--champagne)]">
                  Campaign Name
                </label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. MedixDeck Hospital Pilot Q1"
                  className="min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-3 py-2 text-[var(--ivory)]"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[var(--champagne)]">
                    Linked Project
                  </label>
                  <select
                    value={projectId}
                    onChange={(e) => setProjectId(e.target.value)}
                    className="min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-2 text-[var(--ivory)]"
                  >
                    <option value="">Organisation-wide</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[var(--champagne)]">
                    Playbook
                  </label>
                  <select
                    value={playbookId}
                    onChange={(e) => setPlaybookId(e.target.value)}
                    className="min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-2 text-[var(--ivory)]"
                  >
                    <option value="">Default 4-stage outreach</option>
                    {playbooks.map((pb) => (
                      <option key={pb.id} value={pb.id}>
                        {pb.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[var(--champagne)]">Goal</label>
                <input
                  value={goal}
                  onChange={(e) => setGoal(e.target.value)}
                  placeholder="Book clinical evaluation calls with regional hospital IT directors"
                  className="min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-3 py-2 text-[var(--ivory)]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[var(--champagne)]">
                  Description
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-3 py-2 text-[var(--ivory)]"
                />
              </div>
              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="min-h-[44px] border border-[var(--charcoal)] px-4 py-2 text-[var(--muted-ivory)] uppercase"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="min-h-[44px] border border-[var(--antique-gold)] bg-[var(--antique-gold)]/20 px-4 py-2 text-[var(--champagne)] uppercase disabled:opacity-50"
                >
                  {creating ? "Creating..." : "Create Campaign"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Inbound Email Intake Modal */}
      {inboundOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90dvh] w-full max-w-lg space-y-4 overflow-y-auto border border-[var(--antique-gold)]/35 bg-[var(--obsidian)] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6">
            <div className="flex items-center justify-between border-b border-[var(--charcoal)] pb-3">
              <h2 className="font-display text-lg font-semibold text-[var(--ivory)]">
                Inbound Reply Triage &amp; Drafting
              </h2>
              <button
                type="button"
                onClick={() => setInboundOpen(false)}
                aria-label="Close inbound email triage dialog"
                className="flex h-11 w-11 items-center justify-center text-[var(--muted-ivory)] hover:text-[var(--ivory)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              onSubmit={handleProcessInboundReply}
              className="space-y-3 text-xs"
            >
              <div>
                <label className="mb-1 block text-[var(--champagne)]">
                  Sender Email
                </label>
                <input
                  required
                  type="email"
                  value={inboundFrom}
                  onChange={(e) => setInboundFrom(e.target.value)}
                  placeholder="partner@hospital.org"
                  className="min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-3 py-2 text-[var(--ivory)]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[var(--champagne)]">
                  Subject
                </label>
                <input
                  required
                  value={inboundSubject}
                  onChange={(e) => setInboundSubject(e.target.value)}
                  placeholder="Re: Clinical Triage Pilot"
                  className="min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-3 py-2 text-[var(--ivory)]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[var(--champagne)]">
                  Reply Content (Untrusted Data)
                </label>
                <textarea
                  required
                  rows={5}
                  value={inboundBody}
                  onChange={(e) => setInboundBody(e.target.value)}
                  placeholder="Paste inbound email text to classify sentiment, intent, playbook alignment, and draft a human-reviewed reply..."
                  className="w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-3 py-2 text-[var(--ivory)]"
                />
              </div>
              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setInboundOpen(false)}
                  className="min-h-[44px] border border-[var(--charcoal)] px-4 py-2 text-[var(--muted-ivory)] uppercase"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={processingInbound}
                  className="min-h-[44px] border border-[var(--antique-gold)] bg-[var(--antique-gold)]/20 px-4 py-2 text-[var(--champagne)] uppercase disabled:opacity-50"
                >
                  {processingInbound ? "Classifying..." : "Classify & Draft Reply"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
