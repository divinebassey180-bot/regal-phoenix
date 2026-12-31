import { requireWorkspacePage } from "@/server/auth/context";
import { ModuleStageNotice } from "@/components/workspace/ModuleStageNotice";

export const dynamic = "force-dynamic";

export default async function GrantsModulePage({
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
      phase="Phase 7"
      title="Grants & Accelerator Application Intelligence"
      description="First-class screenshot ingestion, OCR question extraction, programme identification, evidence-grounded answers, and consistency auditing."
      plannedCapabilities={[
        "Multi-screenshot upload, duplicate detection & reordering",
        "Gemini Vision question & word/character limit extraction",
        "Evidence-grounded answers with citations & missing-fact workflow",
        "Cross-application consistency checks & structured answer export",
      ]}
    />
  );
}
