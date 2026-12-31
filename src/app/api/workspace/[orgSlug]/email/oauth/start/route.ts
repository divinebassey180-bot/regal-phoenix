import { NextResponse, type NextRequest } from "next/server";
import { requireWorkspaceContext } from "@/server/auth/context";
import { handleApiError } from "@/server/http/api-response";
import {
  buildGoogleOAuthUrl,
  getGoogleOAuthReadiness,
  GMAIL_OAUTH_SCOPES,
} from "@/server/email/gmail-adapter";
import { encryptSecret, generateSecureToken } from "@/server/security/crypto";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ orgSlug: string }> }
) {
  try {
    const { orgSlug } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug, "campaigns.manage");

    const readiness = getGoogleOAuthReadiness(request.nextUrl.origin);
    if (!readiness.configured) {
      return NextResponse.json(
        {
          error: `Google OAuth credentials are not configured (${readiness.missing.join(", ")}).`,
          readiness,
        },
        { status: 422 }
      );
    }

    const nonce = generateSecureToken(24);
    const statePayload = JSON.stringify({
      nonce,
      orgSlug,
      organisationId: ctx.organisation.id,
      userId: ctx.user.id,
      scopes: GMAIL_OAUTH_SCOPES,
      createdAt: Date.now(),
    });
    const encryptedState = encryptSecret(statePayload);

    const authUrl = buildGoogleOAuthUrl({
      state: encryptedState,
      redirectUri: readiness.redirectUri,
      scopes: GMAIL_OAUTH_SCOPES,
      loginHint: ctx.user.email ?? undefined,
    });

    const format = request.nextUrl.searchParams.get("format");
    const response =
      format === "json"
        ? NextResponse.json({ authUrl, readiness })
        : NextResponse.redirect(authUrl);

    response.cookies.set("google_oauth_nonce", nonce, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 600,
    });

    return response;
  } catch (err) {
    return handleApiError(err);
  }
}
