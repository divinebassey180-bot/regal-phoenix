import { requireWorkspacePage } from "@/server/auth/context";
import { hasPermission } from "@/server/security/rbac";
import { listOrganisationProjects } from "@/server/tenancy/service";
import { listProjectDocuments } from "@/server/documents/service";
import { KnowledgeBaseClient } from "@/components/workspace/KnowledgeBaseClient";

export const dynamic = "force-dynamic";

export default async function KnowledgeModulePage({
  params,
}: {
  params: Promise<{ orgSlug: string }>;
}) {
  const { orgSlug } = await params;
  const ctx = await requireWorkspacePage(orgSlug);
  const projects = await listOrganisationProjects(ctx);
  const initialProjectId = projects[0]?.id ?? null;

  const initialDocuments = initialProjectId
    ? await listProjectDocuments(ctx, initialProjectId)
    : [];

  const canManage = hasPermission(
    ctx.role.key,
    ctx.role.permissions,
    "documents.manage"
  );

  return (
    <KnowledgeBaseClient
      orgSlug={orgSlug}
      organisationName={ctx.organisation.name}
      projects={projects}
      initialProjectId={initialProjectId}
      initialDocuments={initialDocuments}
      canManage={canManage}
    />
  );
}
