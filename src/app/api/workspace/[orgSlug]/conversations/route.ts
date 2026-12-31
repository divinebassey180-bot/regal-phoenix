import { NextResponse, type NextRequest } from "next/server";
import { requireWorkspaceContext } from "@/server/auth/context";
import { handleApiError } from "@/server/http/api-response";
import { createConversationSchema } from "@/lib/validation/phase3";
import {
  createConversation,
  listConversations,
} from "@/server/conversations/service";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ orgSlug: string }> }
) {
  try {
    const { orgSlug } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug);
    const projectId = request.nextUrl.searchParams.get("project_id");
    const conversations = await listConversations(ctx, projectId);
    return NextResponse.json({ conversations });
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
    const parsed = createConversationSchema.parse(body);
    const conversation = await createConversation(ctx, parsed);
    return NextResponse.json({ conversation }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
