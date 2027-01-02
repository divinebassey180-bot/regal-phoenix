import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireWorkspaceContext } from "@/server/auth/context";
import { handleApiError } from "@/server/http/api-response";
import {
  ensureOrRenewGmailWatch,
  listWatchSubscriptions,
  stopEmailAccountWatch,
  syncAccountInboxPersistent,
} from "@/server/email/inbox-monitor";
import {
  GmailProviderError,
  GoogleOAuthConfigError,
  GoogleOAuthScopeError,
} from "@/server/email/gmail-adapter";

const watchActionSchema = z.object({
  action: z.enum(["enable_or_renew", "stop", "sync_now"]),
  emailAccountId: z.string().uuid(),
  maxResults: z.number().int().min(1).max(30).optional().default(15),
});

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ orgSlug: string }> }
) {
  try {
    const { orgSlug } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug);

    const [subscriptions, pushEventsRes] = await Promise.all([
      listWatchSubscriptions(ctx),
      ctx.supabase
        .from("gmail_push_events")
        .select("*")
        .eq("organisation_id", ctx.organisation.id)
        .order("received_at", { ascending: false })
        .limit(20),
    ]);

    return NextResponse.json({
      subscriptions,
      pushEvents: pushEventsRes.data ?? [],
      pubsubConfigured: Boolean(process.env.GMAIL_PUBSUB_TOPIC),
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
    const ctx = await requireWorkspaceContext(orgSlug, "campaigns.manage");
    const body = await request.json();
    const parsed = watchActionSchema.parse(body);

    if (parsed.action === "enable_or_renew") {
      const subscription = await ensureOrRenewGmailWatch({
        ctx,
        emailAccountId: parsed.emailAccountId,
      });
      return NextResponse.json({ subscription });
    }

    if (parsed.action === "stop") {
      const subscription = await stopEmailAccountWatch({
        ctx,
        emailAccountId: parsed.emailAccountId,
      });
      return NextResponse.json({ subscription });
    }

    const syncResult = await syncAccountInboxPersistent({
      ctx,
      emailAccountId: parsed.emailAccountId,
      maxResults: parsed.maxResults,
    });
    const subscriptions = await listWatchSubscriptions(ctx);
    return NextResponse.json({ syncResult, subscriptions });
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
