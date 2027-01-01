"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Filter,
  FolderSearch,
  RefreshCw,
  Table2,
  Upload,
} from "lucide-react";
import {
  GoogleOAuthSetupCard,
  type GoogleAccountWithScopes,
} from "@/components/workspace/GoogleOAuthSetupCard";
import type { DriveSpreadsheetFile } from "@/server/sheets/google-sheets-adapter";
import type {
  CampaignRecord,
  ExportJobRecord,
  GoogleOAuthConfigSummary,
  ImportJobRecord,
  LeadColumnMapping,
  OperationalReportData,
  Project,
  SpreadsheetRecord,
} from "@/types/platform";

export function ReportsAndSheetsClient({
  orgSlug,
  organisationName,
  initialReport,
  initialSpreadsheets,
  initialImports,
  initialExports,
  initialOAuth,
  initialAccounts,
  projects,
  campaigns,
  canManageLeads,
  canManageOrg,
  canManageOutreach,
  canViewReports,
  oauthCallbackStatus,
  oauthCallbackError,
}: {
  orgSlug: string;
  organisationName: string;
  initialReport: OperationalReportData;
  initialSpreadsheets: SpreadsheetRecord[];
  initialImports: ImportJobRecord[];
  initialExports: ExportJobRecord[];
  initialOAuth: GoogleOAuthConfigSummary;
  initialAccounts: GoogleAccountWithScopes[];
  projects: Project[];
  campaigns: CampaignRecord[];
  canManageLeads: boolean;
  canManageOrg: boolean;
  canManageOutreach: boolean;
  canViewReports: boolean;
  oauthCallbackStatus?: string | null;
  oauthCallbackError?: string | null;
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"reports" | "sheets">(
    oauthCallbackStatus || oauthCallbackError ? "sheets" : "reports"
  );

  // Reporting state
  const [report, setReport] = useState<OperationalReportData>(initialReport);
  const [dateFrom, setDateFrom] = useState(
    initialReport.filters.dateFrom ?? ""
  );
  const [dateTo, setDateTo] = useState(initialReport.filters.dateTo ?? "");
  const [filterProjectId, setFilterProjectId] = useState(
    initialReport.filters.projectId ?? ""
  );
  const [filterCampaignId, setFilterCampaignId] = useState(
    initialReport.filters.campaignId ?? ""
  );
  const [loadingReport, setLoadingReport] = useState(false);

  // Google Sheets state
  const [accounts, setAccounts] =
    useState<GoogleAccountWithScopes[]>(initialAccounts);
  const [selectedAccountId, setSelectedAccountId] = useState<string>(
    initialAccounts.find((a) => a.status === "connected" && a.hasSheetsScope)
      ?.id ??
      initialAccounts.find((a) => a.status === "connected")?.id ??
      ""
  );
  const [spreadsheets, setSpreadsheets] =
    useState<SpreadsheetRecord[]>(initialSpreadsheets);
  const [imports, setImports] = useState<ImportJobRecord[]>(initialImports);
  const [exportsList, setExportsList] =
    useState<ExportJobRecord[]>(initialExports);

  const [driveFiles, setDriveFiles] = useState<DriveSpreadsheetFile[]>([]);
  const [discoveringDrive, setDiscoveringDrive] = useState(false);
  const [sheetInput, setSheetInput] = useState("");
  const [connectProjectId, setConnectProjectId] = useState(
    projects[0]?.id ?? ""
  );
  const [connectingSheet, setConnectingSheet] = useState(false);

  const [activeSheetRec, setActiveSheetRec] =
    useState<SpreadsheetRecord | null>(initialSpreadsheets[0] ?? null);
  const [selectedWorksheet, setSelectedWorksheet] = useState(
    initialSpreadsheets[0]?.selected_sheet ??
      initialSpreadsheets[0]?.sheet_names[0] ??
      ""
  );
  const [headers, setHeaders] = useState<string[]>([]);
  const [sampleRows, setSampleRows] = useState<Array<Record<string, string>>>(
    []
  );
  const [totalSheetRows, setTotalSheetRows] = useState(0);
  const [loadingWorksheet, setLoadingWorksheet] = useState(false);

  // Column mapping state
  const [mapping, setMapping] = useState<LeadColumnMapping>({
    company_name: "",
    website: "",
    public_email: "",
    industry: "",
    location: "",
    description: "",
    opportunity: "",
  });
  const [previewJob, setPreviewJob] = useState<ImportJobRecord | null>(null);
  const [previewingImport, setPreviewingImport] = useState(false);
  const [executingImport, setExecutingImport] = useState(false);
  const [enrichMissing, setEnrichMissing] = useState(true);

  // Export state
  const [exportType, setExportType] = useState<
    "leads" | "campaigns" | "followups" | "reports"
  >("leads");
  const [exportTargetMode, setExportTargetMode] = useState<
    "create_new" | "update_existing"
  >("create_new");
  const [newSheetTitle, setNewSheetTitle] = useState("");
  const [exportSheetTab, setExportSheetTab] = useState("Export");
  const [exportWriteMode, setExportWriteMode] = useState<
    "overwrite" | "append"
  >("overwrite");
  const [exportingSheet, setExportingSheet] = useState(false);

  const [error, setError] = useState<string | null>(oauthCallbackError ?? null);
  const [notice, setNotice] = useState<string | null>(
    oauthCallbackStatus === "connected"
      ? "Google OAuth connected with Gmail, Google Sheets, and Drive permissions."
      : null
  );

  async function applyReportFilters() {
    setLoadingReport(true);
    setError(null);
    try {
      const sp = new URLSearchParams();
      if (dateFrom) sp.set("dateFrom", dateFrom);
      if (dateTo) sp.set("dateTo", dateTo);
      if (filterProjectId) sp.set("projectId", filterProjectId);
      if (filterCampaignId) sp.set("campaignId", filterCampaignId);

      const res = await fetch(`/api/workspace/${orgSlug}/reports?${sp}`);
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to refresh operational report.");
        setLoadingReport(false);
        return;
      }
      setReport(json.report);
      setLoadingReport(false);
    } catch {
      setError("Network error while loading operational report.");
      setLoadingReport(false);
    }
  }

  function csvDownloadUrl(type: "leads" | "campaigns" | "followups" | "reports") {
    const sp = new URLSearchParams({ format: "csv", exportType: type });
    if (dateFrom) sp.set("dateFrom", dateFrom);
    if (dateTo) sp.set("dateTo", dateTo);
    if (filterProjectId) sp.set("projectId", filterProjectId);
    if (filterCampaignId) sp.set("campaignId", filterCampaignId);
    return `/api/workspace/${orgSlug}/reports?${sp}`;
  }

  async function handleDiscoverSpreadsheets() {
    if (!selectedAccountId) {
      setError("Select a connected Google account first.");
      return;
    }
    setDiscoveringDrive(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/workspace/${orgSlug}/sheets?discover=1&emailAccountId=${encodeURIComponent(selectedAccountId)}`
      );
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to list Google Drive spreadsheets.");
        setDiscoveringDrive(false);
        return;
      }
      setDriveFiles(json.files ?? []);
      setDiscoveringDrive(false);
    } catch {
      setError("Network error discovering Google Spreadsheets.");
      setDiscoveringDrive(false);
    }
  }

  async function handleConnectSpreadsheet(idOrUrl: string) {
    if (!selectedAccountId) {
      setError("Select a connected Google account first.");
      return;
    }
    setConnectingSheet(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/workspace/${orgSlug}/sheets`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "connect_spreadsheet",
          emailAccountId: selectedAccountId,
          spreadsheetIdOrUrl: idOrUrl,
          projectId: connectProjectId || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to connect spreadsheet.");
        setConnectingSheet(false);
        return;
      }
      const connected = json.spreadsheet as SpreadsheetRecord;
      setSpreadsheets((prev) => [
        connected,
        ...prev.filter((s) => s.id !== connected.id),
      ]);
      setActiveSheetRec(connected);
      setSelectedWorksheet(
        connected.selected_sheet ?? connected.sheet_names[0] ?? ""
      );
      setSheetInput("");
      setConnectingSheet(false);
      setNotice(`Connected "${connected.title}" (${connected.sheet_names.length} tab(s)).`);
      router.refresh();
    } catch {
      setError("Network error connecting spreadsheet.");
      setConnectingSheet(false);
    }
  }

  async function handleLoadWorksheet() {
    if (!selectedAccountId || !activeSheetRec || !selectedWorksheet) return;
    setLoadingWorksheet(true);
    setError(null);
    setPreviewJob(null);
    try {
      const res = await fetch(`/api/workspace/${orgSlug}/sheets`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "read_worksheet",
          emailAccountId: selectedAccountId,
          spreadsheetRecordId: activeSheetRec.id,
          sheetName: selectedWorksheet,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to read worksheet.");
        setLoadingWorksheet(false);
        return;
      }
      const hdrs = (json.headers ?? []) as string[];
      setHeaders(hdrs);
      setSampleRows(json.sampleRows ?? []);
      setTotalSheetRows(json.totalRows ?? 0);

      // Auto-suggest column mapping from header names
      const findCol = (patterns: RegExp[]) =>
        hdrs.find((h) => patterns.some((p) => p.test(h))) ?? "";
      setMapping({
        company_name: findCol([/company/i, /organisation/i, /organization/i, /^name$/i]),
        website: findCol([/website/i, /domain/i, /^url$/i]),
        public_email: findCol([/email/i, /contact/i]),
        industry: findCol([/industry/i, /sector/i]),
        location: findCol([/location/i, /country/i, /city/i, /region/i]),
        description: findCol([/desc/i, /summary/i, /about/i, /notes/i]),
        opportunity: findCol([/opportunity/i, /fit/i, /angle/i]),
      });

      setLoadingWorksheet(false);
    } catch {
      setError("Network error reading worksheet.");
      setLoadingWorksheet(false);
    }
  }

  async function handlePreviewImport() {
    if (!selectedAccountId || !activeSheetRec || !selectedWorksheet) return;
    if (!mapping.company_name) {
      setError("Map the required Company Name column before previewing.");
      return;
    }
    setPreviewingImport(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/workspace/${orgSlug}/sheets`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "preview_import",
          emailAccountId: selectedAccountId,
          spreadsheetRecordId: activeSheetRec.id,
          sheetName: selectedWorksheet,
          projectId: connectProjectId || null,
          columnMapping: mapping,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to generate import preview.");
        setPreviewingImport(false);
        return;
      }
      const job = json.importJob as ImportJobRecord;
      setPreviewJob(job);
      setImports((prev) => [job, ...prev]);
      setPreviewingImport(false);
    } catch {
      setError("Network error previewing import.");
      setPreviewingImport(false);
    }
  }

  async function handleExecuteImport() {
    if (!previewJob) return;
    setExecutingImport(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/workspace/${orgSlug}/sheets`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "execute_import",
          importJobId: previewJob.id,
          confirmImport: true,
          enrichExistingMissingFields: enrichMissing,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to execute approved import.");
        setExecutingImport(false);
        return;
      }
      const completed = json.importJob as ImportJobRecord;
      setPreviewJob(completed);
      setImports((prev) =>
        prev.map((j) => (j.id === completed.id ? completed : j))
      );
      setExecutingImport(false);
      setNotice(
        `Import completed: ${completed.inserted_count} inserted, ${completed.updated_count} merged, ${completed.skipped_count} skipped, ${completed.error_count} invalid.`
      );
      router.refresh();
    } catch {
      setError("Network error executing import.");
      setExecutingImport(false);
    }
  }

  async function handleExportGoogleSheet(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedAccountId) {
      setError("Select a connected Google account with Sheets scope first.");
      return;
    }
    setExportingSheet(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/workspace/${orgSlug}/sheets`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "export_google_sheet",
          emailAccountId: selectedAccountId,
          exportType,
          projectId: filterProjectId || connectProjectId || null,
          campaignId: filterCampaignId || null,
          targetMode: exportTargetMode,
          newSpreadsheetTitle: newSheetTitle || undefined,
          spreadsheetRecordId:
            exportTargetMode === "update_existing"
              ? activeSheetRec?.id
              : undefined,
          sheetName: exportSheetTab || "Export",
          writeMode: exportWriteMode,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Google Sheets export failed.");
        setExportingSheet(false);
        return;
      }
      setExportsList((prev) => [json.exportJob, ...prev]);
      setSpreadsheets((prev) => [
        json.spreadsheet,
        ...prev.filter((s) => s.id !== json.spreadsheet.id),
      ]);
      setActiveSheetRec(json.spreadsheet);
      setExportingSheet(false);
      setNotice(
        `Exported ${json.exportJob.row_count} ${exportType} row(s) to Google Sheet "${json.spreadsheet.title}".`
      );
      router.refresh();
    } catch {
      setError("Network error exporting to Google Sheets.");
      setExportingSheet(false);
    }
  }

  return (
    <div className="space-y-8">
      <header className="flex flex-col justify-between gap-4 border-b border-[var(--charcoal)] pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-medium tracking-[0.22em] text-[var(--antique-gold)] uppercase">
            Analytics &amp; Google Sheets Reconciliation
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold text-[var(--ivory)]">
            Operational Reporting &amp; Sheets — {organisationName}
          </h1>
          <p className="mt-1 text-xs text-[var(--muted-ivory)]/75">
            Live pipeline telemetry, Google OAuth spreadsheet selection,
            validated column mapping &amp; deduplication, and CSV/Sheets export.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("reports")}
            className={`inline-flex min-h-[44px] items-center gap-1.5 border px-4 py-2 text-xs tracking-[0.1em] uppercase ${
              activeTab === "reports"
                ? "border-[var(--antique-gold)] bg-[var(--antique-gold)]/20 text-[var(--champagne)]"
                : "border-[var(--charcoal)] text-[var(--muted-ivory)]"
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            Reporting Dashboard
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("sheets")}
            className={`inline-flex min-h-[44px] items-center gap-1.5 border px-4 py-2 text-xs tracking-[0.1em] uppercase ${
              activeTab === "sheets"
                ? "border-[var(--antique-gold)] bg-[var(--antique-gold)]/20 text-[var(--champagne)]"
                : "border-[var(--charcoal)] text-[var(--muted-ivory)]"
            }`}
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Google Sheets Sync
          </button>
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

      {activeTab === "reports" && (
        <div className="space-y-6">
          {/* Filters + CSV Export */}
          <section className="border border-[var(--charcoal)] bg-[var(--obsidian)]/60 p-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[var(--champagne)] uppercase tracking-[0.12em] font-semibold">
                <Filter className="h-3.5 w-3.5 text-[var(--antique-gold)]" />
                Report Filters &amp; CSV Export
              </div>
              {canViewReports && (
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={csvDownloadUrl("reports")}
                    className="inline-flex min-h-[44px] items-center gap-1 border border-[var(--charcoal)] px-3 py-2 text-[11px] text-[var(--champagne)] uppercase hover:border-[var(--antique-gold)]"
                  >
                    <Download className="h-3 w-3" />
                    KPIs CSV
                  </a>
                  <a
                    href={csvDownloadUrl("leads")}
                    className="inline-flex min-h-[44px] items-center gap-1 border border-[var(--charcoal)] px-3 py-2 text-[11px] text-[var(--champagne)] uppercase hover:border-[var(--antique-gold)]"
                  >
                    <Download className="h-3 w-3" />
                    Leads CSV
                  </a>
                  <a
                    href={csvDownloadUrl("campaigns")}
                    className="inline-flex min-h-[44px] items-center gap-1 border border-[var(--charcoal)] px-3 py-2 text-[11px] text-[var(--champagne)] uppercase hover:border-[var(--antique-gold)]"
                  >
                    <Download className="h-3 w-3" />
                    Campaigns CSV
                  </a>
                </div>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <label className="mb-1 block text-[var(--muted-ivory)]/70">
                  Date From
                </label>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-2 text-[var(--ivory)]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[var(--muted-ivory)]/70">
                  Date To
                </label>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-2 text-[var(--ivory)]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[var(--muted-ivory)]/70">
                  Project
                </label>
                <select
                  value={filterProjectId}
                  onChange={(e) => setFilterProjectId(e.target.value)}
                  className="min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-2 text-[var(--ivory)]"
                >
                  <option value="">All accessible projects</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[var(--muted-ivory)]/70">
                  Campaign
                </label>
                <select
                  value={filterCampaignId}
                  onChange={(e) => setFilterCampaignId(e.target.value)}
                  className="min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-2 text-[var(--ivory)]"
                >
                  <option value="">All campaigns</option>
                  {campaigns.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-end gap-2">
                <button
                  type="button"
                  onClick={applyReportFilters}
                  disabled={loadingReport}
                  className="min-h-[44px] w-full border border-[var(--antique-gold)] bg-[var(--antique-gold)]/20 px-3 py-2 text-[11px] font-medium text-[var(--champagne)] uppercase disabled:opacity-50"
                >
                  {loadingReport ? "Refreshing..." : "Apply Filters"}
                </button>
              </div>
            </div>
          </section>

          {/* KPI Grid */}
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="border border-[var(--charcoal)] bg-[var(--obsidian)]/60 p-4 space-y-2">
              <div className="text-[10px] tracking-[0.16em] text-[var(--antique-gold)] uppercase">
                Leads Funnel
              </div>
              <div className="text-2xl font-semibold text-[var(--ivory)]">
                {report.leads.total}
              </div>
              <div className="grid grid-cols-3 gap-1 text-[11px] text-[var(--muted-ivory)]/75">
                <span>Qual: {report.leads.qualified}</span>
                <span>Unver: {report.leads.unverified}</span>
                <span>Rej: {report.leads.rejected}</span>
              </div>
            </div>

            <div className="border border-[var(--charcoal)] bg-[var(--obsidian)]/60 p-4 space-y-2">
              <div className="text-[10px] tracking-[0.16em] text-[var(--antique-gold)] uppercase">
                Outreach &amp; Replies
              </div>
              <div className="text-2xl font-semibold text-[var(--ivory)]">
                {report.outreach.emailsSent}{" "}
                <span className="text-xs font-normal text-[var(--muted-ivory)]/70">
                  sent / {report.outreach.emailsDrafted} drafted
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1 text-[11px] text-[var(--muted-ivory)]/75">
                <span>Replies: {report.outreach.replies}</span>
                <span>Pending: {report.outreach.pendingResponses}</span>
                <span className="text-emerald-300">
                  Pos: {report.outreach.positiveResponses}
                </span>
                <span className="text-red-300">
                  Neg: {report.outreach.negativeResponses}
                </span>
              </div>
            </div>

            <div className="border border-[var(--charcoal)] bg-[var(--obsidian)]/60 p-4 space-y-2">
              <div className="text-[10px] tracking-[0.16em] text-[var(--antique-gold)] uppercase">
                Follow-Ups &amp; Applications
              </div>
              <div className="text-2xl font-semibold text-[var(--ivory)]">
                {report.followUps.due}{" "}
                <span className="text-xs font-normal text-[var(--muted-ivory)]/70">
                  due ({report.followUps.pendingTotal} pending)
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1 text-[11px] text-[var(--muted-ivory)]/75">
                <span>Apps Active: {report.applications.inProgress}</span>
                <span>Submitted: {report.applications.submitted}</span>
                <span>Won: {report.applications.successful}</span>
                <span>Missing Info: {report.applications.missingInfoOpen}</span>
              </div>
            </div>

            <div className="border border-[var(--charcoal)] bg-[var(--obsidian)]/60 p-4 space-y-2">
              <div className="text-[10px] tracking-[0.16em] text-[var(--antique-gold)] uppercase">
                Gemini AI Usage
              </div>
              <div className="text-2xl font-semibold text-[var(--ivory)]">
                {report.aiUsage.totalTokens.toLocaleString()}{" "}
                <span className="text-xs font-normal text-[var(--muted-ivory)]/70">
                  tokens
                </span>
              </div>
              <div className="text-[11px] text-[var(--muted-ivory)]/75">
                {report.aiUsage.totalRequests} requests • \$
                {report.aiUsage.totalCostUsd.toFixed(4)} / \$
                {report.aiUsage.monthlyBudgetUsd.toFixed(2)} budget
              </div>
            </div>
          </section>

          {/* Campaign Outcomes & AI Usage */}
          <section className="grid gap-6 lg:grid-cols-2">
            <div className="border border-[var(--charcoal)] bg-[var(--obsidian)]/60 p-4 sm:p-5 space-y-3">
              <h2 className="text-xs font-semibold tracking-[0.14em] text-[var(--champagne)] uppercase">
                Campaign Outcomes ({report.campaignOutcomes.length})
              </h2>
              {report.campaignOutcomes.length === 0 ? (
                <p className="text-xs text-[var(--muted-ivory)]/65">
                  No campaigns match the active filters.
                </p>
              ) : (
                <>
                  <div className="space-y-2.5 md:hidden">
                    {report.campaignOutcomes.map((c) => (
                      <div
                        key={c.campaignId}
                        className="border border-[var(--charcoal)] bg-[var(--obsidian)] p-3 text-xs space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-[var(--ivory)]">
                            {c.campaignName}
                          </span>
                          <span className="text-[10px] text-[var(--champagne)] uppercase">
                            {c.status}
                          </span>
                        </div>
                        <div className="grid grid-cols-4 gap-1 text-[11px] text-[var(--muted-ivory)]/80">
                          <span>Assgn: {c.assignedLeads}</span>
                          <span>Sent: {c.sentCount}</span>
                          <span>Reply: {c.repliedCount}</span>
                          <span>Qual: {c.qualifiedCount}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="hidden overflow-x-auto md:block">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-[var(--charcoal)] text-[10px] text-[var(--muted-ivory)]/70 uppercase">
                          <th className="py-2 pr-3">Campaign</th>
                          <th className="py-2 pr-3">Status</th>
                          <th className="py-2 pr-3">Assigned</th>
                          <th className="py-2 pr-3">Sent</th>
                          <th className="py-2 pr-3">Replied</th>
                          <th className="py-2">Qualified</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--charcoal)]">
                        {report.campaignOutcomes.map((c) => (
                          <tr key={c.campaignId}>
                            <td className="py-2 pr-3 font-medium text-[var(--ivory)]">
                              {c.campaignName}
                            </td>
                            <td className="py-2 pr-3 text-[var(--champagne)] uppercase">
                              {c.status}
                            </td>
                            <td className="py-2 pr-3">{c.assignedLeads}</td>
                            <td className="py-2 pr-3">{c.sentCount}</td>
                            <td className="py-2 pr-3">{c.repliedCount}</td>
                            <td className="py-2">{c.qualifiedCount}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>

            <div className="border border-[var(--charcoal)] bg-[var(--obsidian)]/60 p-4 sm:p-5 space-y-3">
              <h2 className="text-xs font-semibold tracking-[0.14em] text-[var(--champagne)] uppercase">
                AI Usage by Task Type
              </h2>
              {report.aiUsage.byTaskType.length === 0 ? (
                <p className="text-xs text-[var(--muted-ivory)]/65">
                  No AI usage records match the active filters.
                </p>
              ) : (
                <>
                  <div className="space-y-2.5 md:hidden">
                    {report.aiUsage.byTaskType.map((row) => (
                      <div
                        key={row.taskType}
                        className="border border-[var(--charcoal)] bg-[var(--obsidian)] p-3 text-xs space-y-1"
                      >
                        <div className="font-mono text-[11px] text-[var(--champagne)]">
                          {row.taskType}
                        </div>
                        <div className="flex flex-wrap justify-between text-[11px] text-[var(--muted-ivory)]/80">
                          <span>{row.requests} reqs</span>
                          <span>{row.tokens.toLocaleString()} tokens</span>
                          <span>${row.costUsd.toFixed(5)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="hidden overflow-x-auto md:block">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-[var(--charcoal)] text-[10px] text-[var(--muted-ivory)]/70 uppercase">
                          <th className="py-2 pr-3">Task Type</th>
                          <th className="py-2 pr-3">Requests</th>
                          <th className="py-2 pr-3">Tokens</th>
                          <th className="py-2">Est. Cost</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--charcoal)]">
                        {report.aiUsage.byTaskType.map((row) => (
                          <tr key={row.taskType}>
                            <td className="py-2 pr-3 font-mono text-[var(--champagne)]">
                              {row.taskType}
                            </td>
                            <td className="py-2 pr-3">{row.requests}</td>
                            <td className="py-2 pr-3">
                              {row.tokens.toLocaleString()}
                            </td>
                            <td className="py-2">${row.costUsd.toFixed(5)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          </section>
        </div>
      )}

      {activeTab === "sheets" && (
        <div className="space-y-6">
          <GoogleOAuthSetupCard
            orgSlug={orgSlug}
            initialOAuth={initialOAuth}
            initialAccounts={accounts}
            returnTo="reports"
            canManageOrg={canManageOrg}
            canManageOutreach={canManageOutreach}
            onAccountsChange={(next) => {
              setAccounts(next);
              if (!next.some((a) => a.id === selectedAccountId)) {
                setSelectedAccountId(next[0]?.id ?? "");
              }
            }}
          />

          {/* Account Picker + Spreadsheet Discovery & Connection */}
          <section className="grid gap-6 lg:grid-cols-2">
            <div className="border border-[var(--charcoal)] bg-[var(--obsidian)]/60 p-5 space-y-4 text-xs">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-semibold tracking-[0.14em] text-[var(--champagne)] uppercase">
                  1. Select Google Account &amp; Spreadsheet
                </h2>
                {selectedAccountId && (
                  <button
                    type="button"
                    onClick={handleDiscoverSpreadsheets}
                    disabled={discoveringDrive}
                    className="inline-flex items-center gap-1.5 border border-[var(--charcoal)] px-2.5 py-1 text-[11px] text-[var(--champagne)] uppercase hover:border-[var(--antique-gold)]"
                  >
                    <FolderSearch className="h-3.5 w-3.5" />
                    {discoveringDrive ? "Listing Drive..." : "Browse Google Drive"}
                  </button>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[var(--muted-ivory)]/75">
                    Google OAuth Account
                  </label>
                  <select
                    value={selectedAccountId}
                    onChange={(e) => setSelectedAccountId(e.target.value)}
                    className="w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-1.5 text-[var(--ivory)]"
                  >
                    <option value="">Select connected account...</option>
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.email_address}{" "}
                        {a.hasSheetsScope ? "(Sheets OK)" : "(Reconnect Needed)"}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[var(--muted-ivory)]/75">
                    Target Project Scope
                  </label>
                  <select
                    value={connectProjectId}
                    onChange={(e) => setConnectProjectId(e.target.value)}
                    className="w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-1.5 text-[var(--ivory)]"
                  >
                    <option value="">Organisation-wide</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {driveFiles.length > 0 && (
                <div className="space-y-1.5 border border-[var(--charcoal)] bg-[var(--obsidian)] p-2.5">
                  <div className="text-[10px] text-[var(--antique-gold)] uppercase">
                    Google Drive Spreadsheets ({driveFiles.length})
                  </div>
                  <div className="max-h-36 overflow-y-auto divide-y divide-[var(--charcoal)]">
                    {driveFiles.map((f) => (
                      <div
                        key={f.id}
                        className="flex items-center justify-between gap-2 py-1.5"
                      >
                        <span className="truncate text-[var(--ivory)]">
                          {f.name}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleConnectSpreadsheet(f.id)}
                          disabled={connectingSheet}
                          className="shrink-0 border border-[var(--antique-gold)] px-2 py-0.5 text-[10px] text-[var(--champagne)] uppercase"
                        >
                          Select
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {canManageLeads && (
                <div className="flex gap-2">
                  <input
                    value={sheetInput}
                    onChange={(e) => setSheetInput(e.target.value)}
                    placeholder="Paste Google Sheets URL or Spreadsheet ID..."
                    className="flex-1 border border-[var(--charcoal)] bg-[var(--obsidian)] px-3 py-1.5 text-[var(--ivory)]"
                  />
                  <button
                    type="button"
                    disabled={connectingSheet || !sheetInput.trim()}
                    onClick={() => handleConnectSpreadsheet(sheetInput)}
                    className="border border-[var(--antique-gold)] bg-[var(--antique-gold)]/15 px-3 py-1.5 text-[11px] text-[var(--champagne)] uppercase disabled:opacity-50"
                  >
                    {connectingSheet ? "Loading..." : "Load Sheet"}
                  </button>
                </div>
              )}

              {spreadsheets.length > 0 && (
                <div className="space-y-2 border-t border-[var(--charcoal)] pt-3">
                  <label className="block text-[var(--muted-ivory)]/75">
                    Connected Organisation Spreadsheets
                  </label>
                  <div className="space-y-1.5">
                    {spreadsheets.map((s) => (
                      <div
                        key={s.id}
                        className={`flex items-center justify-between gap-2 border p-2.5 ${
                          activeSheetRec?.id === s.id
                            ? "border-[var(--antique-gold)] bg-[var(--antique-gold)]/10"
                            : "border-[var(--charcoal)] bg-[var(--obsidian)]"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setActiveSheetRec(s);
                            setSelectedWorksheet(
                              s.selected_sheet ?? s.sheet_names[0] ?? ""
                            );
                          }}
                          className="text-left"
                        >
                          <div className="font-medium text-[var(--ivory)]">
                            {s.title}
                          </div>
                          <div className="text-[10px] text-[var(--muted-ivory)]/65">
                            {s.sheet_names.length} worksheet(s)
                          </div>
                        </button>
                        {s.spreadsheet_url && (
                          <a
                            href={s.spreadsheet_url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[var(--champagne)] hover:text-[var(--antique-gold)]"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Export to Google Sheets */}
            <form
              onSubmit={handleExportGoogleSheet}
              className="border border-[var(--charcoal)] bg-[var(--obsidian)]/60 p-5 space-y-4 text-xs"
            >
              <h2 className="font-semibold tracking-[0.14em] text-[var(--champagne)] uppercase">
                Export Supabase Data to Google Sheets
              </h2>
              <p className="text-[var(--muted-ivory)]/75">
                Supabase remains the source of truth. Create a fresh Google
                Spreadsheet or safely update/append a worksheet tab.
              </p>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[var(--champagne)]">
                    Dataset to Export
                  </label>
                  <select
                    value={exportType}
                    onChange={(e) =>
                      setExportType(
                        e.target.value as
                          | "leads"
                          | "campaigns"
                          | "followups"
                          | "reports"
                      )
                    }
                    className="w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-1.5 text-[var(--ivory)]"
                  >
                    <option value="leads">Leads Pipeline</option>
                    <option value="campaigns">Campaigns</option>
                    <option value="followups">Follow-Up Tasks</option>
                    <option value="reports">Operational KPIs</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[var(--champagne)]">
                    Destination Mode
                  </label>
                  <select
                    value={exportTargetMode}
                    onChange={(e) =>
                      setExportTargetMode(
                        e.target.value as "create_new" | "update_existing"
                      )
                    }
                    className="w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-1.5 text-[var(--ivory)]"
                  >
                    <option value="create_new">Create New Spreadsheet</option>
                    <option value="update_existing">
                      Update Active Spreadsheet
                    </option>
                  </select>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                {exportTargetMode === "create_new" ? (
                  <div>
                    <label className="mb-1 block text-[var(--champagne)]">
                      New Spreadsheet Title
                    </label>
                    <input
                      value={newSheetTitle}
                      onChange={(e) => setNewSheetTitle(e.target.value)}
                      placeholder={`${organisationName} ${exportType}`}
                      className="w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-1.5 text-[var(--ivory)]"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="mb-1 block text-[var(--champagne)]">
                      Write Mode
                    </label>
                    <select
                      value={exportWriteMode}
                      onChange={(e) =>
                        setExportWriteMode(
                          e.target.value as "overwrite" | "append"
                        )
                      }
                      className="w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-1.5 text-[var(--ivory)]"
                    >
                      <option value="overwrite">Overwrite Tab</option>
                      <option value="append">Append Rows</option>
                    </select>
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-[var(--champagne)]">
                    Worksheet Tab Name
                  </label>
                  <input
                    required
                    value={exportSheetTab}
                    onChange={(e) => setExportSheetTab(e.target.value)}
                    placeholder="Export"
                    className="w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-1.5 text-[var(--ivory)]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={
                  exportingSheet ||
                  !selectedAccountId ||
                  (exportTargetMode === "update_existing" && !activeSheetRec)
                }
                className="inline-flex items-center gap-1.5 border border-[var(--antique-gold)] bg-[var(--antique-gold)]/20 px-4 py-2 text-[11px] font-medium text-[var(--champagne)] uppercase disabled:opacity-50"
              >
                <Upload className="h-3.5 w-3.5" />
                {exportingSheet ? "Writing to Google Sheets..." : "Export to Google Sheets"}
              </button>
            </form>
          </section>

          {/* 2. Worksheet Selection, Column Mapping, Reconciliation Preview & Approved Import */}
          {activeSheetRec && (
            <section className="border border-[var(--charcoal)] bg-[var(--obsidian)]/60 p-5 space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-semibold tracking-[0.14em] text-[var(--champagne)] uppercase">
                    2. Worksheet Mapping &amp; Safe Lead Reconciliation —{" "}
                    {activeSheetRec.title}
                  </h2>
                  <p className="mt-0.5 text-[var(--muted-ivory)]/70">
                    Select a worksheet tab, map columns, inspect deduplication
                    diffs against existing Supabase leads, and explicitly approve
                    import.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <select
                    value={selectedWorksheet}
                    onChange={(e) => setSelectedWorksheet(e.target.value)}
                    className="border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-1.5 text-[var(--ivory)]"
                  >
                    {activeSheetRec.sheet_names.map((sn) => (
                      <option key={sn} value={sn}>
                        {sn}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleLoadWorksheet}
                    disabled={loadingWorksheet || !selectedAccountId}
                    className="inline-flex items-center gap-1.5 border border-[var(--antique-gold)] px-3 py-1.5 text-[11px] text-[var(--champagne)] uppercase disabled:opacity-50"
                  >
                    <RefreshCw className="h-3 w-3" />
                    {loadingWorksheet ? "Reading..." : "Read Worksheet"}
                  </button>
                </div>
              </div>

              {headers.length > 0 && (
                <div className="space-y-4 border-t border-[var(--charcoal)] pt-4">
                  <div className="text-[11px] text-[var(--muted-ivory)]/80">
                    Detected {headers.length} columns across {totalSheetRows} data
                    row(s). Map columns to Lead fields:
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {(
                      [
                        ["company_name", "Company Name *"],
                        ["website", "Website / Domain"],
                        ["public_email", "Public Email"],
                        ["industry", "Industry"],
                        ["location", "Location"],
                        ["opportunity", "Opportunity"],
                        ["description", "Description"],
                      ] as const
                    ).map(([field, label]) => (
                      <div key={field}>
                        <label className="mb-1 block text-[var(--champagne)]">
                          {label}
                        </label>
                        <select
                          value={mapping[field] ?? ""}
                          onChange={(e) =>
                            setMapping((prev) => ({
                              ...prev,
                              [field]: e.target.value,
                            }))
                          }
                          className="w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-1.5 text-[var(--ivory)]"
                        >
                          <option value="">(Unmapped)</option>
                          {headers.map((h) => (
                            <option key={h} value={h}>
                              {h}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>

                  {sampleRows.length > 0 && (
                    <div className="overflow-x-auto border border-[var(--charcoal)]">
                      <table className="w-full text-left text-[11px]">
                        <thead>
                          <tr className="border-b border-[var(--charcoal)] bg-[var(--obsidian)] text-[10px] text-[var(--muted-ivory)]/70 uppercase">
                            {headers.slice(0, 8).map((h) => (
                              <th key={h} className="px-2.5 py-2">
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--charcoal)]">
                          {sampleRows.slice(0, 5).map((r, i) => (
                            <tr key={i}>
                              {headers.slice(0, 8).map((h) => (
                                <td
                                  key={h}
                                  className="max-w-44 truncate px-2.5 py-1.5 text-[var(--ivory)]"
                                >
                                  {r[h]}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {canManageLeads && (
                    <button
                      type="button"
                      onClick={handlePreviewImport}
                      disabled={previewingImport || !mapping.company_name}
                      className="inline-flex items-center gap-1.5 border border-[var(--antique-gold)] bg-[var(--antique-gold)]/15 px-4 py-2 text-[11px] font-medium text-[var(--champagne)] uppercase disabled:opacity-50"
                    >
                      <Table2 className="h-3.5 w-3.5" />
                      {previewingImport
                        ? "Reconciling Against Supabase..."
                        : "Preview Validation & Deduplication"}
                    </button>
                  )}
                </div>
              )}

              {previewJob && (
                <div className="border border-[var(--antique-gold)]/60 bg-[var(--obsidian)] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-semibold text-[var(--champagne)] uppercase">
                      Reconciliation Preview ({previewJob.status})
                    </div>
                    <div className="flex flex-wrap gap-3 text-[11px]">
                      <span className="text-emerald-300">
                        New: {previewJob.preview_summary.newCount}
                      </span>
                      <span className="text-sky-300">
                        Merge Existing: {previewJob.preview_summary.mergeCount}
                      </span>
                      <span className="text-amber-300">
                        Sheet Duplicates:{" "}
                        {previewJob.preview_summary.duplicateInSheetCount}
                      </span>
                      <span className="text-red-300">
                        Invalid: {previewJob.preview_summary.invalidCount}
                      </span>
                    </div>
                  </div>

                  <div className="max-h-56 overflow-y-auto border border-[var(--charcoal)]">
                    <table className="w-full text-left text-[11px]">
                      <thead>
                        <tr className="border-b border-[var(--charcoal)] text-[10px] text-[var(--muted-ivory)]/70 uppercase">
                          <th className="px-2 py-1.5">Row</th>
                          <th className="px-2 py-1.5">Action</th>
                          <th className="px-2 py-1.5">Company</th>
                          <th className="px-2 py-1.5">Website</th>
                          <th className="px-2 py-1.5">Email</th>
                          <th className="px-2 py-1.5">Notes</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--charcoal)]">
                        {previewJob.staged_rows.slice(0, 50).map((row) => (
                          <tr key={row.rowNumber}>
                            <td className="px-2 py-1.5">{row.rowNumber}</td>
                            <td className="px-2 py-1.5 uppercase">
                              {row.action}
                            </td>
                            <td className="px-2 py-1.5 text-[var(--ivory)]">
                              {row.mapped.company_name || "—"}
                            </td>
                            <td className="px-2 py-1.5">
                              {row.mapped.website || "—"}
                            </td>
                            <td className="px-2 py-1.5">
                              {row.mapped.public_email || "—"}
                            </td>
                            <td className="px-2 py-1.5 text-red-300">
                              {row.error ||
                                (row.action === "merge"
                                  ? "Preserves existing Supabase data"
                                  : "Ready")}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {previewJob.status === "previewed" && canManageLeads && (
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <label className="inline-flex items-center gap-2 text-[var(--muted-ivory)]">
                        <input
                          type="checkbox"
                          checked={enrichMissing}
                          onChange={(e) => setEnrichMissing(e.target.checked)}
                        />
                        Fill blank fields on matching Supabase leads without
                        overwriting existing data
                      </label>
                      <button
                        type="button"
                        onClick={handleExecuteImport}
                        disabled={executingImport}
                        className="border border-emerald-700 bg-emerald-950/50 px-4 py-2 text-[11px] font-medium text-emerald-200 uppercase hover:bg-emerald-900/50 disabled:opacity-50"
                      >
                        {executingImport
                          ? "Importing..."
                          : "Approve & Import Valid Rows"}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {/* Recent Import & Export Jobs */}
          <section className="grid gap-6 lg:grid-cols-2 text-xs">
            <div className="border border-[var(--charcoal)] bg-[var(--obsidian)]/60 p-4 space-y-2">
              <h3 className="font-semibold tracking-[0.14em] text-[var(--champagne)] uppercase">
                Recent Import Jobs ({imports.length})
              </h3>
              {imports.length === 0 ? (
                <p className="text-[var(--muted-ivory)]/65">
                  No Google Sheets imports run yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {imports.slice(0, 6).map((job) => (
                    <div
                      key={job.id}
                      className="border border-[var(--charcoal)] bg-[var(--obsidian)] p-2.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-[var(--ivory)]">
                          {job.sheet_name}
                        </span>
                        <span className="text-[10px] text-[var(--champagne)] uppercase">
                          {job.status}
                        </span>
                      </div>
                      <div className="mt-1 text-[11px] text-[var(--muted-ivory)]/70">
                        Total: {job.total_rows} • Inserted: {job.inserted_count}{" "}
                        • Merged: {job.updated_count} • Errors: {job.error_count}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="border border-[var(--charcoal)] bg-[var(--obsidian)]/60 p-4 space-y-2">
              <h3 className="font-semibold tracking-[0.14em] text-[var(--champagne)] uppercase">
                Recent Export Jobs ({exportsList.length})
              </h3>
              {exportsList.length === 0 ? (
                <p className="text-[var(--muted-ivory)]/65">
                  No Sheets or CSV exports run yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {exportsList.slice(0, 6).map((job) => (
                    <div
                      key={job.id}
                      className="border border-[var(--charcoal)] bg-[var(--obsidian)] p-2.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-[var(--ivory)] uppercase">
                          {job.format} • {job.export_type}
                        </span>
                        <span className="text-[10px] text-[var(--champagne)] uppercase">
                          {job.status} ({job.row_count} rows)
                        </span>
                      </div>
                      {job.target_url && (
                        <a
                          href={job.target_url}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1 inline-flex items-center gap-1 text-[11px] text-[var(--antique-gold)] hover:underline"
                        >
                          Open Google Spreadsheet
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
