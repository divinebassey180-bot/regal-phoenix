import {
  requireProjectAccess,
  type WorkspaceContext,
} from "@/server/auth/context";
import type { OperationalReportData } from "@/types/platform";

export interface ReportFilterInput {
  dateFrom?: string | null;
  dateTo?: string | null;
  projectId?: string | null;
  campaignId?: string | null;
}

function normalizeDateStart(value: string | null | undefined): string | null {
  if (!value) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return `${value}T00:00:00.000Z`;
  }
  return value;
}

function normalizeDateEnd(value: string | null | undefined): string | null {
  if (!value) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return `${value}T23:59:59.999Z`;
  }
  return value;
}

export async function buildOperationalReport(
  ctx: WorkspaceContext,
  filters: ReportFilterInput = {}
): Promise<OperationalReportData> {
  if (filters.projectId) {
    await requireProjectAccess(ctx, filters.projectId);
  }

  const fromIso = normalizeDateStart(filters.dateFrom);
  const toIso = normalizeDateEnd(filters.dateTo);
  const projectId = filters.projectId || null;
  const campaignId = filters.campaignId || null;

  // 1. Leads
  let leadsQ = ctx.supabase
    .from("leads")
    .select("id, verification_status, created_at, project_id")
    .eq("organisation_id", ctx.organisation.id);
  if (projectId) leadsQ = leadsQ.eq("project_id", projectId);
  if (fromIso) leadsQ = leadsQ.gte("created_at", fromIso);
  if (toIso) leadsQ = leadsQ.lte("created_at", toIso);

  // 2. Campaigns & Campaign Leads
  let campaignsQ = ctx.supabase
    .from("campaigns")
    .select("id, name, status, project_id, created_at")
    .eq("organisation_id", ctx.organisation.id);
  if (projectId) campaignsQ = campaignsQ.eq("project_id", projectId);
  if (campaignId) campaignsQ = campaignsQ.eq("id", campaignId);

  let campaignLeadsQ = ctx.supabase
    .from("campaign_leads")
    .select("campaign_id, status, updated_at")
    .eq("organisation_id", ctx.organisation.id);
  if (campaignId) campaignLeadsQ = campaignLeadsQ.eq("campaign_id", campaignId);

  // 3. Outreach Messages
  let messagesQ = ctx.supabase
    .from("outreach_messages")
    .select("id, campaign_id, direction, status, created_at, project_id")
    .eq("organisation_id", ctx.organisation.id);
  if (projectId) messagesQ = messagesQ.eq("project_id", projectId);
  if (campaignId) messagesQ = messagesQ.eq("campaign_id", campaignId);
  if (fromIso) messagesQ = messagesQ.gte("created_at", fromIso);
  if (toIso) messagesQ = messagesQ.lte("created_at", toIso);

  // 4. Email Events
  let eventsQ = ctx.supabase
    .from("email_events")
    .select("id, campaign_id, event_type, sentiment, occurred_at")
    .eq("organisation_id", ctx.organisation.id);
  if (campaignId) eventsQ = eventsQ.eq("campaign_id", campaignId);
  if (fromIso) eventsQ = eventsQ.gte("occurred_at", fromIso);
  if (toIso) eventsQ = eventsQ.lte("occurred_at", toIso);

  // 5. Follow-Up Tasks
  let followUpsQ = ctx.supabase
    .from("follow_up_tasks")
    .select("id, status, due_at, project_id, campaign_id")
    .eq("organisation_id", ctx.organisation.id);
  if (projectId) followUpsQ = followUpsQ.eq("project_id", projectId);
  if (campaignId) followUpsQ = followUpsQ.eq("campaign_id", campaignId);

  // 6. AI Usage
  let aiQ = ctx.supabase
    .from("ai_usage_records")
    .select("task_type, total_tokens, estimated_cost_usd, created_at, project_id")
    .eq("organisation_id", ctx.organisation.id);
  if (projectId) aiQ = aiQ.eq("project_id", projectId);
  if (fromIso) aiQ = aiQ.gte("created_at", fromIso);
  if (toIso) aiQ = aiQ.lte("created_at", toIso);

  const [
    leadsRes,
    campaignsRes,
    campaignLeadsRes,
    messagesRes,
    eventsRes,
    followUpsRes,
    aiRes,
  ] = await Promise.all([
    leadsQ,
    campaignsQ,
    campaignLeadsQ,
    messagesQ,
    eventsQ,
    followUpsQ,
    aiQ,
  ]);

  if (leadsRes.error) throw new Error(leadsRes.error.message);
  if (campaignsRes.error) throw new Error(campaignsRes.error.message);
  if (campaignLeadsRes.error) throw new Error(campaignLeadsRes.error.message);
  if (messagesRes.error) throw new Error(messagesRes.error.message);
  if (eventsRes.error) throw new Error(eventsRes.error.message);
  if (followUpsRes.error) throw new Error(followUpsRes.error.message);
  if (aiRes.error) throw new Error(aiRes.error.message);

  // Applications (Phase 7 tables may not exist until Phase 7 migration runs; query safely)
  let appsInProgress = 0;
  let appsSubmitted = 0;
  let appsSuccessful = 0;
  let appsUnsuccessful = 0;
  let missingInfoOpen = 0;

  try {
    let appQ = ctx.supabase
      .from("applications")
      .select("status")
      .eq("organisation_id", ctx.organisation.id);
    if (projectId) appQ = appQ.eq("project_id", projectId);
    const appRes = await appQ;
    if (!appRes.error && appRes.data) {
      for (const row of appRes.data as Array<{ status: string }>) {
        if (row.status === "submitted") appsSubmitted += 1;
        else if (row.status === "successful") appsSuccessful += 1;
        else if (row.status === "unsuccessful") appsUnsuccessful += 1;
        else if (row.status !== "withdrawn") appsInProgress += 1;
      }
    }

    const missingRes = await ctx.supabase
      .from("application_missing_information")
      .select("id", { count: "exact", head: true })
      .eq("organisation_id", ctx.organisation.id)
      .eq("status", "open");
    if (!missingRes.error && typeof missingRes.count === "number") {
      missingInfoOpen = missingRes.count;
    }
  } catch {
    // Phase 7 tables not yet migrated — leave application metrics at zero
  }

  const leadsRows = (leadsRes.data ?? []) as Array<{
    verification_status: string;
  }>;
  const qualified = leadsRows.filter(
    (l) => l.verification_status === "verified"
  ).length;
  const rejected = leadsRows.filter(
    (l) => l.verification_status === "rejected"
  ).length;

  const messageRows = (messagesRes.data ?? []) as Array<{
    campaign_id: string | null;
    direction: string;
    status: string;
  }>;
  const allowedCampaignIds = new Set(
    ((campaignsRes.data ?? []) as Array<{ id: string }>).map((c) => c.id)
  );
  const scopedMessages = projectId
    ? messageRows
    : messageRows;

  const emailsDrafted = scopedMessages.filter(
    (m) =>
      m.direction === "outbound" &&
      ["draft", "gmail_draft_created", "approved"].includes(m.status)
  ).length;
  const emailsSent = scopedMessages.filter(
    (m) => m.direction === "outbound" && m.status === "sent"
  ).length;
  const inboundCount = scopedMessages.filter(
    (m) => m.direction === "inbound"
  ).length;

  const eventRows = (eventsRes.data ?? []) as Array<{
    campaign_id: string | null;
    event_type: string;
    sentiment: string | null;
  }>;
  const inboundEvents = eventRows.filter(
    (e) =>
      e.event_type === "inbound_reply" &&
      (!projectId || !e.campaign_id || allowedCampaignIds.has(e.campaign_id))
  );

  const positiveResponses = inboundEvents.filter(
    (e) => e.sentiment === "positive"
  ).length;
  const negativeResponses = inboundEvents.filter(
    (e) => e.sentiment === "negative"
  ).length;
  const objectionResponses = inboundEvents.filter(
    (e) => e.sentiment === "objection"
  ).length;
  const infoRequestResponses = inboundEvents.filter(
    (e) => e.sentiment === "info_request"
  ).length;
  const replies = Math.max(inboundCount, inboundEvents.length);

  const campaignLeadsRows = (campaignLeadsRes.data ?? []) as Array<{
    campaign_id: string;
    status: string;
  }>;
  const pendingResponses = campaignLeadsRows.filter(
    (cl) =>
      cl.status === "sent" &&
      (!projectId || allowedCampaignIds.has(cl.campaign_id))
  ).length;

  const nowMs = Date.now();
  const followUpRows = (followUpsRes.data ?? []) as Array<{
    status: string;
    due_at: string;
  }>;
  const followUpsPendingTotal = followUpRows.filter(
    (f) => f.status === "pending"
  ).length;
  const followUpsDue = followUpRows.filter(
    (f) => f.status === "pending" && Date.parse(f.due_at) <= nowMs
  ).length;
  const followUpsCompleted = followUpRows.filter(
    (f) => f.status === "completed"
  ).length;

  const campaignOutcomes = (
    (campaignsRes.data ?? []) as Array<{
      id: string;
      name: string;
      status: string;
    }>
  ).map((camp) => {
    const cls = campaignLeadsRows.filter((cl) => cl.campaign_id === camp.id);
    const msgs = scopedMessages.filter((m) => m.campaign_id === camp.id);
    return {
      campaignId: camp.id,
      campaignName: camp.name,
      status: camp.status,
      assignedLeads: cls.length,
      sentCount: msgs.filter(
        (m) => m.direction === "outbound" && m.status === "sent"
      ).length,
      repliedCount: cls.filter((cl) => cl.status === "replied").length,
      qualifiedCount: cls.filter((cl) => cl.status === "qualified").length,
      declinedCount: cls.filter((cl) => cl.status === "declined").length,
    };
  });

  const aiRows = (aiRes.data ?? []) as Array<{
    task_type: string;
    total_tokens: number;
    estimated_cost_usd: number | string;
  }>;
  const taskMap = new Map<
    string,
    { requests: number; tokens: number; costUsd: number }
  >();
  let totalTokens = 0;
  let totalCostUsd = 0;
  for (const r of aiRows) {
    const tokens = Number(r.total_tokens || 0);
    const cost = Number(r.estimated_cost_usd || 0);
    totalTokens += tokens;
    totalCostUsd += cost;
    const prev = taskMap.get(r.task_type) ?? {
      requests: 0,
      tokens: 0,
      costUsd: 0,
    };
    taskMap.set(r.task_type, {
      requests: prev.requests + 1,
      tokens: prev.tokens + tokens,
      costUsd: prev.costUsd + cost,
    });
  }

  return {
    filters: {
      dateFrom: filters.dateFrom ?? null,
      dateTo: filters.dateTo ?? null,
      projectId,
      campaignId,
    },
    leads: {
      total: leadsRows.length,
      qualified,
      rejected,
      unverified: leadsRows.length - qualified - rejected,
    },
    outreach: {
      emailsDrafted,
      emailsSent,
      replies,
      positiveResponses,
      negativeResponses,
      objectionResponses,
      infoRequestResponses,
      pendingResponses,
    },
    followUps: {
      due: followUpsDue,
      pendingTotal: followUpsPendingTotal,
      completed: followUpsCompleted,
    },
    campaignOutcomes,
    applications: {
      inProgress: appsInProgress,
      submitted: appsSubmitted,
      successful: appsSuccessful,
      unsuccessful: appsUnsuccessful,
      missingInfoOpen,
    },
    aiUsage: {
      totalRequests: aiRows.length,
      totalTokens,
      totalCostUsd: Number(totalCostUsd.toFixed(6)),
      monthlyTokenLimit: ctx.organisation.monthly_ai_token_limit,
      monthlyBudgetUsd: Number(ctx.organisation.monthly_ai_budget_usd),
      byTaskType: Array.from(taskMap.entries()).map(([taskType, val]) => ({
        taskType,
        requests: val.requests,
        tokens: val.tokens,
        costUsd: Number(val.costUsd.toFixed(6)),
      })),
    },
  };
}
