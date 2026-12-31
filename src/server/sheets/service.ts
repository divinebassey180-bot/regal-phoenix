import {
  ForbiddenError,
  NotFoundError,
  requireProjectAccess,
  type WorkspaceContext,
} from "@/server/auth/context";
import {
  getValidGoogleAccessToken,
  SHEETS_REQUIRED_SCOPES,
} from "@/server/email/google-oauth";
import { buildLeadDedupKey, normalizeDomain } from "@/server/leads/dedup";
import { buildOperationalReport } from "@/server/reports/service";
import { recordActivityLog, recordAuditLog } from "@/server/security/audit";
import { hasPermission } from "@/server/security/rbac";
import {
  createGoogleSpreadsheet,
  type DriveSpreadsheetFile,
  getSpreadsheetMetadata,
  listGoogleSpreadsheets,
  parseGoogleSpreadsheetId,
  readWorksheetValues,
  updateGoogleWorksheetValues,
} from "@/server/sheets/google-sheets-adapter";
import {
  buildNonDestructiveLeadMergePatch,
  reconcileSheetRowsAgainstLeads,
  serializeRowsToCsv,
} from "@/server/sheets/reconcile";
import type {
  ExportJobRecord,
  ImportJobRecord,
  LeadColumnMapping,
  LeadRecord,
  SpreadsheetRecord,
  StagedLeadImportRow,
} from "@/types/platform";

export async function listOrganisationSpreadsheets(
  ctx: WorkspaceContext
): Promise<SpreadsheetRecord[]> {
  const { data, error } = await ctx.supabase
    .from("spreadsheets")
    .select("*")
    .eq("organisation_id", ctx.organisation.id)
    .order("updated_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as SpreadsheetRecord[];
}

export async function listSheetJobs(ctx: WorkspaceContext): Promise<{
  imports: ImportJobRecord[];
  exports: ExportJobRecord[];
}> {
  const [impRes, expRes] = await Promise.all([
    ctx.supabase
      .from("import_jobs")
      .select("*")
      .eq("organisation_id", ctx.organisation.id)
      .order("created_at", { ascending: false })
      .limit(25),
    ctx.supabase
      .from("export_jobs")
      .select("*")
      .eq("organisation_id", ctx.organisation.id)
      .order("created_at", { ascending: false })
      .limit(25),
  ]);
  if (impRes.error) throw new Error(impRes.error.message);
  if (expRes.error) throw new Error(expRes.error.message);
  return {
    imports: (impRes.data ?? []) as ImportJobRecord[],
    exports: (expRes.data ?? []) as ExportJobRecord[],
  };
}

export async function discoverDriveSpreadsheets(
  ctx: WorkspaceContext,
  emailAccountId: string,
  query?: string
): Promise<DriveSpreadsheetFile[]> {
  const { accessToken } = await getValidGoogleAccessToken({
    supabase: ctx.supabase,
    emailAccountId,
    organisationId: ctx.organisation.id,
    requiredScopes: SHEETS_REQUIRED_SCOPES,
  });

  return listGoogleSpreadsheets({ accessToken, query });
}

export async function connectGoogleSpreadsheet(
  ctx: WorkspaceContext,
  input: {
    emailAccountId: string;
    spreadsheetIdOrUrl: string;
    projectId?: string | null;
  }
): Promise<SpreadsheetRecord> {
  if (input.projectId) {
    await requireProjectAccess(ctx, input.projectId);
  }

  const googleSpreadsheetId = parseGoogleSpreadsheetId(
    input.spreadsheetIdOrUrl
  );
  const { accessToken } = await getValidGoogleAccessToken({
    supabase: ctx.supabase,
    emailAccountId: input.emailAccountId,
    organisationId: ctx.organisation.id,
    requiredScopes: SHEETS_REQUIRED_SCOPES,
  });

  const meta = await getSpreadsheetMetadata({
    accessToken,
    spreadsheetId: googleSpreadsheetId,
  });

  const sheetNames = meta.sheets.map((s) => s.title);

  const { data, error } = await ctx.supabase
    .from("spreadsheets")
    .upsert(
      {
        organisation_id: ctx.organisation.id,
        project_id: input.projectId ?? null,
        email_account_id: input.emailAccountId,
        google_spreadsheet_id: meta.spreadsheetId,
        title: meta.title,
        spreadsheet_url: meta.spreadsheetUrl,
        sheet_names: sheetNames,
        selected_sheet: sheetNames[0] ?? null,
        last_synced_at: new Date().toISOString(),
        created_by: ctx.user.id,
      },
      { onConflict: "organisation_id,google_spreadsheet_id" }
    )
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(error?.message || "Failed to save spreadsheet metadata.");
  }

  await recordActivityLog(ctx.supabase, {
    organisationId: ctx.organisation.id,
    projectId: input.projectId ?? null,
    actorUserId: ctx.user.id,
    entityType: "spreadsheet",
    entityId: data.id,
    action: "connected",
    summary: `Connected Google Spreadsheet "${meta.title}"`,
  });

  return data as SpreadsheetRecord;
}

export async function readWorksheetPreview(
  ctx: WorkspaceContext,
  input: {
    emailAccountId: string;
    spreadsheetRecordId: string;
    sheetName: string;
  }
): Promise<{
  spreadsheet: SpreadsheetRecord;
  sheetName: string;
  headers: string[];
  sampleRows: Array<Record<string, string>>;
  totalRows: number;
}> {
  const { data: sheetRec, error } = await ctx.supabase
    .from("spreadsheets")
    .select("*")
    .eq("id", input.spreadsheetRecordId)
    .eq("organisation_id", ctx.organisation.id)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!sheetRec) throw new NotFoundError("Spreadsheet record not found.");
  if (sheetRec.project_id) {
    await requireProjectAccess(ctx, sheetRec.project_id);
  }

  const { accessToken } = await getValidGoogleAccessToken({
    supabase: ctx.supabase,
    emailAccountId: input.emailAccountId,
    organisationId: ctx.organisation.id,
    requiredScopes: SHEETS_REQUIRED_SCOPES,
  });

  const matrix = await readWorksheetValues({
    accessToken,
    spreadsheetId: sheetRec.google_spreadsheet_id,
    sheetTitle: input.sheetName,
  });

  await ctx.supabase
    .from("spreadsheets")
    .update({
      selected_sheet: input.sheetName,
      last_synced_at: new Date().toISOString(),
    })
    .eq("id", sheetRec.id);

  return {
    spreadsheet: sheetRec as SpreadsheetRecord,
    sheetName: input.sheetName,
    headers: matrix.headers,
    sampleRows: matrix.rows.slice(0, 20),
    totalRows: matrix.totalRows,
  };
}

export async function previewSheetLeadImport(
  ctx: WorkspaceContext,
  input: {
    emailAccountId: string;
    spreadsheetRecordId: string;
    sheetName: string;
    projectId?: string | null;
    columnMapping: LeadColumnMapping;
  }
): Promise<ImportJobRecord> {
  if (!hasPermission(ctx.role.key, ctx.role.permissions, "leads.manage")) {
    throw new ForbiddenError(
      "Permission leads.manage is required to preview or import sheet leads."
    );
  }
  if (input.projectId) {
    await requireProjectAccess(ctx, input.projectId);
  }

  const { data: sheetRec, error } = await ctx.supabase
    .from("spreadsheets")
    .select("*")
    .eq("id", input.spreadsheetRecordId)
    .eq("organisation_id", ctx.organisation.id)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!sheetRec) throw new NotFoundError("Spreadsheet record not found.");

  const targetProjectId = input.projectId ?? sheetRec.project_id ?? null;
  if (targetProjectId) {
    await requireProjectAccess(ctx, targetProjectId);
  }

  const { accessToken } = await getValidGoogleAccessToken({
    supabase: ctx.supabase,
    emailAccountId: input.emailAccountId,
    organisationId: ctx.organisation.id,
    requiredScopes: SHEETS_REQUIRED_SCOPES,
  });

  const matrix = await readWorksheetValues({
    accessToken,
    spreadsheetId: sheetRec.google_spreadsheet_id,
    sheetTitle: input.sheetName,
  });

  const { data: existingLeads, error: leadsErr } = await ctx.supabase
    .from("leads")
    .select("id, dedup_key")
    .eq("organisation_id", ctx.organisation.id);
  if (leadsErr) throw new Error(leadsErr.message);

  const reconciled = reconcileSheetRowsAgainstLeads({
    rows: matrix.rows,
    mapping: input.columnMapping,
    existingLeads: (existingLeads ?? []) as Array<{
      id: string;
      dedup_key: string;
    }>,
  });

  const { data: job, error: jobErr } = await ctx.supabase
    .from("import_jobs")
    .insert({
      organisation_id: ctx.organisation.id,
      project_id: targetProjectId,
      spreadsheet_id: sheetRec.id,
      sheet_name: input.sheetName,
      target_entity: "leads",
      column_mapping: input.columnMapping,
      preview_summary: reconciled.summary,
      staged_rows: reconciled.stagedRows,
      status: "previewed",
      total_rows: reconciled.summary.totalRows,
      skipped_count: reconciled.summary.duplicateInSheetCount,
      error_count: reconciled.summary.invalidCount,
      created_by: ctx.user.id,
    })
    .select("*")
    .single();

  if (jobErr || !job) {
    throw new Error(jobErr?.message || "Failed to save sheet import preview.");
  }

  return job as ImportJobRecord;
}

export async function executeApprovedSheetImport(
  ctx: WorkspaceContext,
  input: {
    importJobId: string;
    confirmImport: true;
    enrichExistingMissingFields: boolean;
  }
): Promise<ImportJobRecord> {
  if (!hasPermission(ctx.role.key, ctx.role.permissions, "leads.manage")) {
    throw new ForbiddenError(
      "Permission leads.manage is required to execute lead imports."
    );
  }
  if (!input.confirmImport) {
    throw new ForbiddenError("Explicit import confirmation is required.");
  }

  const { data: jobRow, error } = await ctx.supabase
    .from("import_jobs")
    .select("*")
    .eq("id", input.importJobId)
    .eq("organisation_id", ctx.organisation.id)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!jobRow) throw new NotFoundError("Import job not found.");

  const job = jobRow as ImportJobRecord;
  if (job.project_id) {
    await requireProjectAccess(ctx, job.project_id);
  }
  if (job.status === "completed") {
    return job;
  }
  if (job.status !== "previewed") {
    throw new ForbiddenError(
      `Import job is "${job.status}" and cannot be executed.`
    );
  }

  await ctx.supabase
    .from("import_jobs")
    .update({ status: "importing", approved_by: ctx.user.id })
    .eq("id", job.id);

  const staged = (job.staged_rows ?? []) as StagedLeadImportRow[];
  let insertedCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;
  let errorCount = 0;
  const errorDetails: Array<{ rowNumber: number; reason: string }> = [];

  for (const item of staged) {
    if (item.action === "invalid") {
      errorCount += 1;
      errorDetails.push({
        rowNumber: item.rowNumber,
        reason: item.error || "Invalid row",
      });
      continue;
    }
    if (item.action === "duplicate_in_sheet") {
      skippedCount += 1;
      continue;
    }

    if (item.action === "merge" && item.existingLeadId) {
      const { data: existingLead } = await ctx.supabase
        .from("leads")
        .select("*")
        .eq("id", item.existingLeadId)
        .eq("organisation_id", ctx.organisation.id)
        .maybeSingle();

      if (!existingLead) {
        skippedCount += 1;
        continue;
      }

      const patch = buildNonDestructiveLeadMergePatch(
        existingLead as LeadRecord,
        item.mapped,
        input.enrichExistingMissingFields
      );

      if (patch) {
        const { error: updErr } = await ctx.supabase
          .from("leads")
          .update(patch)
          .eq("id", existingLead.id)
          .eq("organisation_id", ctx.organisation.id);
        if (updErr) {
          errorCount += 1;
          errorDetails.push({
            rowNumber: item.rowNumber,
            reason: updErr.message,
          });
        } else {
          updatedCount += 1;
        }
      } else {
        skippedCount += 1;
      }
      continue;
    }

    // New lead insert (with live DB check against concurrent changes)
    const { dedupKey, normalizedDomain } = buildLeadDedupKey({
      website: item.mapped.website,
      companyName: item.mapped.company_name,
    });
    const { data: concurrentMatch } = await ctx.supabase
      .from("leads")
      .select("id")
      .eq("organisation_id", ctx.organisation.id)
      .eq("dedup_key", dedupKey)
      .maybeSingle();

    if (concurrentMatch) {
      skippedCount += 1;
      continue;
    }

    const { data: insertedLead, error: insErr } = await ctx.supabase
      .from("leads")
      .insert({
        organisation_id: ctx.organisation.id,
        project_id: job.project_id,
        company_name: item.mapped.company_name,
        normalized_domain:
          normalizedDomain ?? normalizeDomain(item.mapped.website),
        website: item.mapped.website,
        description: item.mapped.description,
        industry: item.mapped.industry,
        location: item.mapped.location,
        public_email: item.mapped.public_email,
        email_source: item.mapped.public_email ? "google_sheets_import" : null,
        opportunity: item.mapped.opportunity,
        verification_status: "unverified",
        dedup_key: dedupKey,
        created_by: ctx.user.id,
      })
      .select("id")
      .single();

    if (insErr || !insertedLead) {
      errorCount += 1;
      errorDetails.push({
        rowNumber: item.rowNumber,
        reason: insErr?.message || "Insert failed",
      });
    } else {
      insertedCount += 1;
    }
  }

  const { data: completedJob, error: finErr } = await ctx.supabase
    .from("import_jobs")
    .update({
      status: "completed",
      inserted_count: insertedCount,
      updated_count: updatedCount,
      skipped_count: skippedCount,
      error_count: errorCount,
      error_details: errorDetails,
      completed_at: new Date().toISOString(),
    })
    .eq("id", job.id)
    .select("*")
    .single();

  if (finErr || !completedJob) {
    throw new Error(finErr?.message || "Failed to finalize import job.");
  }

  await recordAuditLog(ctx.supabase, {
    organisationId: ctx.organisation.id,
    actorUserId: ctx.user.id,
    eventType: "google_sheets.import_completed",
    resourceType: "import_job",
    resourceId: job.id,
    details: {
      sheet_name: job.sheet_name,
      inserted_count: insertedCount,
      updated_count: updatedCount,
      skipped_count: skippedCount,
      error_count: errorCount,
    },
  });

  await recordActivityLog(ctx.supabase, {
    organisationId: ctx.organisation.id,
    projectId: job.project_id,
    actorUserId: ctx.user.id,
    entityType: "import_job",
    entityId: job.id,
    action: "imported",
    summary: `Imported ${insertedCount} new & updated ${updatedCount} existing leads from Google Sheet "${job.sheet_name}"`,
  });

  return completedJob as ImportJobRecord;
}

export async function buildExportMatrix(
  ctx: WorkspaceContext,
  input: {
    exportType: "leads" | "campaigns" | "followups" | "reports";
    projectId?: string | null;
    campaignId?: string | null;
    dateFrom?: string | null;
    dateTo?: string | null;
  }
): Promise<string[][]> {
  if (input.projectId) {
    await requireProjectAccess(ctx, input.projectId);
  }

  if (input.exportType === "leads") {
    let q = ctx.supabase
      .from("leads")
      .select(
        "company_name, website, industry, location, public_email, verification_status, compatibility_score, opportunity, description, created_at"
      )
      .eq("organisation_id", ctx.organisation.id)
      .order("created_at", { ascending: false })
      .limit(1000);
    if (input.projectId) q = q.eq("project_id", input.projectId);
    const { data, error } = await q;
    if (error) throw new Error(error.message);

    const rows = (data ?? []) as Array<Record<string, unknown>>;
    return [
      [
        "Company",
        "Website",
        "Industry",
        "Location",
        "Public Email",
        "Verification Status",
        "Compatibility Score",
        "Opportunity",
        "Description",
        "Created At",
      ],
      ...rows.map((r) => [
        String(r.company_name ?? ""),
        String(r.website ?? ""),
        String(r.industry ?? ""),
        String(r.location ?? ""),
        String(r.public_email ?? ""),
        String(r.verification_status ?? ""),
        r.compatibility_score !== null && r.compatibility_score !== undefined
          ? String(r.compatibility_score)
          : "",
        String(r.opportunity ?? ""),
        String(r.description ?? ""),
        String(r.created_at ?? ""),
      ]),
    ];
  }

  if (input.exportType === "campaigns") {
    let q = ctx.supabase
      .from("campaigns")
      .select("id, name, goal, status, created_at, updated_at")
      .eq("organisation_id", ctx.organisation.id)
      .order("updated_at", { ascending: false });
    if (input.projectId) q = q.eq("project_id", input.projectId);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as Array<Record<string, unknown>>;
    return [
      ["Campaign ID", "Name", "Goal", "Status", "Created At", "Updated At"],
      ...rows.map((r) => [
        String(r.id ?? ""),
        String(r.name ?? ""),
        String(r.goal ?? ""),
        String(r.status ?? ""),
        String(r.created_at ?? ""),
        String(r.updated_at ?? ""),
      ]),
    ];
  }

  if (input.exportType === "followups") {
    let q = ctx.supabase
      .from("follow_up_tasks")
      .select("title, status, due_at, notes, created_at")
      .eq("organisation_id", ctx.organisation.id)
      .order("due_at", { ascending: true });
    if (input.projectId) q = q.eq("project_id", input.projectId);
    if (input.campaignId) q = q.eq("campaign_id", input.campaignId);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as Array<Record<string, unknown>>;
    return [
      ["Task Title", "Status", "Due At", "Notes", "Created At"],
      ...rows.map((r) => [
        String(r.title ?? ""),
        String(r.status ?? ""),
        String(r.due_at ?? ""),
        String(r.notes ?? ""),
        String(r.created_at ?? ""),
      ]),
    ];
  }

  const report = await buildOperationalReport(ctx, {
    projectId: input.projectId,
    campaignId: input.campaignId,
    dateFrom: input.dateFrom,
    dateTo: input.dateTo,
  });

  return [
    ["Metric Category", "Metric Name", "Value"],
    ["Leads", "Total Leads", String(report.leads.total)],
    ["Leads", "Qualified Leads", String(report.leads.qualified)],
    ["Leads", "Rejected Leads", String(report.leads.rejected)],
    ["Outreach", "Emails Drafted", String(report.outreach.emailsDrafted)],
    ["Outreach", "Emails Sent", String(report.outreach.emailsSent)],
    ["Outreach", "Replies", String(report.outreach.replies)],
    ["Outreach", "Positive Responses", String(report.outreach.positiveResponses)],
    ["Outreach", "Negative Responses", String(report.outreach.negativeResponses)],
    ["Outreach", "Objection Responses", String(report.outreach.objectionResponses)],
    ["Outreach", "Info Requests", String(report.outreach.infoRequestResponses)],
    ["Outreach", "Pending Responses", String(report.outreach.pendingResponses)],
    ["Follow-Ups", "Follow-Ups Due", String(report.followUps.due)],
    ["Follow-Ups", "Follow-Ups Completed", String(report.followUps.completed)],
    ["Applications", "In Progress", String(report.applications.inProgress)],
    ["Applications", "Submitted", String(report.applications.submitted)],
    ["Applications", "Successful", String(report.applications.successful)],
    ["Applications", "Unsuccessful", String(report.applications.unsuccessful)],
    ["Applications", "Missing Info Open", String(report.applications.missingInfoOpen)],
    ["AI Usage", "Total Requests", String(report.aiUsage.totalRequests)],
    ["AI Usage", "Total Tokens", String(report.aiUsage.totalTokens)],
    ["AI Usage", "Total Cost (USD)", String(report.aiUsage.totalCostUsd)],
  ];
}

export async function exportToGoogleSheet(
  ctx: WorkspaceContext,
  input: {
    emailAccountId: string;
    exportType: "leads" | "campaigns" | "followups" | "reports";
    projectId?: string | null;
    campaignId?: string | null;
    targetMode: "create_new" | "update_existing";
    newSpreadsheetTitle?: string;
    spreadsheetRecordId?: string;
    sheetName: string;
    writeMode: "overwrite" | "append";
  }
): Promise<{
  exportJob: ExportJobRecord;
  spreadsheet: SpreadsheetRecord;
}> {
  const { accessToken } = await getValidGoogleAccessToken({
    supabase: ctx.supabase,
    emailAccountId: input.emailAccountId,
    organisationId: ctx.organisation.id,
    requiredScopes: SHEETS_REQUIRED_SCOPES,
  });

  const matrix = await buildExportMatrix(ctx, {
    exportType: input.exportType,
    projectId: input.projectId,
    campaignId: input.campaignId,
  });

  const { data: jobRow, error: jobErr } = await ctx.supabase
    .from("export_jobs")
    .insert({
      organisation_id: ctx.organisation.id,
      project_id: input.projectId ?? null,
      sheet_name: input.sheetName,
      export_type: input.exportType,
      format: "google_sheets",
      status: "pending",
      row_count: Math.max(0, matrix.length - 1),
      created_by: ctx.user.id,
    })
    .select("*")
    .single();

  if (jobErr || !jobRow) {
    throw new Error(jobErr?.message || "Failed to initialize export job.");
  }

  try {
    let sheetRecord: SpreadsheetRecord;

    if (input.targetMode === "create_new") {
      const title =
        input.newSpreadsheetTitle?.trim() ||
        `${ctx.organisation.name} ${input.exportType} (${new Date().toISOString().slice(0, 10)})`;
      const created = await createGoogleSpreadsheet({
        accessToken,
        title,
        sheetTitle: input.sheetName,
        values: matrix,
      });

      const { data: savedSheet, error: saveErr } = await ctx.supabase
        .from("spreadsheets")
        .upsert(
          {
            organisation_id: ctx.organisation.id,
            project_id: input.projectId ?? null,
            email_account_id: input.emailAccountId,
            google_spreadsheet_id: created.spreadsheetId,
            title: created.title,
            spreadsheet_url: created.spreadsheetUrl,
            sheet_names: created.sheetNames,
            selected_sheet: input.sheetName,
            last_synced_at: new Date().toISOString(),
            created_by: ctx.user.id,
          },
          { onConflict: "organisation_id,google_spreadsheet_id" }
        )
        .select("*")
        .single();
      if (saveErr || !savedSheet) {
        throw new Error(saveErr?.message || "Failed to record created sheet.");
      }
      sheetRecord = savedSheet as SpreadsheetRecord;
    } else {
      if (!input.spreadsheetRecordId) {
        throw new Error(
          "spreadsheetRecordId is required when updating an existing spreadsheet."
        );
      }
      const { data: existingSheet } = await ctx.supabase
        .from("spreadsheets")
        .select("*")
        .eq("id", input.spreadsheetRecordId)
        .eq("organisation_id", ctx.organisation.id)
        .maybeSingle();

      if (!existingSheet) {
        throw new NotFoundError("Target spreadsheet record not found.");
      }

      const valuesToWrite =
        input.writeMode === "append" ? matrix.slice(1) : matrix;
      if (valuesToWrite.length > 0) {
        await updateGoogleWorksheetValues({
          accessToken,
          spreadsheetId: existingSheet.google_spreadsheet_id,
          sheetTitle: input.sheetName,
          values: valuesToWrite,
          mode: input.writeMode,
        });
      }

      const updatedNames = Array.isArray(existingSheet.sheet_names)
        ? Array.from(
            new Set([...existingSheet.sheet_names, input.sheetName])
          )
        : [input.sheetName];

      const { data: savedSheet } = await ctx.supabase
        .from("spreadsheets")
        .update({
          sheet_names: updatedNames,
          selected_sheet: input.sheetName,
          last_synced_at: new Date().toISOString(),
        })
        .eq("id", existingSheet.id)
        .select("*")
        .single();
      sheetRecord = (savedSheet ?? existingSheet) as SpreadsheetRecord;
    }

    const { data: completedJob, error: updJobErr } = await ctx.supabase
      .from("export_jobs")
      .update({
        spreadsheet_id: sheetRecord.id,
        status: "completed",
        target_url: sheetRecord.spreadsheet_url,
        completed_at: new Date().toISOString(),
      })
      .eq("id", jobRow.id)
      .select("*")
      .single();

    if (updJobErr || !completedJob) {
      throw new Error(updJobErr?.message || "Failed to finalize export job.");
    }

    await recordActivityLog(ctx.supabase, {
      organisationId: ctx.organisation.id,
      projectId: input.projectId ?? null,
      actorUserId: ctx.user.id,
      entityType: "export_job",
      entityId: jobRow.id,
      action: "exported",
      summary: `Exported ${Math.max(0, matrix.length - 1)} ${input.exportType} row(s) to Google Sheet "${sheetRecord.title}"`,
    });

    return {
      exportJob: completedJob as ExportJobRecord,
      spreadsheet: sheetRecord,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Export failed";
    await ctx.supabase
      .from("export_jobs")
      .update({
        status: "failed",
        error_message: message,
      })
      .eq("id", jobRow.id);
    throw err;
  }
}

export async function generateAndLogCsvExport(
  ctx: WorkspaceContext,
  input: {
    exportType: "leads" | "campaigns" | "followups" | "reports";
    projectId?: string | null;
    campaignId?: string | null;
    dateFrom?: string | null;
    dateTo?: string | null;
  }
): Promise<{ filename: string; csv: string; rowCount: number }> {
  const matrix = await buildExportMatrix(ctx, input);
  const csv = serializeRowsToCsv(matrix);
  const rowCount = Math.max(0, matrix.length - 1);

  await ctx.supabase.from("export_jobs").insert({
    organisation_id: ctx.organisation.id,
    project_id: input.projectId ?? null,
    export_type: input.exportType,
    format: "csv",
    status: "completed",
    row_count: rowCount,
    created_by: ctx.user.id,
    completed_at: new Date().toISOString(),
  });

  const dateTag = new Date().toISOString().slice(0, 10);
  return {
    filename: `${ctx.organisation.slug}-${input.exportType}-${dateTag}.csv`,
    csv,
    rowCount,
  };
}
