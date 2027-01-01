import { requireWorkspacePage } from "@/server/auth/context";
import { hasPermission } from "@/server/security/rbac";
import { listOrganisationProjects } from "@/server/tenancy/service";
import { listApplications } from "@/server/grants/service";
import { GrantsClient } from "@/components/workspace/GrantsClient";

export const dynamic = "force-dynamic";

export default async function GrantsModulePage({
  params,
}: {
  params: Promise<{ orgSlug: string }>;
}) {
  const { orgSlug } = await params;
  const ctx = await requireWorkspacePage(orgSlug);

  const [applications, projects] = await Promise.all([
    listApplications(ctx),
    listOrganisationProjects(ctx),
  ]);

  const canManage = hasPermission(
    ctx.role.key,
    ctx.role.permissions,
    "grants.manage"
  );
  const canApprove = hasPermission(
    ctx.role.key,
    ctx.role.permissions,
    "grants.approve"
  );

  return (
    <GrantsClient
      orgSlug={orgSlug}
      organisationName={ctx.organisation.name}
      initialApplications={applications}
      projects={projects}
      canManage={canManage}
      canApprove={canApprove}
    />
  );
}
