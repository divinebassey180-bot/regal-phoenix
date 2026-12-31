import { requireWorkspacePage } from "@/server/auth/context";
import { hasPermission } from "@/server/security/rbac";
import { listOrganisationMembersAndRoles } from "@/server/tenancy/service";
import { TeamManagerClient } from "@/components/workspace/TeamManagerClient";

export const dynamic = "force-dynamic";

export default async function TeamSettingsPage({
  params,
}: {
  params: Promise<{ orgSlug: string }>;
}) {
  const { orgSlug } = await params;
  const ctx = await requireWorkspacePage(orgSlug);
  const { members, roles, invitations } =
    await listOrganisationMembersAndRoles(ctx);

  const canManageMembers = hasPermission(
    ctx.role.key,
    ctx.role.permissions,
    "members.manage"
  );
  const canManageRoles = hasPermission(
    ctx.role.key,
    ctx.role.permissions,
    "roles.manage"
  );

  return (
    <TeamManagerClient
      orgSlug={orgSlug}
      currentUserId={ctx.user.id}
      initialMembers={members}
      initialRoles={roles}
      initialInvitations={invitations}
      canManageMembers={canManageMembers}
      canManageRoles={canManageRoles}
    />
  );
}
