import { headers } from "next/headers";
import { requireWorkspacePage } from "@/server/auth/context";
import { hasPermission } from "@/server/security/rbac";
import { hasServiceRoleKeyConfigured } from "@/lib/supabase/admin";
import {
  getOrganisationOverviewData,
  listOrganisationAuditLogs,
} from "@/server/tenancy/service";
import {
  getGoogleOAuthConfigSummary,
  resolveRequestOrigin,
} from "@/server/email/google-oauth";
import { listEmailAccounts } from "@/server/campaigns/service";
import {
  GMAIL_REQUIRED_SCOPES,
  hasGoogleScopes,
  SHEETS_REQUIRED_SCOPES,
} from "@/server/email/google-oauth";
import { OrganisationSettingsClient } from "@/components/workspace/OrganisationSettingsClient";

export const dynamic = "force-dynamic";

export default async function OrganisationSettingsPage({
  params,
}: {
  params: Promise<{ orgSlug: string }>;
}) {
  const [{ orgSlug }, hdrs] = await Promise.all([params, headers()]);
  const ctx = await requireWorkspacePage(orgSlug);
  const origin = resolveRequestOrigin(hdrs);

  const canManageOrg = hasPermission(
    ctx.role.key,
    ctx.role.permissions,
    "org.manage"
  );
  const canViewAudit = hasPermission(
    ctx.role.key,
    ctx.role.permissions,
    "audit.view"
  );
  const canManageOutreach = hasPermission(
    ctx.role.key,
    ctx.role.permissions,
    "campaigns.manage"
  );

  const [overview, auditLogs, googleOAuthSummary, accounts] = await Promise.all(
    [
      getOrganisationOverviewData(ctx),
      canViewAudit ? listOrganisationAuditLogs(ctx, 50) : Promise.resolve([]),
      getGoogleOAuthConfigSummary({
        supabase: ctx.supabase,
        organisationId: ctx.organisation.id,
        origin,
      }),
      listEmailAccounts(ctx),
    ]
  );

  const envReadiness = {
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    serviceRoleConfigured: hasServiceRoleKeyConfigured(),
    googleOAuthConfigured: googleOAuthSummary.configured,
    tavilyConfigured: Boolean(process.env.TAVILY_API_KEY),
  };

  return (
    <OrganisationSettingsClient
      orgSlug={orgSlug}
      initialOrg={ctx.organisation}
      integrations={overview.integrations}
      auditLogs={auditLogs}
      envReadiness={envReadiness}
      googleOAuthSummary={googleOAuthSummary}
      googleAccounts={accounts.map((a) => ({
        ...a,
        hasGmailScope: hasGoogleScopes(a.scopes, GMAIL_REQUIRED_SCOPES),
        hasSheetsScope: hasGoogleScopes(a.scopes, SHEETS_REQUIRED_SCOPES),
      }))}
      canManageOrg={canManageOrg}
      canManageOutreach={canManageOutreach}
      canViewAudit={canViewAudit}
    />
  );
}
