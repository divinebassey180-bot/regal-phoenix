import { NextResponse, type NextRequest } from "next/server";
import { requireWorkspaceContext } from "@/server/auth/context";
import { handleApiError } from "@/server/http/api-response";
import { inboundEmailActionSchema } from "@/lib/validation/phase5";
import { processInboundEmail } from "@/server/campaigns/service";
import { syncAccountInboxPersistent } from "@/server/email/inbox-monitor";
import {
  GmailProviderError,
  GoogleOAuthConfigError,
  GoogleOAuthScopeError,
} from "@/server/email/gmail-adapter";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ orgSlug: string }> }
) {
  try {
    const { orgSlug } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug, "campaigns.manage");
    const body = await request.json();
    const parsed = inboundEmailActionSchema.parse(body);

    if (parsed.mode === "sync_gmail") {
      const result = await syncAccountInboxPersistent({
        ctx,
        emailAccountId: parsed.emailAccountId,
        maxResults: parsed.maxResults,
      });
      return NextResponse.json(result);
    }

    const result = await processInboundEmail(ctx, {
      fromEmail: parsed.fromEmail,
      subject: parsed.subject,
      bodyText: parsed.bodyText,
      campaignId: parsed.campaignId,
      leadId: parsed.leadId,
      emailAccountId: parsed.emailAccountId,
      gmailMessageId: parsed.gmailMessageId,
      gmailThreadId: parsed.gmailThreadId,
    });
    return NextResponse.json(result, { status: 201 });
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
