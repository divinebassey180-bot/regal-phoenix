"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  ExternalLink,
  Globe,
  Plus,
  Search,
  Sparkles,
  Target,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { DEFAULT_COMPATIBILITY_WEIGHTS } from "@/lib/validation/phase4";
import type {
  CompatibilityWeights,
  LeadAssessmentRecord,
  LeadRecord,
  LeadSourceRecord,
  LeadVerificationStatus,
  Project,
} from "@/types/platform";

export function LeadsClient({
  orgSlug,
  organisationName,
  initialLeads,
  projects,
  searchProviderConfigured,
  canManage,
}: {
  orgSlug: string;
  organisationName: string;
  initialLeads: LeadRecord[];
  projects: Project[];
  searchProviderConfigured: boolean;
  canManage: boolean;
}) {
  const router = useRouter();
  const [leads, setLeads] = useState<LeadRecord[]>(initialLeads);
  const [statusFilter, setStatusFilter] = useState("all");
  const [searchText, setSearchText] = useState("");

  // Research state
  const [researchMode, setResearchMode] = useState<"url" | "query">(
    searchProviderConfigured ? "query" : "url"
  );
  const [researchProjectId, setResearchProjectId] = useState(
    projects[0]?.id ?? ""
  );
  const [researchQuery, setResearchQuery] = useState("");
  const [researchUrl, setResearchUrl] = useState("");
  const [researching, setResearching] = useState(false);

  // Manual create modal
  const [manualOpen, setManualOpen] = useState(false);
  const [companyName, setCompanyName] = useState("");
  const [website, setWebsite] = useState("");
  const [industry, setIndustry] = useState("");
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState("");
  const [publicEmail, setPublicEmail] = useState("");
  const [emailSource, setEmailSource] = useState("");
  const [creatingManual, setCreatingManual] = useState(false);

  // Detail & Scoring modal
  const [detail, setDetail] = useState<{
    lead: LeadRecord;
    sources: LeadSourceRecord[];
    assessments: LeadAssessmentRecord[];
  } | null>(null);
  const [weights, setWeights] = useState<CompatibilityWeights>(
    DEFAULT_COMPATIBILITY_WEIGHTS
  );
  const [assessing, setAssessing] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  const filtered = leads.filter((l) => {
    const matchesStatus =
      statusFilter === "all" || l.verification_status === statusFilter;
    const matchesSearch =
      !searchText.trim() ||
      l.company_name.toLowerCase().includes(searchText.toLowerCase()) ||
      l.industry.toLowerCase().includes(searchText.toLowerCase()) ||
      (l.website ?? "").toLowerCase().includes(searchText.toLowerCase());
    return matchesStatus && matchesSearch;
  });

  async function handleResearch(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setStatus(null);
    setResearching(true);

    try {
      const res = await fetch(`/api/workspace/${orgSlug}/leads/research`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          project_id: researchProjectId || null,
          query: researchMode === "query" ? researchQuery.trim() : "",
          website_url: researchMode === "url" ? researchUrl.trim() : null,
          max_results: 5,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Lead research failed.");
        setResearching(false);
        return;
      }

      const incoming = (json.leads ?? []) as Array<{
        lead: LeadRecord;
        merged: boolean;
      }>;
      setLeads((prev) => {
        const next = [...prev];
        for (const item of incoming) {
          const idx = next.findIndex((l) => l.id === item.lead.id);
          if (idx >= 0) next[idx] = item.lead;
          else next.unshift(item.lead);
        }
        return next;
      });
      setStatus(
        `Processed ${incoming.length} lead(s) via ${json.provider}${
          json.cached ? " (cached)" : ""
        }.`
      );
      setResearching(false);
      router.refresh();
    } catch {
      setError("Network error during lead research.");
      setResearching(false);
    }
  }

  async function handleManualCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setCreatingManual(true);
    try {
      const res = await fetch(`/api/workspace/${orgSlug}/leads`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          project_id: researchProjectId || null,
          company_name: companyName,
          website: website.trim() || null,
          industry,
          location,
          description,
          public_email: publicEmail.trim() || null,
          email_source: emailSource.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to save lead.");
        setCreatingManual(false);
        return;
      }
      const saved = json.lead as LeadRecord;
      setLeads((prev) => {
        const idx = prev.findIndex((l) => l.id === saved.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = saved;
          return next;
        }
        return [saved, ...prev];
      });
      setManualOpen(false);
      setCompanyName("");
      setWebsite("");
      setIndustry("");
      setLocation("");
      setDescription("");
      setPublicEmail("");
      setEmailSource("");
      setStatus(
        json.merged
          ? `Merged into existing domain record "${saved.company_name}".`
          : `Added lead "${saved.company_name}".`
      );
      setCreatingManual(false);
      router.refresh();
    } catch {
      setError("Network error saving lead.");
      setCreatingManual(false);
    }
  }

  async function openDetails(leadId: string) {
    setError(null);
    const res = await fetch(`/api/workspace/${orgSlug}/leads/${leadId}`);
    const json = await res.json();
    if (res.ok) {
      setDetail(json);
    }
  }

  async function handleAssessLead() {
    if (!detail) return;
    setError(null);
    setAssessing(true);
    try {
      const res = await fetch(
        `/api/workspace/${orgSlug}/leads/${detail.lead.id}/assess`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            project_id: researchProjectId || detail.lead.project_id,
            weights,
          }),
        }
      );
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Compatibility assessment failed.");
        setAssessing(false);
        return;
      }
      const assessment = json.assessment as LeadAssessmentRecord;
      setLeads((prev) =>
        prev.map((l) =>
          l.id === detail.lead.id
            ? { ...l, compatibility_score: assessment.overall_score }
            : l
        )
      );
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              lead: {
                ...prev.lead,
                compatibility_score: assessment.overall_score,
              },
              assessments: [assessment, ...prev.assessments],
            }
          : null
      );
      setAssessing(false);
      router.refresh();
    } catch {
      setError("Network error during compatibility scoring.");
      setAssessing(false);
    }
  }

  async function handleStatusUpdate(
    leadId: string,
    nextStatus: LeadVerificationStatus
  ) {
    const res = await fetch(`/api/workspace/${orgSlug}/leads/${leadId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ verification_status: nextStatus }),
    });
    const json = await res.json();
    if (res.ok && json.lead) {
      setLeads((prev) => prev.map((l) => (l.id === leadId ? json.lead : l)));
      if (detail?.lead.id === leadId) {
        setDetail((prev) => (prev ? { ...prev, lead: json.lead } : null));
      }
      router.refresh();
    }
  }

  async function handleDelete(leadId: string) {
    const res = await fetch(`/api/workspace/${orgSlug}/leads/${leadId}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setLeads((prev) => prev.filter((l) => l.id !== leadId));
      if (detail?.lead.id === leadId) setDetail(null);
      router.refresh();
    }
  }

  return (
    <div className="space-y-8">
      <header className="flex flex-col justify-between gap-4 border-b border-[var(--charcoal)] pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-medium tracking-[0.22em] text-[var(--antique-gold)] uppercase">
            Lead Intelligence &amp; Scoring
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold text-[var(--ivory)]">
            Lead Discovery — {organisationName}
          </h1>
          <p className="mt-1 text-xs text-[var(--muted-ivory)]/75">
            Genuine external research, domain deduplication, source provenance,
            and explainable compatibility scoring without fabricated contacts.
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={() => setManualOpen(true)}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 border border-[var(--charcoal)] bg-[var(--charcoal)]/40 px-4 py-2.5 text-xs tracking-[0.12em] text-[var(--champagne)] uppercase hover:border-[var(--antique-gold)] sm:w-auto"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Lead Manually
          </button>
        )}
      </header>

      {error && (
        <div
          role="alert"
          className="border border-red-500/40 bg-red-950/40 px-4 py-3 text-xs text-red-200"
        >
          {error}
        </div>
      )}
      {status && (
        <div
          role="status"
          className="border border-[var(--antique-gold)]/50 bg-[var(--antique-gold)]/10 px-4 py-3 text-xs text-[var(--champagne)]"
        >
          {status}
        </div>
      )}

      {/* Research Runner */}
      {canManage && (
        <section className="border border-[var(--charcoal)] bg-[var(--charcoal)]/25 p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-xs font-medium tracking-[0.18em] text-[var(--antique-gold)] uppercase">
              <Target className="h-3.5 w-3.5" />
              External Company Research
            </h2>
            <span className="border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-1 text-[10px] text-[var(--muted-ivory)]">
              Search API:{" "}
              {searchProviderConfigured
                ? "Configured"
                : "Unconfigured (Direct Website URL active)"}
            </span>
          </div>

          <form onSubmit={handleResearch} className="mt-4 space-y-3">
            <div className="grid gap-3 sm:grid-cols-12">
              <div className="sm:col-span-3">
                <select
                  value={researchMode}
                  onChange={(e) =>
                    setResearchMode(e.target.value as "url" | "query")
                  }
                  className="min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-3 py-2.5 text-xs text-[var(--ivory)]"
                >
                  <option value="url">Direct Website URL</option>
                  <option value="query">
                    Keyword Search{" "}
                    {searchProviderConfigured ? "" : "(needs API key)"}
                  </option>
                </select>
              </div>
              <div className="sm:col-span-3">
                <select
                  value={researchProjectId}
                  onChange={(e) => setResearchProjectId(e.target.value)}
                  className="min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-3 py-2.5 text-xs text-[var(--ivory)]"
                >
                  <option value="">All Org Knowledge</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      Project: {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-4">
                {researchMode === "url" ? (
                  <input
                    type="url"
                    required
                    value={researchUrl}
                    onChange={(e) => setResearchUrl(e.target.value)}
                    placeholder="https://company-website.com"
                    className="min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-3.5 py-2.5 text-xs text-[var(--ivory)]"
                  />
                ) : (
                  <input
                    type="text"
                    required
                    value={researchQuery}
                    onChange={(e) => setResearchQuery(e.target.value)}
                    placeholder="e.g. Lagos pharmacy chain digital triage partners"
                    className="min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-3.5 py-2.5 text-xs text-[var(--ivory)]"
                  />
                )}
              </div>
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={researching}
                  className="min-h-[44px] w-full border border-[var(--antique-gold)] bg-[var(--antique-gold)] px-4 py-2.5 text-xs font-semibold tracking-[0.12em] text-[var(--obsidian)] uppercase hover:bg-[var(--deep-antique-gold)] disabled:opacity-50"
                >
                  {researching ? "Researching..." : "Research"}
                </button>
              </div>
            </div>
          </form>
        </section>
      )}

      {/* Leads Filters & Responsive Views */}
      <section className="space-y-4 border border-[var(--charcoal)] bg-[var(--charcoal)]/20 p-4 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--muted-ivory)]/60" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Filter leads by company, industry, or website..."
              className="min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--obsidian)] py-2.5 pr-4 pl-10 text-xs text-[var(--ivory)]"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="min-h-[44px] border border-[var(--charcoal)] bg-[var(--obsidian)] px-3.5 py-2.5 text-xs text-[var(--ivory)]"
          >
            <option value="all">All Statuses</option>
            <option value="unverified">Unverified</option>
            <option value="researched">Researched</option>
            <option value="verified">Verified</option>
            <option value="qualified">Qualified</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>

        {filtered.length === 0 ? (
          <p className="py-6 text-center text-xs text-[var(--muted-ivory)]/70">
            No leads found. Research a company URL or add a lead manually.
          </p>
        ) : (
          <>
            {/* Mobile Card View */}
            <div className="space-y-3 md:hidden">
              {filtered.map((lead) => (
                <article
                  key={lead.id}
                  className="space-y-3 border border-[var(--charcoal)] bg-[var(--obsidian)]/80 p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-display text-sm font-semibold text-[var(--ivory)]">
                        {lead.company_name}
                      </h3>
                      {lead.website && (
                        <a
                          href={lead.website}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1 inline-flex max-w-full items-center gap-1 truncate text-xs text-[var(--antique-gold)] hover:underline"
                        >
                          <Globe className="h-3 w-3 shrink-0" />
                          <span className="truncate">
                            {lead.normalized_domain || lead.website}
                          </span>
                        </a>
                      )}
                    </div>
                    <span className="shrink-0 border border-[var(--charcoal)] bg-[var(--charcoal)]/40 px-2 py-0.5 text-[10px] tracking-[0.08em] uppercase">
                      {lead.verification_status}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px] text-[var(--muted-ivory)]/80">
                    <div>
                      <span className="block text-[10px] text-[var(--muted-ivory)]/50 uppercase">
                        Public Contact
                      </span>
                      <span className="break-all text-[var(--champagne)]">
                        {lead.public_email || "Not found"}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] text-[var(--muted-ivory)]/50 uppercase">
                        Fit Score
                      </span>
                      <span className="font-semibold text-[var(--ivory)]">
                        {lead.compatibility_score !== null
                          ? `${Number(lead.compatibility_score).toFixed(1)}/100`
                          : "Unscored"}
                      </span>
                    </div>
                  </div>

                  {(lead.industry || lead.location) && (
                    <p className="text-[11px] text-[var(--muted-ivory)]/70">
                      {[lead.industry, lead.location]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => openDetails(lead.id)}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 border border-[var(--antique-gold)]/50 bg-[var(--antique-gold)]/10 px-3 py-2 text-xs font-medium text-[var(--champagne)] hover:bg-[var(--antique-gold)] hover:text-[var(--obsidian)]"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Inspect &amp; Score
                    </button>
                    {canManage && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            handleStatusUpdate(lead.id, "qualified")
                          }
                          aria-label={`Qualify ${lead.company_name}`}
                          className="flex h-11 w-11 items-center justify-center border border-[var(--charcoal)] text-emerald-400 hover:border-emerald-400"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleStatusUpdate(lead.id, "rejected")
                          }
                          aria-label={`Reject ${lead.company_name}`}
                          className="flex h-11 w-11 items-center justify-center border border-[var(--charcoal)] text-amber-300 hover:border-amber-400"
                        >
                          <XCircle className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(lead.id)}
                          aria-label={`Delete ${lead.company_name}`}
                          className="flex h-11 w-11 items-center justify-center border border-[var(--charcoal)] text-[var(--muted-ivory)] hover:border-red-500 hover:text-red-300"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              ))}
            </div>

            {/* Desktop Table View */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--charcoal)] text-[10px] tracking-[0.14em] text-[var(--muted-ivory)]/70 uppercase">
                    <th className="py-2.5 pr-4">Company</th>
                    <th className="py-2.5 pr-4">Public Contact</th>
                    <th className="py-2.5 pr-4">Score</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--charcoal)]">
                  {filtered.map((lead) => (
                    <tr key={lead.id}>
                      <td className="py-3 pr-4">
                        <p className="font-medium text-[var(--ivory)]">
                          {lead.company_name}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[var(--muted-ivory)]/65">
                          {lead.website && (
                            <a
                              href={lead.website}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[var(--antique-gold)] hover:underline"
                            >
                              <Globe className="h-3 w-3" />
                              {lead.normalized_domain || lead.website}
                            </a>
                          )}
                          {lead.industry && <span>· {lead.industry}</span>}
                          {lead.location && <span>· {lead.location}</span>}
                        </div>
                      </td>
                      <td className="py-3 pr-4 text-[11px]">
                        {lead.public_email ? (
                          <span className="text-[var(--champagne)]">
                            {lead.public_email}
                          </span>
                        ) : (
                          <span className="text-[var(--muted-ivory)]/50">
                            Not found in public sources
                          </span>
                        )}
                      </td>
                      <td className="py-3 pr-4">
                        {lead.compatibility_score !== null ? (
                          <span className="border border-[var(--antique-gold)]/40 bg-[var(--antique-gold)]/15 px-2 py-0.5 font-semibold text-[var(--champagne)]">
                            {Number(lead.compatibility_score).toFixed(1)}/100
                          </span>
                        ) : (
                          <span className="text-[var(--muted-ivory)]/50">
                            Unscored
                          </span>
                        )}
                      </td>
                      <td className="py-3 pr-4 uppercase">
                        <span className="border border-[var(--charcoal)] bg-[var(--obsidian)] px-2 py-0.5 text-[10px]">
                          {lead.verification_status}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openDetails(lead.id)}
                            className="inline-flex items-center gap-1 border border-[var(--antique-gold)]/40 bg-[var(--antique-gold)]/10 px-2.5 py-1.5 text-[11px] text-[var(--champagne)] hover:bg-[var(--antique-gold)] hover:text-[var(--obsidian)]"
                          >
                            <Sparkles className="h-3 w-3" />
                            Inspect &amp; Score
                          </button>
                          {canManage && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  handleStatusUpdate(lead.id, "qualified")
                                }
                                title="Qualify lead"
                                className="border border-[var(--charcoal)] p-1.5 text-emerald-400 hover:border-emerald-400"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleStatusUpdate(lead.id, "rejected")
                                }
                                title="Reject lead"
                                className="border border-[var(--charcoal)] p-1.5 text-amber-300 hover:border-amber-400"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(lead.id)}
                                title="Delete lead"
                                className="border border-[var(--charcoal)] p-1.5 text-[var(--muted-ivory)] hover:border-red-500 hover:text-red-300"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {/* Manual Lead Modal */}
      {manualOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto border border-[var(--antique-gold)]/35 bg-[var(--obsidian)] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6">
            <div className="flex items-center justify-between border-b border-[var(--charcoal)] pb-3">
              <h2 className="font-display text-base font-semibold text-[var(--ivory)]">
                Add Lead (Domain Deduplicated)
              </h2>
              <button
                type="button"
                onClick={() => setManualOpen(false)}
                aria-label="Close manual lead dialog"
                className="flex h-11 w-11 items-center justify-center text-[var(--muted-ivory)] hover:text-[var(--ivory)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleManualCreate} className="mt-4 space-y-3">
              <input
                type="text"
                required
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="Company Name *"
                className="min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--charcoal)]/35 px-3 py-2 text-xs text-[var(--ivory)]"
              />
              <input
                type="url"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                placeholder="Website (https://...)"
                className="min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--charcoal)]/35 px-3 py-2 text-xs text-[var(--ivory)]"
              />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                  placeholder="Industry"
                  className="min-h-[44px] border border-[var(--charcoal)] bg-[var(--charcoal)]/35 px-3 py-2 text-xs text-[var(--ivory)]"
                />
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Location"
                  className="min-h-[44px] border border-[var(--charcoal)] bg-[var(--charcoal)]/35 px-3 py-2 text-xs text-[var(--ivory)]"
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  type="email"
                  value={publicEmail}
                  onChange={(e) => setPublicEmail(e.target.value)}
                  placeholder="Verified Public Email"
                  className="min-h-[44px] border border-[var(--charcoal)] bg-[var(--charcoal)]/35 px-3 py-2 text-xs text-[var(--ivory)]"
                />
                <input
                  type="url"
                  value={emailSource}
                  onChange={(e) => setEmailSource(e.target.value)}
                  placeholder="Email Source URL"
                  className="min-h-[44px] border border-[var(--charcoal)] bg-[var(--charcoal)]/35 px-3 py-2 text-xs text-[var(--ivory)]"
                />
              </div>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Company description & opportunity notes"
                className="w-full border border-[var(--charcoal)] bg-[var(--charcoal)]/35 px-3 py-2 text-xs text-[var(--ivory)]"
              />
              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end sm:gap-3">
                <button
                  type="button"
                  onClick={() => setManualOpen(false)}
                  className="min-h-[44px] border border-[var(--charcoal)] px-4 py-2 text-xs text-[var(--muted-ivory)] uppercase"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingManual}
                  className="min-h-[44px] border border-[var(--antique-gold)] bg-[var(--antique-gold)] px-4 py-2 text-xs font-semibold text-[var(--obsidian)] uppercase"
                >
                  {creatingManual ? "Saving..." : "Save Lead"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Lead Inspector & Configurable Compatibility Scoring Modal */}
      {detail && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90dvh] w-full max-w-4xl overflow-y-auto border border-[var(--antique-gold)]/40 bg-[var(--obsidian)] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6">
            <div className="flex items-start justify-between border-b border-[var(--charcoal)] pb-4">
              <div className="min-w-0 pr-2">
                <p className="text-[10px] tracking-[0.18em] text-[var(--antique-gold)] uppercase">
                  Lead Intelligence &amp; Compatibility Assessment
                </p>
                <h2 className="mt-1 font-display text-lg font-semibold text-[var(--ivory)]">
                  {detail.lead.company_name}
                </h2>
                <p className="mt-1 text-xs text-[var(--muted-ivory)]/80">
                  {detail.lead.description || "No description recorded."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetail(null)}
                aria-label="Close lead inspector"
                className="flex h-11 w-11 shrink-0 items-center justify-center text-[var(--muted-ivory)] hover:text-[var(--ivory)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 grid gap-6 lg:grid-cols-12">
              {/* Configurable Scoring Weights */}
              {canManage && (
                <div className="space-y-3 border border-[var(--charcoal)] bg-[var(--charcoal)]/25 p-4 lg:col-span-5">
                  <h3 className="text-xs font-medium tracking-[0.16em] text-[var(--antique-gold)] uppercase">
                    Scoring Weights (%)
                  </h3>
                  {(
                    Object.keys(weights) as Array<keyof CompatibilityWeights>
                  ).map((key) => (
                    <div key={key}>
                      <div className="flex justify-between text-[11px] text-[var(--ivory)]">
                        <span className="capitalize">
                          {key.replace("_", " ")}
                        </span>
                        <span>{weights[key]}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={60}
                        value={weights[key]}
                        onChange={(e) =>
                          setWeights((prev) => ({
                            ...prev,
                            [key]: Number(e.target.value),
                          }))
                        }
                        className="mt-1 w-full accent-[var(--antique-gold)]"
                      />
                    </div>
                  ))}
                  <button
                    type="button"
                    disabled={assessing}
                    onClick={handleAssessLead}
                    className="mt-2 w-full border border-[var(--antique-gold)] bg-[var(--antique-gold)] px-4 py-2.5 text-xs font-semibold tracking-[0.12em] text-[var(--obsidian)] uppercase hover:bg-[var(--deep-antique-gold)] disabled:opacity-50"
                  >
                    {assessing
                      ? "Evaluating with Gemini..."
                      : "Run Compatibility Assessment"}
                  </button>
                </div>
              )}

              {/* Provenance Sources & Latest Assessment */}
              <div className="space-y-4 lg:col-span-7">
                <div>
                  <h3 className="text-xs font-medium tracking-[0.16em] text-[var(--champagne)] uppercase">
                    Research Provenance ({detail.sources.length})
                  </h3>
                  {detail.sources.length === 0 ? (
                    <p className="mt-2 text-xs text-[var(--muted-ivory)]/65">
                      No external research URLs recorded.
                    </p>
                  ) : (
                    <ul className="mt-2 space-y-2">
                      {detail.sources.map((s) => (
                        <li
                          key={s.id}
                          className="border border-[var(--charcoal)] bg-[var(--charcoal)]/20 p-3 text-xs"
                        >
                          <a
                            href={s.source_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-medium text-[var(--antique-gold)] hover:underline"
                          >
                            {s.title || s.source_url}
                            <ExternalLink className="h-3 w-3" />
                          </a>
                          <p className="mt-1 line-clamp-2 text-[11px] text-[var(--muted-ivory)]/75">
                            {s.snippet}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {detail.assessments[0] && (
                  <div className="space-y-3 border border-[var(--antique-gold)]/35 bg-[var(--charcoal)]/20 p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium tracking-[0.16em] text-[var(--antique-gold)] uppercase">
                        Latest Assessment ({detail.assessments[0].model})
                      </span>
                      <span className="font-display text-lg font-semibold text-[var(--champagne)]">
                        {Number(detail.assessments[0].overall_score).toFixed(1)}
                        /100
                      </span>
                    </div>

                    <div className="space-y-2">
                      {detail.assessments[0].score_breakdown.map((b) => (
                        <div
                          key={b.criterion}
                          className="border border-[var(--charcoal)] bg-[var(--obsidian)] p-2.5 text-xs"
                        >
                          <div className="flex justify-between font-medium text-[var(--ivory)]">
                            <span>
                              {b.label} ({b.weight}%)
                            </span>
                            <span className="text-[var(--antique-gold)]">
                              {b.score}/100
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] text-[var(--muted-ivory)]/75">
                            {b.rationale}
                          </p>
                        </div>
                      ))}
                    </div>

                    <div className="grid gap-3 text-[11px] sm:grid-cols-2">
                      <div>
                        <p className="font-semibold text-emerald-300 uppercase">
                          Opportunities
                        </p>
                        <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[var(--ivory)]">
                          {detail.assessments[0].opportunities.map((o, i) => (
                            <li key={i}>{o}</li>
                          ))}
                        </ul>
                      </div>
                      <div>
                        <p className="font-semibold text-amber-300 uppercase">
                          Risks &amp; Missing Info
                        </p>
                        <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[var(--ivory)]">
                          {[
                            ...detail.assessments[0].risks,
                            ...detail.assessments[0].missing_information,
                          ].map((r, i) => (
                            <li key={i}>{r}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
