import { NextResponse } from "next/server";
import { hasServiceRoleKeyConfigured } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const geminiConfigured = Boolean(process.env.GEMINI_API_KEY);
  const encryptionKeyConfigured = Boolean(
    process.env.OAUTH_TOKEN_ENCRYPTION_KEY &&
      process.env.OAUTH_TOKEN_ENCRYPTION_KEY.length >= 16
  );
  const googleOAuthEnvConfigured = Boolean(
    process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
  );
  const tavilyConfigured = Boolean(process.env.TAVILY_API_KEY);
  const searchConfigured = Boolean(
    process.env.TAVILY_API_KEY ||
      process.env.SERPER_API_KEY ||
      process.env.GEMINI_API_KEY
  );
  const serviceRoleConfigured = hasServiceRoleKeyConfigured();
  const cronSecretConfigured = Boolean(
    process.env.CRON_SECRET && process.env.CRON_SECRET.length >= 16
  );
  const gmailPubSubConfigured = Boolean(
    process.env.GMAIL_PUBSUB_TOPIC &&
      process.env.GMAIL_PUBSUB_VERIFICATION_TOKEN &&
      process.env.GMAIL_PUBSUB_VERIFICATION_TOKEN.length >= 16
  );

  let supabaseReachable = false;
  if (supabaseUrl && supabaseAnonKey) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3500);
      const res = await fetch(`${supabaseUrl}/rest/v1/`, {
        method: "GET",
        headers: {
          apikey: supabaseAnonKey,
        },
        signal: controller.signal,
        cache: "no-store",
      });
      clearTimeout(timeout);
      supabaseReachable = res.ok || res.status === 401 || res.status === 404;
    } catch {
      supabaseReachable = false;
    }
  }

  const healthy =
    Boolean(supabaseUrl && supabaseAnonKey) &&
    supabaseReachable &&
    geminiConfigured &&
    encryptionKeyConfigured;

  return NextResponse.json(
    {
      ok: healthy,
      status: healthy ? "healthy" : "degraded",
      timestamp: new Date().toISOString(),
      checks: {
        supabaseConfigured: Boolean(supabaseUrl && supabaseAnonKey),
        supabaseReachable,
        geminiConfigured,
        encryptionKeyConfigured,
        googleOAuthEnvConfigured,
        tavilyConfigured,
        searchConfigured,
        serviceRoleConfigured,
        cronSecretConfigured,
        gmailPubSubConfigured,
      },
    },
    {
      status: healthy ? 200 : 503,
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
