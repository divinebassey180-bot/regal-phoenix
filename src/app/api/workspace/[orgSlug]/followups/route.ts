import { NextResponse, type NextRequest } from "next/server";
import { requireWorkspaceContext } from "@/server/auth/context";
import { handleApiError } from "@/server/http/api-response";
import {
  createFollowUpSchema,
  updateFollowUpSchema,
} from "@/lib/validation/phase5";
import {
  createFollowUpTask,
  listFollowUpTasks,
  updateFollowUpTask,
} from "@/server/campaigns/service";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ orgSlug: string }> }
) {
  try {
    const { orgSlug } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug);
    const followUps = await listFollowUpTasks(ctx);
    return NextResponse.json({ followUps });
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
    const ctx = await requireWorkspaceContext(orgSlug, "campaigns.manage");
    const body = await request.json();
    const parsed = createFollowUpSchema.parse(body);
    const task = await createFollowUpTask(ctx, parsed);
    return NextResponse.json({ task }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ orgSlug: string }> }
) {
  try {
    const { orgSlug } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug, "campaigns.manage");
    const body = await request.json();
    const parsed = updateFollowUpSchema.parse(body);
    const task = await updateFollowUpTask(ctx, parsed);
    return NextResponse.json({ task });
  } catch (err) {
    return handleApiError(err);
  }
}
