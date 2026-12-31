import { NextResponse, type NextRequest } from "next/server";
import { requireWorkspaceContext } from "@/server/auth/context";
import { handleApiError } from "@/server/http/api-response";
import { outreachMessageActionSchema } from "@/lib/validation/phase5";
import {
  approveOutreachMessage,
  editOutreachDraft,
  pushOutreachDraftToGmail,
  sendOutreachMessageConfirmed,
} from "@/server/campaigns/service";
import {
  GmailProviderError,
  GoogleOAuthConfigError,
  GoogleOAuthScopeError,
} from "@/server/email/gmail-adapter";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ orgSlug: string; messageId: string }> }
) {
  try {
    const { orgSlug, messageId } = await context.params;
    const body = await request.json();
    const parsed = outreachMessageActionSchema.parse(body);

    if (parsed.action === "edit") {
      const ctx = await requireWorkspaceContext(orgSlug, "campaigns.manage");
      const message = await editOutreachDraft(ctx, messageId, {
        subject: parsed.subject,
        bodyText: parsed.bodyText,
        recipientEmail: parsed.recipientEmail,
      });
      return NextResponse.json({ message });
    }

    if (parsed.action === "approve") {
      const ctx = await requireWorkspaceContext(orgSlug, "campaigns.send");
      const message = await approveOutreachMessage(ctx, messageId);
      return NextResponse.json({ message });
    }

    if (parsed.action === "push_gmail_draft") {
      const ctx = await requireWorkspaceContext(orgSlug, "campaigns.manage");
      const message = await pushOutreachDraftToGmail(
        ctx,
        messageId,
        parsed.emailAccountId
      );
      return NextResponse.json({ message });
    }

    const ctx = await requireWorkspaceContext(orgSlug, "campaigns.send");
    const result = await sendOutreachMessageConfirmed(ctx, messageId, {
      emailAccountId: parsed.emailAccountId,
      confirm_send: parsed.confirm_send,
      idempotency_key: parsed.idempotency_key,
    });
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof GoogleOAuthConfigError) {
      return NextResponse.json(
        { error: err.message, missing: err.missing },
        { status: 422 }
      );
    }
    if (err instanceof GoogleOAuthScopeError) {
      return NextResponse.json(
        { error: err.message, missingScopes: err.missingScopes },
        { status: 403 }
      );
    }
    if (err instanceof GmailProviderError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return handleApiError(err);
  }
}
