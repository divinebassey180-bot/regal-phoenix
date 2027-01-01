"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  ClipboardCopy,
  Clock,
  Download,
  ExternalLink,
  PauseCircle,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import type {
  AutonomousApprovalQueueRecord,
  AutonomousAssignmentMemory,
  AutonomousAssignmentRecord,
  AutonomousTaskCheckpointRecord,
  AutonomousTaskRecord,
  AutonomyPolicyRecord,
  EmailAccountRecord,
  PlaybookRecord,
  Project,
} from "@/types/platform";

interface AutonomousConsoleClientProps {
  orgSlug: string;
  orgName: string;
  initialAssignments: AutonomousAssignmentRecord[];
  initialApprovals: AutonomousApprovalQueueRecord[];
  initialPolicy: AutonomyPolicyRecord;
  projects: Project[];
  playbooks: PlaybookRecord[];
  emailAccounts: EmailAccountRecord[];
  readiness: {
    searchProvider: string;
    serviceRoleConfigured: boolean;
    cronSecretConfigured: boolean;
  };
}

const STATUS_BADGE_MAP: Record<string, string> = {
  completed: "border-emerald-500/40 bg-emerald-950/40 text-emerald-200",
  executed: "border-emerald-500/40 bg-emerald-950/40 text-emerald-200",
  approved: "border-emerald-500/40 bg-emerald-950/40 text-emerald-200",
  running: "border-[var(--antique-gold)] bg-[var(--antique-gold)]/15 text-[var(--champagne)]",
  queued: "border-[var(--antique-gold)]/45 bg-[var(--charcoal)] text-[var(--champagne)]",
  ready: "border-[var(--antique-gold)]/45 bg-[var(--charcoal)] text-[var(--champagne)]",
  awaiting_approval: "border-amber-500/45 bg-amber-950/40 text-amber-200",
  pending: "border-[var(--charcoal)] bg-[var(--charcoal)]/60 text-[var(--muted-ivory)]",
  failed: "border-red-500/45 bg-red-950/40 text-red-200",
  rejected: "border-red-500/45 bg-red-950/40 text-red-200",
  cancelled: "border-[var(--charcoal)] bg-[var(--charcoal)]/40 text-[var(--muted-ivory)]/60",
  skipped: "border-[var(--charcoal)] bg-[var(--charcoal)]/40 text-[var(--muted-ivory)]/60",
};

export function AutonomousConsoleClient({
  orgSlug,
  orgName,
  initialAssignments,
  initialApprovals,
  initialPolicy,
  projects,
  playbooks,
  emailAccounts,
  readiness,
}: AutonomousConsoleClientProps) {
  const [activeTab, setActiveTab] = useState<"assignments" | "approvals" | "policy">(
    "assignments"
  );
  const [assignments, setAssignments] =
    useState<AutonomousAssignmentRecord[]>(initialAssignments);
  const [approvals, setApprovals] =
    useState<AutonomousApprovalQueueRecord[]>(initialApprovals);
  const [policy, setPolicy] = useState<AutonomyPolicyRecord>(initialPolicy);

  const [selectedId, setSelectedId] = useState<string | null>(
    initialAssignments[0]?.id ?? null
  );
  const [tasks, setTasks] = useState<AutonomousTaskRecord[]>([]);
  const [checkpoints, setCheckpoints] = useState<AutonomousTaskCheckpointRecord[]>(
    []
  );
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Composer form state
  const [objective, setObjective] = useState("");
  const [title, setTitle] = useState("");
  const [projectId, setProjectId] = useState<string>(projects[0]?.id ?? "");
  const [playbookId, setPlaybookId] = useState<string>(playbooks[0]?.id ?? "");
  const [emailAccountId, setEmailAccountId] = useState<string>(
    emailAccounts.find((a) => a.status === "connected")?.id ?? ""
  );
  const [autonomyMode, setAutonomyMode] = useState<
    "supervised" | "policy_autonomous"
  >("supervised");
  const [allowAutoSend, setAllowAutoSend] = useState(false);
  const [targetLeadCount, setTargetLeadCount] = useState(10);
  const [instructions, setInstructions] = useState("");
  const [copiedReport, setCopiedReport] = useState(false);

  // Policy editable state
  const [policyDraft, setPolicyDraft] = useState<AutonomyPolicyRecord>(initialPolicy);
  const [blockedDomainsInput, setBlockedDomainsInput] = useState(
    (initialPolicy.blocked_domains ?? []).join(", ")
  );

  const selectedAssignment =
    assignments.find((a) => a.id === selectedId) ?? null;
  const pendingApprovalCount = approvals.filter(
    (a) => a.status === "pending"
  ).length;

  const fetchOverview = useCallback(async () => {
    const res = await fetch(`/api/workspace/${orgSlug}/autonomous`, {
      cache: "no-store",
    });
    if (!res.ok) return;
    const data = await res.json();
    setAssignments(data.assignments ?? []);
    setApprovals(data.approvals ?? []);
    if (data.policy) {
      setPolicy(data.policy);
    }
  }, [orgSlug]);

  const fetchAssignmentDetail = useCallback(
    async (assignmentId: string) => {
      setLoadingDetail(true);
      try {
        const res = await fetch(
          `/api/workspace/${orgSlug}/autonomous/assignments/${assignmentId}`,
          { cache: "no-store" }
        );
        if (!res.ok) return;
        const data = await res.json();
        if (data.assignment) {
          setAssignments((prev) =>
            prev.map((a) => (a.id === assignmentId ? data.assignment : a))
          );
        }
        setTasks(data.tasks ?? []);
        setCheckpoints(data.checkpoints ?? []);
      } finally {
        setLoadingDetail(false);
      }
    },
    [orgSlug]
  );

  useEffect(() => {
    if (!selectedId) return;
    let cancelled = false;
    (async () => {
      const res = await fetch(
        `/api/workspace/${orgSlug}/autonomous/assignments/${selectedId}`,
        { cache: "no-store" }
      );
      if (!res.ok || cancelled) return;
      const data = await res.json();
      if (cancelled) return;
      if (data.assignment) {
        setAssignments((prev) =>
          prev.map((a) => (a.id === selectedId ? data.assignment : a))
        );
      }
      setTasks(data.tasks ?? []);
      setCheckpoints(data.checkpoints ?? []);
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedId, orgSlug]);

  // Poll cleanly ONLY while selected assignment is actively queued or running
  useEffect(() => {
    if (
      !selectedAssignment ||
      !["queued", "running"].includes(selectedAssignment.status)
    ) {
      return;
    }
    const timer = setInterval(() => {
      void fetchAssignmentDetail(selectedAssignment.id);
      void fetchOverview();
    }, 5000);
    return () => clearInterval(timer);
  }, [selectedAssignment, fetchAssignmentDetail, fetchOverview]);

  async function handleLaunchAssignment(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setBusyAction("launch");
    try {
      const res = await fetch(`/api/workspace/${orgSlug}/autonomous`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim() || undefined,
          objective: objective.trim(),
          projectId: projectId || null,
          playbookId: playbookId || null,
          emailAccountId: emailAccountId || null,
          autonomyMode,
          allowAutoSend,
          targetLeadCount: Number(targetLeadCount) || 10,
          instructions: instructions.trim() || undefined,
          runImmediately: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to launch autonomous assignment.");
      }

      setAssignments((prev) => [data.assignment, ...prev]);
      setSelectedId(data.assignment.id);
      setTasks(data.tasks ?? []);
      setObjective("");
      setTitle("");
      setInstructions("");
      setFeedback({
        type: "success",
        text: `Launched "${data.assignment.title}" with ${
          (data.tasks ?? []).length
        } dependency-ordered subtasks. Server execution has started asynchronously.`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to create assignment.",
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleAssignmentAction(
    assignmentId: string,
    action: "run_step" | "resume" | "cancel" | "replan"
  ) {
    setFeedback(null);
    setBusyAction(`${action}:${assignmentId}`);
    try {
      const res = await fetch(
        `/api/workspace/${orgSlug}/autonomous/assignments/${assignmentId}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            action === "run_step" || action === "resume"
              ? { action, maxSteps: 3 }
              : { action }
          ),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `Failed to ${action} assignment.`);
      }

      if (data.assignment) {
        setAssignments((prev) =>
          prev.map((a) => (a.id === assignmentId ? data.assignment : a))
        );
      }
      if (data.tasks) setTasks(data.tasks);
      if (data.checkpoints) setCheckpoints(data.checkpoints);
      await fetchOverview();

      setFeedback({
        type: "success",
        text:
          action === "cancel"
            ? "Assignment cancelled cleanly."
            : `Worker executed ${data.workerResult?.stepsExecuted ?? 0} step(s).`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Action failed.",
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleApprovalDecision(
    approvalId: string,
    decision: "approved" | "rejected",
    executeNow: boolean
  ) {
    setFeedback(null);
    setBusyAction(`approval:${approvalId}`);
    try {
      const res = await fetch(
        `/api/workspace/${orgSlug}/autonomous/approvals/${approvalId}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            decision,
            executeNow,
            emailAccountId: emailAccountId || null,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to submit approval decision.");
      }

      setApprovals((prev) =>
        prev.map((a) => (a.id === approvalId ? data.approval : a))
      );
      await fetchOverview();
      if (selectedId) {
        await fetchAssignmentDetail(selectedId);
      }
      setFeedback({
        type: "success",
        text: `Approval item marked as ${data.approval.status}.`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Decision failed.",
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSavePolicy(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setBusyAction("policy");
    try {
      const blocked = blockedDomainsInput
        .split(/[\s,]+/)
        .map((d) => d.trim().toLowerCase())
        .filter(Boolean);

      const res = await fetch(`/api/workspace/${orgSlug}/autonomous/policy`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: policyDraft.mode,
          allow_autonomous_research: policyDraft.allow_autonomous_research,
          allow_autonomous_drafting: policyDraft.allow_autonomous_drafting,
          allow_autonomous_outreach_send: policyDraft.allow_autonomous_outreach_send,
          allow_autonomous_routine_reply: policyDraft.allow_autonomous_routine_reply,
          allow_autonomous_followup: policyDraft.allow_autonomous_followup,
          max_emails_per_assignment: Number(policyDraft.max_emails_per_assignment),
          min_compatibility_score: Number(policyDraft.min_compatibility_score),
          min_email_confidence: Number(policyDraft.min_email_confidence),
          require_verified_email_source: policyDraft.require_verified_email_source,
          blocked_domains: blocked,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to save policy.");
      }
      setPolicy(data.policy);
      setPolicyDraft(data.policy);
      setFeedback({
        type: "success",
        text: "Organisation autonomy guardrails saved.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to save policy.",
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function copyReport(reportText: string) {
    await navigator.clipboard.writeText(reportText);
    setCopiedReport(true);
    setTimeout(() => setCopiedReport(false), 2000);
  }

  function downloadReport(assignmentRow: AutonomousAssignmentRecord) {
    if (!assignmentRow.final_report) return;
    const blob = new Blob([assignmentRow.final_report], {
      type: "text/markdown;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${assignmentRow.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .slice(0, 48)}-report.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const memory = selectedAssignment
    ? (selectedAssignment.memory as AutonomousAssignmentMemory)
    : null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex flex-col justify-between gap-4 border-b border-[var(--charcoal)] pb-5 sm:flex-row sm:items-end">
        <div className="min-w-0">
          <p className="text-[11px] font-medium tracking-[0.22em] text-[var(--antique-gold)] uppercase">
            Native Autonomous Operations Engine
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold text-[var(--ivory)] sm:text-3xl">
            {orgName} — Autonomous Ops
          </h1>
          <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-[var(--muted-ivory)]/80">
            Submit natural-language business objectives. LeadHuntr X decomposes
            tasks into a durable dependency DAG, conducts live research,
            scores partners, prepares personalised Gmail drafts, enforces policy
            approval gates, and continues executing server-side after browser
            closure.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            void fetchOverview();
            if (selectedId) void fetchAssignmentDetail(selectedId);
          }}
          className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 border border-[var(--charcoal)] bg-[var(--charcoal)]/40 px-4 py-2 text-xs tracking-[0.12em] text-[var(--champagne)] uppercase transition-colors hover:border-[var(--antique-gold)]/50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh State
        </button>
      </header>

      {/* Infrastructure & Guardrail Readiness Strip */}
      <section className="grid gap-3 sm:grid-cols-3">
        <div className="border border-[var(--charcoal)] bg-[var(--charcoal)]/25 p-3.5">
          <p className="text-[11px] tracking-[0.14em] text-[var(--muted-ivory)]/70 uppercase">
            External Search Grounding
          </p>
          <p className="mt-1.5 flex items-center gap-2 text-xs font-medium text-[var(--ivory)]">
            <span
              className={`h-2 w-2 rounded-full ${
                readiness.searchProvider !== "none"
                  ? "bg-emerald-400"
                  : "bg-red-400"
              }`}
            />
            {readiness.searchProvider === "tavily"
              ? "Tavily Research API"
              : readiness.searchProvider === "serper"
                ? "Serper Search API"
                : readiness.searchProvider === "gemini_google_search"
                  ? "Gemini Google Search Grounding"
                  : "Not configured"}
          </p>
        </div>

        <div className="border border-[var(--charcoal)] bg-[var(--charcoal)]/25 p-3.5">
          <p className="text-[11px] tracking-[0.14em] text-[var(--muted-ivory)]/70 uppercase">
            Autonomy Policy Mode
          </p>
          <p className="mt-1.5 flex items-center gap-2 text-xs font-medium text-[var(--champagne)]">
            <ShieldCheck className="h-4 w-4 text-[var(--antique-gold)]" />
            {policy.mode} (max {policy.max_emails_per_assignment} sends)
          </p>
        </div>

        <div className="border border-[var(--charcoal)] bg-[var(--charcoal)]/25 p-3.5">
          <p className="text-[11px] tracking-[0.14em] text-[var(--muted-ivory)]/70 uppercase">
            Background Continuation
          </p>
          <p className="mt-1.5 text-xs text-[var(--ivory)]">
            Server <code className="text-[var(--champagne)]">after()</code>{" "}
            Active · Scheduled Cron:{" "}
            <span
              className={
                readiness.serviceRoleConfigured && readiness.cronSecretConfigured
                  ? "text-emerald-300"
                  : "text-amber-300"
              }
            >
              {readiness.serviceRoleConfigured && readiness.cronSecretConfigured
                ? "Armed"
                : "Needs Service Role + CRON_SECRET"}
            </span>
          </p>
        </div>
      </section>

      {feedback && (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={`flex items-start justify-between gap-3 border px-4 py-3 text-xs ${
            feedback.type === "error"
              ? "border-red-500/40 bg-red-950/35 text-red-200"
              : "border-emerald-500/40 bg-emerald-950/35 text-emerald-200"
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="min-h-[32px] px-2 text-[11px] uppercase opacity-75 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Autonomous operations sections"
        className="flex flex-wrap gap-2 border-b border-[var(--charcoal)] pb-3"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "assignments"}
          onClick={() => setActiveTab("assignments")}
          className={`inline-flex min-h-[44px] items-center gap-2 border px-4 py-2 text-xs font-medium tracking-[0.1em] uppercase transition-colors ${
            activeTab === "assignments"
              ? "border-[var(--antique-gold)] bg-[var(--antique-gold)]/15 text-[var(--champagne)]"
              : "border-[var(--charcoal)] text-[var(--muted-ivory)] hover:text-[var(--ivory)]"
          }`}
        >
          <Bot className="h-4 w-4 text-[var(--antique-gold)]" />
          Assignments ({assignments.length})
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "approvals"}
          onClick={() => setActiveTab("approvals")}
          className={`inline-flex min-h-[44px] items-center gap-2 border px-4 py-2 text-xs font-medium tracking-[0.1em] uppercase transition-colors ${
            activeTab === "approvals"
              ? "border-[var(--antique-gold)] bg-[var(--antique-gold)]/15 text-[var(--champagne)]"
              : "border-[var(--charcoal)] text-[var(--muted-ivory)] hover:text-[var(--ivory)]"
          }`}
        >
          <ShieldCheck className="h-4 w-4 text-[var(--antique-gold)]" />
          Approval Queue
          {pendingApprovalCount > 0 && (
            <span className="bg-[var(--antique-gold)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--obsidian)]">
              {pendingApprovalCount}
            </span>
          )}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "policy"}
          onClick={() => {
            setPolicyDraft(policy);
            setBlockedDomainsInput((policy.blocked_domains ?? []).join(", "));
            setActiveTab("policy");
          }}
          className={`inline-flex min-h-[44px] items-center gap-2 border px-4 py-2 text-xs font-medium tracking-[0.1em] uppercase transition-colors ${
            activeTab === "policy"
              ? "border-[var(--antique-gold)] bg-[var(--antique-gold)]/15 text-[var(--champagne)]"
              : "border-[var(--charcoal)] text-[var(--muted-ivory)] hover:text-[var(--ivory)]"
          }`}
        >
          <AlertTriangle className="h-4 w-4 text-[var(--antique-gold)]" />
          Policy Guardrails
        </button>
      </div>

      {/* TAB 1: ASSIGNMENTS & LIVE DAG */}
      {activeTab === "assignments" && (
        <div className="space-y-6">
          {/* Natural Language Objective Composer */}
          <form
            onSubmit={handleLaunchAssignment}
            className="border border-[var(--charcoal)] bg-[var(--charcoal)]/20 p-4 sm:p-6"
          >
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <h2 className="font-display text-base font-medium text-[var(--ivory)]">
                  Submit Autonomous Assignment
                </h2>
                <p className="mt-0.5 text-xs text-[var(--muted-ivory)]/70">
                  Describe the goal, target count, region, and outreach scope in
                  plain English.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setTitle(`Institutional Partner Discovery — ${orgName}`);
                  setObjective(
                    `Research 10 potential institutional partners for ${orgName} in Nigeria. Identify relevant organisations and decision-makers, investigate their suitability, verify publicly available contact information, rank opportunities, prepare personalised partnership emails and send authorised outreach. Monitor incoming responses, classify them and automatically respond to routine enquiries within approved organisational policies. Escalate consequential or sensitive matters for human approval. Produce a comprehensive final report.`
                  );
                }}
                className="inline-flex min-h-[44px] shrink-0 items-center gap-2 border border-[var(--antique-gold)]/40 bg-[var(--antique-gold)]/10 px-3.5 py-2 text-[11px] font-medium tracking-[0.1em] text-[var(--champagne)] uppercase hover:bg-[var(--antique-gold)]/20"
              >
                <Sparkles className="h-3.5 w-3.5 text-[var(--antique-gold)]" />
                Load Partner Outreach Template
              </button>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="sm:col-span-2">
                <label className="block text-[11px] tracking-[0.14em] text-[var(--muted-ivory)] uppercase">
                  Assignment Title (optional)
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={`e.g. Q1 Institutional Partnerships — ${orgName}`}
                  className="mt-1.5 min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-3.5 py-2.5 text-base text-[var(--ivory)] outline-none focus:border-[var(--antique-gold)] sm:text-sm"
                />
              </div>

              <div>
                <label className="block text-[11px] tracking-[0.14em] text-[var(--muted-ivory)] uppercase">
                  Project Context
                </label>
                <select
                  value={projectId}
                  onChange={(e) => setProjectId(e.target.value)}
                  className="mt-1.5 min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-3 py-2.5 text-base text-[var(--ivory)] outline-none focus:border-[var(--antique-gold)] sm:text-sm"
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
                <label className="block text-[11px] tracking-[0.14em] text-[var(--muted-ivory)] uppercase">
                  Target Lead Count
                </label>
                <input
                  type="number"
                  min={1}
                  max={25}
                  value={targetLeadCount}
                  onChange={(e) => setTargetLeadCount(Number(e.target.value))}
                  className="mt-1.5 min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-3.5 py-2.5 text-base text-[var(--ivory)] outline-none focus:border-[var(--antique-gold)] sm:text-sm"
                />
              </div>
            </div>

            <div className="mt-4">
              <label className="block text-[11px] tracking-[0.14em] text-[var(--muted-ivory)] uppercase">
                Natural-Language Objective
              </label>
              <textarea
                required
                minLength={10}
                rows={4}
                value={objective}
                onChange={(e) => setObjective(e.target.value)}
                placeholder="Describe what LeadHuntr X should research, verify, draft, send, monitor, and report..."
                className="mt-1.5 w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-3.5 py-2.5 text-base text-[var(--ivory)] outline-none focus:border-[var(--antique-gold)] sm:text-sm"
              />
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="block text-[11px] tracking-[0.14em] text-[var(--muted-ivory)] uppercase">
                  Operational Playbook
                </label>
                <select
                  value={playbookId}
                  onChange={(e) => setPlaybookId(e.target.value)}
                  className="mt-1.5 min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-3 py-2.5 text-base text-[var(--ivory)] outline-none focus:border-[var(--antique-gold)] sm:text-sm"
                >
                  <option value="">Default stage gates</option>
                  {playbooks.map((pb) => (
                    <option key={pb.id} value={pb.id}>
                      {pb.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] tracking-[0.14em] text-[var(--muted-ivory)] uppercase">
                  Gmail Sender Account
                </label>
                <select
                  value={emailAccountId}
                  onChange={(e) => setEmailAccountId(e.target.value)}
                  className="mt-1.5 min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-3 py-2.5 text-base text-[var(--ivory)] outline-none focus:border-[var(--antique-gold)] sm:text-sm"
                >
                  <option value="">Drafts only (no sender bound)</option>
                  {emailAccounts.map((acct) => (
                    <option key={acct.id} value={acct.id}>
                      {acct.email_address} ({acct.status})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] tracking-[0.14em] text-[var(--muted-ivory)] uppercase">
                  Autonomy Execution Mode
                </label>
                <select
                  value={autonomyMode}
                  onChange={(e) =>
                    setAutonomyMode(
                      e.target.value as "supervised" | "policy_autonomous"
                    )
                  }
                  className="mt-1.5 min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-3 py-2.5 text-base text-[var(--ivory)] outline-none focus:border-[var(--antique-gold)] sm:text-sm"
                >
                  <option value="supervised">
                    Supervised (queue outreach & escalations)
                  </option>
                  <option value="policy_autonomous">
                    Policy-Autonomous (honour org guardrails)
                  </option>
                </select>
              </div>
            </div>

            <div className="mt-4 flex flex-col justify-between gap-4 border-t border-[var(--charcoal)] pt-4 sm:flex-row sm:items-center">
              <label className="flex min-h-[44px] cursor-pointer items-center gap-3 text-xs text-[var(--muted-ivory)]">
                <input
                  type="checkbox"
                  checked={allowAutoSend}
                  onChange={(e) => setAllowAutoSend(e.target.checked)}
                  className="h-5 w-5 accent-[var(--antique-gold)]"
                />
                <span>
                  Authorise auto-sending verified routine outreach within
                  policy thresholds
                </span>
              </label>

              <button
                type="submit"
                disabled={busyAction === "launch" || !objective.trim()}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 border border-[var(--antique-gold)] bg-[var(--antique-gold)] px-5 py-2.5 text-xs font-semibold tracking-[0.14em] text-[var(--obsidian)] uppercase transition-colors hover:bg-[var(--deep-antique-gold)] disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5" />
                {busyAction === "launch"
                  ? "Planning & Queueing..."
                  : "Launch Assignment"}
              </button>
            </div>
          </form>

          {/* Assignments List & Inspector */}
          <div className="grid gap-6 xl:grid-cols-12">
            {/* Assignment Cards */}
            <div className="space-y-3 xl:col-span-5">
              <h3 className="text-[11px] font-medium tracking-[0.18em] text-[var(--muted-ivory)] uppercase">
                Assignments ({assignments.length})
              </h3>
              {assignments.length === 0 ? (
                <div className="border border-dashed border-[var(--charcoal)] p-6 text-center text-xs text-[var(--muted-ivory)]/70">
                  No autonomous assignments yet. Submit an objective above to
                  generate a persistent execution DAG.
                </div>
              ) : (
                <div className="space-y-3">
                  {assignments.map((a) => {
                    const selected = a.id === selectedId;
                    return (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => setSelectedId(a.id)}
                        className={`block min-h-[44px] w-full border p-4 text-left transition-colors ${
                          selected
                            ? "border-[var(--antique-gold)] bg-[var(--antique-gold)]/10"
                            : "border-[var(--charcoal)] bg-[var(--charcoal)]/20 hover:border-[var(--antique-gold)]/40"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="line-clamp-2 text-sm font-medium text-[var(--ivory)]">
                            {a.title}
                          </span>
                          <span
                            className={`shrink-0 border px-2 py-0.5 text-[10px] tracking-[0.1em] uppercase ${
                              STATUS_BADGE_MAP[a.status] ??
                              STATUS_BADGE_MAP.pending
                            }`}
                          >
                            {a.status.replace(/_/g, " ")}
                          </span>
                        </div>
                        <p className="mt-1.5 line-clamp-2 text-xs text-[var(--muted-ivory)]/70">
                          {a.objective}
                        </p>
                        <div className="mt-3 flex items-center justify-between gap-3">
                          <div className="h-1.5 flex-1 bg-[var(--charcoal)]">
                            <div
                              className="h-full bg-[var(--antique-gold)] transition-all"
                              style={{ width: `${a.progress_pct}%` }}
                            />
                          </div>
                          <span className="text-[11px] font-medium text-[var(--champagne)]">
                            {a.progress_pct}%
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Detail Inspector */}
            <div className="xl:col-span-7">
              {!selectedAssignment ? (
                <div className="border border-dashed border-[var(--charcoal)] p-8 text-center text-xs text-[var(--muted-ivory)]/70">
                  Select an assignment to inspect its live DAG subtasks,
                  checkpoints, outreach campaign, and executive report.
                </div>
              ) : (
                <div className="space-y-5 border border-[var(--charcoal)] bg-[var(--charcoal)]/15 p-4 sm:p-6">
                  <div className="flex flex-col justify-between gap-4 border-b border-[var(--charcoal)] pb-4 sm:flex-row sm:items-start">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`border px-2 py-0.5 text-[10px] tracking-[0.1em] uppercase ${
                            STATUS_BADGE_MAP[selectedAssignment.status] ??
                            STATUS_BADGE_MAP.pending
                          }`}
                        >
                          {selectedAssignment.status.replace(/_/g, " ")}
                        </span>
                        <span className="text-[11px] text-[var(--muted-ivory)]/70">
                          Mode: {selectedAssignment.autonomy_mode}
                        </span>
                        {selectedAssignment.replan_count > 0 && (
                          <span className="text-[11px] text-[var(--champagne)]">
                            · Replans: {selectedAssignment.replan_count}
                          </span>
                        )}
                      </div>
                      <h3 className="mt-2 font-display text-lg font-medium text-[var(--ivory)]">
                        {selectedAssignment.title}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-[var(--muted-ivory)]/80">
                        {selectedAssignment.objective}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {!["completed", "cancelled"].includes(
                        selectedAssignment.status
                      ) && (
                        <>
                          <button
                            type="button"
                            disabled={Boolean(busyAction)}
                            onClick={() =>
                              void handleAssignmentAction(
                                selectedAssignment.id,
                                "run_step"
                              )
                            }
                            className="inline-flex min-h-[44px] items-center gap-1.5 border border-[var(--antique-gold)] bg-[var(--antique-gold)] px-3.5 py-2 text-[11px] font-semibold tracking-[0.1em] text-[var(--obsidian)] uppercase disabled:opacity-50"
                          >
                            <Play className="h-3.5 w-3.5" />
                            {busyAction?.startsWith("run_step:")
                              ? "Executing..."
                              : "Run Next Steps"}
                          </button>

                          <button
                            type="button"
                            disabled={Boolean(busyAction)}
                            onClick={() =>
                              void handleAssignmentAction(
                                selectedAssignment.id,
                                "cancel"
                              )
                            }
                            className="inline-flex min-h-[44px] items-center gap-1.5 border border-red-500/40 bg-red-950/30 px-3.5 py-2 text-[11px] tracking-[0.1em] text-red-200 uppercase disabled:opacity-50"
                          >
                            <PauseCircle className="h-3.5 w-3.5" />
                            Cancel
                          </button>
                        </>
                      )}
                      {selectedAssignment.campaign_id && (
                        <Link
                          href={`/workspace/${orgSlug}/campaigns`}
                          className="inline-flex min-h-[44px] items-center gap-1.5 border border-[var(--charcoal)] px-3.5 py-2 text-[11px] tracking-[0.1em] text-[var(--champagne)] uppercase hover:border-[var(--antique-gold)]/50"
                        >
                          Campaign
                          <ExternalLink className="h-3.5 w-3.5" />
                        </Link>
                      )}
                    </div>
                  </div>

                  {selectedAssignment.error_message && (
                    <div
                      role="alert"
                      className="border border-red-500/40 bg-red-950/35 px-3.5 py-2.5 text-xs text-red-200"
                    >
                      {selectedAssignment.error_message}
                    </div>
                  )}

                  {/* Persistent Operational Memory Summary */}
                  {memory && (
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <div className="border border-[var(--charcoal)] bg-[var(--obsidian)]/60 p-3">
                        <p className="text-[10px] tracking-[0.12em] text-[var(--muted-ivory)]/65 uppercase">
                          Leads Found
                        </p>
                        <p className="mt-1 font-display text-lg font-semibold text-[var(--ivory)]">
                          {memory.discoveredLeadIds.length}
                        </p>
                      </div>
                      <div className="border border-[var(--charcoal)] bg-[var(--obsidian)]/60 p-3">
                        <p className="text-[10px] tracking-[0.12em] text-[var(--muted-ivory)]/65 uppercase">
                          Qualified
                        </p>
                        <p className="mt-1 font-display text-lg font-semibold text-[var(--ivory)]">
                          {memory.qualifiedLeadIds.length}
                        </p>
                      </div>
                      <div className="border border-[var(--charcoal)] bg-[var(--obsidian)]/60 p-3">
                        <p className="text-[10px] tracking-[0.12em] text-[var(--muted-ivory)]/65 uppercase">
                          Drafts Prepared
                        </p>
                        <p className="mt-1 font-display text-lg font-semibold text-[var(--ivory)]">
                          {memory.draftedMessageIds.length}
                        </p>
                      </div>
                      <div className="border border-[var(--charcoal)] bg-[var(--obsidian)]/60 p-3">
                        <p className="text-[10px] tracking-[0.12em] text-[var(--muted-ivory)]/65 uppercase">
                          Sent / Approvals
                        </p>
                        <p className="mt-1 font-display text-lg font-semibold text-[var(--champagne)]">
                          {memory.sentMessageIds.length} /{" "}
                          {memory.approvalIds.length}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Subtask Dependency DAG */}
                  <div>
                    <div className="flex items-center justify-between">
                      <h4 className="text-[11px] font-medium tracking-[0.16em] text-[var(--muted-ivory)] uppercase">
                        Execution DAG Subtasks ({tasks.length})
                      </h4>
                      {loadingDetail && (
                        <span className="text-[11px] text-[var(--muted-ivory)]/60">
                          Syncing...
                        </span>
                      )}
                    </div>
                    <div className="mt-3 space-y-2.5">
                      {tasks.map((t) => (
                        <div
                          key={t.id}
                          className="border border-[var(--charcoal)] bg-[var(--obsidian)]/70 p-3.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-[11px] font-mono text-[var(--antique-gold)]">
                                #{t.sequence_order}
                              </span>
                              <span className="text-xs font-medium text-[var(--ivory)]">
                                {t.title}
                              </span>
                            </div>
                            <span
                              className={`border px-2 py-0.5 text-[10px] tracking-[0.1em] uppercase ${
                                STATUS_BADGE_MAP[t.status] ??
                                STATUS_BADGE_MAP.pending
                              }`}
                            >
                              {t.status}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-[var(--muted-ivory)]/75">
                            {t.instructions}
                          </p>
                          <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-[var(--muted-ivory)]/60">
                            <span>Type: {t.task_type}</span>
                            {t.depends_on_keys.length > 0 && (
                              <span>
                                Depends on: {t.depends_on_keys.join(", ")}
                              </span>
                            )}
                            <span>
                              Attempts: {t.attempt_count}/{t.max_attempts}
                            </span>
                          </div>
                          {t.last_error && (
                            <p className="mt-2 text-[11px] text-red-300">
                              Last error: {t.last_error}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Final Executive Report */}
                  {selectedAssignment.final_report && (
                    <div className="border border-[var(--antique-gold)]/35 bg-[var(--obsidian)] p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--charcoal)] pb-3">
                        <h4 className="font-display text-sm font-medium text-[var(--champagne)]">
                          Final Intelligence Report
                        </h4>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              void copyReport(selectedAssignment.final_report!)
                            }
                            className="inline-flex min-h-[44px] items-center gap-1.5 border border-[var(--charcoal)] px-3 py-1.5 text-[11px] text-[var(--ivory)] uppercase hover:border-[var(--antique-gold)]"
                          >
                            <ClipboardCopy className="h-3.5 w-3.5" />
                            {copiedReport ? "Copied" : "Copy"}
                          </button>
                          <button
                            type="button"
                            onClick={() => downloadReport(selectedAssignment)}
                            className="inline-flex min-h-[44px] items-center gap-1.5 border border-[var(--charcoal)] px-3 py-1.5 text-[11px] text-[var(--ivory)] uppercase hover:border-[var(--antique-gold)]"
                          >
                            <Download className="h-3.5 w-3.5" />
                            Download .md
                          </button>
                        </div>
                      </div>
                      <pre className="mt-3 max-h-[60dvh] overflow-y-auto whitespace-pre-wrap font-sans text-xs leading-relaxed text-[var(--ivory)]/90">
                        {selectedAssignment.final_report}
                      </pre>
                    </div>
                  )}

                  {/* Checkpoints Log */}
                  {checkpoints.length > 0 && (
                    <div>
                      <h4 className="text-[11px] font-medium tracking-[0.16em] text-[var(--muted-ivory)] uppercase">
                        Persistent Checkpoints ({checkpoints.length})
                      </h4>
                      <div className="mt-2 space-y-2">
                        {checkpoints.slice(0, 8).map((cp) => (
                          <div
                            key={cp.id}
                            className="flex flex-col justify-between gap-1 border border-[var(--charcoal)]/80 bg-[var(--obsidian)]/40 px-3 py-2 text-[11px] sm:flex-row sm:items-center"
                          >
                            <div className="flex items-center gap-2">
                              <Clock className="h-3.5 w-3.5 text-[var(--antique-gold)]" />
                              <span className="font-medium text-[var(--ivory)]">
                                {cp.decision_type}
                              </span>
                              <span className="text-[var(--muted-ivory)]/60">
                                ({cp.phase})
                              </span>
                            </div>
                            <span className="text-[var(--muted-ivory)]/60">
                              {new Date(cp.created_at).toLocaleString()}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: HUMAN OVERSIGHT APPROVAL QUEUE */}
      {activeTab === "approvals" && (
        <div className="space-y-4">
          {approvals.length === 0 ? (
            <div className="border border-dashed border-[var(--charcoal)] p-8 text-center text-xs text-[var(--muted-ivory)]/75">
              No queued approval items. Consequential outreach sends, contract
              matters, and policy escalations appear here for one-tap review.
            </div>
          ) : (
            <div className="space-y-3">
              {approvals.map((item) => {
                const payload = (item.payload ?? {}) as Record<string, unknown>;
                const recipient =
                  typeof payload.recipient_email === "string"
                    ? payload.recipient_email
                    : null;
                const subject =
                  typeof payload.subject === "string" ? payload.subject : null;
                const bodyPreview =
                  typeof payload.body_preview === "string"
                    ? payload.body_preview
                    : null;

                return (
                  <div
                    key={item.id}
                    className="border border-[var(--charcoal)] bg-[var(--charcoal)]/20 p-4 sm:p-5"
                  >
                    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`border px-2 py-0.5 text-[10px] tracking-[0.1em] uppercase ${
                              STATUS_BADGE_MAP[item.status] ??
                              STATUS_BADGE_MAP.pending
                            }`}
                          >
                            {item.status}
                          </span>
                          <span className="border border-[var(--charcoal)] px-2 py-0.5 text-[10px] tracking-[0.08em] text-[var(--champagne)] uppercase">
                            {item.risk_category.replace(/_/g, " ")}
                          </span>
                        </div>
                        <h3 className="font-display text-sm font-medium text-[var(--ivory)]">
                          {item.title}
                        </h3>
                        <p className="text-xs text-[var(--muted-ivory)]/80">
                          {item.summary}
                        </p>
                      </div>

                      {item.status === "pending" && (
                        <div className="flex flex-wrap gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={busyAction === `approval:${item.id}`}
                            onClick={() =>
                              void handleApprovalDecision(
                                item.id,
                                "approved",
                                true
                              )
                            }
                            className="inline-flex min-h-[44px] items-center gap-1.5 border border-[var(--antique-gold)] bg-[var(--antique-gold)] px-3.5 py-2 text-[11px] font-semibold tracking-[0.1em] text-[var(--obsidian)] uppercase disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Approve & Execute
                          </button>
                          <button
                            type="button"
                            disabled={busyAction === `approval:${item.id}`}
                            onClick={() =>
                              void handleApprovalDecision(
                                item.id,
                                "rejected",
                                false
                              )
                            }
                            className="inline-flex min-h-[44px] items-center gap-1.5 border border-red-500/40 bg-red-950/30 px-3.5 py-2 text-[11px] tracking-[0.1em] text-red-200 uppercase disabled:opacity-50"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Reject
                          </button>
                        </div>
                      )}
                    </div>

                    {(recipient || subject || bodyPreview) && (
                      <div className="mt-3 border border-[var(--charcoal)] bg-[var(--obsidian)]/70 p-3 text-xs">
                        {recipient && (
                          <p className="text-[var(--muted-ivory)]">
                            <span className="text-[var(--antique-gold)]">
                              To:
                            </span>{" "}
                            {recipient}
                          </p>
                        )}
                        {subject && (
                          <p className="mt-1 text-[var(--ivory)] font-medium">
                            Subject: {subject}
                          </p>
                        )}
                        {bodyPreview && (
                          <p className="mt-2 whitespace-pre-wrap text-[var(--muted-ivory)]/80">
                            {bodyPreview}
                          </p>
                        )}
                      </div>
                    )}

                    {item.decision_note && (
                      <p className="mt-2 text-[11px] text-[var(--champagne)]">
                        Decision note: {item.decision_note}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: AUTONOMY POLICY GUARDRAILS */}
      {activeTab === "policy" && (
        <form
          onSubmit={handleSavePolicy}
          className="space-y-5 border border-[var(--charcoal)] bg-[var(--charcoal)]/20 p-4 sm:p-6"
        >
          <div>
            <h2 className="font-display text-base font-medium text-[var(--ivory)]">
              Organisation Autonomy Policy & Safety Guardrails
            </h2>
            <p className="mt-1 text-xs text-[var(--muted-ivory)]/75">
              Deterministic rules enforced server-side before any outbound
              communication or consequential step executes.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-[11px] tracking-[0.14em] text-[var(--muted-ivory)] uppercase">
                Default Autonomy Mode
              </label>
              <select
                value={policyDraft.mode}
                onChange={(e) =>
                  setPolicyDraft((p) => ({
                    ...p,
                    mode: e.target.value as AutonomyPolicyRecord["mode"],
                  }))
                }
                className="mt-1.5 min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-3 py-2 text-base text-[var(--ivory)] sm:text-sm"
              >
                <option value="manual_only">Manual Only</option>
                <option value="supervised">Supervised (Default Safe)</option>
                <option value="policy_autonomous">Policy-Autonomous</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] tracking-[0.14em] text-[var(--muted-ivory)] uppercase">
                Max Emails / Assignment
              </label>
              <input
                type="number"
                min={0}
                max={200}
                value={policyDraft.max_emails_per_assignment}
                onChange={(e) =>
                  setPolicyDraft((p) => ({
                    ...p,
                    max_emails_per_assignment: Number(e.target.value),
                  }))
                }
                className="mt-1.5 min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-3.5 py-2 text-base text-[var(--ivory)] sm:text-sm"
              />
            </div>

            <div>
              <label className="block text-[11px] tracking-[0.14em] text-[var(--muted-ivory)] uppercase">
                Min Compatibility Score
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={policyDraft.min_compatibility_score}
                onChange={(e) =>
                  setPolicyDraft((p) => ({
                    ...p,
                    min_compatibility_score: Number(e.target.value),
                  }))
                }
                className="mt-1.5 min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-3.5 py-2 text-base text-[var(--ivory)] sm:text-sm"
              />
            </div>

            <div>
              <label className="block text-[11px] tracking-[0.14em] text-[var(--muted-ivory)] uppercase">
                Min Lead Confidence (0–1)
              </label>
              <input
                type="number"
                step={0.05}
                min={0}
                max={1}
                value={policyDraft.min_email_confidence}
                onChange={(e) =>
                  setPolicyDraft((p) => ({
                    ...p,
                    min_email_confidence: Number(e.target.value),
                  }))
                }
                className="mt-1.5 min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-3.5 py-2 text-base text-[var(--ivory)] sm:text-sm"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                key: "allow_autonomous_research" as const,
                label: "Allow autonomous external research",
              },
              {
                key: "allow_autonomous_drafting" as const,
                label: "Allow personalised outreach drafting",
              },
              {
                key: "allow_autonomous_outreach_send" as const,
                label: "Allow policy-authorised outbound sends",
              },
              {
                key: "allow_autonomous_routine_reply" as const,
                label: "Allow routine enquiry auto-replies",
              },
              {
                key: "allow_autonomous_followup" as const,
                label: "Allow scheduled follow-up execution",
              },
              {
                key: "require_verified_email_source" as const,
                label: "Require verified source URL on emails",
              },
            ].map((toggle) => (
              <label
                key={toggle.key}
                className="flex min-h-[44px] cursor-pointer items-center gap-3 border border-[var(--charcoal)] bg-[var(--obsidian)]/60 px-3.5 py-2.5 text-xs text-[var(--ivory)]"
              >
                <input
                  type="checkbox"
                  checked={Boolean(policyDraft[toggle.key])}
                  onChange={(e) =>
                    setPolicyDraft((p) => ({
                      ...p,
                      [toggle.key]: e.target.checked,
                    }))
                  }
                  className="h-5 w-5 accent-[var(--antique-gold)]"
                />
                <span>{toggle.label}</span>
              </label>
            ))}
          </div>

          <div>
            <label className="block text-[11px] tracking-[0.14em] text-[var(--muted-ivory)] uppercase">
              Blocked Domains (comma-separated)
            </label>
            <input
              type="text"
              value={blockedDomainsInput}
              onChange={(e) => setBlockedDomainsInput(e.target.value)}
              placeholder="e.g. competitor.com, example.org"
              className="mt-1.5 min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-3.5 py-2.5 text-base text-[var(--ivory)] sm:text-sm"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busyAction === "policy"}
              className="inline-flex min-h-[44px] items-center gap-2 border border-[var(--antique-gold)] bg-[var(--antique-gold)] px-5 py-2.5 text-xs font-semibold tracking-[0.14em] text-[var(--obsidian)] uppercase disabled:opacity-50"
            >
              <ShieldCheck className="h-4 w-4" />
              {busyAction === "policy" ? "Saving Policy..." : "Save Policy"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
