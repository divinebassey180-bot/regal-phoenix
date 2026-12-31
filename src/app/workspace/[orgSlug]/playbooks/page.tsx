import { requireWorkspacePage } from "@/server/auth/context";
import { hasPermission } from "@/server/security/rbac";
import { listOrganisationProjects } from "@/server/tenancy/service";
import {
  listPlaybookRuns,
  listPlaybooksWithStages,
} from "@/server/playbooks/service";
import { PlaybooksClient } from "@/components/workspace/PlaybooksClient";

export const dynamic = "force-dynamic";

export default async function PlaybooksModulePage({
  params,
}: {
  params: Promise<{ orgSlug: string }>;
}) {
  const { orgSlug } = await params;
  const ctx = await requireWorkspacePage(orgSlug);

  const [playbooks, runs, projects] = await Promise.all([
    listPlaybooksWithStages(ctx),
    listPlaybookRuns(ctx),
    listOrganisationProjects(ctx),
  ]);

  const canManage =
    hasPermission(ctx.role.key, ctx.role.permissions, "campaigns.manage") ||
    hasPermission(ctx.role.key, ctx.role.permissions, "org.manage");
  const canApprove =
    hasPermission(ctx.role.key, ctx.role.permissions, "campaigns.send") ||
    hasPermission(ctx.role.key, ctx.role.permissions, "grants.approve") ||
    hasPermission(ctx.role.key, ctx.role.permissions, "org.manage");

  return (
    <PlaybooksClient
      orgSlug={orgSlug}
      organisationName={ctx.organisation.name}
      initialPlaybooks={playbooks}
      initialRuns={runs}
      projects={projects}
      canManage={canManage}
      canApprove={canApprove}
    />
  );
}
