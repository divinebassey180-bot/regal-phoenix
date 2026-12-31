import { requireWorkspacePage } from "@/server/auth/context";
import { ModuleStageNotice } from "@/components/workspace/ModuleStageNotice";

export const dynamic = "force-dynamic";

export default async function WritingSettingsPage({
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
      phase="Phase 8"
      title="Writing Style & Communication Intelligence"
      description="Sample-driven linguistic analysis, editable writing profiles across personal/org/project/campaign scopes, and manual override resolution."
      plannedCapabilities={[
        "PDF, DOCX & text writing sample analysis pipeline",
        "Editable tone, vocabulary, greeting & formatting rules",
        "6-tier priority resolution (Task → Campaign → Project → Org → Personal)",
        "Profile versioning, comparison & factual-integrity guardrails",
      ]}
    />
  );
}
