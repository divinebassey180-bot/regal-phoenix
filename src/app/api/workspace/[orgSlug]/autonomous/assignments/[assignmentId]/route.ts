import { after, NextResponse, type NextRequest } from "next/server";
import { requireWorkspaceContext } from "@/server/auth/context";
import { handleApiError } from "@/server/http/api-response";
import { assignmentActionSchema } from "@/lib/validation/autonomous";
import {
  createAdminSupabaseClient,
  hasServiceRoleKeyConfigured,
} from "@/lib/supabase/admin";
import {
  cancelAutonomousAssignment,
  getAssignmentDetail,
  recoverInterruptedAssignment,
  runAssignmentWorkerLoop,
} from "@/server/autonomous/orchestrator";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ orgSlug: string; assignmentId: string }> }
) {
  try {
    const { orgSlug, assignmentId } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug);
    const detail = await getAssignmentDetail(ctx, assignmentId);
    return NextResponse.json(detail);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ orgSlug: string; assignmentId: string }> }
) {
  try {
    const { orgSlug, assignmentId } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug);
    const body = await request.json();
    const parsed = assignmentActionSchema.parse(body);

    if (parsed.action === "cancel") {
      const assignment = await cancelAutonomousAssignment(
        ctx,
        assignmentId,
        parsed.reason
      );
      return NextResponse.json({ assignment });
    }

    if (parsed.action === "recover_interrupted") {
      const recRes = await recoverInterruptedAssignment(
        ctx,
        assignmentId,
        parsed.reason
      );
      const refreshed = await getAssignmentDetail(ctx, assignmentId);
      const hasMoreWork = refreshed.tasks.some((t) =>
        ["pending", "ready"].includes(t.status)
      );
      if (hasMoreWork && refreshed.assignment.status !== "cancelled") {
        after(async () => {
          try {
            const workerSupabase = hasServiceRoleKeyConfigured()
              ? createAdminSupabaseClient()
              : ctx.supabase;
            await runAssignmentWorkerLoop({
              supabase: workerSupabase,
              assignmentId,
              organisationId: ctx.organisation.id,
              maxSteps: 4,
              timeBudgetMs: 42_000,
              preloadedCtx: hasServiceRoleKeyConfigured() ? undefined : ctx,
            });
          } catch (bgErr) {
            console.error(
              "Recovery continuation error:",
              bgErr instanceof Error ? bgErr.message : bgErr
            );
          }
        });
      }
      return NextResponse.json({
        recoveredTaskKeys: recRes.recoveredTaskKeys,
        workerResult: recRes.workerResult,
        ...refreshed,
      });
    }

    if (parsed.action === "replan") {
      const detail = await getAssignmentDetail(ctx, assignmentId);
      // Mark failed or pending reassess_plan ready so worker advances
      const retryTasks = detail.tasks
        .filter((t) => t.status === "failed")
        .map((t) => t.id);

      if (retryTasks.length > 0) {
        await ctx.supabase
          .from("autonomous_tasks")
          .update({ status: "ready", next_retry_at: null, last_error: null })
          .in("id", retryTasks);
        await ctx.supabase
          .from("autonomous_assignments")
          .update({ status: "queued", error_message: null })
          .eq("id", assignmentId);
      }

      const workerResult = await runAssignmentWorkerLoop({
        supabase: ctx.supabase,
        assignmentId,
        organisationId: ctx.organisation.id,
        maxSteps: 3,
        timeBudgetMs: 38_000,
        preloadedCtx: ctx,
      });

      const refreshed = await getAssignmentDetail(ctx, assignmentId);
      return NextResponse.json({ workerResult, ...refreshed });
    }

    // run_step / resume
    const detailBefore = await getAssignmentDetail(ctx, assignmentId);
    if (detailBefore.assignment.status === "failed") {
      await ctx.supabase
        .from("autonomous_tasks")
        .update({ status: "ready", next_retry_at: null })
        .eq("assignment_id", assignmentId)
        .eq("status", "failed");
      await ctx.supabase
        .from("autonomous_assignments")
        .update({ status: "queued", error_message: null })
        .eq("id", assignmentId);
    }

    const workerResult = await runAssignmentWorkerLoop({
      supabase: ctx.supabase,
      assignmentId,
      organisationId: ctx.organisation.id,
      maxSteps: parsed.maxSteps,
      timeBudgetMs: 42_000,
      preloadedCtx: ctx,
    });

    const refreshed = await getAssignmentDetail(ctx, assignmentId);
    const hasMoreWork = refreshed.tasks.some((t) =>
      ["pending", "ready"].includes(t.status)
    );

    if (hasMoreWork && refreshed.assignment.status !== "cancelled") {
      after(async () => {
        try {
          const workerSupabase = hasServiceRoleKeyConfigured()
            ? createAdminSupabaseClient()
            : ctx.supabase;
          await runAssignmentWorkerLoop({
            supabase: workerSupabase,
            assignmentId,
            organisationId: ctx.organisation.id,
            maxSteps: 4,
            timeBudgetMs: 42_000,
            preloadedCtx: hasServiceRoleKeyConfigured() ? undefined : ctx,
          });
        } catch (err) {
          console.error(
            "Autonomous background continuation error:",
            err instanceof Error ? err.message : err
          );
        }
      });
    }

    return NextResponse.json({ workerResult, ...refreshed });
  } catch (err) {
    return handleApiError(err);
  }
}
