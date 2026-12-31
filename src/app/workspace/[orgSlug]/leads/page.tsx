import { requireWorkspacePage } from "@/server/auth/context";
import { hasPermission } from "@/server/security/rbac";
import { listOrganisationProjects } from "@/server/tenancy/service";
import { listLeads } from "@/server/leads/service";
import { resolveConfiguredSearchAdapter } from "@/server/leads/search-adapter";
import { LeadsClient } from "@/components/workspace/LeadsClient";

export const dynamic = "force-dynamic";

export default async function LeadsModulePage({
  params,
}: {
  params: Promise<{ orgSlug: string }>;
}) {
  const { orgSlug } = await params;
  const ctx = await requireWorkspacePage(orgSlug);

  const [leads, projects] = await Promise.all([
    listLeads(ctx),
    listOrganisationProjects(ctx),
  ]);

  const canManage = hasPermission(
    ctx.role.key,
    ctx.role.permissions,
    "leads.manage"
  );

  return (
    <LeadsClient
      orgSlug={orgSlug}
      organisationName={ctx.organisation.name}
      initialLeads={leads}
      projects={projects}
      searchProviderConfigured={Boolean(resolveConfiguredSearchAdapter())}
      canManage={canManage}
    />
  );
}
