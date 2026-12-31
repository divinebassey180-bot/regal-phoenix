import { NextResponse, type NextRequest } from "next/server";
import { requireWorkspaceContext } from "@/server/auth/context";
import {
  exchangeGoogleCodeForTokens,
  getGoogleUserEmail,
  GMAIL_OAUTH_SCOPES,
  resolveGoogleRedirectUri,
} from "@/server/email/gmail-adapter";
import { recordAuditLog } from "@/server/security/audit";
import { decryptSecret, encryptSecret } from "@/server/security/crypto";

interface OAuthStatePayload {
  nonce: string;
  orgSlug: string;
  organisationId: string;
  userId: string;
  scopes?: string[];
  createdAt: number;
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const stateParam = request.nextUrl.searchParams.get("state");
  const providerError = request.nextUrl.searchParams.get("error");
  const cookieNonce = request.cookies.get("google_oauth_nonce")?.value;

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

  const campaignPath = `/workspace/${encodeURIComponent(payload.orgSlug)}/campaigns`;

  if (providerError) {
    const res = NextResponse.redirect(
      new URL(
        `${campaignPath}?oauth_error=${encodeURIComponent(providerError)}`,
        request.nextUrl.origin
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
    const ctx = await requireWorkspaceContext(payload.orgSlug, "campaigns.manage");
    if (ctx.user.id !== payload.userId || ctx.organisation.id !== payload.organisationId) {
      return NextResponse.json(
        { error: "OAuth state does not match the signed-in user or organisation." },
        { status: 403 }
      );
    }

    const redirectUri = resolveGoogleRedirectUri(request.nextUrl.origin);
    const tokens = await exchangeGoogleCodeForTokens({ code, redirectUri });
    const emailAddress = await getGoogleUserEmail(tokens.access_token);
    const scopes = tokens.scope
      ? tokens.scope.split(/\s+/).filter(Boolean)
      : payload.scopes ?? GMAIL_OAUTH_SCOPES;

    const { data: existing } = await ctx.supabase
      .from("email_accounts")
      .select("id")
      .eq("organisation_id", ctx.organisation.id)
      .eq("user_id", ctx.user.id)
      .eq("provider", "gmail")
      .eq("email_address", emailAddress)
      .maybeSingle();

    let accountId: string;
    if (existing) {
      accountId = existing.id;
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
        throw new Error(insErr?.message || "Failed to save email account.");
      }
      accountId = created.id;
    }

    const encryptedTokens = encryptSecret(JSON.stringify(tokens));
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

    await recordAuditLog(ctx.supabase, {
      organisationId: ctx.organisation.id,
      actorUserId: ctx.user.id,
      eventType: "email_account.connected",
      resourceType: "email_account",
      resourceId: accountId,
      details: { provider: "gmail", email_address: emailAddress },
    });

    const res = NextResponse.redirect(
      new URL(`${campaignPath}?oauth=connected`, request.nextUrl.origin)
    );
    res.cookies.delete("google_oauth_nonce");
    return res;
  } catch (err) {
    const message = err instanceof Error ? err.message : "OAuth callback failed";
    const res = NextResponse.redirect(
      new URL(
        `${campaignPath}?oauth_error=${encodeURIComponent(message)}`,
        request.nextUrl.origin
      )
    );
    res.cookies.delete("google_oauth_nonce");
    return res;
  }
}
