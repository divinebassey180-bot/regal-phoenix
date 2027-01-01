import crypto from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ForbiddenError,
  NotFoundError,
  requireProjectAccess,
  type WorkspaceContext,
} from "@/server/auth/context";
import {
  approveOutreachMessage,
  sendOutreachMessageConfirmed,
} from "@/server/campaigns/service";
import { recordActivityLog, recordAuditLog } from "@/server/security/audit";
import { hasPermission } from "@/server/security/rbac";
import {
  computeReadyTaskKeys,
  getEffectiveAutonomyPolicy,
} from "@/server/autonomous/decision-engine";
import {
  buildWorkerWorkspaceContext,
  executeAutonomousTaskStep,
  saveTaskCheckpoint,
} from "@/server/autonomous/executor";
import { generateExecutionPlan } from "@/server/autonomous/planner";
import type {
  AutonomousApprovalQueueRecord,
  AutonomousAssignmentRecord,
  AutonomousTaskCheckpointRecord,
  AutonomousTaskRecord,
  AutonomyPolicyRecord,
} from "@/types/platform";

export async function listAutonomousOverview(
  ctx: WorkspaceContext,
  filters?: { projectId?: string | null; status?: string | null }
): Promise<{
  assignments: AutonomousAssignmentRecord[];
  approvals: AutonomousApprovalQueueRecord[];
  policy: AutonomyPolicyRecord;
}> {
  if (filters?.projectId) {
    await requireProjectAccess(ctx, filters.projectId);
  }

  let assignQuery = ctx.supabase
    .from("autonomous_assignments")
    .select("*")
    .eq("organisation_id", ctx.organisation.id)
    .order("created_at", { ascending: false })
    .limit(50);

  if (filters?.projectId) {
    assignQuery = assignQuery.eq("project_id", filters.projectId);
  }
  if (filters?.status && filters.status !== "all") {
    assignQuery = assignQuery.eq("status", filters.status);
  }

  const [assignRes, approvalsRes, policy] = await Promise.all([
    assignQuery,
    ctx.supabase
      .from("autonomous_approval_queue")
      .select("*")
      .eq("organisation_id", ctx.organisation.id)
      .order("created_at", { ascending: false })
      .limit(100),
    getEffectiveAutonomyPolicy(
      ctx.supabase,
      ctx.organisation.id,
      filters?.projectId
    ),
  ]);

  if (assignRes.error) throw new Error(assignRes.error.message);
  if (approvalsRes.error) throw new Error(approvalsRes.error.message);

  return {
    assignments: (assignRes.data ?? []) as AutonomousAssignmentRecord[],
    approvals: (approvalsRes.data ?? []) as AutonomousApprovalQueueRecord[],
    policy,
  };
}

export async function getAssignmentDetail(
  ctx: WorkspaceContext,
  assignmentId: string
): Promise<{
  assignment: AutonomousAssignmentRecord;
  tasks: AutonomousTaskRecord[];
  checkpoints: AutonomousTaskCheckpointRecord[];
  approvals: AutonomousApprovalQueueRecord[];
}> {
  const { data: assignment, error } = await ctx.supabase
    .from("autonomous_assignments")
    .select("*")
    .eq("id", assignmentId)
    .eq("organisation_id", ctx.organisation.id)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!assignment) throw new NotFoundError("Autonomous assignment not found.");
  if (assignment.project_id) {
    await requireProjectAccess(ctx, assignment.project_id);
  }

  const [tasksRes, checkpointsRes, approvalsRes] = await Promise.all([
    ctx.supabase
      .from("autonomous_tasks")
      .select("*")
      .eq("assignment_id", assignment.id)
      .eq("organisation_id", ctx.organisation.id)
      .order("sequence_order", { ascending: true }),
    ctx.supabase
      .from("autonomous_task_checkpoints")
      .select("*")
      .eq("assignment_id", assignment.id)
      .eq("organisation_id", ctx.organisation.id)
      .order("created_at", { ascending: false })
      .limit(50),
    ctx.supabase
      .from("autonomous_approval_queue")
      .select("*")
      .eq("assignment_id", assignment.id)
      .eq("organisation_id", ctx.organisation.id)
      .order("created_at", { ascending: false }),
  ]);

  if (tasksRes.error) throw new Error(tasksRes.error.message);
  if (checkpointsRes.error) throw new Error(checkpointsRes.error.message);
  if (approvalsRes.error) throw new Error(approvalsRes.error.message);

  return {
    assignment: assignment as AutonomousAssignmentRecord,
    tasks: (tasksRes.data ?? []) as AutonomousTaskRecord[],
    checkpoints: (checkpointsRes.data ?? []) as AutonomousTaskCheckpointRecord[],
    approvals: (approvalsRes.data ?? []) as AutonomousApprovalQueueRecord[],
  };
}

export async function createAutonomousAssignment(
  ctx: WorkspaceContext,
  input: {
    title?: string;
    objective: string;
    projectId?: string | null;
    playbookId?: string | null;
    emailAccountId?: string | null;
    autonomyMode: "supervised" | "policy_autonomous";
    allowAutoSend: boolean;
    targetLeadCount?: number;
    maxEmails?: number;
    instructions?: string;
  }
): Promise<{
  assignment: AutonomousAssignmentRecord;
  tasks: AutonomousTaskRecord[];
}> {
  const canCreate =
    hasPermission(ctx.role.key, ctx.role.permissions, "leads.manage") ||
    hasPermission(ctx.role.key, ctx.role.permissions, "campaigns.manage");
  if (!canCreate) {
    throw new ForbiddenError(
      "Permission leads.manage or campaigns.manage is required to launch autonomous assignments."
    );
  }

  let projectName: string | null = null;
  if (input.projectId) {
    const project = await requireProjectAccess(ctx, input.projectId);
    projectName = project.name;
  }

  const plan = await generateExecutionPlan(ctx, {
    objective: input.objective,
    projectId: input.projectId ?? null,
    projectName,
    targetLeadCount: input.targetLeadCount,
    instructions: input.instructions,
  });

  const derivedTitle =
    input.title?.trim() ||
    plan.goal_summary.slice(0, 120) ||
    input.objective.slice(0, 120);

  const initialMemory = {
    discoveredLeadIds: [],
    qualifiedLeadIds: [],
    campaignId: null,
    draftedMessageIds: [],
    sentMessageIds: [],
    approvalIds: [],
    lastSearchProvider: null,
    notes: [
      `Assignment created by ${ctx.profile?.full_name || ctx.user.email || ctx.user.id} using planner (${plan.planner_model ?? "deterministic"}).`,
    ],
  };

  const { data: assignmentRow, error: insErr } = await ctx.supabase
    .from("autonomous_assignments")
    .insert({
      organisation_id: ctx.organisation.id,
      project_id: input.projectId ?? null,
      created_by: ctx.user.id,
      title: derivedTitle,
      objective: input.objective,
      constraints: {
        targetLeadCount: plan.target_lead_count,
        maxEmails: input.maxEmails ?? null,
        instructions: input.instructions ?? null,
      },
      autonomy_mode: input.autonomyMode,
      allow_auto_send: input.allowAutoSend,
      status: "queued",
      playbook_id: input.playbookId ?? null,
      email_account_id: input.emailAccountId ?? null,
      execution_plan: plan,
      memory: initialMemory,
      progress_pct: 0,
      last_heartbeat_at: new Date().toISOString(),
    })
    .select("*")
    .single();

  if (insErr || !assignmentRow) {
    throw new Error(insErr?.message || "Failed to create autonomous assignment.");
  }

  const taskRowsToInsert = plan.subtasks.map((sub, idx) => ({
    organisation_id: ctx.organisation.id,
    assignment_id: assignmentRow.id,
    task_key: sub.task_key,
    sequence_order: idx + 1,
    task_type: sub.task_type,
    title: sub.title,
    instructions: sub.instructions,
    depends_on_keys: sub.depends_on_keys,
    required_tools: sub.required_tools,
    input_payload: sub.input_payload ?? {},
    status: sub.depends_on_keys.length === 0 ? "ready" : "pending",
    idempotency_key: `task:${assignmentRow.id}:${sub.task_key}`,
  }));

  const { data: tasks, error: taskErr } = await ctx.supabase
    .from("autonomous_tasks")
    .insert(taskRowsToInsert)
    .select("*")
    .order("sequence_order", { ascending: true });

  if (taskErr) {
    throw new Error(taskErr.message);
  }

  await saveTaskCheckpoint({
    supabase: ctx.supabase,
    organisationId: ctx.organisation.id,
    assignmentId: assignmentRow.id,
    taskId: null,
    checkpointKey: "assignment:planned",
    phase: "planning",
    decisionType: "execution_plan_created",
    stateSnapshot: {
      subtaskCount: taskRowsToInsert.length,
      plannerModel: plan.planner_model,
      searchQueries: plan.search_queries,
    },
  });

  await recordActivityLog(ctx.supabase, {
    organisationId: ctx.organisation.id,
    projectId: input.projectId ?? null,
    actorUserId: ctx.user.id,
    entityType: "autonomous_assignment",
    entityId: assignmentRow.id,
    action: "created",
    summary: `Queued autonomous assignment "${derivedTitle}" (${taskRowsToInsert.length} subtasks)`,
  });

  await recordAuditLog(ctx.supabase, {
    organisationId: ctx.organisation.id,
    actorUserId: ctx.user.id,
    eventType: "autonomous_assignment.created",
    resourceType: "autonomous_assignments",
    resourceId: assignmentRow.id,
    details: {
      autonomy_mode: input.autonomyMode,
      allow_auto_send: input.allowAutoSend,
      subtask_count: taskRowsToInsert.length,
    },
  });

  return {
    assignment: assignmentRow as AutonomousAssignmentRecord,
    tasks: (tasks ?? []) as AutonomousTaskRecord[],
  };
}

export async function cancelAutonomousAssignment(
  ctx: WorkspaceContext,
  assignmentId: string,
  reason?: string
): Promise<AutonomousAssignmentRecord> {
  const detail = await getAssignmentDetail(ctx, assignmentId);
  if (
    detail.assignment.status === "completed" ||
    detail.assignment.status === "cancelled"
  ) {
    return detail.assignment;
  }

  const now = new Date().toISOString();
  await ctx.supabase
    .from("autonomous_tasks")
    .update({
      status: "cancelled",
      last_error: reason || "Assignment cancelled by operator.",
      worker_id: null,
      lease_expires_at: null,
    })
    .eq("assignment_id", assignmentId)
    .in("status", ["pending", "ready", "awaiting_approval", "running"]);

  const { data: updated, error } = await ctx.supabase
    .from("autonomous_assignments")
    .update({
      status: "cancelled",
      cancelled_at: now,
      error_message: reason || "Cancelled by user",
    })
    .eq("id", assignmentId)
    .eq("organisation_id", ctx.organisation.id)
    .select("*")
    .single();

  if (error || !updated) {
    throw new Error(error?.message || "Failed to cancel assignment.");
  }

  await saveTaskCheckpoint({
    supabase: ctx.supabase,
    organisationId: ctx.organisation.id,
    assignmentId,
    taskId: null,
    checkpointKey: `assignment:cancelled:${Date.now()}`,
    phase: "control",
    decisionType: "assignment_cancelled",
    stateSnapshot: { reason: reason || "Cancelled by operator" },
  });

  await recordAuditLog(ctx.supabase, {
    organisationId: ctx.organisation.id,
    actorUserId: ctx.user.id,
    eventType: "autonomous_assignment.cancelled",
    resourceType: "autonomous_assignments",
    resourceId: assignmentId,
    details: { reason: reason || "Operator requested cancellation" },
  });

  return updated as AutonomousAssignmentRecord;
}

async function syncAssignmentAggregateState(
  supabase: SupabaseClient,
  assignmentId: string
): Promise<AutonomousAssignmentRecord | null> {
  const [{ data: assign }, { data: tasks }, { data: pendingApprovals }] =
    await Promise.all([
      supabase
        .from("autonomous_assignments")
        .select("*")
        .eq("id", assignmentId)
        .maybeSingle(),
      supabase
        .from("autonomous_tasks")
        .select("*")
        .eq("assignment_id", assignmentId)
        .order("sequence_order", { ascending: true }),
      supabase
        .from("autonomous_approval_queue")
        .select("id")
        .eq("assignment_id", assignmentId)
        .eq("status", "pending"),
    ]);

  if (!assign || assign.status === "cancelled") {
    return (assign as AutonomousAssignmentRecord | null) ?? null;
  }

  const allTasks = (tasks ?? []) as AutonomousTaskRecord[];
  const total = Math.max(allTasks.length, 1);
  const doneCount = allTasks.filter(
    (t) => t.status === "completed" || t.status === "skipped"
  ).length;
  const progressPct = Math.round((doneCount / total) * 100);

  // Promote any newly dependency-satisfied tasks from pending -> ready
  const readyKeys = computeReadyTaskKeys(allTasks);
  const toPromote = allTasks
    .filter((t) => t.status === "pending" && readyKeys.includes(t.task_key))
    .map((t) => t.id);

  if (toPromote.length > 0) {
    await supabase
      .from("autonomous_tasks")
      .update({ status: "ready" })
      .in("id", toPromote);
  }

  const hasFailed = allTasks.some((t) => t.status === "failed");
  const hasActiveOrPending = allTasks.some((t) =>
    ["pending", "ready", "running"].includes(t.status)
  );
  const hasPendingApprovals = (pendingApprovals?.length ?? 0) > 0;

  let nextStatus: AutonomousAssignmentRecord["status"] = assign.status;
  let completedAt: string | null = assign.completed_at;
  let errorMessage: string | null = assign.error_message;

  if (hasFailed && !hasActiveOrPending) {
    nextStatus = "failed";
    const firstErr = allTasks.find((t) => t.status === "failed")?.last_error;
    errorMessage = firstErr ?? "One or more subtasks failed.";
  } else if (!hasActiveOrPending && doneCount === allTasks.length) {
    nextStatus = hasPendingApprovals ? "awaiting_approval" : "completed";
    if (nextStatus === "completed" && !completedAt) {
      completedAt = new Date().toISOString();
    }
  } else if (hasActiveOrPending) {
    nextStatus = assign.status === "running" ? "running" : "queued";
  }

  const { data: updated } = await supabase
    .from("autonomous_assignments")
    .update({
      status: nextStatus,
      progress_pct: progressPct,
      completed_at: completedAt,
      error_message: errorMessage,
      last_heartbeat_at: new Date().toISOString(),
    })
    .eq("id", assignmentId)
    .select("*")
    .maybeSingle();

  return (updated as AutonomousAssignmentRecord | null) ?? null;
}

export async function runAssignmentWorkerLoop(params: {
  supabase: SupabaseClient;
  assignmentId?: string;
  organisationId?: string;
  maxSteps?: number;
  timeBudgetMs?: number;
  preloadedCtx?: WorkspaceContext;
}): Promise<{
  workerId: string;
  stepsExecuted: number;
  assignmentsTouched: string[];
  errors: string[];
}> {
  const workerId = `worker-${crypto.randomUUID().slice(0, 8)}`;
  const maxSteps = Math.min(Math.max(params.maxSteps ?? 4, 1), 12);
  const timeBudgetMs = Math.min(Math.max(params.timeBudgetMs ?? 40_000, 5_000), 52_000);
  const deadline = Date.now() + timeBudgetMs;

  let stepsExecuted = 0;
  const assignmentsTouched = new Set<string>();
  const errors: string[] = [];

  // Reclaim stale running leases first so interrupted workers never lock tasks permanently
  const nowIso = new Date().toISOString();
  let staleQuery = params.supabase
    .from("autonomous_tasks")
    .update({
      status: "ready",
      worker_id: null,
      lease_expires_at: null,
      last_error: "Recovered stale worker lease after interruption.",
    })
    .eq("status", "running")
    .lt("lease_expires_at", nowIso);

  if (params.assignmentId) {
    staleQuery = staleQuery.eq("assignment_id", params.assignmentId);
  }
  if (params.organisationId) {
    staleQuery = staleQuery.eq("organisation_id", params.organisationId);
  }
  await staleQuery;

  while (stepsExecuted < maxSteps && Date.now() < deadline) {
    let assignQuery = params.supabase
      .from("autonomous_assignments")
      .select("*")
      .in("status", ["queued", "running"])
      .order("updated_at", { ascending: true })
      .limit(10);

    if (params.assignmentId) {
      assignQuery = assignQuery.eq("id", params.assignmentId);
    }
    if (params.organisationId) {
      assignQuery = assignQuery.eq("organisation_id", params.organisationId);
    }

    const { data: candidates } = await assignQuery;
    const activeAssignments = (candidates ?? []) as AutonomousAssignmentRecord[];
    if (activeAssignments.length === 0) break;

    let claimedAnyInRound = false;

    for (const assignment of activeAssignments) {
      if (stepsExecuted >= maxSteps || Date.now() >= deadline) break;

      await syncAssignmentAggregateState(params.supabase, assignment.id);

      const { data: refreshedAssign } = await params.supabase
        .from("autonomous_assignments")
        .select("*")
        .eq("id", assignment.id)
        .maybeSingle();

      if (
        !refreshedAssign ||
        refreshedAssign.status === "cancelled" ||
        refreshedAssign.status === "completed" ||
        refreshedAssign.status === "failed"
      ) {
        continue;
      }

      const { data: tasks } = await params.supabase
        .from("autonomous_tasks")
        .select("*")
        .eq("assignment_id", assignment.id)
        .order("sequence_order", { ascending: true });

      const taskList = (tasks ?? []) as AutonomousTaskRecord[];
      const readyKeys = computeReadyTaskKeys(taskList);
      if (readyKeys.length === 0) continue;

      const nextTask = taskList.find((t) => readyKeys.includes(t.task_key));
      if (!nextTask) continue;

      const leaseExpires = new Date(Date.now() + 90_000).toISOString();
      const { data: claimedTask } = await params.supabase
        .from("autonomous_tasks")
        .update({
          status: "running",
          worker_id: workerId,
          lease_expires_at: leaseExpires,
          attempt_count: nextTask.attempt_count + 1,
          started_at: nextTask.started_at ?? new Date().toISOString(),
        })
        .eq("id", nextTask.id)
        .in("status", ["pending", "ready"])
        .select("*")
        .maybeSingle();

      if (!claimedTask) continue;

      claimedAnyInRound = true;
      assignmentsTouched.add(assignment.id);

      await params.supabase
        .from("autonomous_assignments")
        .update({
          status: "running",
          started_at: refreshedAssign.started_at ?? new Date().toISOString(),
          last_heartbeat_at: new Date().toISOString(),
        })
        .eq("id", assignment.id);

      try {
        const ctx =
          params.preloadedCtx &&
          params.preloadedCtx.organisation.id === assignment.organisation_id
            ? params.preloadedCtx
            : await buildWorkerWorkspaceContext(
                params.supabase,
                refreshedAssign as AutonomousAssignmentRecord
              );

        const stepRes = await executeAutonomousTaskStep({
          ctx,
          assignment: refreshedAssign as AutonomousAssignmentRecord,
          task: claimedTask as AutonomousTaskRecord,
        });

        await params.supabase
          .from("autonomous_tasks")
          .update({
            status: "completed",
            output_payload: stepRes.output,
            completed_at: new Date().toISOString(),
            worker_id: null,
            lease_expires_at: null,
            last_error: null,
          })
          .eq("id", claimedTask.id);
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : "Autonomous task execution error";
        errors.push(`${nextTask.task_key}: ${msg}`);
        const attemptsDone = claimedTask.attempt_count;
        const canRetry = attemptsDone < claimedTask.max_attempts;

        const backoffSeconds = Math.min(30 * Math.pow(2, attemptsDone), 300);
        const retryAt = new Date(Date.now() + backoffSeconds * 1000).toISOString();

        await params.supabase
          .from("autonomous_tasks")
          .update({
            status: canRetry ? "ready" : "failed",
            next_retry_at: canRetry ? retryAt : null,
            last_error: msg.slice(0, 1000),
            worker_id: null,
            lease_expires_at: null,
          })
          .eq("id", claimedTask.id);
      }

      await syncAssignmentAggregateState(params.supabase, assignment.id);
      stepsExecuted += 1;
    }

    if (!claimedAnyInRound) break;
  }

  return {
    workerId,
    stepsExecuted,
    assignmentsTouched: Array.from(assignmentsTouched),
    errors,
  };
}

export async function decideApprovalItem(
  ctx: WorkspaceContext,
  approvalId: string,
  input: {
    decision: "approved" | "rejected";
    note?: string;
    executeNow?: boolean;
    emailAccountId?: string | null;
  }
): Promise<AutonomousApprovalQueueRecord> {
  const canApprove =
    hasPermission(ctx.role.key, ctx.role.permissions, "campaigns.send") ||
    hasPermission(ctx.role.key, ctx.role.permissions, "org.manage");
  if (!canApprove) {
    throw new ForbiddenError(
      "Permission campaigns.send or org.manage is required to decide approval queue items."
    );
  }

  const { data: item, error } = await ctx.supabase
    .from("autonomous_approval_queue")
    .select("*")
    .eq("id", approvalId)
    .eq("organisation_id", ctx.organisation.id)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!item) throw new NotFoundError("Approval queue item not found.");
  if (item.project_id) {
    await requireProjectAccess(ctx, item.project_id);
  }
  if (item.status !== "pending") {
    return item as AutonomousApprovalQueueRecord;
  }

  const now = new Date().toISOString();
  let finalStatus: AutonomousApprovalQueueRecord["status"] = input.decision;
  let decisionNote = input.note ?? "";

  if (
    input.decision === "approved" &&
    input.executeNow !== false &&
    item.action_type === "send_outreach_email"
  ) {
    const payload = (item.payload ?? {}) as Record<string, unknown>;
    const messageId =
      typeof payload.outreach_message_id === "string"
        ? payload.outreach_message_id
        : null;
    const accountId =
      input.emailAccountId ||
      (typeof payload.email_account_id === "string"
        ? payload.email_account_id
        : null);

    if (messageId && accountId) {
      await approveOutreachMessage(ctx, messageId);
      const sent = await sendOutreachMessageConfirmed(ctx, messageId, {
        emailAccountId: accountId,
        confirm_send: true,
        idempotency_key: `approval-exec:${item.id}:${messageId}`,
      });
      finalStatus = "executed";
      decisionNote = decisionNote
        ? `${decisionNote} (Sent Gmail message ${sent.message.gmail_message_id ?? sent.message.id})`
        : `Approved & sent via Gmail (${sent.message.gmail_message_id ?? sent.message.id})`;
    }
  }

  const { data: updated, error: updErr } = await ctx.supabase
    .from("autonomous_approval_queue")
    .update({
      status: finalStatus,
      decided_by: ctx.user.id,
      decided_at: now,
      decision_note: decisionNote,
    })
    .eq("id", item.id)
    .eq("organisation_id", ctx.organisation.id)
    .select("*")
    .single();

  if (updErr || !updated) {
    throw new Error(updErr?.message || "Failed to update approval item.");
  }

  if (item.assignment_id) {
    await syncAssignmentAggregateState(ctx.supabase, item.assignment_id);
  }

  await recordAuditLog(ctx.supabase, {
    organisationId: ctx.organisation.id,
    actorUserId: ctx.user.id,
    eventType: `autonomous_approval.${finalStatus}`,
    resourceType: "autonomous_approval_queue",
    resourceId: item.id,
    details: {
      action_type: item.action_type,
      note: decisionNote,
    },
  });

  return updated as AutonomousApprovalQueueRecord;
}
