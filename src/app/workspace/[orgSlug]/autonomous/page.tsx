import { requireWorkspacePage } from "@/server/auth/context";
import { hasServiceRoleKeyConfigured } from "@/lib/supabase/admin";
import {
  getGovernanceSummary,
  listAutonomousOverview,
} from "@/server/autonomous/orchestrator";
import { listEmailAccounts } from "@/server/campaigns/service";
import { listPlaybooksWithStages } from "@/server/playbooks/service";
import { listOrganisationProjects } from "@/server/tenancy/service";
import { AutonomousConsoleClient } from "@/components/workspace/AutonomousConsoleClient";

export const dynamic = "force-dynamic";

export default async function WorkspaceAutonomousPage({
  params,
}: {
  params: Promise<{ orgSlug: string }>;
}) {
  const { orgSlug } = await params;
  const ctx = await requireWorkspacePage(orgSlug);

  const [overview, governance, projects, playbooksWithStages, emailAccounts] =
    await Promise.all([
      listAutonomousOverview(ctx),
      getGovernanceSummary(ctx),
      listOrganisationProjects(ctx),
      listPlaybooksWithStages(ctx),
      listEmailAccounts(ctx),
    ]);

  const searchProvider = process.env.TAVILY_API_KEY
    ? "tavily"
    : process.env.SERPER_API_KEY
      ? "serper"
      : process.env.GEMINI_API_KEY
        ? "gemini_google_search"
        : "none";

  return (
    <AutonomousConsoleClient
      orgSlug={orgSlug}
      orgName={ctx.organisation.name}
      initialAssignments={overview.assignments}
      initialApprovals={overview.approvals}
      initialPolicy={overview.policy}
      initialGovernance={governance}
      projects={projects}
      playbooks={playbooksWithStages.map((p) => p.playbook)}
      emailAccounts={emailAccounts}
      readiness={{
        searchProvider,
        serviceRoleConfigured: hasServiceRoleKeyConfigured(),
        cronSecretConfigured: Boolean(
          process.env.CRON_SECRET && process.env.CRON_SECRET.length >= 16
        ),
      }}
    />
  );
}
