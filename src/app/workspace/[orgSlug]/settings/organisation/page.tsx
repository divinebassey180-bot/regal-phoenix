import { requireWorkspacePage } from "@/server/auth/context";
import { hasPermission } from "@/server/security/rbac";
import { hasServiceRoleKeyConfigured } from "@/lib/supabase/admin";
import {
  getOrganisationOverviewData,
  listOrganisationAuditLogs,
} from "@/server/tenancy/service";
import { OrganisationSettingsClient } from "@/components/workspace/OrganisationSettingsClient";

export const dynamic = "force-dynamic";

export default async function OrganisationSettingsPage({
  params,
}: {
  params: Promise<{ orgSlug: string }>;
}) {
  const { orgSlug } = await params;
  const ctx = await requireWorkspacePage(orgSlug);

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

  const [overview, auditLogs] = await Promise.all([
    getOrganisationOverviewData(ctx),
    canViewAudit ? listOrganisationAuditLogs(ctx, 50) : Promise.resolve([]),
  ]);

  const envReadiness = {
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    serviceRoleConfigured: hasServiceRoleKeyConfigured(),
    googleOAuthConfigured: Boolean(
      process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
    ),
    tavilyConfigured: Boolean(process.env.TAVILY_API_KEY),
  };

  return (
    <OrganisationSettingsClient
      orgSlug={orgSlug}
      initialOrg={ctx.organisation}
      integrations={overview.integrations}
      auditLogs={auditLogs}
      envReadiness={envReadiness}
      canManageOrg={canManageOrg}
      canViewAudit={canViewAudit}
    />
  );
}
