import { requireWorkspacePage } from "@/server/auth/context";
import { hasPermission } from "@/server/security/rbac";
import { AppearanceEditorClient } from "@/components/workspace/AppearanceEditorClient";

export const dynamic = "force-dynamic";

export default async function AppearanceSettingsPage({
  params,
}: {
  params: Promise<{ orgSlug: string }>;
}) {
  const { orgSlug } = await params;
  const ctx = await requireWorkspacePage(orgSlug);
  const canEdit = hasPermission(
    ctx.role.key,
    ctx.role.permissions,
    "theme.manage"
  );

  return (
    <AppearanceEditorClient
      orgSlug={orgSlug}
      organisationName={ctx.organisation.name}
      initialTheme={ctx.theme}
      canEdit={canEdit}
    />
  );
}
