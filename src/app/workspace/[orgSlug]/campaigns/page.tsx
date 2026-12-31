import { requireWorkspacePage } from "@/server/auth/context";
import { ModuleStageNotice } from "@/components/workspace/ModuleStageNotice";

export const dynamic = "force-dynamic";

export default async function CampaignsModulePage({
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
      phase="Phase 5"
      title="Campaigns, Gmail Drafts & Inbound Intelligence"
      description="Human-reviewed email outreach, Gmail OAuth draft/send with idempotency keys, inbound reply classification, and Lark adapter interface."
      plannedCapabilities={[
        "Campaign lead assignment & stage tracking",
        "Gmail OAuth draft creation & confirmed sending with idempotency",
        "Inbound reply sentiment/intent classification & draft recommendations",
        "Extensible Lark adapter interface",
      ]}
    />
  );
}
