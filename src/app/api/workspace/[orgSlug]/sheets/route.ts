import { NextResponse, type NextRequest } from "next/server";
import { requireWorkspaceContext } from "@/server/auth/context";
import { handleApiError } from "@/server/http/api-response";
import { sheetsActionSchema } from "@/lib/validation/phase6";
import { listEmailAccounts } from "@/server/campaigns/service";
import {
  getGoogleOAuthConfigSummary,
  GoogleOAuthConfigError,
  GoogleOAuthScopeError,
  GoogleProviderError,
  hasGoogleScopes,
  resolveRequestOrigin,
  SHEETS_REQUIRED_SCOPES,
} from "@/server/email/google-oauth";
import {
  connectGoogleSpreadsheet,
  discoverDriveSpreadsheets,
  executeApprovedSheetImport,
  exportToGoogleSheet,
  listOrganisationSpreadsheets,
  listSheetJobs,
  previewSheetLeadImport,
  readWorksheetPreview,
} from "@/server/sheets/service";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ orgSlug: string }> }
) {
  try {
    const { orgSlug } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug);
    const origin = resolveRequestOrigin(
      request.headers,
      request.nextUrl.origin
    );
    const discover = request.nextUrl.searchParams.get("discover");
    const emailAccountId =
      request.nextUrl.searchParams.get("emailAccountId");
    const query = request.nextUrl.searchParams.get("q") ?? undefined;

    if (discover === "1" && emailAccountId) {
      const files = await discoverDriveSpreadsheets(ctx, emailAccountId, query);
      return NextResponse.json({ files });
    }

    const [spreadsheets, jobs, accounts, oauthSummary] = await Promise.all([
      listOrganisationSpreadsheets(ctx),
      listSheetJobs(ctx),
      listEmailAccounts(ctx),
      getGoogleOAuthConfigSummary({
        supabase: ctx.supabase,
        organisationId: ctx.organisation.id,
        origin,
      }),
    ]);

    return NextResponse.json({
      spreadsheets,
      imports: jobs.imports,
      exports: jobs.exports,
      oauth: oauthSummary,
      accounts: accounts.map((a) => ({
        ...a,
        hasSheetsScope: hasGoogleScopes(a.scopes, SHEETS_REQUIRED_SCOPES),
      })),
    });
  } catch (err) {
    if (err instanceof GoogleOAuthConfigError) {
      return NextResponse.json(
        { error: err.message, missing: err.missing },
        { status: 422 }
      );
    }
    if (err instanceof GoogleOAuthScopeError) {
      return NextResponse.json(
        { error: err.message, missingScopes: err.missingScopes },
        { status: 403 }
      );
    }
    if (err instanceof GoogleProviderError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return handleApiError(err);
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ orgSlug: string }> }
) {
  try {
    const { orgSlug } = await context.params;
    const body = await request.json();
    const parsed = sheetsActionSchema.parse(body);

    if (parsed.action === "connect_spreadsheet") {
      const ctx = await requireWorkspaceContext(orgSlug, "leads.manage");
      const spreadsheet = await connectGoogleSpreadsheet(ctx, {
        emailAccountId: parsed.emailAccountId,
        spreadsheetIdOrUrl: parsed.spreadsheetIdOrUrl,
        projectId: parsed.projectId,
      });
      return NextResponse.json({ spreadsheet }, { status: 201 });
    }

    if (parsed.action === "read_worksheet") {
      const ctx = await requireWorkspaceContext(orgSlug, "leads.manage");
      const worksheet = await readWorksheetPreview(ctx, {
        emailAccountId: parsed.emailAccountId,
        spreadsheetRecordId: parsed.spreadsheetRecordId,
        sheetName: parsed.sheetName,
      });
      return NextResponse.json(worksheet);
    }

    if (parsed.action === "preview_import") {
      const ctx = await requireWorkspaceContext(orgSlug, "leads.manage");
      const importJob = await previewSheetLeadImport(ctx, {
        emailAccountId: parsed.emailAccountId,
        spreadsheetRecordId: parsed.spreadsheetRecordId,
        sheetName: parsed.sheetName,
        projectId: parsed.projectId,
        columnMapping: parsed.columnMapping,
      });
      return NextResponse.json({ importJob }, { status: 201 });
    }

    if (parsed.action === "execute_import") {
      const ctx = await requireWorkspaceContext(orgSlug, "leads.manage");
      const importJob = await executeApprovedSheetImport(ctx, {
        importJobId: parsed.importJobId,
        confirmImport: parsed.confirmImport,
        enrichExistingMissingFields: parsed.enrichExistingMissingFields,
      });
      return NextResponse.json({ importJob });
    }

    const ctx = await requireWorkspaceContext(orgSlug, "reports.view");
    const result = await exportToGoogleSheet(ctx, {
      emailAccountId: parsed.emailAccountId,
      exportType: parsed.exportType,
      projectId: parsed.projectId,
      campaignId: parsed.campaignId,
      targetMode: parsed.targetMode,
      newSpreadsheetTitle: parsed.newSpreadsheetTitle,
      spreadsheetRecordId: parsed.spreadsheetRecordId,
      sheetName: parsed.sheetName,
      writeMode: parsed.writeMode,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    if (err instanceof GoogleOAuthConfigError) {
      return NextResponse.json(
        { error: err.message, missing: err.missing },
        { status: 422 }
      );
    }
    if (err instanceof GoogleOAuthScopeError) {
      return NextResponse.json(
        { error: err.message, missingScopes: err.missingScopes },
        { status: 403 }
      );
    }
    if (err instanceof GoogleProviderError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return handleApiError(err);
  }
}
