"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  GitBranch,
  Play,
  Plus,
  ShieldCheck,
  X,
} from "lucide-react";
import type {
  PlaybookRecord,
  PlaybookRunRecord,
  PlaybookScenario,
  PlaybookStageRecord,
  PlaybookVersionRecord,
  Project,
} from "@/types/platform";

interface PlaybookBundle {
  playbook: PlaybookRecord;
  currentVersion: PlaybookVersionRecord | null;
  stages: PlaybookStageRecord[];
}

const SCENARIO_LABELS: Array<{ key: PlaybookScenario; label: string }> = [
  { key: "positive", label: "Positive" },
  { key: "request_for_information", label: "Info Request" },
  { key: "objection", label: "Objection" },
  { key: "no_response", label: "No Response" },
  { key: "follow_up", label: "Follow-up" },
  { key: "negative", label: "Negative" },
];

export function PlaybooksClient({
  orgSlug,
  organisationName,
  initialPlaybooks,
  initialRuns,
  projects,
  canManage,
  canApprove,
}: {
  orgSlug: string;
  organisationName: string;
  initialPlaybooks: PlaybookBundle[];
  initialRuns: PlaybookRunRecord[];
  projects: Project[];
  canManage: boolean;
  canApprove: boolean;
}) {
  const router = useRouter();
  const [playbooks, setPlaybooks] =
    useState<PlaybookBundle[]>(initialPlaybooks);
  const [runs, setRuns] = useState<PlaybookRunRecord[]>(initialRuns);
  const [selectedPlaybookId, setSelectedPlaybookId] = useState<string>(
    initialPlaybooks[0]?.playbook.id ?? ""
  );

  const selectedBundle =
    playbooks.find((b) => b.playbook.id === selectedPlaybookId) ??
    playbooks[0] ??
    null;

  // Start run state
  const [targetLabel, setTargetLabel] = useState("");
  const [runProjectId, setRunProjectId] = useState(projects[0]?.id ?? "");
  const [startingRun, setStartingRun] = useState(false);

  // Active run interaction
  const [activeRunId, setActiveRunId] = useState<string>(
    initialRuns[0]?.id ?? ""
  );
  const activeRun =
    runs.find((r) => r.id === activeRunId) ??
    runs.find((r) => r.playbook_id === selectedBundle?.playbook.id) ??
    null;

  const [stageInputValues, setStageInputValues] = useState<
    Record<string, string>
  >({});
  const [scenario, setScenario] = useState<PlaybookScenario>("positive");
  const [note, setNote] = useState("");
  const [aiQuestion, setAiQuestion] = useState("");
  const [aiAdvice, setAiAdvice] = useState<{
    answer: string;
    model: string;
  } | null>(null);
  const [busyRun, setBusyRun] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  // Create playbook modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newCategory, setNewCategory] = useState<
    "outreach" | "partnership" | "grant" | "research" | "operations"
  >("operations");
  const [newStageName, setNewStageName] = useState("Initial Qualification");
  const [newStageKey, setNewStageKey] = useState("initial_qualification");
  const [newStageInstructions, setNewStageInstructions] = useState(
    "Verify evidence and document key facts before progressing."
  );
  const [newStageApproval, setNewStageApproval] = useState(true);
  const [creatingPb, setCreatingPb] = useState(false);

  async function handleStartRun(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedBundle || !targetLabel.trim()) return;
    setError(null);
    setStatus(null);
    setStartingRun(true);

    try {
      const res = await fetch(`/api/workspace/${orgSlug}/playbooks/runs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          playbook_id: selectedBundle.playbook.id,
          project_id: runProjectId || null,
          target_label: targetLabel.trim(),
          initial_inputs: {},
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to start playbook run.");
        setStartingRun(false);
        return;
      }
      setRuns((prev) => [json.run, ...prev]);
      setActiveRunId(json.run.id);
      setTargetLabel("");
      setStatus(`Started run for "${json.run.target_label}".`);
      setStartingRun(false);
      router.refresh();
    } catch {
      setError("Network error starting playbook run.");
      setStartingRun(false);
    }
  }

  async function handleRunAction(action: "advance" | "approve" | "assist") {
    if (!activeRun) return;
    setError(null);
    setStatus(null);
    setBusyRun(true);

    try {
      const res = await fetch(`/api/workspace/${orgSlug}/playbooks/runs`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          run_id: activeRun.id,
          action,
          scenario: action === "assist" ? undefined : scenario,
          inputs: stageInputValues,
          note: note.trim() || undefined,
          question: aiQuestion.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Action blocked by playbook stage gate.");
        setBusyRun(false);
        return;
      }

      if (json.assistance) {
        setAiAdvice(json.assistance);
      } else if (json.run) {
        setRuns((prev) =>
          prev.map((r) => (r.id === json.run.id ? json.run : r))
        );
        setStageInputValues({});
        setNote("");
        setStatus(
          action === "approve"
            ? "Stage gate approved and advanced."
            : "Stage transition recorded."
        );
        router.refresh();
      }
      setBusyRun(false);
    } catch {
      setError("Network error executing playbook action.");
      setBusyRun(false);
    }
  }

  async function handleCreatePlaybook(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setCreatingPb(true);
    try {
      const res = await fetch(`/api/workspace/${orgSlug}/playbooks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName,
          description: newDesc,
          category: newCategory,
          project_id: runProjectId || null,
          stages: [
            {
              stage_order: 1,
              stage_key: newStageKey,
              name: newStageName,
              instructions: newStageInstructions,
              required_inputs: ["verified_summary"],
              allowed_actions: ["research", "draft_outreach"],
              prohibited_actions: ["unapproved_commitments"],
              requires_approval: newStageApproval,
              completion_conditions: ["Verified notes recorded"],
              branch_rules: {},
            },
          ],
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to create playbook.");
        setCreatingPb(false);
        return;
      }
      const bundle: PlaybookBundle = {
        playbook: json.playbook,
        currentVersion: json.version,
        stages: json.stages,
      };
      setPlaybooks((prev) => [bundle, ...prev]);
      setSelectedPlaybookId(json.playbook.id);
      setCreateOpen(false);
      setNewName("");
      setNewDesc("");
      setCreatingPb(false);
      router.refresh();
    } catch {
      setError("Network error creating playbook.");
      setCreatingPb(false);
    }
  }

  const currentStage = selectedBundle?.stages.find(
    (s) => s.id === activeRun?.current_stage_id
  );

  return (
    <div className="space-y-8">
      <header className="flex flex-col justify-between gap-4 border-b border-[var(--charcoal)] pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-medium tracking-[0.22em] text-[var(--antique-gold)] uppercase">
            Operational Automation &amp; Stage Gates
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold text-[var(--ivory)]">
            Playbooks &amp; Governance — {organisationName}
          </h1>
          <p className="mt-1 text-xs text-[var(--muted-ivory)]/75">
            Versioned stage instructions, prohibited actions, conditional
            branches, and server-enforced human approval gates.
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 border border-[var(--antique-gold)] bg-[var(--antique-gold)] px-4 py-2.5 text-xs font-semibold tracking-[0.12em] text-[var(--obsidian)] uppercase hover:bg-[var(--deep-antique-gold)] sm:w-auto"
          >
            <Plus className="h-4 w-4" />
            New Playbook
          </button>
        )}
      </header>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 border border-red-500/40 bg-red-950/40 px-4 py-3 text-xs text-red-200"
        >
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {status && (
        <div
          role="status"
          className="flex items-start gap-2 border border-[var(--antique-gold)]/50 bg-[var(--antique-gold)]/10 px-4 py-3 text-xs text-[var(--champagne)]"
        >
          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{status}</span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Column: Playbook Selector & Stages */}
        <div className="space-y-6 lg:col-span-7">
          <div className="border border-[var(--charcoal)] bg-[var(--charcoal)]/25 p-4 sm:p-5">
            <label className="block text-[10px] tracking-[0.16em] text-[var(--muted-ivory)]/70 uppercase">
              Select Playbook
            </label>
            <select
              value={selectedBundle?.playbook.id ?? ""}
              onChange={(e) => setSelectedPlaybookId(e.target.value)}
              className="mt-2 min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-3.5 py-2.5 text-xs text-[var(--ivory)]"
            >
              {playbooks.map((b) => (
                <option key={b.playbook.id} value={b.playbook.id}>
                  {b.playbook.name} (v{b.playbook.version_count} ·{" "}
                  {b.playbook.category})
                </option>
              ))}
            </select>
            {selectedBundle && (
              <p className="mt-3 text-xs text-[var(--muted-ivory)]/80">
                {selectedBundle.playbook.description}
              </p>
            )}
          </div>

          {selectedBundle && (
            <div className="space-y-3">
              <h2 className="flex items-center gap-2 text-xs font-medium tracking-[0.18em] text-[var(--antique-gold)] uppercase">
                <GitBranch className="h-3.5 w-3.5" />
                Stage Definitions (v
                {selectedBundle.currentVersion?.version_number ?? 1})
              </h2>

              {selectedBundle.stages.map((stage) => {
                const isCurrent = activeRun?.current_stage_id === stage.id;
                return (
                  <div
                    key={stage.id}
                    className={`border p-4 sm:p-5 ${
                      isCurrent
                        ? "border-[var(--antique-gold)] bg-[var(--charcoal)]/40"
                        : "border-[var(--charcoal)] bg-[var(--charcoal)]/20"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="border border-[var(--antique-gold)]/40 bg-[var(--obsidian)] px-2 py-0.5 font-mono text-[10px] text-[var(--antique-gold)]">
                          Stage {stage.stage_order}
                        </span>
                        <h3 className="font-display text-sm font-semibold text-[var(--ivory)]">
                          {stage.name}
                        </h3>
                        <span className="font-mono text-[10px] text-[var(--muted-ivory)]/60">
                          {stage.stage_key}
                        </span>
                      </div>

                      {stage.requires_approval && (
                        <span className="inline-flex items-center gap-1 border border-[var(--antique-gold)]/50 bg-[var(--antique-gold)]/15 px-2 py-0.5 text-[10px] tracking-[0.1em] text-[var(--champagne)] uppercase">
                          <ShieldCheck className="h-3 w-3" />
                          Human Approval Gate
                        </span>
                      )}
                    </div>

                    <p className="mt-2.5 text-xs leading-relaxed text-[var(--muted-ivory)]">
                      {stage.instructions}
                    </p>

                    <div className="mt-3 grid gap-2 text-[11px] sm:grid-cols-3">
                      <div className="border border-[var(--charcoal)] bg-[var(--obsidian)] p-2.5">
                        <p className="text-[10px] tracking-[0.12em] text-[var(--antique-gold)] uppercase">
                          Required Inputs
                        </p>
                        <p className="mt-1 break-words font-mono text-[10px] text-[var(--ivory)]">
                          {stage.required_inputs.join(", ") || "None"}
                        </p>
                      </div>
                      <div className="border border-[var(--charcoal)] bg-[var(--obsidian)] p-2.5">
                        <p className="text-[10px] tracking-[0.12em] text-emerald-400 uppercase">
                          Allowed Actions
                        </p>
                        <p className="mt-1 break-words font-mono text-[10px] text-[var(--ivory)]">
                          {stage.allowed_actions.join(", ") || "None"}
                        </p>
                      </div>
                      <div className="border border-[var(--charcoal)] bg-[var(--obsidian)] p-2.5">
                        <p className="text-[10px] tracking-[0.12em] text-red-400 uppercase">
                          Prohibited Actions
                        </p>
                        <p className="mt-1 break-words font-mono text-[10px] text-red-200">
                          {stage.prohibited_actions.join(", ") || "None"}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Column: Live Execution Runner */}
        <div className="space-y-6 lg:col-span-5">
          {selectedBundle && (
            <form
              onSubmit={handleStartRun}
              className="space-y-3 border border-[var(--charcoal)] bg-[var(--charcoal)]/25 p-4 sm:p-5"
            >
              <h2 className="flex items-center gap-2 text-xs font-medium tracking-[0.18em] text-[var(--antique-gold)] uppercase">
                <Play className="h-3.5 w-3.5" />
                Start Playbook Run
              </h2>
              <input
                type="text"
                required
                value={targetLabel}
                onChange={(e) => setTargetLabel(e.target.value)}
                placeholder="Target (e.g. Lagos General Pharmacy Network)"
                className="min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-3.5 py-2 text-xs text-[var(--ivory)]"
              />
              <select
                value={runProjectId}
                onChange={(e) => setRunProjectId(e.target.value)}
                className="min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-3.5 py-2 text-xs text-[var(--ivory)]"
              >
                <option value="">Organisation-wide (no specific project)</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    Project: {p.name}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={startingRun}
                className="min-h-[44px] w-full border border-[var(--antique-gold)] bg-[var(--antique-gold)] px-4 py-2 text-xs font-semibold tracking-[0.12em] text-[var(--obsidian)] uppercase hover:bg-[var(--deep-antique-gold)] disabled:opacity-50"
              >
                {startingRun ? "Starting..." : "Initialize Run"}
              </button>
            </form>
          )}

          {/* Active Runs List */}
          <div className="border border-[var(--charcoal)] bg-[var(--charcoal)]/20 p-4 sm:p-5">
            <h2 className="text-xs font-medium tracking-[0.18em] text-[var(--antique-gold)] uppercase">
              Active &amp; Recent Runs ({runs.length})
            </h2>

            {runs.length === 0 ? (
              <p className="mt-3 text-xs text-[var(--muted-ivory)]/70">
                No runs started yet. Initialize a run above to test stage
                transitions and approval gates.
              </p>
            ) : (
              <div className="mt-3 space-y-2">
                {runs.slice(0, 6).map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      setActiveRunId(r.id);
                      setSelectedPlaybookId(r.playbook_id);
                      setAiAdvice(null);
                    }}
                    className={`flex min-h-[44px] w-full items-center justify-between border px-3 py-2 text-left text-xs ${
                      activeRun?.id === r.id
                        ? "border-[var(--antique-gold)] bg-[var(--charcoal)] text-[var(--champagne)]"
                        : "border-[var(--charcoal)] bg-[var(--obsidian)] text-[var(--ivory)]"
                    }`}
                  >
                    <span className="truncate font-medium">
                      {r.target_label}
                    </span>
                    <span className="ml-2 shrink-0 text-[10px] tracking-[0.1em] text-[var(--antique-gold)] uppercase">
                      {r.status}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {activeRun && currentStage && (
              <div className="mt-5 space-y-4 border-t border-[var(--charcoal)] pt-5">
                <div>
                  <p className="text-[10px] tracking-[0.14em] text-[var(--muted-ivory)]/70 uppercase">
                    Current Stage
                  </p>
                  <p className="mt-0.5 font-display text-sm font-semibold text-[var(--champagne)]">
                    {currentStage.name} ({activeRun.status})
                  </p>
                </div>

                {currentStage.required_inputs.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-[10px] tracking-[0.14em] text-[var(--antique-gold)] uppercase">
                      Stage Inputs Required
                    </p>
                    {currentStage.required_inputs.map((key) => (
                      <div key={key}>
                        <label className="block font-mono text-[10px] text-[var(--muted-ivory)]">
                          {key}
                        </label>
                        <input
                          type="text"
                          value={
                            stageInputValues[key] ??
                            String(activeRun.stage_data?.[key] ?? "")
                          }
                          onChange={(e) =>
                            setStageInputValues((prev) => ({
                              ...prev,
                              [key]: e.target.value,
                            }))
                          }
                          placeholder={`Enter ${key}`}
                          className="mt-1 min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-3 py-2 text-xs text-[var(--ivory)]"
                        />
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div>
                    <label className="block text-[10px] tracking-[0.12em] text-[var(--muted-ivory)]/70 uppercase">
                      Scenario Branch
                    </label>
                    <select
                      value={scenario}
                      onChange={(e) =>
                        setScenario(e.target.value as PlaybookScenario)
                      }
                      className="mt-1 min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-2 text-xs text-[var(--ivory)]"
                    >
                      {SCENARIO_LABELS.map((s) => (
                        <option key={s.key} value={s.key}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] tracking-[0.12em] text-[var(--muted-ivory)]/70 uppercase">
                      Transition Note
                    </label>
                    <input
                      type="text"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Audit note..."
                      className="mt-1 min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-2 text-xs text-[var(--ivory)]"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busyRun}
                    onClick={() => handleRunAction("advance")}
                    className="min-h-[44px] flex-1 border border-[var(--charcoal)] bg-[var(--obsidian)] px-3.5 py-2 text-xs font-medium text-[var(--ivory)] uppercase hover:border-[var(--antique-gold)] disabled:opacity-50 sm:flex-none"
                  >
                    Advance Stage
                  </button>
                  {canApprove && (
                    <button
                      type="button"
                      disabled={busyRun}
                      onClick={() => handleRunAction("approve")}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 border border-[var(--antique-gold)] bg-[var(--antique-gold)] px-3.5 py-2 text-xs font-semibold text-[var(--obsidian)] uppercase hover:bg-[var(--deep-antique-gold)] disabled:opacity-50 sm:flex-none"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Approve &amp; Advance
                    </button>
                  )}
                </div>

                {/* Gemini Playbook Assistant */}
                <div className="space-y-2 border-t border-[var(--charcoal)] pt-4">
                  <label className="flex items-center gap-1.5 text-[10px] tracking-[0.14em] text-[var(--champagne)] uppercase">
                    <Bot className="h-3.5 w-3.5 text-[var(--antique-gold)]" />
                    Gemini Playbook Assistant
                  </label>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      type="text"
                      value={aiQuestion}
                      onChange={(e) => setAiQuestion(e.target.value)}
                      placeholder="Ask for stage-compliant next step..."
                      className="min-h-[44px] flex-1 border border-[var(--charcoal)] bg-[var(--obsidian)] px-3 py-2 text-xs text-[var(--ivory)]"
                    />
                    <button
                      type="button"
                      disabled={busyRun}
                      onClick={() => handleRunAction("assist")}
                      className="min-h-[44px] border border-[var(--antique-gold)]/50 bg-[var(--antique-gold)]/10 px-4 py-2 text-xs text-[var(--champagne)] uppercase hover:bg-[var(--antique-gold)] hover:text-[var(--obsidian)]"
                    >
                      Advise
                    </button>
                  </div>

                  {aiAdvice && (
                    <div className="border border-[var(--antique-gold)]/30 bg-[var(--obsidian)] p-3 text-xs leading-relaxed text-[var(--ivory)]">
                      <p className="mb-1 text-[10px] text-[var(--antique-gold)] uppercase">
                        {aiAdvice.model}
                      </p>
                      <p className="whitespace-pre-line">{aiAdvice.answer}</p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Create Playbook Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto border border-[var(--antique-gold)]/35 bg-[var(--obsidian)] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6">
            <div className="flex items-center justify-between border-b border-[var(--charcoal)] pb-3">
              <h2 className="font-display text-base font-semibold text-[var(--ivory)]">
                Create Operational Playbook
              </h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Close create playbook modal"
                className="flex h-11 w-11 items-center justify-center text-[var(--muted-ivory)] hover:text-[var(--ivory)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreatePlaybook} className="mt-4 space-y-4">
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Playbook Name"
                className="min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--charcoal)]/35 px-3.5 py-2.5 text-xs text-[var(--ivory)]"
              />
              <textarea
                rows={2}
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Playbook purpose & governance rules"
                className="w-full border border-[var(--charcoal)] bg-[var(--charcoal)]/35 px-3.5 py-2.5 text-xs text-[var(--ivory)]"
              />
              <select
                value={newCategory}
                onChange={(e) =>
                  setNewCategory(
                    e.target.value as
                      | "outreach"
                      | "partnership"
                      | "grant"
                      | "research"
                      | "operations"
                  )
                }
                className="min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--charcoal)]/35 px-3.5 py-2.5 text-xs text-[var(--ivory)]"
              >
                <option value="operations">Operations</option>
                <option value="partnership">Partnership</option>
                <option value="outreach">Outreach</option>
                <option value="grant">Grant</option>
                <option value="research">Research</option>
              </select>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  value={newStageName}
                  onChange={(e) => setNewStageName(e.target.value)}
                  placeholder="First Stage Name"
                  className="min-h-[44px] border border-[var(--charcoal)] bg-[var(--charcoal)]/35 px-3 py-2 text-xs text-[var(--ivory)]"
                />
                <input
                  type="text"
                  required
                  pattern="^[a-z0-9_]+$"
                  value={newStageKey}
                  onChange={(e) => setNewStageKey(e.target.value.toLowerCase())}
                  placeholder="first_stage_key"
                  className="min-h-[44px] border border-[var(--charcoal)] bg-[var(--charcoal)]/35 px-3 py-2 font-mono text-xs text-[var(--ivory)]"
                />
              </div>

              <textarea
                rows={2}
                value={newStageInstructions}
                onChange={(e) => setNewStageInstructions(e.target.value)}
                placeholder="Stage instructions"
                className="w-full border border-[var(--charcoal)] bg-[var(--charcoal)]/35 px-3.5 py-2 text-xs text-[var(--ivory)]"
              />

              <label className="flex min-h-[44px] items-center gap-2.5 text-xs text-[var(--ivory)]">
                <input
                  type="checkbox"
                  checked={newStageApproval}
                  onChange={(e) => setNewStageApproval(e.target.checked)}
                  className="h-4 w-4 accent-[var(--antique-gold)]"
                />
                Require explicit human approval gate
              </label>

              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end sm:gap-3">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="min-h-[44px] border border-[var(--charcoal)] px-4 py-2 text-xs text-[var(--muted-ivory)] uppercase"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingPb}
                  className="min-h-[44px] border border-[var(--antique-gold)] bg-[var(--antique-gold)] px-4 py-2 text-xs font-semibold text-[var(--obsidian)] uppercase"
                >
                  {creatingPb ? "Creating..." : "Create Playbook"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
