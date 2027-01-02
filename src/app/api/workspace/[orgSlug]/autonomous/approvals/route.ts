import { NextResponse, type NextRequest } from "next/server";
import { requireWorkspaceContext } from "@/server/auth/context";
import { handleApiError } from "@/server/http/api-response";
import { batchDecideApprovalSchema } from "@/lib/validation/autonomous";
import {
  batchDecideApprovalItems,
  listAutonomousOverview,
} from "@/server/autonomous/orchestrator";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ orgSlug: string }> }
) {
  try {
    const { orgSlug } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug);
    const projectId = request.nextUrl.searchParams.get("project_id");
    const statusFilter = request.nextUrl.searchParams.get("status");

    const overview = await listAutonomousOverview(ctx, { projectId });
    const approvals =
      statusFilter && statusFilter !== "all"
        ? overview.approvals.filter((a) => a.status === statusFilter)
        : overview.approvals;

    return NextResponse.json({ approvals });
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
    const parsed = batchDecideApprovalSchema.parse(body);

    const outcome = await batchDecideApprovalItems(ctx, {
      approvalIds: parsed.approvalIds,
      decision: parsed.decision,
      note: parsed.note,
      executeNow: parsed.executeNow,
      emailAccountId: parsed.emailAccountId,
    });

    return NextResponse.json(outcome);
  } catch (err) {
    return handleApiError(err);
  }
}
