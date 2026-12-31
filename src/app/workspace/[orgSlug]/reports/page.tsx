import { requireWorkspacePage } from "@/server/auth/context";
import { ModuleStageNotice } from "@/components/workspace/ModuleStageNotice";

export const dynamic = "force-dynamic";

export default async function ReportsModulePage({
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
      phase="Phase 6"
      title="Operational Reporting & Google Sheets Sync"
      description="Lead, outreach, response, grant application, and AI usage analytics plus two-way validated Google Sheets import/export."
      plannedCapabilities={[
        "Google Sheets OAuth, worksheet mapping & safe diff preview",
        "Lead, campaign, reply & follow-up analytics",
        "Grant pipeline & missing-information reporting",
        "Date, project & campaign filters + CSV exports",
      ]}
    />
  );
}
