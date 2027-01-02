import { NextResponse, type NextRequest } from "next/server";
import {
  createAdminSupabaseClient,
  hasServiceRoleKeyConfigured,
} from "@/lib/supabase/admin";
import { runAssignmentWorkerLoop } from "@/server/autonomous/orchestrator";
import { runScheduledInboxMaintenance } from "@/server/email/inbox-monitor";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret || cronSecret.length < 16) {
    return NextResponse.json(
      {
        error:
          "CRON_SECRET (>= 16 chars) is not configured on the server; background cron orchestrator is disabled.",
      },
      { status: 503 }
    );
  }

  const authHeader = request.headers.get("authorization");
  if (authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!hasServiceRoleKeyConfigured()) {
    return NextResponse.json(
      {
        error:
          "SUPABASE_SERVICE_ROLE_KEY is required for unattended background cron execution.",
      },
      { status: 503 }
    );
  }

  try {
    const adminSupabase = createAdminSupabaseClient();
    const [inboxResult, workerResult] = await Promise.all([
      runScheduledInboxMaintenance({
        supabase: adminSupabase,
        maxAccounts: 15,
      }),
      runAssignmentWorkerLoop({
        supabase: adminSupabase,
        maxSteps: 6,
        timeBudgetMs: 42_000,
      }),
    ]);

    return NextResponse.json({
      ok: true,
      timestamp: new Date().toISOString(),
      inboxResult,
      ...workerResult,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Cron orchestrator execution failed.";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
