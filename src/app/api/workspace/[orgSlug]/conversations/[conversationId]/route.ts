import { NextResponse, type NextRequest } from "next/server";
import { requireWorkspaceContext } from "@/server/auth/context";
import { handleApiError } from "@/server/http/api-response";
import { sendMessageSchema } from "@/lib/validation/phase3";
import {
  getConversationWithMessages,
  sendConversationMessage,
} from "@/server/conversations/service";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ orgSlug: string; conversationId: string }> }
) {
  try {
    const { orgSlug, conversationId } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug);
    const data = await getConversationWithMessages(ctx, conversationId);
    return NextResponse.json(data);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ orgSlug: string; conversationId: string }> }
) {
  try {
    const { orgSlug, conversationId } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug);
    const body = await request.json();
    const parsed = sendMessageSchema.parse(body);
    const result = await sendConversationMessage(
      ctx,
      conversationId,
      parsed,
      request.signal
    );
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
