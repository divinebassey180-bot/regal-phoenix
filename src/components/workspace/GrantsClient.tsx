"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Award,
  CheckCircle2,
  Clipboard,
  Download,
  FileText,
  HelpCircle,
  Image as ImageIcon,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { formatApplicationAnswerPackMarkdown } from "@/server/grants/limits";
import type { ApplicationDetailBundle } from "@/server/grants/service";
import type {
  ApplicationConsistencyReport,
  ApplicationProgrammeType,
  ApplicationRecord,
  ApplicationStatus,
  Project,
  WritingProfileRecord,
} from "@/types/platform";

const PROGRAMME_TYPES: ApplicationProgrammeType[] = [
  "grant",
  "accelerator",
  "incubator",
  "funding",
  "competition",
  "sponsorship",
  "institutional",
];

const APPLICATION_STATUSES: ApplicationStatus[] = [
  "researching",
  "screenshots_uploaded",
  "questions_extracted",
  "drafting",
  "awaiting_information",
  "under_review",
  "ready_for_submission",
  "submitted",
  "successful",
  "unsuccessful",
  "withdrawn",
];

export function GrantsClient({
  orgSlug,
  organisationName,
  initialApplications,
  projects,
  writingProfiles = [],
  canManage,
  canApprove,
}: {
  orgSlug: string;
  organisationName: string;
  initialApplications: ApplicationRecord[];
  projects: Project[];
  writingProfiles?: WritingProfileRecord[];
  canManage: boolean;
  canApprove: boolean;
}) {
  const router = useRouter();
  const [applications, setApplications] =
    useState<ApplicationRecord[]>(initialApplications);
  const [detail, setDetail] = useState<ApplicationDetailBundle | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [programmeName, setProgrammeName] = useState("");
  const [programmeType, setProgrammeType] =
    useState<ApplicationProgrammeType>("accelerator");
  const [projectId, setProjectId] = useState(projects[0]?.id ?? "");
  const [applicationUrl, setApplicationUrl] = useState("");
  const [identNotes, setIdentNotes] = useState("");
  const [creating, setCreating] = useState(false);

  // Programme identification override
  const [identOpen, setIdentOpen] = useState(false);
  const [overrideName, setOverrideName] = useState("");
  const [overrideType, setOverrideType] =
    useState<ApplicationProgrammeType>("accelerator");
  const [overrideSource, setOverrideSource] = useState<
    "prompt" | "manual" | "url"
  >("prompt");
  const [overrideNotes, setOverrideNotes] = useState("");

  // Screenshot upload & OCR editing
  const [uploadingSs, setUploadingSs] = useState(false);
  const [editingOcrId, setEditingOcrId] = useState<string | null>(null);
  const [ocrDraftText, setOcrDraftText] = useState("");

  // Manual question add
  const [addQOpen, setAddQOpen] = useState(false);
  const [newQText, setNewQText] = useState("");
  const [newQInstr, setNewQInstr] = useState("");
  const [newQSection, setNewQSection] = useState("");
  const [newQWordLimit, setNewQWordLimit] = useState("");
  const [newQCharLimit, setNewQCharLimit] = useState("");

  // Answer generation & editing
  const [writingInstructions, setWritingInstructions] = useState("");
  const [selectedWritingProfileId, setSelectedWritingProfileId] =
    useState<string>("");
  const [generatingAll, setGeneratingAll] = useState(false);
  const [editingAnswerId, setEditingAnswerId] = useState<string | null>(null);
  const [editAnswerText, setEditAnswerText] = useState("");
  const [busyAnswerId, setBusyAnswerId] = useState<string | null>(null);

  // Missing info resolution state
  const [resolutions, setResolutions] = useState<
    Record<
      string,
      {
        type: "answered" | "no" | "not_applicable";
        text: string;
        reusable: boolean;
      }
    >
  >({});

  // Consistency audit & manual status
  const [auditing, setAuditing] = useState(false);
  const [confirmSubmitted, setConfirmSubmitted] = useState(false);
  const [pendingStatus, setPendingStatus] = useState<ApplicationStatus | "">(
    ""
  );

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function loadApplication(appId: string) {
    setLoadingDetail(true);
    setError(null);
    try {
      const res = await fetch(`/api/workspace/${orgSlug}/grants/${appId}`);
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to load application.");
        setLoadingDetail(false);
        return;
      }
      const bundle = json as ApplicationDetailBundle;
      setDetail(bundle);
      setOverrideName(bundle.application.programme_name);
      setOverrideType(bundle.application.programme_type);
      setOverrideNotes(bundle.application.identification_notes);
      setPendingStatus(bundle.application.status);
      setLoadingDetail(false);
    } catch {
      setError("Network error loading application.");
      setLoadingDetail(false);
    }
  }

  async function handleCreateApplication(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/workspace/${orgSlug}/grants`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: projectId || null,
          programmeName,
          programmeType,
          identificationSource: identNotes.trim() ? "prompt" : "manual",
          identificationNotes: identNotes,
          applicationUrl: applicationUrl.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to create application.");
        setCreating(false);
        return;
      }
      const app = json.application as ApplicationRecord;
      setApplications((prev) => [app, ...prev]);
      setCreateOpen(false);
      setProgrammeName("");
      setApplicationUrl("");
      setIdentNotes("");
      setCreating(false);
      await loadApplication(app.id);
      router.refresh();
    } catch {
      setError("Network error creating application.");
      setCreating(false);
    }
  }

  async function handleUploadScreenshots(fileList: FileList | null) {
    if (!detail || !fileList || fileList.length === 0) return;
    setUploadingSs(true);
    setError(null);
    setNotice(null);
    try {
      const formData = new FormData();
      Array.from(fileList).forEach((f) => formData.append("files", f));
      const res = await fetch(
        `/api/workspace/${orgSlug}/grants/${detail.application.id}/screenshots`,
        {
          method: "POST",
          body: formData,
        }
      );
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Screenshot upload or OCR failed.");
        setUploadingSs(false);
        return;
      }
      const count = Array.isArray(json.results) ? json.results.length : 0;
      const totalQs = Array.isArray(json.results)
        ? json.results.reduce(
            (acc: number, r: { extractedQuestions?: unknown[] }) =>
              acc + (r.extractedQuestions?.length ?? 0),
            0
          )
        : 0;
      setUploadingSs(false);
      setNotice(
        `Processed ${count} screenshot(s) and extracted ${totalQs} question(s).`
      );
      await loadApplication(detail.application.id);
      router.refresh();
    } catch {
      setError("Network error uploading screenshots.");
      setUploadingSs(false);
    }
  }

  async function patchApplication(
    payload: Record<string, unknown>,
    successMessage: string
  ) {
    if (!detail) return;
    setError(null);
    setNotice(null);
    const res = await fetch(
      `/api/workspace/${orgSlug}/grants/${detail.application.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    );
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || "Action failed.");
      return false;
    }
    setNotice(successMessage);
    await loadApplication(detail.application.id);
    router.refresh();
    return true;
  }

  async function handleMoveScreenshot(index: number, delta: -1 | 1) {
    if (!detail) return;
    const ids = detail.screenshots.map((s) => s.id);
    const target = index + delta;
    if (target < 0 || target >= ids.length) return;
    const swapped = [...ids];
    [swapped[index], swapped[target]] = [swapped[target], swapped[index]];
    await patchApplication(
      { action: "reorder_screenshots", screenshotIds: swapped },
      "Reordered screenshots."
    );
  }

  async function handleGenerateAllAnswers() {
    if (!detail) return;
    setGeneratingAll(true);
    await patchApplication(
      {
        action: "generate_answers",
        writingInstructions,
        writingProfileId: selectedWritingProfileId || null,
      },
      "Drafted evidence-grounded answers and flagged any missing facts."
    );
    setGeneratingAll(false);
  }

  async function handleAnswerAction(
    answerId: string,
    payload: Record<string, unknown>,
    successMsg: string
  ) {
    if (!detail) return;
    setBusyAnswerId(answerId);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/workspace/${orgSlug}/grants/${detail.application.id}/answers/${answerId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to update answer.");
        setBusyAnswerId(null);
        return;
      }
      setBusyAnswerId(null);
      setEditingAnswerId(null);
      setNotice(successMsg);
      await loadApplication(detail.application.id);
    } catch {
      setError("Network error updating answer.");
      setBusyAnswerId(null);
    }
  }

  async function handleResolveMissingInfo(missingId: string) {
    if (!detail) return;
    const state = resolutions[missingId] ?? {
      type: "answered" as const,
      text: "",
      reusable: true,
    };
    setError(null);
    const res = await fetch(
      `/api/workspace/${orgSlug}/grants/${detail.application.id}/missing-info`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          missingInfoId: missingId,
          resolutionType: state.type,
          userResponse: state.text,
          reusableWithinApp: state.reusable,
        }),
      }
    );
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || "Failed to resolve missing info.");
      return;
    }
    setNotice(
      "Saved fact to application working record. Regenerate relevant answers to apply."
    );
    await loadApplication(detail.application.id);
  }

  async function handleCopyAnswerPack() {
    if (!detail) return;
    const md = formatApplicationAnswerPackMarkdown({
      organisationName,
      application: detail.application,
      questions: detail.questions,
      answers: detail.answers,
      evidence: detail.evidence,
      missingInfo: detail.missingInfo,
    });
    await navigator.clipboard.writeText(md);
    setNotice("Copied structured application answer pack to clipboard.");
  }

  const consistencyReport = detail?.application
    .consistency_report as ApplicationConsistencyReport | undefined;

  return (
    <div className="space-y-8">
      <header className="flex flex-col justify-between gap-4 border-b border-[var(--charcoal)] pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-medium tracking-[0.22em] text-[var(--antique-gold)] uppercase">
            Grants, Accelerators &amp; Institutional Applications
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold text-[var(--ivory)]">
            Application Intelligence — {organisationName}
          </h1>
          <p className="mt-1 text-xs text-[var(--muted-ivory)]/75">
            Screenshot ingestion &amp; OCR, programme identification, scoped
            project evidence retrieval, zero-fabrication answers, and
            cross-application consistency audits.
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-2 border border-[var(--antique-gold)] bg-[var(--antique-gold)]/15 px-4 py-2 text-xs font-medium tracking-[0.12em] text-[var(--champagne)] uppercase hover:bg-[var(--antique-gold)]/25"
          >
            <Plus className="h-3.5 w-3.5" />
            New Application
          </button>
        )}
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

      <section className="grid gap-6 lg:grid-cols-12">
        {/* Left List */}
        <div className="space-y-3 lg:col-span-4">
          <h2 className="text-xs font-semibold tracking-[0.16em] text-[var(--antique-gold)] uppercase">
            Applications ({applications.length})
          </h2>
          {applications.length === 0 ? (
            <div className="border border-dashed border-[var(--charcoal)] p-6 text-center text-xs text-[var(--muted-ivory)]/70">
              No grant or accelerator applications yet. Create one (e.g. Y
              Combinator for MedixDeck) to begin.
            </div>
          ) : (
            <div className="space-y-2">
              {applications.map((app) => {
                const active = detail?.application.id === app.id;
                const proj = projects.find((p) => p.id === app.project_id);
                return (
                  <button
                    key={app.id}
                    type="button"
                    onClick={() => loadApplication(app.id)}
                    className={`w-full border p-3.5 text-left transition ${
                      active
                        ? "border-[var(--antique-gold)] bg-[var(--antique-gold)]/10"
                        : "border-[var(--charcoal)] bg-[var(--obsidian)]/40 hover:border-[var(--antique-gold)]/50"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-sm text-[var(--ivory)]">
                        {app.programme_name}
                      </span>
                      <span className="border border-[var(--charcoal)] px-1.5 py-0.5 text-[10px] text-[var(--champagne)] uppercase">
                        v{app.version_number}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[var(--muted-ivory)]/70">
                      <span className="uppercase">{app.programme_type}</span>
                      <span>•</span>
                      <span className="uppercase">{app.status}</span>
                      {proj && (
                        <>
                          <span>•</span>
                          <span>{proj.name}</span>
                        </>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Detail Workspace */}
        <div className="lg:col-span-8">
          {loadingDetail ? (
            <div className="border border-[var(--charcoal)] p-8 text-center text-xs text-[var(--muted-ivory)]">
              Loading application intelligence workspace...
            </div>
          ) : !detail ? (
            <div className="border border-dashed border-[var(--charcoal)] p-10 text-center text-xs text-[var(--muted-ivory)]/70">
              Select an application on the left to upload screenshots, extract
              questions, draft evidence-backed answers, or audit consistency.
            </div>
          ) : (
            <div className="space-y-6">
              {/* Programme Header & Lifecycle Controls */}
              <div className="border border-[var(--charcoal)] bg-[var(--obsidian)]/60 p-5 space-y-4 text-xs">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Award className="h-4 w-4 text-[var(--antique-gold)]" />
                      <h2 className="font-display text-lg font-semibold text-[var(--ivory)]">
                        {detail.application.programme_name}
                      </h2>
                      <span className="border border-[var(--charcoal)] px-2 py-0.5 text-[10px] text-[var(--champagne)] uppercase">
                        {detail.application.programme_type}
                      </span>
                      <span className="border border-[var(--antique-gold)]/50 px-2 py-0.5 text-[10px] text-[var(--antique-gold)] uppercase">
                        {detail.application.status}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-[var(--muted-ivory)]/75">
                      Identified via{" "}
                      <strong>
                        {detail.application.identification_source}
                      </strong>{" "}
                      • Project:{" "}
                      <strong>
                        {projects.find(
                          (p) => p.id === detail.application.project_id
                        )?.name ?? "Organisation-wide"}
                      </strong>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => setIdentOpen((v) => !v)}
                        className="border border-[var(--charcoal)] px-2.5 py-1 text-[11px] text-[var(--champagne)] uppercase hover:border-[var(--antique-gold)]"
                      >
                        Correct Programme Identity
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleCopyAnswerPack}
                      className="inline-flex items-center gap-1 border border-[var(--charcoal)] px-2.5 py-1 text-[11px] text-[var(--ivory)] uppercase hover:border-[var(--antique-gold)]"
                    >
                      <Clipboard className="h-3 w-3" />
                      Copy Pack
                    </button>
                    <a
                      href={`/api/workspace/${orgSlug}/grants/${detail.application.id}?format=markdown`}
                      className="inline-flex items-center gap-1 border border-[var(--charcoal)] px-2.5 py-1 text-[11px] text-[var(--champagne)] uppercase hover:border-[var(--antique-gold)]"
                    >
                      <Download className="h-3 w-3" />
                      Export MD
                    </a>
                  </div>
                </div>

                {identOpen && canManage && (
                  <div className="border-t border-[var(--charcoal)] pt-3 space-y-2.5">
                    <div className="grid gap-2.5 sm:grid-cols-3">
                      <input
                        value={overrideName}
                        onChange={(e) => setOverrideName(e.target.value)}
                        placeholder="Programme name (e.g. Y Combinator)"
                        className="border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-1.5 text-[var(--ivory)]"
                      />
                      <select
                        value={overrideType}
                        onChange={(e) =>
                          setOverrideType(
                            e.target.value as ApplicationProgrammeType
                          )
                        }
                        className="border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-1.5 text-[var(--ivory)]"
                      >
                        {PROGRAMME_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                      <select
                        value={overrideSource}
                        onChange={(e) =>
                          setOverrideSource(
                            e.target.value as "prompt" | "manual" | "url"
                          )
                        }
                        className="border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-1.5 text-[var(--ivory)]"
                      >
                        <option value="prompt">Prompt Identification</option>
                        <option value="manual">Manual Selection</option>
                        <option value="url">Application URL</option>
                      </select>
                    </div>
                    <input
                      value={overrideNotes}
                      onChange={(e) => setOverrideNotes(e.target.value)}
                      placeholder='e.g. "These screenshots are from the Y Combinator application for MedixDeck."'
                      className="w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-1.5 text-[var(--ivory)]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        patchApplication(
                          {
                            action: "identify_programme",
                            programmeName: overrideName,
                            programmeType: overrideType,
                            identificationSource: overrideSource,
                            identificationNotes: overrideNotes,
                          },
                          "Updated programme identification."
                        ).then((ok) => {
                          if (ok) setIdentOpen(false);
                        })
                      }
                      className="border border-[var(--antique-gold)] px-3 py-1 text-[11px] text-[var(--champagne)] uppercase"
                    >
                      Save Programme Identity
                    </button>
                  </div>
                )}

                {/* Consistency & Lifecycle Controls */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--charcoal)] pt-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={pendingStatus || detail.application.status}
                      onChange={(e) =>
                        setPendingStatus(e.target.value as ApplicationStatus)
                      }
                      className="border border-[var(--charcoal)] bg-[var(--obsidian)] px-2 py-1 text-[11px] text-[var(--ivory)]"
                    >
                      {APPLICATION_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                    {pendingStatus === "submitted" && (
                      <label className="inline-flex items-center gap-1.5 text-[11px] text-amber-200">
                        <input
                          type="checkbox"
                          checked={confirmSubmitted}
                          onChange={(e) =>
                            setConfirmSubmitted(e.target.checked)
                          }
                        />
                        Confirm manual submission
                      </label>
                    )}
                    {(canManage || canApprove) && (
                      <button
                        type="button"
                        onClick={() =>
                          patchApplication(
                            {
                              action: "update_status",
                              status:
                                pendingStatus || detail.application.status,
                              confirmManualSubmission: confirmSubmitted,
                            },
                            "Updated application lifecycle status."
                          )
                        }
                        className="border border-[var(--charcoal)] px-2.5 py-1 text-[11px] text-[var(--champagne)] uppercase hover:border-[var(--antique-gold)]"
                      >
                        Update Status
                      </button>
                    )}
                  </div>

                  {canManage && (
                    <button
                      type="button"
                      disabled={auditing || detail.answers.length === 0}
                      onClick={async () => {
                        setAuditing(true);
                        await patchApplication(
                          { action: "run_consistency_check" },
                          "Completed cross-application consistency audit."
                        );
                        setAuditing(false);
                      }}
                      className="inline-flex items-center gap-1.5 border border-[var(--antique-gold)] px-3 py-1 text-[11px] text-[var(--champagne)] uppercase disabled:opacity-50"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      {auditing ? "Auditing..." : "Run Consistency Audit"}
                    </button>
                  )}
                </div>

                {consistencyReport && consistencyReport.checkedAt && (
                  <div
                    className={`border p-3 ${
                      consistencyReport.hasConflicts
                        ? "border-amber-800/70 bg-amber-950/30 text-amber-100"
                        : "border-emerald-800/70 bg-emerald-950/30 text-emerald-100"
                    }`}
                  >
                    <div className="font-semibold uppercase">
                      Consistency Audit:{" "}
                      {consistencyReport.hasConflicts
                        ? `${consistencyReport.conflicts.length} Conflict(s) Flagged`
                        : "Consistent Across Application"}
                    </div>
                    {consistencyReport.notes && (
                      <p className="mt-1 text-[11px] opacity-90">
                        {consistencyReport.notes}
                      </p>
                    )}
                    {consistencyReport.conflicts?.map((c, idx) => (
                      <div
                        key={idx}
                        className="mt-2 border-t border-amber-800/40 pt-2 text-[11px]"
                      >
                        <strong className="uppercase">
                          [{c.severity} / {c.category}]
                        </strong>{" "}
                        {c.summary} — <em>{c.recommendedResolution}</em>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 1. Screenshots Ingestion & OCR */}
              <div className="border border-[var(--charcoal)] bg-[var(--obsidian)]/60 p-5 space-y-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ImageIcon className="h-4 w-4 text-[var(--antique-gold)]" />
                    <h3 className="font-semibold tracking-[0.14em] text-[var(--champagne)] uppercase">
                      1. Application Screenshots ({detail.screenshots.length})
                    </h3>
                  </div>

                  {canManage && (
                    <label className="inline-flex cursor-pointer items-center gap-1.5 border border-[var(--antique-gold)] bg-[var(--antique-gold)]/15 px-3 py-1.5 text-[11px] text-[var(--champagne)] uppercase hover:bg-[var(--antique-gold)]/25">
                      <Upload className="h-3.5 w-3.5" />
                      {uploadingSs
                        ? "Analyzing with Gemini Vision..."
                        : "Upload Screenshots (PNG/JPG/WEBP)"}
                      <input
                        type="file"
                        multiple
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        disabled={uploadingSs}
                        onChange={(e) =>
                          handleUploadScreenshots(e.target.files)
                        }
                      />
                    </label>
                  )}
                </div>

                {detail.screenshots.length === 0 ? (
                  <p className="text-[var(--muted-ivory)]/65">
                    Upload one or more screenshots of the application portal to
                    automatically OCR and extract questions, word limits, and
                    options.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {detail.screenshots.map((ss, idx) => (
                      <div
                        key={ss.id}
                        className="border border-[var(--charcoal)] bg-[var(--obsidian)] p-3 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="border border-[var(--charcoal)] px-1.5 py-0.5 text-[10px] text-[var(--antique-gold)]">
                              #{ss.display_order}
                            </span>
                            <span className="font-medium text-[var(--ivory)]">
                              {ss.file_name}
                            </span>
                            <span className="border border-[var(--charcoal)] px-1.5 py-0.5 text-[10px] text-[var(--champagne)] uppercase">
                              OCR: {ss.ocr_status}
                            </span>
                            {ss.is_duplicate && (
                              <span className="border border-amber-800 bg-amber-950/40 px-1.5 py-0.5 text-[10px] text-amber-200 uppercase">
                                Duplicate
                              </span>
                            )}
                          </div>

                          {canManage && (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => handleMoveScreenshot(idx, -1)}
                                className="border border-[var(--charcoal)] p-1 text-[var(--muted-ivory)] disabled:opacity-30"
                                title="Move Up"
                              >
                                <ArrowUp className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === detail.screenshots.length - 1}
                                onClick={() => handleMoveScreenshot(idx, 1)}
                                className="border border-[var(--charcoal)] p-1 text-[var(--muted-ivory)] disabled:opacity-30"
                                title="Move Down"
                              >
                                <ArrowDown className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingOcrId(ss.id);
                                  setOcrDraftText(
                                    ss.corrected_ocr_text || ss.raw_ocr_text
                                  );
                                }}
                                className="border border-[var(--charcoal)] px-2 py-0.5 text-[10px] text-[var(--ivory)] uppercase"
                              >
                                Correct OCR
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  patchApplication(
                                    {
                                      action: "extract_from_screenshot",
                                      screenshotId: ss.id,
                                    },
                                    "Re-extracted questions from screenshot OCR text."
                                  )
                                }
                                className="border border-[var(--charcoal)] px-2 py-0.5 text-[10px] text-[var(--champagne)] uppercase"
                              >
                                Re-extract Qs
                              </button>
                            </div>
                          )}
                        </div>

                        {editingOcrId === ss.id && (
                          <div className="space-y-2 border-t border-[var(--charcoal)] pt-2">
                            <textarea
                              rows={5}
                              value={ocrDraftText}
                              onChange={(e) => setOcrDraftText(e.target.value)}
                              className="w-full border border-[var(--charcoal)] bg-[var(--obsidian)] p-2 text-[11px] text-[var(--ivory)]"
                            />
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  patchApplication(
                                    {
                                      action: "correct_ocr",
                                      screenshotId: ss.id,
                                      correctedText: ocrDraftText,
                                    },
                                    "Saved corrected OCR text."
                                  ).then((ok) => {
                                    if (ok) setEditingOcrId(null);
                                  })
                                }
                                className="border border-[var(--antique-gold)] px-2.5 py-1 text-[10px] text-[var(--champagne)] uppercase"
                              >
                                Save OCR Correction
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingOcrId(null)}
                                className="border border-[var(--charcoal)] px-2.5 py-1 text-[10px] text-[var(--muted-ivory)] uppercase"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 2. Missing Information & Working Facts */}
              {(detail.missingInfo.length > 0 ||
                Object.keys(detail.application.working_facts ?? {}).length >
                  0) && (
                <div className="border border-[var(--charcoal)] bg-[var(--obsidian)]/60 p-5 space-y-3 text-xs">
                  <div className="flex items-center gap-2">
                    <HelpCircle className="h-4 w-4 text-amber-400" />
                    <h3 className="font-semibold tracking-[0.14em] text-[var(--champagne)] uppercase">
                      2. Missing Information &amp; Approved Working Facts (
                      {
                        detail.missingInfo.filter((m) => m.status === "open")
                          .length
                      }{" "}
                      open)
                    </h3>
                  </div>

                  {detail.missingInfo.map((m) => {
                    const st = resolutions[m.id] ?? {
                      type: m.resolution_type ?? ("answered" as const),
                      text: m.user_response ?? "",
                      reusable: m.reusable_within_app,
                    };
                    return (
                      <div
                        key={m.id}
                        className="border border-[var(--charcoal)] bg-[var(--obsidian)] p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-[var(--ivory)]">
                            {m.targeted_question}
                          </span>
                          <span
                            className={`border px-1.5 py-0.5 text-[10px] uppercase ${
                              m.status === "resolved"
                                ? "border-emerald-800 text-emerald-300"
                                : "border-amber-800 text-amber-300"
                            }`}
                          >
                            {m.status}
                          </span>
                        </div>
                        {m.explanation && (
                          <p className="text-[11px] text-[var(--muted-ivory)]/75">
                            {m.explanation}
                          </p>
                        )}
                        {m.status === "resolved" ? (
                          <div className="text-[11px] text-emerald-200">
                            Resolved ({m.resolution_type}):{" "}
                            <strong>{m.user_response}</strong>
                          </div>
                        ) : (
                          canManage && (
                            <div className="space-y-2 pt-1">
                              <div className="flex flex-wrap gap-2">
                                <select
                                  value={st.type}
                                  onChange={(e) =>
                                    setResolutions((prev) => ({
                                      ...prev,
                                      [m.id]: {
                                        ...st,
                                        type: e.target.value as
                                          | "answered"
                                          | "no"
                                          | "not_applicable",
                                      },
                                    }))
                                  }
                                  className="border border-[var(--charcoal)] bg-[var(--obsidian)] px-2 py-1 text-[var(--ivory)]"
                                >
                                  <option value="answered">
                                    Provide Fact / Answer
                                  </option>
                                  <option value="no">No (Verified None)</option>
                                  <option value="not_applicable">
                                    Not Applicable
                                  </option>
                                </select>
                                {st.type === "answered" && (
                                  <input
                                    value={st.text}
                                    onChange={(e) =>
                                      setResolutions((prev) => ({
                                        ...prev,
                                        [m.id]: { ...st, text: e.target.value },
                                      }))
                                    }
                                    placeholder="Enter exact verified information..."
                                    className="flex-1 border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-1 text-[var(--ivory)]"
                                  />
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleResolveMissingInfo(m.id)}
                                  className="border border-[var(--antique-gold)] px-3 py-1 text-[10px] text-[var(--champagne)] uppercase"
                                >
                                  Save Fact
                                </button>
                              </div>
                            </div>
                          )
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* 3. Questions & Evidence-Grounded Answer Review */}
              <div className="border border-[var(--charcoal)] bg-[var(--obsidian)]/60 p-5 space-y-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-[var(--antique-gold)]" />
                    <h3 className="font-semibold tracking-[0.14em] text-[var(--champagne)] uppercase">
                      3. Questions &amp; Answer Review (
                      {detail.questions.length})
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {canManage && (
                      <>
                        <button
                          type="button"
                          onClick={() => setAddQOpen((v) => !v)}
                          className="border border-[var(--charcoal)] px-2.5 py-1.5 text-[11px] text-[var(--ivory)] uppercase hover:border-[var(--antique-gold)]"
                        >
                          + Add Question
                        </button>
                        <button
                          type="button"
                          disabled={
                            generatingAll || detail.questions.length === 0
                          }
                          onClick={handleGenerateAllAnswers}
                          className="inline-flex items-center gap-1.5 border border-[var(--antique-gold)] bg-[var(--antique-gold)]/15 px-3 py-1.5 text-[11px] text-[var(--champagne)] uppercase disabled:opacity-50"
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          {generatingAll
                            ? "Drafting Answers..."
                            : "Draft All Answers"}
                        </button>
                      </>
                    )}
                    {canApprove && detail.answers.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          patchApplication(
                            {
                              action: "batch_approve_answers",
                              questionIds: detail.questions.map((q) => q.id),
                            },
                            "Batch approved all application answers."
                          )
                        }
                        className="border border-emerald-800 bg-emerald-950/40 px-3 py-1.5 text-[11px] text-emerald-200 uppercase"
                      >
                        Batch Approve
                      </button>
                    )}
                  </div>
                </div>

                {canManage && (
                  <div className="grid gap-2 md:grid-cols-2">
                    <select
                      aria-label="Writing Style Profile"
                      value={selectedWritingProfileId}
                      onChange={(e) =>
                        setSelectedWritingProfileId(e.target.value)
                      }
                      className="w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-3 py-2 text-[var(--ivory)]"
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
                      value={writingInstructions}
                      onChange={(e) => setWritingInstructions(e.target.value)}
                      placeholder="Optional task-level instruction (highest priority)..."
                      className="w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-3 py-2 text-[var(--ivory)] placeholder:text-[var(--muted-ivory)]/40"
                    />
                  </div>
                )}

                {addQOpen && canManage && (
                  <div className="border border-[var(--charcoal)] bg-[var(--obsidian)] p-3.5 space-y-2.5">
                    <input
                      value={newQText}
                      onChange={(e) => setNewQText(e.target.value)}
                      placeholder="Question prompt (e.g. Describe what your company does in 50 words or less.)"
                      className="w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-1.5 text-[var(--ivory)]"
                    />
                    <div className="grid gap-2 sm:grid-cols-3">
                      <input
                        value={newQSection}
                        onChange={(e) => setNewQSection(e.target.value)}
                        placeholder="Section (optional)"
                        className="border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-1.5 text-[var(--ivory)]"
                      />
                      <input
                        type="number"
                        value={newQWordLimit}
                        onChange={(e) => setNewQWordLimit(e.target.value)}
                        placeholder="Word limit"
                        className="border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-1.5 text-[var(--ivory)]"
                      />
                      <input
                        type="number"
                        value={newQCharLimit}
                        onChange={(e) => setNewQCharLimit(e.target.value)}
                        placeholder="Character limit"
                        className="border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-1.5 text-[var(--ivory)]"
                      />
                    </div>
                    <input
                      value={newQInstr}
                      onChange={(e) => setNewQInstr(e.target.value)}
                      placeholder="Instructions / guidance from portal (optional)"
                      className="w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-1.5 text-[var(--ivory)]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        patchApplication(
                          {
                            action: "add_question",
                            questionText: newQText,
                            instructions: newQInstr,
                            sectionName: newQSection,
                            wordLimit: newQWordLimit
                              ? Number(newQWordLimit)
                              : null,
                            characterLimit: newQCharLimit
                              ? Number(newQCharLimit)
                              : null,
                          },
                          "Added application question."
                        ).then((ok) => {
                          if (ok) {
                            setAddQOpen(false);
                            setNewQText("");
                            setNewQInstr("");
                            setNewQSection("");
                            setNewQWordLimit("");
                            setNewQCharLimit("");
                          }
                        })
                      }
                      className="border border-[var(--antique-gold)] px-3 py-1 text-[11px] text-[var(--champagne)] uppercase"
                    >
                      Save Question
                    </button>
                  </div>
                )}

                {detail.questions.length === 0 ? (
                  <p className="text-[var(--muted-ivory)]/65">
                    No questions extracted or added yet.
                  </p>
                ) : (
                  <div className="space-y-4">
                    {detail.questions.map((q) => {
                      const ans = detail.answers.find(
                        (a) => a.question_id === q.id
                      );
                      const evList = ans
                        ? detail.evidence.filter((e) => e.answer_id === ans.id)
                        : [];
                      const isEditing = editingAnswerId === ans?.id;

                      return (
                        <div
                          key={q.id}
                          className="border border-[var(--charcoal)] bg-[var(--obsidian)] p-4 space-y-3"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <div className="font-medium text-sm text-[var(--ivory)]">
                                Q{q.question_order}. {q.question_text}
                              </div>
                              <div className="mt-1 flex flex-wrap gap-2 text-[10px] text-[var(--muted-ivory)]/70 uppercase">
                                {q.section_name && (
                                  <span>Section: {q.section_name}</span>
                                )}
                                {q.word_limit && (
                                  <span>Max {q.word_limit} words</span>
                                )}
                                {q.character_limit && (
                                  <span>Max {q.character_limit} chars</span>
                                )}
                              </div>
                              {q.instructions && (
                                <p className="mt-1 text-[11px] text-[var(--muted-ivory)]/75">
                                  {q.instructions}
                                </p>
                              )}
                            </div>

                            {ans && (
                              <div className="flex flex-wrap gap-1.5 text-[10px] uppercase">
                                <span className="border border-[var(--charcoal)] px-1.5 py-0.5 text-[var(--champagne)]">
                                  {ans.status}
                                </span>
                                {ans.writing_profile_id && (
                                  <span className="border border-[var(--antique-gold)]/50 px-1.5 py-0.5 text-[var(--antique-gold)]">
                                    Style:{" "}
                                    {writingProfiles.find(
                                      (wp) => wp.id === ans.writing_profile_id
                                    )?.name ?? "Profile"}
                                  </span>
                                )}
                                <span
                                  className={`border px-1.5 py-0.5 ${
                                    ans.evidence_sufficiency === "sufficient"
                                      ? "border-emerald-800 text-emerald-300"
                                      : ans.evidence_sufficiency === "partial"
                                        ? "border-amber-800 text-amber-300"
                                        : "border-red-800 text-red-300"
                                  }`}
                                >
                                  Evidence: {ans.evidence_sufficiency}
                                </span>
                                <span
                                  className={`border px-1.5 py-0.5 ${
                                    ans.within_limits
                                      ? "border-[var(--charcoal)] text-[var(--muted-ivory)]"
                                      : "border-red-800 text-red-300"
                                  }`}
                                >
                                  {ans.word_count}w / {ans.character_count}c
                                </span>
                              </div>
                            )}
                          </div>

                          {!ans ? (
                            <div className="text-[11px] text-[var(--muted-ivory)]/60">
                              No answer generated yet. Click &ldquo;Draft All
                              Answers&rdquo; above.
                            </div>
                          ) : (
                            <>
                              {isEditing ? (
                                <div className="space-y-2">
                                  <textarea
                                    rows={6}
                                    value={editAnswerText}
                                    onChange={(e) =>
                                      setEditAnswerText(e.target.value)
                                    }
                                    className="w-full border border-[var(--charcoal)] bg-[var(--obsidian)] p-2.5 text-xs text-[var(--ivory)]"
                                  />
                                  <div className="flex gap-2">
                                    <button
                                      type="button"
                                      disabled={busyAnswerId === ans.id}
                                      onClick={() =>
                                        handleAnswerAction(
                                          ans.id,
                                          {
                                            action: "edit",
                                            finalAnswer: editAnswerText,
                                          },
                                          "Saved answer edit."
                                        )
                                      }
                                      className="border border-[var(--antique-gold)] px-3 py-1 text-[10px] text-[var(--champagne)] uppercase"
                                    >
                                      Save Answer
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingAnswerId(null)}
                                      className="border border-[var(--charcoal)] px-3 py-1 text-[10px] text-[var(--muted-ivory)] uppercase"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-[var(--ivory)]">
                                  {ans.final_answer || ans.proposed_answer}
                                </pre>
                              )}

                              {ans.unsupported_flags &&
                                ans.unsupported_flags.length > 0 && (
                                  <div className="border border-amber-800/60 bg-amber-950/30 p-2 text-[11px] text-amber-200">
                                    Unsupported / Missing Fact Flags:{" "}
                                    {ans.unsupported_flags.join(" • ")}
                                  </div>
                                )}

                              {evList.length > 0 && (
                                <div className="border-t border-[var(--charcoal)] pt-2 space-y-1">
                                  <div className="text-[10px] text-[var(--antique-gold)] uppercase">
                                    Project Evidence Citations ({evList.length})
                                  </div>
                                  {evList.map((ev) => (
                                    <div
                                      key={ev.id}
                                      className="text-[11px] text-[var(--muted-ivory)]/80"
                                    >
                                      <strong>{ev.document_title}</strong>
                                      {ev.page_number
                                        ? ` (p.${ev.page_number})`
                                        : ""}
                                      {ev.section_title
                                        ? ` • ${ev.section_title}`
                                        : ""}
                                      : &ldquo;{ev.excerpt.slice(0, 180)}
                                      &hellip;&rdquo;
                                    </div>
                                  ))}
                                </div>
                              )}

                              {!isEditing && (
                                <div className="flex flex-wrap gap-2 pt-1">
                                  {canManage && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingAnswerId(ans.id);
                                          setEditAnswerText(
                                            ans.final_answer ||
                                              ans.proposed_answer
                                          );
                                        }}
                                        className="border border-[var(--charcoal)] px-2.5 py-1 text-[10px] text-[var(--ivory)] uppercase hover:border-[var(--antique-gold)]"
                                      >
                                        Edit
                                      </button>
                                      <button
                                        type="button"
                                        disabled={busyAnswerId === ans.id}
                                        onClick={() =>
                                          handleAnswerAction(
                                            ans.id,
                                            {
                                              action: "regenerate",
                                              writingInstructions,
                                              writingProfileId:
                                                selectedWritingProfileId ||
                                                null,
                                            },
                                            "Regenerated answer from project evidence."
                                          )
                                        }
                                        className="inline-flex items-center gap-1 border border-[var(--charcoal)] px-2.5 py-1 text-[10px] text-[var(--champagne)] uppercase"
                                      >
                                        <RefreshCw className="h-3 w-3" />
                                        Regenerate
                                      </button>
                                    </>
                                  )}
                                  {canApprove && ans.status !== "approved" && (
                                    <button
                                      type="button"
                                      disabled={busyAnswerId === ans.id}
                                      onClick={() =>
                                        handleAnswerAction(
                                          ans.id,
                                          { action: "approve" },
                                          "Approved answer."
                                        )
                                      }
                                      className="border border-emerald-800 bg-emerald-950/30 px-2.5 py-1 text-[10px] text-emerald-200 uppercase"
                                    >
                                      Approve
                                    </button>
                                  )}
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Create Application Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90dvh] w-full max-w-lg space-y-4 overflow-y-auto border border-[var(--antique-gold)]/35 bg-[var(--obsidian)] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-xs sm:p-6">
            <div className="flex items-center justify-between border-b border-[var(--charcoal)] pb-3">
              <h2 className="font-display text-lg font-semibold text-[var(--ivory)]">
                New Grant or Accelerator Application
              </h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Close new application dialog"
                className="flex h-11 w-11 items-center justify-center text-[var(--muted-ivory)] hover:text-[var(--ivory)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateApplication} className="space-y-3">
              <div>
                <label className="mb-1 block text-[var(--champagne)]">
                  Programme Name
                </label>
                <input
                  required
                  value={programmeName}
                  onChange={(e) => setProgrammeName(e.target.value)}
                  placeholder="e.g. Y Combinator W27"
                  className="min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-3 py-2 text-[var(--ivory)]"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[var(--champagne)]">
                    Programme Type
                  </label>
                  <select
                    value={programmeType}
                    onChange={(e) =>
                      setProgrammeType(
                        e.target.value as ApplicationProgrammeType
                      )
                    }
                    className="min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-2 text-[var(--ivory)]"
                  >
                    {PROGRAMME_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[var(--champagne)]">
                    Project Knowledge Scope
                  </label>
                  <select
                    value={projectId}
                    onChange={(e) => setProjectId(e.target.value)}
                    className="min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-2 text-[var(--ivory)]"
                  >
                    <option value="">No project (flag missing facts)</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[var(--champagne)]">
                  Application Portal URL (optional)
                </label>
                <input
                  type="url"
                  value={applicationUrl}
                  onChange={(e) => setApplicationUrl(e.target.value)}
                  placeholder="https://apply.ycombinator.com/..."
                  className="min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-3 py-2 text-[var(--ivory)]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[var(--champagne)]">
                  Identification Context / Prompt Note
                </label>
                <input
                  value={identNotes}
                  onChange={(e) => setIdentNotes(e.target.value)}
                  placeholder="e.g. Applying for MedixDeck clinical triage platform"
                  className="min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-3 py-2 text-[var(--ivory)]"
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
                  {creating ? "Creating..." : "Create Application"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
