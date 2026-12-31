import { headers } from "next/headers";
import { requireWorkspacePage } from "@/server/auth/context";
import { hasPermission } from "@/server/security/rbac";
import { listOrganisationProjects } from "@/server/tenancy/service";
import { listCampaigns, listEmailAccounts } from "@/server/campaigns/service";
import {
  getGoogleOAuthConfigSummary,
  GMAIL_REQUIRED_SCOPES,
  hasGoogleScopes,
  resolveRequestOrigin,
  SHEETS_REQUIRED_SCOPES,
} from "@/server/email/google-oauth";
import { buildOperationalReport } from "@/server/reports/service";
import {
  listOrganisationSpreadsheets,
  listSheetJobs,
} from "@/server/sheets/service";
import { ReportsAndSheetsClient } from "@/components/workspace/ReportsAndSheetsClient";

export const dynamic = "force-dynamic";

export default async function ReportsModulePage({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<{ oauth?: string; oauth_error?: string }>;
}) {
  const [{ orgSlug }, sp, hdrs] = await Promise.all([
    params,
    searchParams,
    headers(),
  ]);
  const ctx = await requireWorkspacePage(orgSlug);
  const origin = resolveRequestOrigin(hdrs);

  const [
    report,
    spreadsheets,
    jobs,
    oauthSummary,
    accounts,
    projects,
    campaigns,
  ] = await Promise.all([
    buildOperationalReport(ctx),
    listOrganisationSpreadsheets(ctx),
    listSheetJobs(ctx),
    getGoogleOAuthConfigSummary({
      supabase: ctx.supabase,
      organisationId: ctx.organisation.id,
      origin,
    }),
    listEmailAccounts(ctx),
    listOrganisationProjects(ctx),
    listCampaigns(ctx),
  ]);

  return (
    <ReportsAndSheetsClient
      orgSlug={orgSlug}
      organisationName={ctx.organisation.name}
      initialReport={report}
      initialSpreadsheets={spreadsheets}
      initialImports={jobs.imports}
      initialExports={jobs.exports}
      initialOAuth={oauthSummary}
      initialAccounts={accounts.map((a) => ({
        ...a,
        hasGmailScope: hasGoogleScopes(a.scopes, GMAIL_REQUIRED_SCOPES),
        hasSheetsScope: hasGoogleScopes(a.scopes, SHEETS_REQUIRED_SCOPES),
      }))}
      projects={projects}
      campaigns={campaigns}
      canManageLeads={hasPermission(
        ctx.role.key,
        ctx.role.permissions,
        "leads.manage"
      )}
      canManageOrg={hasPermission(
        ctx.role.key,
        ctx.role.permissions,
        "org.manage"
      )}
      canManageOutreach={hasPermission(
        ctx.role.key,
        ctx.role.permissions,
        "campaigns.manage"
      )}
      canViewReports={hasPermission(
        ctx.role.key,
        ctx.role.permissions,
        "reports.view"
      )}
      oauthCallbackStatus={sp.oauth ?? null}
      oauthCallbackError={sp.oauth_error ?? null}
    />
  );
}
