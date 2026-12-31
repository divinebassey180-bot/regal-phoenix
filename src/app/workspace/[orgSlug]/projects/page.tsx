import { requireWorkspacePage } from "@/server/auth/context";
import { hasPermission } from "@/server/security/rbac";
import {
  listOrganisationMembersAndRoles,
  listOrganisationProjects,
} from "@/server/tenancy/service";
import { ProjectsClient } from "@/components/workspace/ProjectsClient";

export const dynamic = "force-dynamic";

export default async function ProjectsPage({
  params,
}: {
  params: Promise<{ orgSlug: string }>;
}) {
  const { orgSlug } = await params;
  const ctx = await requireWorkspacePage(orgSlug);

  const [projects, { members }] = await Promise.all([
    listOrganisationProjects(ctx),
    listOrganisationMembersAndRoles(ctx),
  ]);

  const canCreate = hasPermission(
    ctx.role.key,
    ctx.role.permissions,
    "projects.create"
  );
  const canManage = hasPermission(
    ctx.role.key,
    ctx.role.permissions,
    "projects.manage"
  );

  return (
    <ProjectsClient
      orgSlug={orgSlug}
      initialProjects={projects}
      members={members}
      canCreate={canCreate}
      canManage={canManage}
    />
  );
}
