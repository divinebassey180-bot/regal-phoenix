import { requireWorkspacePage } from "@/server/auth/context";
import { hasPermission } from "@/server/security/rbac";
import { listOrganisationProjects } from "@/server/tenancy/service";
import { listPlaybooksWithStages } from "@/server/playbooks/service";
import { listLeads } from "@/server/leads/service";
import {
  listCampaigns,
  listEmailAccounts,
  listFollowUpTasks,
} from "@/server/campaigns/service";
import { getGoogleOAuthReadiness } from "@/server/email/gmail-adapter";
import { getLarkAdapter } from "@/server/integrations/lark";
import { CampaignsClient } from "@/components/workspace/CampaignsClient";

export const dynamic = "force-dynamic";

export default async function CampaignsModulePage({
  params,
}: {
  params: Promise<{ orgSlug: string }>;
}) {
  const { orgSlug } = await params;
  const ctx = await requireWorkspacePage(orgSlug);

  const [
    campaigns,
    emailAccounts,
    followUps,
    projects,
    playbooks,
    leads,
    larkStatus,
  ] = await Promise.all([
    listCampaigns(ctx),
    listEmailAccounts(ctx),
    listFollowUpTasks(ctx),
    listOrganisationProjects(ctx),
    listPlaybooksWithStages(ctx),
    listLeads(ctx),
    getLarkAdapter().getStatus(ctx.organisation.id),
  ]);

  const canManage = hasPermission(
    ctx.role.key,
    ctx.role.permissions,
    "campaigns.manage"
  );
  const canSend = hasPermission(
    ctx.role.key,
    ctx.role.permissions,
    "campaigns.send"
  );

  return (
    <CampaignsClient
      orgSlug={orgSlug}
      organisationName={ctx.organisation.name}
      initialCampaigns={campaigns}
      initialEmailAccounts={emailAccounts}
      initialFollowUps={followUps}
      projects={projects}
      playbooks={playbooks.map((p) => p.playbook)}
      leads={leads}
      googleOAuth={getGoogleOAuthReadiness()}
      larkStatus={larkStatus}
      canManage={canManage}
      canSend={canSend}
    />
  );
}
