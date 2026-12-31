import { requireWorkspacePage } from "@/server/auth/context";
import { ModuleStageNotice } from "@/components/workspace/ModuleStageNotice";

export const dynamic = "force-dynamic";

export default async function LeadsModulePage({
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
      phase="Phase 4"
      title="Lead Discovery & Compatibility Scoring"
      description="External web research adapter, domain deduplication, source tracking, and configurable weighted compatibility scoring."
      plannedCapabilities={[
        "Configurable search provider adapter (no fabricated emails)",
        "Company, website, industry & public decision-maker capture",
        "Deduplication & provenance URL tracking",
        "Explainable weighted compatibility score & risk breakdown",
      ]}
    />
  );
}
