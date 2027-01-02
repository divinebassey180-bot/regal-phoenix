import { NextResponse, type NextRequest } from "next/server";
import {
  createAdminSupabaseClient,
  hasServiceRoleKeyConfigured,
} from "@/lib/supabase/admin";
import { decodePubSubPushNotification } from "@/server/email/gmail-adapter";
import { processGmailPubSubPush } from "@/server/email/inbox-monitor";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const expectedToken = process.env.GMAIL_PUBSUB_VERIFICATION_TOKEN;
  if (!expectedToken || expectedToken.length < 16) {
    return NextResponse.json(
      {
        error:
          "GMAIL_PUBSUB_VERIFICATION_TOKEN (>= 16 chars) is not configured; Pub/Sub webhook is disabled.",
      },
      { status: 503 }
    );
  }

  const queryToken = request.nextUrl.searchParams.get("token");
  const headerToken = request.headers.get("x-pubsub-token");
  const authHeader = request.headers.get("authorization");
  const bearerToken = authHeader?.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : null;

  if (
    queryToken !== expectedToken &&
    headerToken !== expectedToken &&
    bearerToken !== expectedToken
  ) {
    return NextResponse.json({ error: "Unauthorized Pub/Sub push" }, { status: 401 });
  }

  if (!hasServiceRoleKeyConfigured()) {
    return NextResponse.json(
      {
        error:
          "Service-role key is required to ingest background Gmail push notifications.",
      },
      { status: 503 }
    );
  }

  try {
    const rawBody = await request.json();
    const decoded = decodePubSubPushNotification(rawBody);
    const adminSupabase = createAdminSupabaseClient();
    const result = await processGmailPubSubPush({
      supabase: adminSupabase,
      payload: decoded,
    });

    // Return 200 ACK so Cloud Pub/Sub marks delivery complete
    return NextResponse.json({ ok: true, ...result }, { status: 200 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to process Gmail push notification.";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
