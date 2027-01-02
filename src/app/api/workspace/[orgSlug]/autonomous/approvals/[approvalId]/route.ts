import { NextResponse, type NextRequest } from "next/server";
import { requireWorkspaceContext } from "@/server/auth/context";
import { handleApiError } from "@/server/http/api-response";
import { decideApprovalSchema } from "@/lib/validation/autonomous";
import { decideApprovalItem } from "@/server/autonomous/orchestrator";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ orgSlug: string; approvalId: string }> }
) {
  try {
    const { orgSlug, approvalId } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug);
    const body = await request.json();
    const parsed = decideApprovalSchema.parse(body);

    const approval = await decideApprovalItem(ctx, approvalId, {
      decision: parsed.decision,
      note: parsed.note,
      executeNow: parsed.executeNow,
      emailAccountId: parsed.emailAccountId,
      editedSubject: parsed.editedSubject,
      editedBodyText: parsed.editedBodyText,
    });

    return NextResponse.json({ approval });
  } catch (err) {
    return handleApiError(err);
  }
}
