import { NextResponse } from "next/server";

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
    process.env.GOOGLE_OAUTH_CLIENT_ID && process.env.GOOGLE_OAUTH_CLIENT_SECRET
  );
  const tavilyConfigured = Boolean(process.env.TAVILY_API_KEY);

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
