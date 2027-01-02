import { headers } from "next/headers";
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
import {
  getGoogleOAuthConfigSummary,
  resolveRequestOrigin,
} from "@/server/email/google-oauth";
import { getLarkAdapter } from "@/server/integrations/lark";
import { listWatchSubscriptions } from "@/server/email/inbox-monitor";
import { listWritingProfiles } from "@/server/writing/service";
import { CampaignsClient } from "@/components/workspace/CampaignsClient";

export const dynamic = "force-dynamic";

export default async function CampaignsModulePage({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<{ oauth?: string; oauth_error?: string }>;
}) {
  const [{ orgSlug }, sp, hdrs] = await Promise.all([
    params,
    searchParams,
    headers(),
  ]);
  const ctx = await requireWorkspacePage(orgSlug);
  const origin = resolveRequestOrigin(hdrs);

  const [
    campaigns,
    emailAccounts,
    followUps,
    projects,
    playbooks,
    leads,
    writingProfiles,
    googleOAuth,
    larkStatus,
    watchSubscriptions,
  ] = await Promise.all([
    listCampaigns(ctx),
    listEmailAccounts(ctx),
    listFollowUpTasks(ctx),
    listOrganisationProjects(ctx),
    listPlaybooksWithStages(ctx),
    listLeads(ctx),
    listWritingProfiles(ctx),
    getGoogleOAuthConfigSummary({
      supabase: ctx.supabase,
      organisationId: ctx.organisation.id,
      origin,
    }),
    getLarkAdapter().getStatus(ctx.organisation.id),
    listWatchSubscriptions(ctx),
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
  const canManageOrg = hasPermission(
    ctx.role.key,
    ctx.role.permissions,
    "org.manage"
  );

  return (
    <CampaignsClient
      orgSlug={orgSlug}
      organisationName={ctx.organisation.name}
      initialCampaigns={campaigns}
      initialEmailAccounts={emailAccounts}
      initialFollowUps={followUps}
      initialWatchSubscriptions={watchSubscriptions}
      pubsubConfigured={Boolean(process.env.GMAIL_PUBSUB_TOPIC)}
      projects={projects}
      playbooks={playbooks.map((p) => p.playbook)}
      leads={leads}
      writingProfiles={writingProfiles.filter((p) => p.is_active)}
      googleOAuth={googleOAuth}
      larkStatus={larkStatus}
      canManage={canManage}
      canSend={canSend}
      canManageOrg={canManageOrg}
      oauthCallbackStatus={sp.oauth ?? null}
      oauthCallbackError={sp.oauth_error ?? null}
    />
  );
}
