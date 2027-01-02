import { after, NextResponse, type NextRequest } from "next/server";
import { requireWorkspaceContext } from "@/server/auth/context";
import { handleApiError } from "@/server/http/api-response";
import { createAutonomousAssignmentSchema } from "@/lib/validation/autonomous";
import {
  createAdminSupabaseClient,
  hasServiceRoleKeyConfigured,
} from "@/lib/supabase/admin";
import {
  createAutonomousAssignment,
  getGovernanceSummary,
  listAutonomousOverview,
  runAssignmentWorkerLoop,
} from "@/server/autonomous/orchestrator";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ orgSlug: string }> }
) {
  try {
    const { orgSlug } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug);
    const projectId = request.nextUrl.searchParams.get("project_id");
    const status = request.nextUrl.searchParams.get("status");

    const [overview, governance] = await Promise.all([
      listAutonomousOverview(ctx, { projectId, status }),
      getGovernanceSummary(ctx, projectId),
    ]);
    return NextResponse.json({
      ...overview,
      governance,
      readiness: {
        searchProvider: process.env.TAVILY_API_KEY
          ? "tavily"
          : process.env.SERPER_API_KEY
            ? "serper"
            : process.env.GEMINI_API_KEY
              ? "gemini_google_search"
              : "none",
        serviceRoleConfigured: hasServiceRoleKeyConfigured(),
        cronSecretConfigured: Boolean(process.env.CRON_SECRET),
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ orgSlug: string }> }
) {
  try {
    const { orgSlug } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug);
    const body = await request.json();
    const parsed = createAutonomousAssignmentSchema.parse(body);

    const created = await createAutonomousAssignment(ctx, {
      title: parsed.title,
      objective: parsed.objective,
      projectId: parsed.projectId,
      playbookId: parsed.playbookId,
      emailAccountId: parsed.emailAccountId,
      autonomyMode: parsed.autonomyMode,
      allowAutoSend: parsed.allowAutoSend,
      targetLeadCount: parsed.targetLeadCount,
      maxEmails: parsed.maxEmails,
      instructions: parsed.instructions,
    });

    if (parsed.runImmediately) {
      // Schedule durable background execution independent of browser connection
      after(async () => {
        try {
          const workerSupabase = hasServiceRoleKeyConfigured()
            ? createAdminSupabaseClient()
            : ctx.supabase;
          await runAssignmentWorkerLoop({
            supabase: workerSupabase,
            assignmentId: created.assignment.id,
            organisationId: ctx.organisation.id,
            maxSteps: 4,
            timeBudgetMs: 42_000,
            preloadedCtx: hasServiceRoleKeyConfigured() ? undefined : ctx,
          });
        } catch (bgErr) {
          console.error(
            "Background assignment runner error:",
            bgErr instanceof Error ? bgErr.message : bgErr
          );
        }
      });
    }

    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
