import { requireWorkspacePage } from "@/server/auth/context";
import { ModuleStageNotice } from "@/components/workspace/ModuleStageNotice";

export const dynamic = "force-dynamic";

export default async function PlaybooksModulePage({
  params,
}: {
  params: Promise<{ orgSlug: string }>;
}) {
  const { orgSlug } = await params;
  const ctx = await requireWorkspacePage(orgSlug);

  return (
    <ModuleStageNotice
      orgSlug={orgSlug}
      organisationName={ctx.organisation.name}
      phase="Phase 3"
      title="Playbooks & Operational Stage Gates"
      description="Versioned playbooks with explicit stage instructions, approval gates, conditional branches, and server-side transition enforcement."
      plannedCapabilities={[
        "Versioned stages, allowed/prohibited actions & approval gates",
        "Response branches (positive, objection, info request, no-response)",
        "MedixDeck partnership-stage gates enforced server-side",
        "Persistent Gemini project conversations with citations",
      ]}
    />
  );
}
