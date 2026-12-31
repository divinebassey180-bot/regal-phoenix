import { NextResponse, type NextRequest } from "next/server";
import { requireWorkspaceContext } from "@/server/auth/context";
import { getGoogleUserEmail } from "@/server/email/gmail-adapter";
import {
  exchangeGoogleCodeForTokens,
  GOOGLE_WORKSPACE_SCOPES,
  resolveGoogleRedirectUri,
  resolveRequestOrigin,
} from "@/server/email/google-oauth";
import { recordAuditLog } from "@/server/security/audit";
import { decryptSecret, encryptSecret } from "@/server/security/crypto";

interface OAuthStatePayload {
  nonce: string;
  orgSlug: string;
  organisationId: string;
  userId: string;
  redirectUri?: string;
  returnTo?: string;
  scopes?: string[];
  createdAt: number;
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const stateParam = request.nextUrl.searchParams.get("state");
  const providerError = request.nextUrl.searchParams.get("error");
  const cookieNonce = request.cookies.get("google_oauth_nonce")?.value;
  const origin = resolveRequestOrigin(
    request.headers,
    request.nextUrl.origin
  );

  if (!stateParam) {
    return NextResponse.json(
      { error: "Missing OAuth state parameter." },
      { status: 400 }
    );
  }

  let payload: OAuthStatePayload;
  try {
    payload = JSON.parse(decryptSecret(stateParam)) as OAuthStatePayload;
  } catch {
    return NextResponse.json(
      { error: "Invalid or tampered OAuth state." },
      { status: 400 }
    );
  }

  if (
    !cookieNonce ||
    cookieNonce !== payload.nonce ||
    Date.now() - payload.createdAt > 10 * 60 * 1000
  ) {
    return NextResponse.json(
      { error: "OAuth state expired or nonce verification failed." },
      { status: 403 }
    );
  }

  const fallbackPath = `/workspace/${encodeURIComponent(payload.orgSlug)}/campaigns`;
  const returnPath =
    payload.returnTo &&
    payload.returnTo.startsWith(`/workspace/${encodeURIComponent(payload.orgSlug)}`)
      ? payload.returnTo
      : fallbackPath;

  if (providerError) {
    const res = NextResponse.redirect(
      new URL(
        `${returnPath}?oauth_error=${encodeURIComponent(providerError)}`,
        origin
      )
    );
    res.cookies.delete("google_oauth_nonce");
    return res;
  }

  if (!code) {
    return NextResponse.json(
      { error: "Missing authorization code from Google." },
      { status: 400 }
    );
  }

  try {
    const ctx = await requireWorkspaceContext(
      payload.orgSlug,
      "campaigns.manage"
    );
    if (
      ctx.user.id !== payload.userId ||
      ctx.organisation.id !== payload.organisationId
    ) {
      return NextResponse.json(
        {
          error:
            "OAuth state does not match the signed-in user or organisation.",
        },
        { status: 403 }
      );
    }

    const redirectUri =
      payload.redirectUri || resolveGoogleRedirectUri(origin);
    const tokens = await exchangeGoogleCodeForTokens({
      code,
      redirectUri,
      supabase: ctx.supabase,
      organisationId: ctx.organisation.id,
    });
    const emailAddress = await getGoogleUserEmail(tokens.access_token);
    const scopes = tokens.scope
      ? tokens.scope.split(/\s+/).filter(Boolean)
      : payload.scopes ?? GOOGLE_WORKSPACE_SCOPES;

    const { data: existing } = await ctx.supabase
      .from("email_accounts")
      .select("id")
      .eq("organisation_id", ctx.organisation.id)
      .eq("user_id", ctx.user.id)
      .eq("provider", "gmail")
      .eq("email_address", emailAddress)
      .maybeSingle();

    let accountId: string;
    let preservedRefreshToken: string | undefined;

    if (existing) {
      accountId = existing.id;
      const { data: prevSec } = await ctx.supabase
        .from("email_account_secrets")
        .select("encrypted_tokens")
        .eq("email_account_id", accountId)
        .maybeSingle();
      if (prevSec?.encrypted_tokens) {
        try {
          const parsedPrev = JSON.parse(
            decryptSecret(prevSec.encrypted_tokens)
          ) as { refresh_token?: string };
          preservedRefreshToken = parsedPrev.refresh_token;
        } catch {
          // Ignore malformed legacy payload
        }
      }

      const { error: updErr } = await ctx.supabase
        .from("email_accounts")
        .update({
          scopes,
          status: "connected",
          token_expires_at: tokens.expires_at ?? null,
          last_error: null,
        })
        .eq("id", accountId);
      if (updErr) throw new Error(updErr.message);
    } else {
      const { data: created, error: insErr } = await ctx.supabase
        .from("email_accounts")
        .insert({
          organisation_id: ctx.organisation.id,
          user_id: ctx.user.id,
          provider: "gmail",
          email_address: emailAddress,
          scopes,
          status: "connected",
          token_expires_at: tokens.expires_at ?? null,
        })
        .select("id")
        .single();
      if (insErr || !created) {
        throw new Error(insErr?.message || "Failed to save Google account.");
      }
      accountId = created.id;
    }

    const mergedTokens = {
      ...tokens,
      refresh_token: tokens.refresh_token ?? preservedRefreshToken,
    };

    const encryptedTokens = encryptSecret(JSON.stringify(mergedTokens));
    const { error: secErr } = await ctx.supabase
      .from("email_account_secrets")
      .upsert(
        {
          email_account_id: accountId,
          organisation_id: ctx.organisation.id,
          user_id: ctx.user.id,
          encrypted_tokens: encryptedTokens,
        },
        { onConflict: "email_account_id" }
      );
    if (secErr) throw new Error(secErr.message);

    // Sync integration readiness status for gmail and google_sheets
    const now = new Date().toISOString();
    await ctx.supabase.from("organisation_integrations").upsert(
      [
        {
          organisation_id: ctx.organisation.id,
          provider: "gmail",
          status: "connected",
          config: { connected_email: emailAddress },
          last_verified_at: now,
          last_error: null,
          updated_by: ctx.user.id,
        },
        {
          organisation_id: ctx.organisation.id,
          provider: "google_sheets",
          status: scopes.some((s) => s.includes("spreadsheets"))
            ? "connected"
            : "disconnected",
          config: { connected_email: emailAddress },
          last_verified_at: now,
          last_error: null,
          updated_by: ctx.user.id,
        },
      ],
      { onConflict: "organisation_id,provider" }
    );

    await recordAuditLog(ctx.supabase, {
      organisationId: ctx.organisation.id,
      actorUserId: ctx.user.id,
      eventType: "google_oauth.connected",
      resourceType: "email_account",
      resourceId: accountId,
      details: {
        provider: "google",
        email_address: emailAddress,
        has_refresh_token: Boolean(mergedTokens.refresh_token),
        scopes,
      },
    });

    const res = NextResponse.redirect(
      new URL(`${returnPath}?oauth=connected`, origin)
    );
    res.cookies.delete("google_oauth_nonce");
    return res;
  } catch (err) {
    const message = err instanceof Error ? err.message : "OAuth callback failed";
    const res = NextResponse.redirect(
      new URL(
        `${returnPath}?oauth_error=${encodeURIComponent(message)}`,
        origin
      )
    );
    res.cookies.delete("google_oauth_nonce");
    return res;
  }
}
