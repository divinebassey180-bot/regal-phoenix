import { requireWorkspacePage } from "@/server/auth/context";
import { hasPermission } from "@/server/security/rbac";
import { listOrganisationProjects } from "@/server/tenancy/service";
import { listApplications } from "@/server/grants/service";
import { listWritingProfiles } from "@/server/writing/service";
import { GrantsClient } from "@/components/workspace/GrantsClient";

export const dynamic = "force-dynamic";

export default async function GrantsModulePage({
  params,
}: {
  params: Promise<{ orgSlug: string }>;
}) {
  const { orgSlug } = await params;
  const ctx = await requireWorkspacePage(orgSlug);

  const [applications, projects, writingProfiles] = await Promise.all([
    listApplications(ctx),
    listOrganisationProjects(ctx),
    listWritingProfiles(ctx),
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
      writingProfiles={writingProfiles.filter((p) => p.is_active)}
      canManage={canManage}
      canApprove={canApprove}
    />
  );
}
