"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Columns,
  FileText,
  History,
  PenTool,
  Plus,
  Power,
  RefreshCw,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import {
  correspondenceTypes,
  writingScopeTypes,
} from "@/lib/validation/phase8";
import type { WritingProfileDetailBundle } from "@/server/writing/service";
import type {
  CampaignRecord,
  CorrespondenceType,
  Project,
  WritingProfileAnalysisRecord,
  WritingProfileRecord,
  WritingProfileScopeType,
  WritingRuleCategory,
  WritingSampleType,
} from "@/types/platform";

interface AnalysisFormState {
  summary: string;
  tone: string;
  formality: string;
  directness: string;
  sentence_length: string;
  sentence_complexity: string;
  paragraph_structure: string;
  examples_usage: string;
  case_scenarios: string;
  spelling_conventions: string;
  vocabulary: string;
  terminology: string;
  greetings: string;
  closings: string;
  preferred_formatting: string;
  expressions_to_avoid: string;
}

function analysisToForm(
  analysis: WritingProfileAnalysisRecord | null
): AnalysisFormState {
  return {
    summary: analysis?.summary ?? "",
    tone: analysis?.tone ?? "",
    formality: analysis?.formality ?? "",
    directness: analysis?.directness ?? "",
    sentence_length: analysis?.sentence_length ?? "",
    sentence_complexity: analysis?.sentence_complexity ?? "",
    paragraph_structure: analysis?.paragraph_structure ?? "",
    examples_usage: analysis?.examples_usage ?? "",
    case_scenarios: analysis?.case_scenarios ?? "",
    spelling_conventions: analysis?.spelling_conventions ?? "British English",
    vocabulary: (analysis?.vocabulary ?? []).join(", "),
    terminology: (analysis?.terminology ?? []).join(", "),
    greetings: (analysis?.greetings ?? []).join(", "),
    closings: (analysis?.closings ?? []).join(", "),
    preferred_formatting: (analysis?.preferred_formatting ?? []).join(", "),
    expressions_to_avoid: (analysis?.expressions_to_avoid ?? []).join(", "),
  };
}

function splitTags(value: string): string[] {
  return value
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export function WritingPreferencesClient({
  orgSlug,
  organisationName,
  initialProfiles,
  projects,
  campaigns,
  canManageOrgWriting,
  currentUserId,
}: {
  orgSlug: string;
  organisationName: string;
  initialProfiles: WritingProfileRecord[];
  projects: Project[];
  campaigns: CampaignRecord[];
  canManageOrgWriting: boolean;
  currentUserId: string;
}) {
  const router = useRouter();
  const [profiles, setProfiles] =
    useState<WritingProfileRecord[]>(initialProfiles);
  const [detail, setDetail] = useState<WritingProfileDetailBundle | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Create form
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newScope, setNewScope] = useState<WritingProfileScopeType>(
    canManageOrgWriting ? "organisation" : "personal"
  );
  const [newEntityId, setNewEntityId] = useState("");
  const [newCorrType, setNewCorrType] = useState<CorrespondenceType>("email");
  const [newInstructions, setNewInstructions] = useState("");
  const [creating, setCreating] = useState(false);

  // Basics editing
  const [editName, setEditName] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editInstructions, setEditInstructions] = useState("");
  const [savingBasics, setSavingBasics] = useState(false);

  // Sample paste + upload
  const [sampleTitle, setSampleTitle] = useState("");
  const [sampleType, setSampleType] =
    useState<WritingSampleType>("approved_email");
  const [sampleText, setSampleText] = useState("");
  const [uploadingDoc, setUploadingDoc] = useState(false);

  // Rules
  const [ruleCat, setRuleCat] = useState<WritingRuleCategory>("prefer");
  const [ruleText, setRuleText] = useState("");

  // Editable 15-dimension analysis form
  const [analysisForm, setAnalysisForm] = useState<AnalysisFormState>(
    analysisToForm(null)
  );
  const [savingAnalysis, setSavingAnalysis] = useState(false);
  const [reprocessing, setReprocessing] = useState(false);

  // Assignment form
  const [assignScope, setAssignScope] =
    useState<WritingProfileScopeType>("project");
  const [assignProjectId, setAssignProjectId] = useState(projects[0]?.id ?? "");
  const [assignCampaignId, setAssignCampaignId] = useState(
    campaigns[0]?.id ?? ""
  );
  const [assignCorrType, setAssignCorrType] =
    useState<CorrespondenceType>("email");

  // Live Preview
  const [previewPrompt, setPreviewPrompt] = useState(
    "Draft a concise introductory note to a clinical hospital innovation director about our diagnostic triage pilot."
  );
  const [previewCorrType, setPreviewCorrType] =
    useState<CorrespondenceType>("email");
  const [previewOutput, setPreviewOutput] = useState<{
    previewText: string;
    model: string;
  } | null>(null);
  const [previewing, setPreviewing] = useState(false);

  // Comparison mode
  const [compareOpen, setCompareOpen] = useState(false);
  const [compareAId, setCompareAId] = useState(initialProfiles[0]?.id ?? "");
  const [compareBId, setCompareBId] = useState(initialProfiles[1]?.id ?? "");
  const [compareADetail, setCompareADetail] =
    useState<WritingProfileDetailBundle | null>(null);
  const [compareBDetail, setCompareBDetail] =
    useState<WritingProfileDetailBundle | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function syncFormsFromDetail(bundle: WritingProfileDetailBundle) {
    setDetail(bundle);
    setEditName(bundle.profile.name);
    setEditDesc(bundle.profile.description);
    setEditInstructions(bundle.profile.plain_text_instructions);
    setAnalysisForm(analysisToForm(bundle.analysis));
  }

  async function refreshListAndSelect(profileId?: string) {
    const res = await fetch(`/api/workspace/${orgSlug}/writing`);
    const json = await res.json();
    if (res.ok && json.profiles) {
      setProfiles(json.profiles);
    }
    if (profileId) {
      await loadProfile(profileId);
    }
  }

  async function loadProfile(profileId: string) {
    setLoadingDetail(true);
    setError(null);
    setPreviewOutput(null);
    try {
      const res = await fetch(
        `/api/workspace/${orgSlug}/writing/${profileId}`
      );
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to load writing profile.");
        setLoadingDetail(false);
        return;
      }
      syncFormsFromDetail(json.detail);
      setLoadingDetail(false);
    } catch {
      setError("Network error loading writing profile.");
      setLoadingDetail(false);
    }
  }

  async function handleCreateProfile(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/workspace/${orgSlug}/writing`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName,
          description: newDesc,
          scopeType: newScope,
          scopeEntityId:
            newScope === "project" || newScope === "campaign"
              ? newEntityId || null
              : null,
          correspondenceType:
            newScope === "correspondence_type" ? newCorrType : null,
          plainTextInstructions: newInstructions,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to create writing profile.");
        setCreating(false);
        return;
      }
      setCreateOpen(false);
      setNewName("");
      setNewDesc("");
      setNewInstructions("");
      setCreating(false);
      setNotice(`Created writing profile "${json.profile.name}".`);
      await refreshListAndSelect(json.profile.id);
      router.refresh();
    } catch {
      setError("Network error creating writing profile.");
      setCreating(false);
    }
  }

  async function patchProfile(
    payload: Record<string, unknown>,
    successMsg: string
  ) {
    if (!detail) return false;
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/workspace/${orgSlug}/writing/${detail.profile.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Update failed.");
        return false;
      }
      if (json.detail) {
        syncFormsFromDetail(json.detail);
        setProfiles((prev) =>
          prev.map((p) =>
            p.id === json.detail.profile.id ? json.detail.profile : p
          )
        );
      }
      if (json.preview) {
        setPreviewOutput(json.preview);
      }
      setNotice(successMsg);
      return true;
    } catch {
      setError("Network error updating writing profile.");
      return false;
    }
  }

  async function handleUploadSampleFile(file: File | null) {
    if (!detail || !file) return;
    setUploadingDoc(true);
    setError(null);
    setNotice(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch(
        `/api/workspace/${orgSlug}/writing/${detail.profile.id}/documents`,
        { method: "POST", body: fd }
      );
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to process uploaded writing sample.");
        setUploadingDoc(false);
        return;
      }
      if (json.detail) {
        syncFormsFromDetail(json.detail);
      }
      setNotice(
        `Processed "${file.name}" and updated 15-dimension style analysis.`
      );
      setUploadingDoc(false);
    } catch {
      setError("Network error uploading writing sample.");
      setUploadingDoc(false);
    }
  }

  async function handleDeleteSubItem(
    param: "ruleId" | "sampleId" | "assignmentId",
    id: string,
    msg: string
  ) {
    if (!detail) return;
    setError(null);
    const res = await fetch(
      `/api/workspace/${orgSlug}/writing/${detail.profile.id}?${param}=${encodeURIComponent(id)}`,
      { method: "DELETE" }
    );
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || "Delete failed.");
      return;
    }
    if (json.detail) {
      syncFormsFromDetail(json.detail);
      setNotice(msg);
    }
  }

  async function handleDeleteProfile() {
    if (!detail) return;
    const deletedName = detail.profile.name;
    const res = await fetch(
      `/api/workspace/${orgSlug}/writing/${detail.profile.id}`,
      { method: "DELETE" }
    );
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || "Failed to delete profile.");
      return;
    }
    setDetail(null);
    setNotice(`Deleted writing profile "${deletedName}".`);
    await refreshListAndSelect();
    router.refresh();
  }

  async function handleRunComparison() {
    if (!compareAId || !compareBId) return;
    setError(null);
    const [resA, resB] = await Promise.all([
      fetch(`/api/workspace/${orgSlug}/writing/${compareAId}`),
      fetch(`/api/workspace/${orgSlug}/writing/${compareBId}`),
    ]);
    const [jsonA, jsonB] = await Promise.all([resA.json(), resB.json()]);
    if (resA.ok) setCompareADetail(jsonA.detail);
    if (resB.ok) setCompareBDetail(jsonB.detail);
  }

  const canModifySelected = detail
    ? (detail.profile.scope_type === "personal" &&
        detail.profile.owner_user_id === currentUserId) ||
      canManageOrgWriting
    : false;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--charcoal)] pb-5">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.18em] text-[var(--antique-gold)] uppercase">
            Phase 8 • {organisationName}
          </p>
          <h1 className="mt-1 text-2xl font-light tracking-tight text-[var(--ivory)]">
            Writing Preferences &amp; Style Intelligence
          </h1>
          <p className="mt-1 text-sm text-[var(--muted-ivory)]/75">
            Sample-driven linguistic analysis, editable style profiles, scoped
            assignments, and strict factual-integrity guardrails.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setCompareOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 border border-[var(--charcoal)] px-3 py-2 text-xs text-[var(--champagne)] uppercase hover:border-[var(--antique-gold)]"
          >
            <Columns className="h-3.5 w-3.5" />
            {compareOpen ? "Hide Compare" : "Compare Profiles"}
          </button>
          <button
            type="button"
            onClick={() => setCreateOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 border border-[var(--antique-gold)] bg-[var(--antique-gold)]/15 px-3.5 py-2 text-xs font-medium text-[var(--champagne)] uppercase hover:bg-[var(--antique-gold)]/25"
          >
            <Plus className="h-3.5 w-3.5" />
            New Writing Profile
          </button>
        </div>
      </div>

      {error && (
        <div className="border border-red-900 bg-red-950/30 px-4 py-3 text-xs text-red-200">
          {error}
        </div>
      )}
      {notice && (
        <div className="border border-emerald-900 bg-emerald-950/30 px-4 py-3 text-xs text-emerald-200">
          {notice}
        </div>
      )}

      {/* Priority Resolution Chain Banner */}
      <div className="border border-[var(--charcoal)] bg-[var(--obsidian)]/60 px-4 py-3 text-xs">
        <span className="font-semibold tracking-[0.12em] text-[var(--antique-gold)] uppercase">
          Resolution Priority:
        </span>{" "}
        <span className="text-[var(--ivory)]">
          1. Manual Override / Task Instructions → 2. Campaign Profile → 3.
          Correspondence Type → 4. Project Profile → 5. Organisation Profile →
          6. Personal Profile → 7. General Guidelines
        </span>
      </div>

      {/* Create Profile Panel */}
      {createOpen && (
        <form
          onSubmit={handleCreateProfile}
          className="border border-[var(--antique-gold)]/50 bg-[var(--obsidian)] p-5 space-y-4 text-xs"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-semibold tracking-[0.14em] text-[var(--champagne)] uppercase">
              Create Writing Style Profile
            </h2>
            <button
              type="button"
              onClick={() =>
                setNewInstructions(
                  "I prefer simple English. Avoid unnecessary jargon. Be direct and concise. Use relevant real-world examples and case scenarios where appropriate. Keep correspondence professional, respectful and purposeful."
                )
              }
              className="border border-[var(--charcoal)] px-2.5 py-1 text-[10px] text-[var(--antique-gold)] uppercase hover:border-[var(--antique-gold)]"
            >
              Prefill Recommended Style Instruction
            </button>
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            <input
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Profile name (e.g. MedixDeck Executive Brief)"
              className="border border-[var(--charcoal)] bg-[var(--obsidian)] px-3 py-2 text-[var(--ivory)]"
            />
            <select
              value={newScope}
              onChange={(e) => {
                const next = e.target.value as WritingProfileScopeType;
                setNewScope(next);
                if (next === "project") setNewEntityId(projects[0]?.id ?? "");
                else if (next === "campaign")
                  setNewEntityId(campaigns[0]?.id ?? "");
                else setNewEntityId("");
              }}
              className="border border-[var(--charcoal)] bg-[var(--obsidian)] px-3 py-2 text-[var(--ivory)]"
            >
              {writingScopeTypes.map((s) => (
                <option
                  key={s}
                  value={s}
                  disabled={!canManageOrgWriting && s !== "personal"}
                >
                  Scope: {s}
                </option>
              ))}
            </select>
            {newScope === "project" ? (
              <select
                value={newEntityId}
                onChange={(e) => setNewEntityId(e.target.value)}
                className="border border-[var(--charcoal)] bg-[var(--obsidian)] px-3 py-2 text-[var(--ivory)]"
              >
                <option value="">Select Project...</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            ) : newScope === "campaign" ? (
              <select
                value={newEntityId}
                onChange={(e) => setNewEntityId(e.target.value)}
                className="border border-[var(--charcoal)] bg-[var(--obsidian)] px-3 py-2 text-[var(--ivory)]"
              >
                <option value="">Select Campaign...</option>
                {campaigns.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            ) : newScope === "correspondence_type" ? (
              <select
                value={newCorrType}
                onChange={(e) =>
                  setNewCorrType(e.target.value as CorrespondenceType)
                }
                className="border border-[var(--charcoal)] bg-[var(--obsidian)] px-3 py-2 text-[var(--ivory)]"
              >
                {correspondenceTypes.map((ct) => (
                  <option key={ct} value={ct}>
                    {ct}
                  </option>
                ))}
              </select>
            ) : (
              <input
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Short description (optional)"
                className="border border-[var(--charcoal)] bg-[var(--obsidian)] px-3 py-2 text-[var(--ivory)]"
              />
            )}
          </div>
          <textarea
            rows={3}
            value={newInstructions}
            onChange={(e) => setNewInstructions(e.target.value)}
            placeholder="Plain-text writing preferences (e.g. tone, clarity, vocabulary, formatting, British/US spelling)..."
            className="w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-3 py-2 text-[var(--ivory)]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="border border-[var(--charcoal)] px-3 py-1.5 text-[var(--muted-ivory)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="border border-[var(--antique-gold)] bg-[var(--antique-gold)]/20 px-4 py-1.5 text-[var(--champagne)] uppercase"
            >
              {creating ? "Creating..." : "Create Profile"}
            </button>
          </div>
        </form>
      )}

      {/* Side-by-side Compare Panel */}
      {compareOpen && (
        <div className="border border-[var(--charcoal)] bg-[var(--obsidian)]/70 p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-semibold tracking-[0.14em] text-[var(--champagne)] uppercase">
              Compare Two Writing Profiles
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={compareAId}
                onChange={(e) => setCompareAId(e.target.value)}
                className="border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-1.5 text-[var(--ivory)]"
              >
                <option value="">Select Profile A</option>
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.scope_type})
                  </option>
                ))}
              </select>
              <span className="text-[var(--muted-ivory)]/60">vs</span>
              <select
                value={compareBId}
                onChange={(e) => setCompareBId(e.target.value)}
                className="border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-1.5 text-[var(--ivory)]"
              >
                <option value="">Select Profile B</option>
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.scope_type})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleRunComparison}
                className="border border-[var(--antique-gold)] px-3 py-1.5 text-[var(--champagne)] uppercase"
              >
                Compare
              </button>
            </div>
          </div>

          {compareADetail && compareBDetail && (
            <div className="grid gap-4 md:grid-cols-2">
              {[compareADetail, compareBDetail].map((b) => (
                <div
                  key={b.profile.id}
                  className="border border-[var(--charcoal)] bg-[var(--obsidian)] p-4 space-y-2"
                >
                  <div className="font-medium text-sm text-[var(--ivory)]">
                    {b.profile.name}{" "}
                    <span className="text-[11px] text-[var(--antique-gold)]">
                      ({b.profile.scope_type} • v{b.profile.current_version})
                    </span>
                  </div>
                  <p className="text-[var(--muted-ivory)]/80">
                    <strong>Tone:</strong> {b.analysis?.tone || "Not analyzed"}
                  </p>
                  <p className="text-[var(--muted-ivory)]/80">
                    <strong>Formality:</strong>{" "}
                    {b.analysis?.formality || "Not analyzed"}
                  </p>
                  <p className="text-[var(--muted-ivory)]/80">
                    <strong>Directness:</strong>{" "}
                    {b.analysis?.directness || "Not analyzed"}
                  </p>
                  <p className="text-[var(--muted-ivory)]/80">
                    <strong>Spelling:</strong>{" "}
                    {b.analysis?.spelling_conventions || "Default"}
                  </p>
                  <p className="text-[var(--muted-ivory)]/80">
                    <strong>Avoid:</strong>{" "}
                    {(b.analysis?.expressions_to_avoid ?? []).join(", ") ||
                      "None"}
                  </p>
                  <p className="text-[var(--muted-ivory)]/75">
                    <strong>Instructions:</strong>{" "}
                    {b.profile.plain_text_instructions || "None"}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Main Two-Column Layout */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Profile Sidebar List */}
        <div className="lg:col-span-4 space-y-3">
          <div className="text-xs font-semibold tracking-[0.14em] text-[var(--champagne)] uppercase">
            Organisation &amp; Personal Profiles ({profiles.length})
          </div>
          {profiles.length === 0 ? (
            <div className="border border-dashed border-[var(--charcoal)] p-6 text-xs text-[var(--muted-ivory)]/65">
              No writing profiles configured for {organisationName}. Create one
              to capture {organisationName}&apos;s tone, vocabulary, and sample
              documents.
            </div>
          ) : (
            <div className="space-y-2">
              {profiles.map((p) => {
                const selected = detail?.profile.id === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => loadProfile(p.id)}
                    className={`w-full text-left border p-3.5 transition ${
                      selected
                        ? "border-[var(--antique-gold)] bg-[var(--antique-gold)]/10"
                        : "border-[var(--charcoal)] bg-[var(--obsidian)]/60 hover:border-[var(--antique-gold)]/50"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-[var(--ivory)]">
                        {p.name}
                      </span>
                      <span
                        className={`border px-1.5 py-0.5 text-[10px] uppercase ${
                          p.is_active
                            ? "border-emerald-800 text-emerald-300"
                            : "border-zinc-700 text-zinc-400"
                        }`}
                      >
                        {p.is_active ? "Active" : "Disabled"}
                      </span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-2 text-[10px] text-[var(--muted-ivory)]/70 uppercase">
                      <span>{p.scope_type}</span>
                      {p.correspondence_type && (
                        <span>• {p.correspondence_type}</span>
                      )}
                      <span>• v{p.current_version}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Profile Detail Editor */}
        <div className="lg:col-span-8">
          {loadingDetail ? (
            <div className="border border-[var(--charcoal)] bg-[var(--obsidian)]/60 p-8 text-xs text-[var(--muted-ivory)]/70">
              Loading writing profile intelligence...
            </div>
          ) : !detail ? (
            <div className="border border-dashed border-[var(--charcoal)] p-8 text-center text-xs text-[var(--muted-ivory)]/65">
              Select a writing profile on the left to upload PDF/DOCX samples,
              inspect extracted 15-dimension style parameters, assign scopes, or
              preview generated outputs.
            </div>
          ) : (
            <div className="space-y-6 text-xs">
              {/* Profile Top Bar */}
              <div className="border border-[var(--charcoal)] bg-[var(--obsidian)]/70 p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <PenTool className="h-4 w-4 text-[var(--antique-gold)]" />
                    <h2 className="text-base font-medium text-[var(--ivory)]">
                      {detail.profile.name}
                    </h2>
                    <span className="border border-[var(--charcoal)] px-1.5 py-0.5 text-[10px] text-[var(--antique-gold)] uppercase">
                      {detail.profile.scope_type} • v
                      {detail.profile.current_version}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-[var(--muted-ivory)]/70">
                    {detail.profile.description ||
                      "No description provided."}
                  </p>
                </div>

                {canModifySelected && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={reprocessing}
                      onClick={async () => {
                        setReprocessing(true);
                        await patchProfile(
                          { action: "reprocess_analysis" },
                          "Re-analyzed writing samples and instructions with Gemini."
                        );
                        setReprocessing(false);
                      }}
                      className="inline-flex items-center gap-1 border border-[var(--antique-gold)] px-2.5 py-1.5 text-[11px] text-[var(--champagne)] uppercase"
                    >
                      <RefreshCw className="h-3 w-3" />
                      {reprocessing ? "Analyzing..." : "Reprocess AI"}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        patchProfile(
                          {
                            action: "toggle_active",
                            isActive: !detail.profile.is_active,
                          },
                          detail.profile.is_active
                            ? "Disabled writing profile."
                            : "Enabled writing profile."
                        )
                      }
                      className="inline-flex items-center gap-1 border border-[var(--charcoal)] px-2.5 py-1.5 text-[11px] text-[var(--ivory)] uppercase hover:border-[var(--antique-gold)]"
                    >
                      <Power className="h-3 w-3" />
                      {detail.profile.is_active ? "Disable" : "Enable"}
                    </button>
                    <button
                      type="button"
                      onClick={handleDeleteProfile}
                      className="inline-flex items-center gap-1 border border-red-900 bg-red-950/30 px-2.5 py-1.5 text-[11px] text-red-200 uppercase"
                    >
                      <Trash2 className="h-3 w-3" />
                      Delete
                    </button>
                  </div>
                )}
              </div>

              {/* 1. Instructions & Profile Metadata */}
              <div className="border border-[var(--charcoal)] bg-[var(--obsidian)]/60 p-4 space-y-3">
                <div className="font-semibold tracking-[0.12em] text-[var(--champagne)] uppercase">
                  1. Explicit Writing Instructions
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  <input
                    disabled={!canModifySelected}
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    placeholder="Profile name"
                    className="border border-[var(--charcoal)] bg-[var(--obsidian)] px-3 py-2 text-[var(--ivory)]"
                  />
                  <input
                    disabled={!canModifySelected}
                    value={editDesc}
                    onChange={(e) => setEditDesc(e.target.value)}
                    placeholder="Profile description"
                    className="border border-[var(--charcoal)] bg-[var(--obsidian)] px-3 py-2 text-[var(--ivory)]"
                  />
                </div>
                <textarea
                  disabled={!canModifySelected}
                  rows={3}
                  value={editInstructions}
                  onChange={(e) => setEditInstructions(e.target.value)}
                  placeholder="Write plain-text rules and preferences..."
                  className="w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-3 py-2 text-[var(--ivory)]"
                />
                {canModifySelected && (
                  <button
                    type="button"
                    disabled={savingBasics}
                    onClick={async () => {
                      setSavingBasics(true);
                      await patchProfile(
                        {
                          action: "update_basics",
                          name: editName,
                          description: editDesc,
                          plainTextInstructions: editInstructions,
                        },
                        "Saved writing instructions and created new version snapshot."
                      );
                      setSavingBasics(false);
                    }}
                    className="border border-[var(--antique-gold)] px-3 py-1.5 text-[11px] text-[var(--champagne)] uppercase"
                  >
                    {savingBasics ? "Saving..." : "Save Instructions"}
                  </button>
                )}
              </div>

              {/* 2. Reference Documents & Writing Samples */}
              <div className="border border-[var(--charcoal)] bg-[var(--obsidian)]/60 p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-semibold tracking-[0.12em] text-[var(--champagne)] uppercase">
                    2. Writing Samples &amp; Document Ingestion (
                    {detail.samples.length})
                  </div>
                  {canModifySelected && (
                    <label className="inline-flex cursor-pointer items-center gap-1.5 border border-[var(--antique-gold)] bg-[var(--antique-gold)]/10 px-3 py-1.5 text-[11px] text-[var(--champagne)] uppercase hover:bg-[var(--antique-gold)]/20">
                      <Upload className="h-3.5 w-3.5" />
                      {uploadingDoc
                        ? "Processing Document..."
                        : "Upload PDF / DOCX / TXT"}
                      <input
                        type="file"
                        accept=".pdf,.docx,.md,.markdown,.txt"
                        className="hidden"
                        disabled={uploadingDoc}
                        onChange={(e) =>
                          handleUploadSampleFile(e.target.files?.[0] ?? null)
                        }
                      />
                    </label>
                  )}
                </div>

                {detail.documents.length > 0 && (
                  <div className="space-y-1.5">
                    {detail.documents.map((doc) => (
                      <div
                        key={doc.id}
                        className="flex items-center justify-between border border-[var(--charcoal)] bg-[var(--obsidian)] px-3 py-2 text-[11px]"
                      >
                        <div className="flex items-center gap-2 text-[var(--ivory)]">
                          <FileText className="h-3.5 w-3.5 text-[var(--antique-gold)]" />
                          <span>{doc.file_name}</span>
                          <span className="text-[var(--muted-ivory)]/55 uppercase">
                            ({doc.file_format})
                          </span>
                        </div>
                        <span
                          className={
                            doc.extraction_status === "completed"
                              ? "text-emerald-300 uppercase"
                              : "text-red-300 uppercase"
                          }
                        >
                          {doc.extraction_status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {detail.samples.length > 0 && (
                  <div className="space-y-2">
                    {detail.samples.map((s) => (
                      <div
                        key={s.id}
                        className="border border-[var(--charcoal)] bg-[var(--obsidian)] p-3 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="font-medium text-[var(--ivory)]">
                            {s.title}{" "}
                            <span className="text-[10px] text-[var(--antique-gold)] uppercase">
                              ({s.sample_type} • {s.word_count}w)
                            </span>
                          </div>
                          {canModifySelected && (
                            <button
                              type="button"
                              onClick={() =>
                                handleDeleteSubItem(
                                  "sampleId",
                                  s.id,
                                  "Removed writing sample."
                                )
                              }
                              className="text-red-300/75 hover:text-red-200"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                        <p className="line-clamp-3 text-[11px] text-[var(--muted-ivory)]/75">
                          {s.sample_text}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {canModifySelected && (
                  <div className="border-t border-[var(--charcoal)] pt-3 space-y-2">
                    <div className="grid gap-2 sm:grid-cols-2">
                      <input
                        value={sampleTitle}
                        onChange={(e) => setSampleTitle(e.target.value)}
                        placeholder="Approved sample title"
                        className="border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-1.5 text-[var(--ivory)]"
                      />
                      <select
                        value={sampleType}
                        onChange={(e) =>
                          setSampleType(e.target.value as WritingSampleType)
                        }
                        className="border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-1.5 text-[var(--ivory)]"
                      >
                        <option value="approved_email">Approved Email</option>
                        <option value="proposal">Proposal</option>
                        <option value="grant_answer">Grant Answer</option>
                        <option value="letter">Professional Letter</option>
                        <option value="report">Report</option>
                        <option value="general">General</option>
                      </select>
                    </div>
                    <textarea
                      rows={3}
                      value={sampleText}
                      onChange={(e) => setSampleText(e.target.value)}
                      placeholder="Paste an approved writing sample (minimum 20 chars) to analyze..."
                      className="w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-1.5 text-[var(--ivory)]"
                    />
                    <button
                      type="button"
                      disabled={
                        sampleTitle.trim().length < 2 ||
                        sampleText.trim().length < 20
                      }
                      onClick={async () => {
                        const ok = await patchProfile(
                          {
                            action: "add_sample",
                            title: sampleTitle,
                            sampleText,
                            sampleType,
                          },
                          "Added writing sample and ran 15-dimension style analysis."
                        );
                        if (ok) {
                          setSampleTitle("");
                          setSampleText("");
                        }
                      }}
                      className="border border-[var(--charcoal)] px-3 py-1.5 text-[11px] text-[var(--champagne)] uppercase hover:border-[var(--antique-gold)] disabled:opacity-40"
                    >
                      Add Sample &amp; Analyze
                    </button>
                  </div>
                )}
              </div>

              {/* 3. Explicit Do / Don't Rules */}
              <div className="border border-[var(--charcoal)] bg-[var(--obsidian)]/60 p-4 space-y-3">
                <div className="font-semibold tracking-[0.12em] text-[var(--champagne)] uppercase">
                  3. Style Guardrails &amp; Rules ({detail.rules.length})
                </div>
                {detail.rules.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {detail.rules.map((r) => (
                      <div
                        key={r.id}
                        className="inline-flex items-center gap-2 border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-1 text-[11px]"
                      >
                        <span className="text-[var(--antique-gold)] uppercase">
                          {r.rule_category}:
                        </span>
                        <span className="text-[var(--ivory)]">
                          {r.rule_text}
                        </span>
                        {canModifySelected && (
                          <button
                            type="button"
                            onClick={() =>
                              handleDeleteSubItem(
                                "ruleId",
                                r.id,
                                "Deleted rule."
                              )
                            }
                            className="text-red-300/75 hover:text-red-200"
                          >
                            ×
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
                {canModifySelected && (
                  <div className="flex flex-wrap gap-2">
                    <select
                      value={ruleCat}
                      onChange={(e) =>
                        setRuleCat(e.target.value as WritingRuleCategory)
                      }
                      className="min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-2 text-[var(--ivory)] sm:w-auto"
                    >
                      <option value="prefer">Prefer</option>
                      <option value="avoid">Avoid</option>
                      <option value="formatting">Formatting</option>
                      <option value="terminology">Terminology</option>
                      <option value="greeting">Greeting</option>
                      <option value="closing">Closing</option>
                    </select>
                    <input
                      value={ruleText}
                      onChange={(e) => setRuleText(e.target.value)}
                      placeholder="Rule text (e.g. Never open with 'I hope this email finds you well')"
                      className="min-h-[44px] w-full min-w-0 flex-1 border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-2 text-[var(--ivory)] sm:min-w-[240px]"
                    />
                    <button
                      type="button"
                      disabled={ruleText.trim().length < 2}
                      onClick={async () => {
                        const ok = await patchProfile(
                          {
                            action: "add_rule",
                            ruleCategory: ruleCat,
                            ruleText,
                          },
                          "Added writing rule."
                        );
                        if (ok) setRuleText("");
                      }}
                      className="min-h-[44px] border border-[var(--charcoal)] px-3 py-2 text-[11px] text-[var(--champagne)] uppercase hover:border-[var(--antique-gold)] disabled:opacity-40"
                    >
                      Add Rule
                    </button>
                  </div>
                )}
              </div>

              {/* 4. 15-Dimension Style Analysis (Editable) */}
              <div className="border border-[var(--charcoal)] bg-[var(--obsidian)]/60 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-semibold tracking-[0.12em] text-[var(--champagne)] uppercase">
                    <Sliders className="h-3.5 w-3.5 text-[var(--antique-gold)]" />
                    4. Structured 15-Dimension Style Profile
                  </div>
                  {detail.analysis && (
                    <span className="text-[10px] text-[var(--muted-ivory)]/65 uppercase">
                      v{detail.analysis.version_number} •{" "}
                      {detail.analysis.is_manually_edited
                        ? "Manually Refined"
                        : `Model: ${detail.analysis.model || "Gemini"}`}
                    </span>
                  )}
                </div>

                <textarea
                  disabled={!canModifySelected}
                  rows={2}
                  value={analysisForm.summary}
                  onChange={(e) =>
                    setAnalysisForm((f) => ({ ...f, summary: e.target.value }))
                  }
                  placeholder="Executive style summary..."
                  className="w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-1.5 text-[var(--ivory)]"
                />

                <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
                  {(
                    [
                      ["tone", "Tone"],
                      ["formality", "Formality"],
                      ["directness", "Directness"],
                      ["sentence_length", "Sentence Length"],
                      ["sentence_complexity", "Sentence Complexity"],
                      ["paragraph_structure", "Paragraph Structure"],
                      ["examples_usage", "Examples Usage"],
                      ["case_scenarios", "Case Scenarios"],
                      ["spelling_conventions", "Spelling Conventions"],
                    ] as const
                  ).map(([field, label]) => (
                    <label key={field} className="space-y-1">
                      <span className="block text-[10px] text-[var(--muted-ivory)]/70 uppercase">
                        {label}
                      </span>
                      <input
                        disabled={!canModifySelected}
                        value={analysisForm[field]}
                        onChange={(e) =>
                          setAnalysisForm((f) => ({
                            ...f,
                            [field]: e.target.value,
                          }))
                        }
                        className="w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-1.5 text-[var(--ivory)]"
                      />
                    </label>
                  ))}
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  {(
                    [
                      ["vocabulary", "Vocabulary Markers (comma-separated)"],
                      ["terminology", "Preferred Terminology (comma-separated)"],
                      ["greetings", "Greetings (comma-separated)"],
                      ["closings", "Closings (comma-separated)"],
                      [
                        "preferred_formatting",
                        "Preferred Formatting (comma-separated)",
                      ],
                      [
                        "expressions_to_avoid",
                        "Expressions to Avoid (comma-separated)",
                      ],
                    ] as const
                  ).map(([field, label]) => (
                    <label key={field} className="space-y-1">
                      <span className="block text-[10px] text-[var(--muted-ivory)]/70 uppercase">
                        {label}
                      </span>
                      <input
                        disabled={!canModifySelected}
                        value={analysisForm[field]}
                        onChange={(e) =>
                          setAnalysisForm((f) => ({
                            ...f,
                            [field]: e.target.value,
                          }))
                        }
                        className="w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-1.5 text-[var(--ivory)]"
                      />
                    </label>
                  ))}
                </div>

                {canModifySelected && (
                  <button
                    type="button"
                    disabled={savingAnalysis}
                    onClick={async () => {
                      setSavingAnalysis(true);
                      await patchProfile(
                        {
                          action: "edit_analysis",
                          summary: analysisForm.summary,
                          tone: analysisForm.tone,
                          formality: analysisForm.formality,
                          directness: analysisForm.directness,
                          sentence_length: analysisForm.sentence_length,
                          sentence_complexity: analysisForm.sentence_complexity,
                          paragraph_structure: analysisForm.paragraph_structure,
                          examples_usage: analysisForm.examples_usage,
                          case_scenarios: analysisForm.case_scenarios,
                          spelling_conventions:
                            analysisForm.spelling_conventions,
                          vocabulary: splitTags(analysisForm.vocabulary),
                          terminology: splitTags(analysisForm.terminology),
                          greetings: splitTags(analysisForm.greetings),
                          closings: splitTags(analysisForm.closings),
                          preferred_formatting: splitTags(
                            analysisForm.preferred_formatting
                          ),
                          expressions_to_avoid: splitTags(
                            analysisForm.expressions_to_avoid
                          ),
                        },
                        "Saved manual corrections to writing analysis."
                      );
                      setSavingAnalysis(false);
                    }}
                    className="inline-flex items-center gap-1.5 border border-[var(--antique-gold)] px-3 py-1.5 text-[11px] text-[var(--champagne)] uppercase"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {savingAnalysis
                      ? "Saving..."
                      : "Save Manual Style Corrections"}
                  </button>
                )}
              </div>

              {/* 5. Scope Assignments */}
              <div className="border border-[var(--charcoal)] bg-[var(--obsidian)]/60 p-4 space-y-3">
                <div className="font-semibold tracking-[0.12em] text-[var(--champagne)] uppercase">
                  5. Scope Assignments ({detail.assignments.length})
                </div>
                <div className="flex flex-wrap gap-2">
                  {detail.assignments.map((a) => (
                    <div
                      key={a.id}
                      className="inline-flex items-center gap-2 border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-1 text-[11px]"
                    >
                      <span className="text-[var(--champagne)] uppercase">
                        {a.scope_type}
                      </span>
                      {a.target_project_id && (
                        <span className="text-[var(--muted-ivory)]/75">
                          Project:{" "}
                          {projects.find((p) => p.id === a.target_project_id)
                            ?.name ?? a.target_project_id}
                        </span>
                      )}
                      {a.target_campaign_id && (
                        <span className="text-[var(--muted-ivory)]/75">
                          Campaign:{" "}
                          {campaigns.find((c) => c.id === a.target_campaign_id)
                            ?.name ?? a.target_campaign_id}
                        </span>
                      )}
                      {a.correspondence_type && (
                        <span className="text-[var(--muted-ivory)]/75">
                          {a.correspondence_type}
                        </span>
                      )}
                      {canModifySelected && (
                        <button
                          type="button"
                          onClick={() =>
                            handleDeleteSubItem(
                              "assignmentId",
                              a.id,
                              "Removed scope assignment."
                            )
                          }
                          className="text-red-300/75 hover:text-red-200"
                        >
                          ×
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                {canModifySelected && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <select
                      value={assignScope}
                      onChange={(e) =>
                        setAssignScope(
                          e.target.value as WritingProfileScopeType
                        )
                      }
                      className="border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-1.5 text-[var(--ivory)]"
                    >
                      {writingScopeTypes.map((s) => (
                        <option
                          key={s}
                          value={s}
                          disabled={!canManageOrgWriting && s !== "personal"}
                        >
                          {s}
                        </option>
                      ))}
                    </select>
                    {assignScope === "project" && (
                      <select
                        value={assignProjectId}
                        onChange={(e) => setAssignProjectId(e.target.value)}
                        className="border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-1.5 text-[var(--ivory)]"
                      >
                        {projects.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    )}
                    {assignScope === "campaign" && (
                      <select
                        value={assignCampaignId}
                        onChange={(e) => setAssignCampaignId(e.target.value)}
                        className="border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-1.5 text-[var(--ivory)]"
                      >
                        {campaigns.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    )}
                    {assignScope === "correspondence_type" && (
                      <select
                        value={assignCorrType}
                        onChange={(e) =>
                          setAssignCorrType(
                            e.target.value as CorrespondenceType
                          )
                        }
                        className="border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-1.5 text-[var(--ivory)]"
                      >
                        {correspondenceTypes.map((ct) => (
                          <option key={ct} value={ct}>
                            {ct}
                          </option>
                        ))}
                      </select>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        patchProfile(
                          {
                            action: "assign_scope",
                            scopeType: assignScope,
                            targetProjectId:
                              assignScope === "project"
                                ? assignProjectId || null
                                : null,
                            targetCampaignId:
                              assignScope === "campaign"
                                ? assignCampaignId || null
                                : null,
                            correspondenceType:
                              assignScope === "correspondence_type"
                                ? assignCorrType
                                : null,
                          },
                          `Assigned profile to ${assignScope} scope.`
                        )
                      }
                      className="border border-[var(--charcoal)] px-3 py-1.5 text-[11px] text-[var(--champagne)] uppercase hover:border-[var(--antique-gold)]"
                    >
                      Assign Scope
                    </button>
                  </div>
                )}
              </div>

              {/* 6. Live Style Preview */}
              <div className="border border-[var(--charcoal)] bg-[var(--obsidian)]/60 p-4 space-y-3">
                <div className="font-semibold tracking-[0.12em] text-[var(--champagne)] uppercase">
                  6. Live Style Preview
                </div>
                <div className="flex flex-wrap gap-2">
                  <select
                    value={previewCorrType}
                    onChange={(e) =>
                      setPreviewCorrType(e.target.value as CorrespondenceType)
                    }
                    className="min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-2 text-[var(--ivory)] sm:w-auto"
                  >
                    {correspondenceTypes.map((ct) => (
                      <option key={ct} value={ct}>
                        {ct}
                      </option>
                    ))}
                  </select>
                  <input
                    value={previewPrompt}
                    onChange={(e) => setPreviewPrompt(e.target.value)}
                    placeholder="Scenario prompt to preview..."
                    className="min-h-[44px] w-full min-w-0 flex-1 border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-2 text-[var(--ivory)] sm:min-w-[260px]"
                  />
                  <button
                    type="button"
                    disabled={previewing || previewPrompt.trim().length < 5}
                    onClick={async () => {
                      setPreviewing(true);
                      await patchProfile(
                        {
                          action: "preview_sample",
                          samplePrompt: previewPrompt,
                          correspondenceType: previewCorrType,
                        },
                        "Generated live style preview."
                      );
                      setPreviewing(false);
                    }}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1 border border-[var(--antique-gold)] bg-[var(--antique-gold)]/10 px-3 py-2 text-[11px] text-[var(--champagne)] uppercase"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {previewing ? "Generating..." : "Preview Style"}
                  </button>
                </div>
                {previewOutput && (
                  <div className="border border-[var(--antique-gold)]/40 bg-[var(--obsidian)] p-3.5 space-y-1.5">
                    <div className="text-[10px] text-[var(--antique-gold)] uppercase">
                      Preview Output • Model: {previewOutput.model}
                    </div>
                    <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-[var(--ivory)]">
                      {previewOutput.previewText}
                    </pre>
                  </div>
                )}
              </div>

              {/* 7. Version History */}
              <div className="border border-[var(--charcoal)] bg-[var(--obsidian)]/60 p-4 space-y-2.5">
                <div className="flex items-center gap-2 font-semibold tracking-[0.12em] text-[var(--champagne)] uppercase">
                  <History className="h-3.5 w-3.5 text-[var(--antique-gold)]" />
                  7. Version History ({detail.versions.length})
                </div>
                {detail.versions.map((v) => (
                  <div
                    key={v.id}
                    className="flex items-center justify-between border border-[var(--charcoal)] bg-[var(--obsidian)] px-3 py-2 text-[11px]"
                  >
                    <span className="text-[var(--ivory)]">
                      <strong>v{v.version_number}</strong> — {v.change_summary}
                    </span>
                    <span className="text-[var(--muted-ivory)]/55">
                      {new Date(v.created_at).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
