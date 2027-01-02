import type { SupabaseClient, User } from "@supabase/supabase-js";
import { mergeThemeWithDefaults } from "@/lib/theme/tokens";
import { DEFAULT_COMPATIBILITY_WEIGHTS } from "@/lib/validation/phase4";
import type { WorkspaceContext } from "@/server/auth/context";
import {
  approveOutreachMessage,
  assignLeadsToCampaign,
  createCampaign,
  generateOutreachDraft,
  getCampaignDetail,
  pushOutreachDraftToGmail,
  sendOutreachMessageConfirmed,
} from "@/server/campaigns/service";
import { syncAccountInboxPersistent } from "@/server/email/inbox-monitor";
import { generateGeminiText } from "@/server/gemini/service";
import {
  assessLeadCompatibility,
  researchAndIngestLeads,
} from "@/server/leads/service";
import { recordActivityLog, recordAuditLog } from "@/server/security/audit";
import {
  countOrgOutboundEmailsToday,
  evaluateOutboundActionDecision,
  getEffectiveAutonomyPolicy,
} from "@/server/autonomous/decision-engine";
import { extractExplicitUrls } from "@/server/autonomous/planner";
import type {
  AssignmentExecutionPlan,
  AutonomousAssignmentMemory,
  AutonomousAssignmentRecord,
  AutonomousMemoryDecision,
  AutonomousMemoryErrorEntry,
  AutonomousMemoryEvidenceSource,
  AutonomousMemoryRecoveryAttempt,
  AutonomousTaskRecord,
  EmailAccountRecord,
  LeadRecord,
  Organisation,
  Profile,
  Role,
} from "@/types/platform";

export function normalizeAssignmentMemory(
  raw: Record<string, unknown> | null | undefined
): AutonomousAssignmentMemory {
  const m = raw ?? {};
  return {
    instructions: typeof m.instructions === "string" ? m.instructions : null,
    discoveredLeadIds: Array.isArray(m.discoveredLeadIds)
      ? (m.discoveredLeadIds as string[])
      : [],
    qualifiedLeadIds: Array.isArray(m.qualifiedLeadIds)
      ? (m.qualifiedLeadIds as string[])
      : [],
    campaignId: typeof m.campaignId === "string" ? m.campaignId : null,
    draftedMessageIds: Array.isArray(m.draftedMessageIds)
      ? (m.draftedMessageIds as string[])
      : [],
    sentMessageIds: Array.isArray(m.sentMessageIds)
      ? (m.sentMessageIds as string[])
      : [],
    approvalIds: Array.isArray(m.approvalIds) ? (m.approvalIds as string[]) : [],
    lastSearchProvider:
      typeof m.lastSearchProvider === "string" ? m.lastSearchProvider : null,
    evidenceSources: Array.isArray(m.evidenceSources)
      ? (m.evidenceSources as AutonomousMemoryEvidenceSource[])
      : [],
    decisions: Array.isArray(m.decisions)
      ? (m.decisions as AutonomousMemoryDecision[])
      : [],
    completedActions: Array.isArray(m.completedActions)
      ? (m.completedActions as string[])
      : [],
    errors: Array.isArray(m.errors)
      ? (m.errors as AutonomousMemoryErrorEntry[])
      : [],
    recoveryAttempts: Array.isArray(m.recoveryAttempts)
      ? (m.recoveryAttempts as AutonomousMemoryRecoveryAttempt[])
      : [],
    notes: Array.isArray(m.notes) ? (m.notes as string[]) : [],
  };
}

export function mergeUniqueEvidenceSources(
  existing: AutonomousMemoryEvidenceSource[],
  incoming: AutonomousMemoryEvidenceSource[]
): AutonomousMemoryEvidenceSource[] {
  const byKey = new Map<string, AutonomousMemoryEvidenceSource>();
  for (const item of [...existing, ...incoming]) {
    if (!item.url) continue;
    const key = `${item.leadId ?? ""}:${item.url.trim().toLowerCase()}`;
    if (!byKey.has(key)) {
      byKey.set(key, item);
    }
  }
  return Array.from(byKey.values()).slice(-60);
}

export async function buildWorkerWorkspaceContext(
  supabase: SupabaseClient,
  assignment: AutonomousAssignmentRecord
): Promise<WorkspaceContext> {
  const [orgRes, memberRes, profileRes, themeRes] = await Promise.all([
    supabase
      .from("organisations")
      .select("*")
      .eq("id", assignment.organisation_id)
      .single(),
    supabase
      .from("organisation_members")
      .select("status, role:roles(*)")
      .eq("organisation_id", assignment.organisation_id)
      .eq("user_id", assignment.created_by)
      .eq("status", "active")
      .maybeSingle(),
    supabase
      .from("profiles")
      .select("*")
      .eq("id", assignment.created_by)
      .maybeSingle(),
    supabase
      .from("theme_settings")
      .select("*")
      .eq("organisation_id", assignment.organisation_id)
      .maybeSingle(),
  ]);

  if (orgRes.error || !orgRes.data) {
    throw new Error("Assignment organisation could not be loaded.");
  }
  const roleRaw = memberRes.data?.role;
  const roleObj = (Array.isArray(roleRaw) ? roleRaw[0] : roleRaw) as Role | null;
  if (!memberRes.data || !roleObj) {
    throw new Error(
      "Assignment creator is no longer an active member of the organisation."
    );
  }

  const org = orgRes.data as Organisation;
  const profile = (profileRes.data as Profile | null) ?? null;

  const syntheticUser = {
    id: assignment.created_by,
    email: profile?.email ?? "",
    app_metadata: {},
    user_metadata: {},
    aud: "authenticated",
    created_at: assignment.created_at,
  } as User;

  return {
    supabase,
    user: syntheticUser,
    profile,
    organisation: {
      ...org,
      monthly_ai_token_limit: Number(org.monthly_ai_token_limit),
      monthly_ai_budget_usd: Number(org.monthly_ai_budget_usd),
    },
    role: {
      ...roleObj,
      permissions: Array.isArray(roleObj.permissions) ? roleObj.permissions : [],
    },
    theme: mergeThemeWithDefaults(themeRes.data),
    organisations: [],
  };
}

export async function saveTaskCheckpoint(params: {
  supabase: SupabaseClient;
  organisationId: string;
  assignmentId: string;
  taskId: string | null;
  checkpointKey: string;
  phase: string;
  decisionType: string;
  stateSnapshot: Record<string, unknown>;
  evidenceRefs?: Array<Record<string, unknown>>;
}): Promise<void> {
  await params.supabase.from("autonomous_task_checkpoints").upsert(
    {
      organisation_id: params.organisationId,
      assignment_id: params.assignmentId,
      task_id: params.taskId,
      checkpoint_key: params.checkpointKey,
      phase: params.phase,
      decision_type: params.decisionType,
      state_snapshot: params.stateSnapshot,
      evidence_refs: params.evidenceRefs ?? [],
    },
    { onConflict: "assignment_id,checkpoint_key" }
  );
}

export async function updateAssignmentMemoryState(
  supabase: SupabaseClient,
  assignmentId: string,
  updater: (current: AutonomousAssignmentMemory) => AutonomousAssignmentMemory,
  extraFields?: Partial<{
    campaign_id: string | null;
    replan_count: number;
    recovery_attempts: number;
    last_recovery_at: string | null;
    final_report: string | null;
    execution_plan: AssignmentExecutionPlan | Record<string, unknown>;
  }>
): Promise<AutonomousAssignmentMemory> {
  const { data: fresh } = await supabase
    .from("autonomous_assignments")
    .select("memory")
    .eq("id", assignmentId)
    .single();

  const current = normalizeAssignmentMemory(
    (fresh?.memory as Record<string, unknown> | undefined) ?? {}
  );
  const next = updater(current);
  next.notes = next.notes.slice(-40);
  next.decisions = next.decisions.slice(-50);
  next.completedActions = Array.from(new Set(next.completedActions)).slice(-60);
  next.errors = next.errors.slice(-30);
  next.recoveryAttempts = next.recoveryAttempts.slice(-25);
  next.evidenceSources = next.evidenceSources.slice(-60);

  await supabase
    .from("autonomous_assignments")
    .update({
      memory: next,
      last_heartbeat_at: new Date().toISOString(),
      ...(extraFields ?? {}),
    })
    .eq("id", assignmentId);

  return next;
}

async function resolveDefaultConnectedEmailAccount(
  ctx: WorkspaceContext,
  preferredId: string | null
): Promise<EmailAccountRecord | null> {
  if (preferredId) {
    const { data } = await ctx.supabase
      .from("email_accounts")
      .select("*")
      .eq("id", preferredId)
      .eq("organisation_id", ctx.organisation.id)
      .eq("status", "connected")
      .maybeSingle();
    if (data) return data as EmailAccountRecord;
  }

  const { data } = await ctx.supabase
    .from("email_accounts")
    .select("*")
    .eq("organisation_id", ctx.organisation.id)
    .eq("user_id", ctx.user.id)
    .eq("status", "connected")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  return (data as EmailAccountRecord | null) ?? null;
}

export interface TaskStepExecutionResult {
  output: Record<string, unknown>;
  replanAddedTasks?: boolean;
  awaitingApproval?: boolean;
}

export async function executeAutonomousTaskStep(params: {
  ctx: WorkspaceContext;
  assignment: AutonomousAssignmentRecord;
  task: AutonomousTaskRecord;
}): Promise<TaskStepExecutionResult> {
  const { ctx, assignment, task } = params;
  const plan = assignment.execution_plan as AssignmentExecutionPlan;
  const memory = normalizeAssignmentMemory(assignment.memory);
  const policy = await getEffectiveAutonomyPolicy(
    ctx.supabase,
    ctx.organisation.id,
    assignment.project_id
  );

  switch (task.task_type) {
    case "discover_leads": {
      if (!policy.allow_autonomous_research || policy.mode === "manual_only") {
        throw new Error(
          "Autonomous research is disabled by the organisation's autonomy policy."
        );
      }

      const rawQueries = Array.isArray(task.input_payload?.search_queries)
        ? (task.input_payload.search_queries as string[])
        : Array.isArray(plan?.search_queries)
          ? plan.search_queries
          : [assignment.objective.slice(0, 140)];

      const targetCount = Number(
        task.input_payload?.target_count ?? plan?.target_lead_count ?? 10
      );
      const explicitUrls = Array.isArray(task.input_payload?.explicit_urls)
        ? (task.input_payload.explicit_urls as string[])
        : extractExplicitUrls(assignment.objective);

      const discoveredIds = new Set<string>(memory.discoveredLeadIds);
      const discoveredEvidence: AutonomousMemoryEvidenceSource[] = [];
      const providersUsed = new Set<string>();
      const queryErrors: string[] = [];

      for (const url of explicitUrls.slice(0, 5)) {
        try {
          const res = await researchAndIngestLeads(ctx, {
            project_id: assignment.project_id,
            query: assignment.objective.slice(0, 160),
            website_url: url,
            max_results: 5,
          });
          providersUsed.add(res.provider);
          for (const item of res.leads) {
            discoveredIds.add(item.lead.id);
            const srcUrl = item.lead.email_source || item.lead.website || url;
            if (srcUrl) {
              discoveredEvidence.push({
                leadId: item.lead.id,
                company: item.lead.company_name,
                url: srcUrl,
                capturedAt: new Date().toISOString(),
              });
            }
          }
        } catch (err) {
          queryErrors.push(
            `URL ${url}: ${err instanceof Error ? err.message : "Failed"}`
          );
        }
      }

      const perQueryLimit = Math.min(Math.max(Math.ceil(targetCount / Math.max(rawQueries.length, 1)) + 2, 5), 10);
      for (const query of rawQueries.slice(0, 4)) {
        if (discoveredIds.size >= targetCount) break;
        try {
          const res = await researchAndIngestLeads(ctx, {
            project_id: assignment.project_id,
            query,
            website_url: null,
            max_results: perQueryLimit,
          });
          providersUsed.add(res.provider);
          for (const item of res.leads) {
            discoveredIds.add(item.lead.id);
            const srcUrl = item.lead.email_source || item.lead.website;
            if (srcUrl) {
              discoveredEvidence.push({
                leadId: item.lead.id,
                company: item.lead.company_name,
                url: srcUrl,
                capturedAt: new Date().toISOString(),
              });
            }
          }
        } catch (err) {
          queryErrors.push(
            `Query "${query.slice(0, 50)}": ${err instanceof Error ? err.message : "Failed"}`
          );
        }
      }

      if (discoveredIds.size === 0 && queryErrors.length > 0) {
        throw new Error(queryErrors[0]);
      }

      const leadIdsArray = Array.from(discoveredIds);
      const providerSummary = Array.from(providersUsed).join(", ") || "search";

      await updateAssignmentMemoryState(ctx.supabase, assignment.id, (cur) => ({
        ...cur,
        discoveredLeadIds: Array.from(new Set([...cur.discoveredLeadIds, ...leadIdsArray])),
        lastSearchProvider: providerSummary,
        evidenceSources: mergeUniqueEvidenceSources(cur.evidenceSources, discoveredEvidence),
        decisions: [
          ...cur.decisions,
          {
            timestamp: new Date().toISOString(),
            taskKey: task.task_key,
            decision: "leads_discovered",
            detail: `Collected ${leadIdsArray.length} candidate(s) via ${providerSummary}`,
          },
        ],
        completedActions: [...cur.completedActions, `${task.task_key}:discovered_${leadIdsArray.length}`],
        notes: [
          ...cur.notes,
          `Research step (${task.task_key}): ${leadIdsArray.length} unique candidate(s) via ${providerSummary}.`,
        ],
      }));

      await saveTaskCheckpoint({
        supabase: ctx.supabase,
        organisationId: ctx.organisation.id,
        assignmentId: assignment.id,
        taskId: task.id,
        checkpointKey: `task:${task.task_key}:completed`,
        phase: "research",
        decisionType: "leads_discovered",
        stateSnapshot: {
          leadCount: leadIdsArray.length,
          providers: providerSummary,
          warnings: queryErrors,
        },
        evidenceRefs: leadIdsArray.slice(0, 20).map((id) => ({ lead_id: id })),
      });

      return {
        output: {
          discovered_count: leadIdsArray.length,
          lead_ids: leadIdsArray,
          providers: Array.from(providersUsed),
          warnings: queryErrors,
        },
      };
    }

    case "verify_and_score_leads": {
      const targetIds = memory.discoveredLeadIds;
      if (targetIds.length === 0) {
        return {
          output: { assessed_count: 0, qualified_count: 0, skipped: "no_leads" },
        };
      }

      const { data: leadRows } = await ctx.supabase
        .from("leads")
        .select("*")
        .eq("organisation_id", ctx.organisation.id)
        .in("id", targetIds);

      const leads = (leadRows ?? []) as LeadRecord[];
      const qualifiedIds = new Set<string>(memory.qualifiedLeadIds);
      let enrichedCount = 0;
      let assessedCount = 0;
      const errors: string[] = [];

      for (const lead of leads) {
        // Attempt contact page verification if website exists and email missing
        if (!lead.public_email && lead.website) {
          try {
            const enriched = await researchAndIngestLeads(ctx, {
              project_id: assignment.project_id,
              query: `${lead.company_name} official contact email`,
              website_url: lead.website,
              max_results: 3,
            });
            if (enriched.leads.some((l) => Boolean(l.lead.public_email))) {
              enrichedCount += 1;
            }
          } catch {
            // Keep base research data even if site blocks direct crawler
          }
        }

        // Assess compatibility if unscored
        let score = lead.compatibility_score;
        if (score === null || score === undefined) {
          try {
            const assessment = await assessLeadCompatibility(ctx, lead.id, {
              project_id: assignment.project_id,
              weights: DEFAULT_COMPATIBILITY_WEIGHTS,
            });
            score = assessment.overall_score;
            assessedCount += 1;
          } catch (err) {
            errors.push(
              `${lead.company_name}: ${err instanceof Error ? err.message : "Assessment failed"}`
            );
          }
        } else {
          assessedCount += 1;
        }

        if (
          typeof score === "number" &&
          score >= policy.min_compatibility_score &&
          lead.verification_status !== "rejected"
        ) {
          qualifiedIds.add(lead.id);
          if (lead.verification_status === "researched") {
            await ctx.supabase
              .from("leads")
              .update({ verification_status: "qualified" })
              .eq("id", lead.id)
              .eq("organisation_id", ctx.organisation.id);
          }
        }
      }

      if (assessedCount === 0 && errors.length > 0) {
        throw new Error(errors[0]);
      }

      const qualifiedArray = Array.from(qualifiedIds);
      await updateAssignmentMemoryState(ctx.supabase, assignment.id, (cur) => ({
        ...cur,
        qualifiedLeadIds: Array.from(
          new Set([...cur.qualifiedLeadIds, ...qualifiedArray])
        ),
        notes: [
          ...cur.notes,
          `Verification & scoring: enriched ${enrichedCount} contact(s), scored ${assessedCount}, qualified ${qualifiedArray.length}.`,
        ],
      }));

      await saveTaskCheckpoint({
        supabase: ctx.supabase,
        organisationId: ctx.organisation.id,
        assignmentId: assignment.id,
        taskId: task.id,
        checkpointKey: `task:${task.task_key}:completed`,
        phase: "scoring",
        decisionType: "leads_assessed",
        stateSnapshot: {
          enrichedCount,
          assessedCount,
          qualifiedCount: qualifiedArray.length,
          warnings: errors,
        },
      });

      return {
        output: {
          enriched_count: enrichedCount,
          assessed_count: assessedCount,
          qualified_count: qualifiedArray.length,
          warnings: errors,
        },
      };
    }

    case "reassess_plan": {
      const targetCount = Number(plan?.target_lead_count ?? 10);
      const currentCount = memory.discoveredLeadIds.length;
      const shouldExpand =
        currentCount < targetCount && assignment.replan_count < 1;

      if (shouldExpand) {
        const broadQuery = [
          plan?.target_industry || "",
          plan?.target_geography || "",
          assignment.objective.slice(0, 80),
          "directory official email contact",
        ]
          .filter(Boolean)
          .join(" ")
          .trim();

        const { data: existingTasks } = await ctx.supabase
          .from("autonomous_tasks")
          .select("id, task_key, sequence_order, depends_on_keys")
          .eq("assignment_id", assignment.id)
          .order("sequence_order", { ascending: true });

        const maxSeq = (existingTasks ?? []).reduce(
          (acc, t) => Math.max(acc, Number(t.sequence_order ?? 0)),
          task.sequence_order
        );

        const extraDiscoverKey = "discover_leads_replan_1";
        const extraVerifyKey = "verify_replan_1";

        const alreadyExists = (existingTasks ?? []).some(
          (t) => t.task_key === extraDiscoverKey
        );

        if (!alreadyExists) {
          await ctx.supabase.from("autonomous_tasks").insert([
            {
              organisation_id: ctx.organisation.id,
              assignment_id: assignment.id,
              task_key: extraDiscoverKey,
              sequence_order: maxSeq + 1,
              task_type: "discover_leads",
              title: "Expanded discovery pass to reach target partner count",
              instructions: `Broadened search because initial pass found ${currentCount}/${targetCount} leads.`,
              depends_on_keys: [task.task_key],
              required_tools: ["search_adapter"],
              input_payload: {
                search_queries: [broadQuery],
                target_count: targetCount,
              },
              status: "pending",
              idempotency_key: `task:${assignment.id}:${extraDiscoverKey}`,
            },
            {
              organisation_id: ctx.organisation.id,
              assignment_id: assignment.id,
              task_key: extraVerifyKey,
              sequence_order: maxSeq + 2,
              task_type: "verify_and_score_leads",
              title: "Verify & score newly discovered leads",
              instructions: "Enrich contacts and score newly discovered leads.",
              depends_on_keys: [extraDiscoverKey],
              required_tools: ["website_enrichment", "compatibility_scoring"],
              status: "pending",
              idempotency_key: `task:${assignment.id}:${extraVerifyKey}`,
            },
          ]);

          // Wire downstream prepare_campaign or compile_report to wait for expanded pass
          const downstream = (existingTasks ?? []).find(
            (t) =>
              t.task_key === "prepare_campaign" || t.task_key === "compile_report"
          );
          if (downstream) {
            const deps = Array.isArray(downstream.depends_on_keys)
              ? (downstream.depends_on_keys as string[])
              : [];
            if (!deps.includes(extraVerifyKey)) {
              await ctx.supabase
                .from("autonomous_tasks")
                .update({ depends_on_keys: [...deps, extraVerifyKey] })
                .eq("id", downstream.id);
            }
          }

          await updateAssignmentMemoryState(
            ctx.supabase,
            assignment.id,
            (cur) => ({
              ...cur,
              notes: [
                ...cur.notes,
                `Replanned: found ${currentCount}/${targetCount} leads; injected expanded search pass.`,
              ],
            }),
            { replan_count: assignment.replan_count + 1 }
          );

          await saveTaskCheckpoint({
            supabase: ctx.supabase,
            organisationId: ctx.organisation.id,
            assignmentId: assignment.id,
            taskId: task.id,
            checkpointKey: `task:${task.task_key}:replan`,
            phase: "planning",
            decisionType: "expanded_search_subtasks",
            stateSnapshot: {
              currentCount,
              targetCount,
              broadQuery,
            },
          });

          return {
            output: {
              decision: "expanded_search",
              currentCount,
              targetCount,
            },
            replanAddedTasks: true,
          };
        }
      }

      await saveTaskCheckpoint({
        supabase: ctx.supabase,
        organisationId: ctx.organisation.id,
        assignmentId: assignment.id,
        taskId: task.id,
        checkpointKey: `task:${task.task_key}:completed`,
        phase: "planning",
        decisionType: "coverage_evaluated",
        stateSnapshot: {
          currentCount,
          qualifiedCount: memory.qualifiedLeadIds.length,
          targetCount,
          decision: "proceed",
        },
      });

      return {
        output: {
          decision: "proceed",
          currentCount,
          targetCount,
        },
      };
    }

    case "prepare_campaign": {
      let campaignId = assignment.campaign_id || memory.campaignId;
      if (!campaignId) {
        const created = await createCampaign(ctx, {
          name: `Auto: ${assignment.title.slice(0, 90)}`,
          description: `Managed by LeadHuntr X Autonomous Operations Engine (${assignment.id})`,
          goal: assignment.objective.slice(0, 900),
          projectId: assignment.project_id,
          playbookId: assignment.playbook_id,
          status: "active",
        });
        campaignId = created.campaign.id;
      }

      const candidateIds =
        memory.qualifiedLeadIds.length > 0
          ? memory.qualifiedLeadIds
          : memory.discoveredLeadIds;

      const selectedLeadIds = candidateIds.slice(0, 25);
      let assignedCount = 0;
      if (selectedLeadIds.length > 0) {
        const assigned = await assignLeadsToCampaign(ctx, campaignId, {
          leadIds: selectedLeadIds,
        });
        assignedCount = assigned.length;
      }

      await updateAssignmentMemoryState(
        ctx.supabase,
        assignment.id,
        (cur) => ({
          ...cur,
          campaignId,
          notes: [
            ...cur.notes,
            `Campaign prepared (${campaignId}); ${selectedLeadIds.length} ranked lead(s) linked.`,
          ],
        }),
        { campaign_id: campaignId }
      );

      await saveTaskCheckpoint({
        supabase: ctx.supabase,
        organisationId: ctx.organisation.id,
        assignmentId: assignment.id,
        taskId: task.id,
        checkpointKey: `task:${task.task_key}:completed`,
        phase: "campaign",
        decisionType: "campaign_prepared",
        stateSnapshot: { campaignId, linkedLeads: selectedLeadIds.length, assignedCount },
      });

      return {
        output: {
          campaign_id: campaignId,
          linked_lead_count: selectedLeadIds.length,
        },
      };
    }

    case "draft_outreach": {
      if (!policy.allow_autonomous_drafting || policy.mode === "manual_only") {
        throw new Error(
          "Autonomous drafting is disabled by the organisation's autonomy policy."
        );
      }

      const campaignId = assignment.campaign_id || memory.campaignId;
      if (!campaignId) {
        return { output: { drafted_count: 0, skipped: "no_campaign" } };
      }

      const detail = await getCampaignDetail(ctx, campaignId);
      const existingLeadMsgSet = new Set(
        detail.messages
          .filter((m) => m.direction === "outbound" && m.lead_id)
          .map((m) => m.lead_id as string)
      );

      const draftedIds = new Set<string>(memory.draftedMessageIds);
      const skippedNoEmail: string[] = [];
      let createdNow = 0;

      for (const cl of detail.campaignLeads.slice(
        0,
        policy.max_emails_per_assignment
      )) {
        if (!cl.lead) continue;
        if (existingLeadMsgSet.has(cl.lead.id)) continue;
        if (!cl.lead.public_email) {
          skippedNoEmail.push(cl.lead.company_name);
          continue;
        }

        const draft = await generateOutreachDraft(ctx, campaignId, {
          campaignLeadId: cl.id,
          emailAccountId: assignment.email_account_id,
          instructions: `Assignment objective: ${assignment.objective}`,
        });
        draftedIds.add(draft.id);
        createdNow += 1;
      }

      await updateAssignmentMemoryState(ctx.supabase, assignment.id, (cur) => ({
        ...cur,
        draftedMessageIds: Array.from(draftedIds),
        notes: [
          ...cur.notes,
          `Drafted ${createdNow} personalised email(s); skipped ${skippedNoEmail.length} without verified email.`,
        ],
      }));

      await saveTaskCheckpoint({
        supabase: ctx.supabase,
        organisationId: ctx.organisation.id,
        assignmentId: assignment.id,
        taskId: task.id,
        checkpointKey: `task:${task.task_key}:completed`,
        phase: "communication",
        decisionType: "outreach_drafted",
        stateSnapshot: {
          createdNow,
          totalDrafted: draftedIds.size,
          skippedNoEmail,
        },
      });

      return {
        output: {
          drafted_now: createdNow,
          total_drafted: draftedIds.size,
          skipped_no_email: skippedNoEmail,
        },
      };
    }

    case "execute_outreach": {
      const campaignId = assignment.campaign_id || memory.campaignId;
      if (!campaignId) {
        return { output: { sent_count: 0, queued_approvals: 0 } };
      }

      const detail = await getCampaignDetail(ctx, campaignId);
      const emailAccount = await resolveDefaultConnectedEmailAccount(
        ctx,
        assignment.email_account_id
      );

      const leadMap = new Map<string, LeadRecord>();
      for (const cl of detail.campaignLeads) {
        if (cl.lead) leadMap.set(cl.lead.id, cl.lead);
      }

      const sentIds = new Set<string>(memory.sentMessageIds);
      const approvalIds = new Set<string>(memory.approvalIds);
      let emailsSentTodayInOrg = await countOrgOutboundEmailsToday(
        ctx.supabase,
        ctx.organisation.id
      );
      let queuedApprovalsNow = 0;
      let sentNow = 0;
      let gmailDraftsSynced = 0;
      let skipped = 0;

      for (const msg of detail.messages) {
        if (msg.direction !== "outbound") continue;
        if (msg.status === "sent" || Boolean(msg.gmail_message_id)) {
          sentIds.add(msg.id);
          continue;
        }
        if (msg.status === "sending") {
          const updatedMs = Date.parse(msg.updated_at);
          const isStaleMidSend =
            Number.isFinite(updatedMs) && Date.now() - updatedMs > 180_000;
          if (isStaleMidSend && !msg.gmail_message_id) {
            const recoverKey = `approval:recover-send:${assignment.id}:${msg.id}`;
            const { data: existingRecoveryApp } = await ctx.supabase
              .from("autonomous_approval_queue")
              .select("id")
              .eq("idempotency_key", recoverKey)
              .maybeSingle();

            if (!existingRecoveryApp) {
              const { data: recApp } = await ctx.supabase
                .from("autonomous_approval_queue")
                .insert({
                  organisation_id: ctx.organisation.id,
                  project_id: assignment.project_id,
                  assignment_id: assignment.id,
                  task_id: task.id,
                  action_type: "escalation_decision",
                  risk_category: "uncertain_communication",
                  title: `Verify interrupted send to ${msg.recipient_email ?? "recipient"}`,
                  summary:
                    "Previous worker timed out while Gmail send lock was held. Verify Gmail Sent folder to avoid duplicate send before confirming retry.",
                  payload: {
                    outreach_message_id: msg.id,
                    campaign_id: campaignId,
                    lead_id: msg.lead_id,
                    email_account_id: emailAccount?.id ?? null,
                    recipient_email: msg.recipient_email,
                    subject: msg.subject,
                    body_preview: msg.body_text.slice(0, 600),
                  },
                  status: "pending",
                  requested_by: ctx.user.id,
                  idempotency_key: recoverKey,
                })
                .select("id")
                .maybeSingle();
              if (recApp?.id) {
                approvalIds.add(recApp.id);
                queuedApprovalsNow += 1;
              }
            }
          }
          continue;
        }
        if (msg.status === "failed") continue;

        const lead = msg.lead_id ? leadMap.get(msg.lead_id) : undefined;
        if (!lead) continue;

        const decision = evaluateOutboundActionDecision({
          policy,
          assignment: {
            ...assignment,
            email_account_id: emailAccount?.id ?? assignment.email_account_id,
          },
          roleKey: ctx.role.key,
          rolePermissions: ctx.role.permissions,
          lead,
          message: msg,
          emailsSentInAssignment: sentIds.size,
          emailsSentTodayInOrg,
          hasConnectedEmailAccount: Boolean(emailAccount),
          actionClass: "outreach_send",
        });

        if (decision.decision === "skip") {
          skipped += 1;
          continue;
        }

        // Push Gmail draft if connected and not yet pushed
        if (
          emailAccount &&
          !msg.gmail_draft_id &&
          msg.recipient_email &&
          decision.decision === "queue_approval"
        ) {
          try {
            await pushOutreachDraftToGmail(ctx, msg.id, emailAccount.id);
            gmailDraftsSynced += 1;
          } catch {
            // Non-fatal: still create platform approval item
          }
        }

        if (decision.decision === "queue_approval") {
          const idemKey = `approval:${assignment.id}:${msg.id}`;
          const { data: existingApproval } = await ctx.supabase
            .from("autonomous_approval_queue")
            .select("id, status")
            .eq("idempotency_key", idemKey)
            .maybeSingle();

          if (!existingApproval) {
            const { data: insertedApp } = await ctx.supabase
              .from("autonomous_approval_queue")
              .insert({
                organisation_id: ctx.organisation.id,
                project_id: assignment.project_id,
                assignment_id: assignment.id,
                task_id: task.id,
                action_type: "send_outreach_email",
                risk_category: decision.riskCategory,
                title: `Send outreach to ${lead.company_name}`,
                summary: `${decision.reason} Recipient: ${msg.recipient_email ?? "Unknown"} | Subject: ${msg.subject}`,
                payload: {
                  outreach_message_id: msg.id,
                  campaign_id: campaignId,
                  lead_id: lead.id,
                  email_account_id: emailAccount?.id ?? null,
                  recipient_email: msg.recipient_email,
                  subject: msg.subject,
                  body_preview: msg.body_text.slice(0, 600),
                },
                status: "pending",
                requested_by: ctx.user.id,
                idempotency_key: idemKey,
              })
              .select("id")
              .maybeSingle();

            if (insertedApp?.id) {
              approvalIds.add(insertedApp.id);
              queuedApprovalsNow += 1;
            }
          } else {
            approvalIds.add(existingApproval.id);
          }
          continue;
        }

        // Authorised autonomous send via confirmed Gmail API + deterministic idempotency key
        if (decision.decision === "execute_now" && emailAccount) {
          if (msg.status !== "approved") {
            await approveOutreachMessage(ctx, msg.id);
          }
          const sendRes = await sendOutreachMessageConfirmed(ctx, msg.id, {
            emailAccountId: emailAccount.id,
            confirm_send: true,
            idempotency_key: `auto-send:${assignment.id}:${msg.id}`,
          });
          sentIds.add(sendRes.message.id);
          if (!sendRes.duplicatePrevented) {
            sentNow += 1;
            emailsSentTodayInOrg += 1;
          }
        }
      }

      await updateAssignmentMemoryState(ctx.supabase, assignment.id, (cur) => ({
        ...cur,
        sentMessageIds: Array.from(sentIds),
        approvalIds: Array.from(approvalIds),
        decisions: [
          ...cur.decisions,
          {
            timestamp: new Date().toISOString(),
            taskKey: task.task_key,
            decision: "outreach_evaluated",
            detail: `Sent ${sentNow}, queued ${queuedApprovalsNow}, skipped ${skipped}`,
          },
        ],
        completedActions: [
          ...cur.completedActions,
          `${task.task_key}:sent_${sentNow}_queued_${queuedApprovalsNow}`,
        ],
        notes: [
          ...cur.notes,
          `Outreach policy gate: sent ${sentNow}, pushed ${gmailDraftsSynced} Gmail draft(s), queued ${queuedApprovalsNow} approval(s), skipped ${skipped}.`,
        ],
      }));

      await saveTaskCheckpoint({
        supabase: ctx.supabase,
        organisationId: ctx.organisation.id,
        assignmentId: assignment.id,
        taskId: task.id,
        checkpointKey: `task:${task.task_key}:completed`,
        phase: "communication",
        decisionType: "outreach_evaluated",
        stateSnapshot: {
          sentNow,
          gmailDraftsSynced,
          queuedApprovalsNow,
          skipped,
        },
      });

      return {
        output: {
          sent_now: sentNow,
          gmail_drafts_synced: gmailDraftsSynced,
          queued_approvals_now: queuedApprovalsNow,
          skipped,
        },
      };
    }

    case "sync_inbox": {
      const emailAccount = await resolveDefaultConnectedEmailAccount(
        ctx,
        assignment.email_account_id
      );

      let syncMode = "none";
      let fetched = 0;
      let processed = 0;
      let autoRepliesSent = 0;
      let approvalsQueued = 0;
      let escalationsQueued = 0;

      if (emailAccount) {
        const syncRes = await syncAccountInboxPersistent({
          ctx,
          emailAccountId: emailAccount.id,
          maxResults: 15,
        });
        syncMode = syncRes.mode;
        fetched = syncRes.fetched;
        processed = syncRes.processed;
        autoRepliesSent = syncRes.autoRepliesSent;
        approvalsQueued = syncRes.approvalsQueued;
        escalationsQueued = syncRes.escalationsQueued;
      }

      await updateAssignmentMemoryState(ctx.supabase, assignment.id, (cur) => ({
        ...cur,
        notes: [
          ...cur.notes,
          emailAccount
            ? `Inbox sync (${emailAccount.email_address}, ${syncMode}): inspected ${fetched}, processed ${processed} new inbound reply(ies), auto-replied ${autoRepliesSent}, queued ${approvalsQueued} reply approvals, escalated ${escalationsQueued}.`
            : "Inbox sync deferred: no connected Gmail account linked yet.",
        ],
      }));

      await saveTaskCheckpoint({
        supabase: ctx.supabase,
        organisationId: ctx.organisation.id,
        assignmentId: assignment.id,
        taskId: task.id,
        checkpointKey: `task:${task.task_key}:completed`,
        phase: "inbox_monitoring",
        decisionType: emailAccount ? "inbox_synced" : "inbox_skipped_no_oauth",
        stateSnapshot: {
          syncMode,
          fetched,
          processed,
          autoRepliesSent,
          approvalsQueued,
          escalationsQueued,
          hasEmailAccount: Boolean(emailAccount),
        },
      });

      return {
        output: {
          has_email_account: Boolean(emailAccount),
          sync_mode: syncMode,
          fetched,
          processed,
          auto_replies_sent: autoRepliesSent,
          approvals_queued: approvalsQueued,
          escalations_queued: escalationsQueued,
        },
      };
    }

    case "evaluate_followups": {
      const campaignId = assignment.campaign_id || memory.campaignId;
      let cancelledReplied = 0;
      let dueFollowupsEvaluated = 0;
      let followupsSentNow = 0;
      let followupsQueued = 0;

      if (campaignId) {
        const [detail, emailAccount, initialDailySent] = await Promise.all([
          getCampaignDetail(ctx, campaignId),
          resolveDefaultConnectedEmailAccount(ctx, assignment.email_account_id),
          countOrgOutboundEmailsToday(ctx.supabase, ctx.organisation.id),
        ]);
        let emailsSentTodayInOrg = initialDailySent;

        const repliedOrDeclinedLeadIds = new Set(
          detail.campaignLeads
            .filter((cl) =>
              ["replied", "declined", "completed", "qualified"].includes(cl.status)
            )
            .map((cl) => cl.lead_id)
        );

        const nowMs = Date.now();
        for (const fu of detail.followUps) {
          if (fu.status !== "pending") continue;
          if (fu.lead_id && repliedOrDeclinedLeadIds.has(fu.lead_id)) {
            await ctx.supabase
              .from("follow_up_tasks")
              .update({
                status: "cancelled",
                notes: "Automatically cancelled: thread already replied or declined.",
              })
              .eq("id", fu.id);
            cancelledReplied += 1;
            continue;
          }

          if (Date.parse(fu.due_at) > nowMs || !fu.lead_id) continue;
          dueFollowupsEvaluated += 1;

          const cl = detail.campaignLeads.find((c) => c.lead_id === fu.lead_id);
          const lead = cl?.lead;
          if (!cl || !lead) continue;

          const sentToLeadCount = detail.messages.filter(
            (m) =>
              m.direction === "outbound" &&
              m.status === "sent" &&
              m.lead_id === lead.id
          ).length;

          if (sentToLeadCount >= policy.max_followups_per_lead + 1) {
            await ctx.supabase
              .from("follow_up_tasks")
              .update({
                status: "completed",
                notes: `Follow-up limit reached (${policy.max_followups_per_lead} per lead).`,
              })
              .eq("id", fu.id);
            continue;
          }

          const existingUnsent = detail.messages.find(
            (m) =>
              m.direction === "outbound" &&
              m.lead_id === lead.id &&
              ["draft", "gmail_draft_created", "approved"].includes(m.status)
          );

          const draft =
            existingUnsent ??
            (await generateOutreachDraft(ctx, campaignId, {
              campaignLeadId: cl.id,
              emailAccountId: emailAccount?.id ?? assignment.email_account_id,
              instructions: `Concise follow-up for unanswered outreach. Context: ${fu.notes || fu.title}`,
            }));

          const decision = evaluateOutboundActionDecision({
            policy,
            assignment: {
              ...assignment,
              email_account_id: emailAccount?.id ?? assignment.email_account_id,
            },
            roleKey: ctx.role.key,
            rolePermissions: ctx.role.permissions,
            lead,
            message: draft,
            emailsSentInAssignment:
              memory.sentMessageIds.length + followupsSentNow,
            emailsSentTodayInOrg,
            hasConnectedEmailAccount: Boolean(emailAccount),
            actionClass: "followup_send",
          });

          if (decision.decision === "skip") {
            await ctx.supabase
              .from("follow_up_tasks")
              .update({ status: "cancelled", notes: decision.reason })
              .eq("id", fu.id);
            continue;
          }

          if (decision.decision === "execute_now" && emailAccount) {
            if (draft.status !== "approved") {
              await approveOutreachMessage(ctx, draft.id);
            }
            const sent = await sendOutreachMessageConfirmed(ctx, draft.id, {
              emailAccountId: emailAccount.id,
              confirm_send: true,
              idempotency_key: `auto-followup:${fu.id}:${draft.id}`,
            });
            await ctx.supabase
              .from("follow_up_tasks")
              .update({
                status: "completed",
                notes: `Sent autonomous follow-up (${sent.message.gmail_message_id ?? sent.message.id}).`,
              })
              .eq("id", fu.id);
            if (!sent.duplicatePrevented) {
              followupsSentNow += 1;
              emailsSentTodayInOrg += 1;
            }
          } else {
            const idemKey = `approval-followup:${fu.id}:${draft.id}`;
            const { data: dupApp } = await ctx.supabase
              .from("autonomous_approval_queue")
              .select("id")
              .eq("idempotency_key", idemKey)
              .maybeSingle();

            if (!dupApp) {
              await ctx.supabase.from("autonomous_approval_queue").insert({
                organisation_id: ctx.organisation.id,
                project_id: assignment.project_id,
                assignment_id: assignment.id,
                task_id: task.id,
                action_type: "send_followup_email",
                risk_category: decision.riskCategory,
                title: `Approve follow-up to ${lead.company_name}`,
                summary: `${decision.reason} Recipient: ${draft.recipient_email ?? "Unknown"}`,
                payload: {
                  outreach_message_id: draft.id,
                  follow_up_task_id: fu.id,
                  campaign_id: campaignId,
                  lead_id: lead.id,
                  email_account_id: emailAccount?.id ?? null,
                  recipient_email: draft.recipient_email,
                  subject: draft.subject,
                  body_preview: draft.body_text.slice(0, 600),
                },
                status: "pending",
                requested_by: ctx.user.id,
                idempotency_key: idemKey,
              });
              followupsQueued += 1;
            }
          }
        }
      }

      await saveTaskCheckpoint({
        supabase: ctx.supabase,
        organisationId: ctx.organisation.id,
        assignmentId: assignment.id,
        taskId: task.id,
        checkpointKey: `task:${task.task_key}:completed`,
        phase: "followups",
        decisionType: "followups_evaluated",
        stateSnapshot: {
          cancelledReplied,
          dueFollowupsEvaluated,
          followupsSentNow,
          followupsQueued,
        },
      });

      return {
        output: {
          cancelled_obsolete: cancelledReplied,
          due_followups_evaluated: dueFollowupsEvaluated,
          followups_sent_now: followupsSentNow,
          followups_queued: followupsQueued,
        },
      };
    }

    case "compile_report": {
      const leadIds = memory.discoveredLeadIds;
      const [leadsRes, approvalsRes, campaignDetail] = await Promise.all([
        leadIds.length > 0
          ? ctx.supabase
              .from("leads")
              .select("*")
              .eq("organisation_id", ctx.organisation.id)
              .in("id", leadIds)
              .order("compatibility_score", { ascending: false, nullsFirst: false })
          : Promise.resolve({ data: [] }),
        ctx.supabase
          .from("autonomous_approval_queue")
          .select("*")
          .eq("assignment_id", assignment.id),
        memory.campaignId
          ? getCampaignDetail(ctx, memory.campaignId).catch(() => null)
          : Promise.resolve(null),
      ]);

      const leads = (leadsRes.data ?? []) as LeadRecord[];
      const approvals = approvalsRes.data ?? [];
      const pendingApprovals = approvals.filter((a) => a.status === "pending");
      const sentMsgs = (campaignDetail?.messages ?? []).filter(
        (m) => m.direction === "outbound" && m.status === "sent"
      );
      const draftMsgs = (campaignDetail?.messages ?? []).filter(
        (m) =>
          m.direction === "outbound" &&
          (m.status === "draft" || m.status === "gmail_draft_created")
      );
      const inboundMsgs = (campaignDetail?.messages ?? []).filter(
        (m) => m.direction === "inbound"
      );

      const leadRowsMd =
        leads.length > 0
          ? leads
              .slice(0, 20)
              .map(
                (l, i) =>
                  `${i + 1}. **${l.company_name}** — Score: ${
                    l.compatibility_score !== null ? `${l.compatibility_score}/100` : "Unscored"
                  } | Email: ${l.public_email ? `${l.public_email} (verified)` : "None verified"} | Website: ${
                    l.website ?? "N/A"
                  }`
              )
              .join("\n")
          : "No leads recorded in this assignment.";

      const factualSnapshot = [
        `# Autonomous Operations Report: ${assignment.title}`,
        ``,
        `**Organisation:** ${ctx.organisation.name}`,
        `**Objective:** ${assignment.objective}`,
        `**Autonomy Mode:** ${assignment.autonomy_mode}`,
        `**Generated At:** ${new Date().toISOString()}`,
        ``,
        `## Execution Metrics (Verified Database Records)`,
        `- Candidate organisations researched: **${leads.length}**`,
        `- Verified public emails captured: **${leads.filter((l) => Boolean(l.public_email)).length}**`,
        `- Qualified opportunities: **${leads.filter((l) => l.verification_status === "qualified").length}**`,
        `- Personalised outreach drafts prepared: **${draftMsgs.length}**`,
        `- Emails actually sent via Gmail API: **${sentMsgs.length}**`,
        `- Inbound replies logged: **${inboundMsgs.length}**`,
        `- Actions awaiting human approval: **${pendingApprovals.length}**`,
        ``,
        `## Ranked Candidate Organisations`,
        leadRowsMd,
        ``,
        `## Human Oversight & Next Actions`,
        pendingApprovals.length > 0
          ? `${pendingApprovals.length} queued outreach/escalation item(s) await human approval in the Approval Queue before external dispatch.`
          : sentMsgs.length > 0
            ? "Authorised outreach has been dispatched; monitor incoming Gmail replies for responses."
            : "Connect a verified Gmail account and review drafted outreach to authorize sending.",
      ].join("\n");

      let finalReport = factualSnapshot;
      try {
        const aiSummary = await generateGeminiText({
          supabase: ctx.supabase,
          organisationId: ctx.organisation.id,
          projectId: assignment.project_id,
          userId: ctx.user.id,
          taskType: "summarization",
          systemInstruction:
            "Produce a concise, executive-ready Markdown summary paragraph at the top of the factual report below. CRITICAL: Never change or invent any numbers, emails, names, or send counts; state exact metrics only.",
          prompt: `Add a crisp 3-sentence Executive Summary above this verified report and return the full Markdown report:\n\n${factualSnapshot}`,
          maxOutputTokens: 1600,
        });
        if (aiSummary.text.trim().length > 100) {
          finalReport = aiSummary.text.trim();
        }
      } catch {
        // Fallback deterministically preserves exact factualSnapshot
      }

      await updateAssignmentMemoryState(
        ctx.supabase,
        assignment.id,
        (cur) => ({
          ...cur,
          notes: [
            ...cur.notes,
            `Final report compiled (${leads.length} leads, ${sentMsgs.length} sent, ${pendingApprovals.length} pending approvals).`,
          ],
        }),
        { final_report: finalReport }
      );

      await saveTaskCheckpoint({
        supabase: ctx.supabase,
        organisationId: ctx.organisation.id,
        assignmentId: assignment.id,
        taskId: task.id,
        checkpointKey: `task:${task.task_key}:completed`,
        phase: "reporting",
        decisionType: "final_report_compiled",
        stateSnapshot: {
          leadCount: leads.length,
          sentCount: sentMsgs.length,
          pendingApprovals: pendingApprovals.length,
        },
      });

      await recordActivityLog(ctx.supabase, {
        organisationId: ctx.organisation.id,
        projectId: assignment.project_id,
        actorUserId: ctx.user.id,
        entityType: "autonomous_assignment",
        entityId: assignment.id,
        action: "completed",
        summary: `Completed autonomous assignment "${assignment.title}" (${leads.length} leads, ${sentMsgs.length} sent)`,
      });

      await recordAuditLog(ctx.supabase, {
        organisationId: ctx.organisation.id,
        actorUserId: ctx.user.id,
        eventType: "autonomous_assignment.completed",
        resourceType: "autonomous_assignments",
        resourceId: assignment.id,
        details: {
          leadCount: leads.length,
          sentCount: sentMsgs.length,
          pendingApprovals: pendingApprovals.length,
        },
      });

      return {
        output: {
          report_length: finalReport.length,
          lead_count: leads.length,
          sent_count: sentMsgs.length,
          pending_approvals: pendingApprovals.length,
        },
      };
    }

    default:
      return { output: { skipped: true } };
  }
}
