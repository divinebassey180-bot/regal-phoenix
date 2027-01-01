import { requireWorkspacePage } from "@/server/auth/context";
import { hasPermission } from "@/server/security/rbac";
import { listOrganisationProjects } from "@/server/tenancy/service";
import { listCampaigns } from "@/server/campaigns/service";
import { listWritingProfiles } from "@/server/writing/service";
import { WritingPreferencesClient } from "@/components/workspace/WritingPreferencesClient";

export const dynamic = "force-dynamic";

export default async function WritingSettingsPage({
  params,
}: {
  params: Promise<{ orgSlug: string }>;
}) {
  const { orgSlug } = await params;
  const ctx = await requireWorkspacePage(orgSlug);

  const [profiles, projects, campaigns] = await Promise.all([
    listWritingProfiles(ctx),
    listOrganisationProjects(ctx),
    listCampaigns(ctx),
  ]);

  const canManageOrgWriting = hasPermission(
    ctx.role.key,
    ctx.role.permissions,
    "writing.manage"
  );

  return (
    <WritingPreferencesClient
      orgSlug={orgSlug}
      organisationName={ctx.organisation.name}
      initialProfiles={profiles}
      projects={projects}
      campaigns={campaigns}
      canManageOrgWriting={canManageOrgWriting}
      currentUserId={ctx.user.id}
    />
  );
}
