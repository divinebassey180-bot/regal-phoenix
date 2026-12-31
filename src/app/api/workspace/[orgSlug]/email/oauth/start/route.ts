import { NextResponse, type NextRequest } from "next/server";
import { requireWorkspaceContext } from "@/server/auth/context";
import { handleApiError } from "@/server/http/api-response";
import {
  buildGoogleOAuthUrlWithClient,
  GOOGLE_WORKSPACE_SCOPES,
  GoogleOAuthConfigError,
  resolveGoogleOAuthCredentials,
  resolveGoogleRedirectUri,
  resolveRequestOrigin,
} from "@/server/email/google-oauth";
import { encryptSecret, generateSecureToken } from "@/server/security/crypto";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ orgSlug: string }> }
) {
  try {
    const { orgSlug } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug, "campaigns.manage");
    const origin = resolveRequestOrigin(
      request.headers,
      request.nextUrl.origin
    );

    let creds;
    try {
      creds = await resolveGoogleOAuthCredentials({
        supabase: ctx.supabase,
        organisationId: ctx.organisation.id,
      });
    } catch (err) {
      if (err instanceof GoogleOAuthConfigError) {
        return NextResponse.json(
          {
            error: err.message,
            missing: err.missing,
            redirectUri: resolveGoogleRedirectUri(origin),
          },
          { status: 422 }
        );
      }
      throw err;
    }

    const redirectUri = resolveGoogleRedirectUri(
      origin,
      creds.redirectUriOverride
    );

    const requestedReturn = request.nextUrl.searchParams.get("returnTo");
    const returnTo =
      requestedReturn === "reports"
        ? `/workspace/${encodeURIComponent(orgSlug)}/reports`
        : `/workspace/${encodeURIComponent(orgSlug)}/campaigns`;

    const nonce = generateSecureToken(24);
    const statePayload = JSON.stringify({
      nonce,
      orgSlug,
      organisationId: ctx.organisation.id,
      userId: ctx.user.id,
      redirectUri,
      returnTo,
      scopes: GOOGLE_WORKSPACE_SCOPES,
      createdAt: Date.now(),
    });
    const encryptedState = encryptSecret(statePayload);

    const authUrl = buildGoogleOAuthUrlWithClient({
      clientId: creds.clientId,
      state: encryptedState,
      redirectUri,
      scopes: GOOGLE_WORKSPACE_SCOPES,
      loginHint: ctx.user.email ?? undefined,
    });

    const format = request.nextUrl.searchParams.get("format");
    const response =
      format === "json"
        ? NextResponse.json({ authUrl, redirectUri })
        : NextResponse.redirect(authUrl);

    response.cookies.set("google_oauth_nonce", nonce, {
      httpOnly: true,
      sameSite: "lax",
      secure: origin.startsWith("https://"),
      path: "/",
      maxAge: 600,
    });

    return response;
  } catch (err) {
    return handleApiError(err);
  }
}
