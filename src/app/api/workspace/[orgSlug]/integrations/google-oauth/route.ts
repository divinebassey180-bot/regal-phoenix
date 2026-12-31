import { NextResponse, type NextRequest } from "next/server";
import { requireWorkspaceContext } from "@/server/auth/context";
import { handleApiError } from "@/server/http/api-response";
import { upsertGoogleOAuthConfigSchema } from "@/lib/validation/phase6";
import {
  deleteOrgGoogleOAuthConfig,
  getGoogleOAuthConfigSummary,
  GMAIL_REQUIRED_SCOPES,
  hasGoogleScopes,
  resolveRequestOrigin,
  SHEETS_REQUIRED_SCOPES,
  upsertOrgGoogleOAuthConfig,
} from "@/server/email/google-oauth";
import { listEmailAccounts } from "@/server/campaigns/service";
import { recordAuditLog } from "@/server/security/audit";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ orgSlug: string }> }
) {
  try {
    const { orgSlug } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug);
    const origin = resolveRequestOrigin(
      request.headers,
      request.nextUrl.origin
    );

    const [summary, accounts] = await Promise.all([
      getGoogleOAuthConfigSummary({
        supabase: ctx.supabase,
        organisationId: ctx.organisation.id,
        origin,
      }),
      listEmailAccounts(ctx),
    ]);

    return NextResponse.json({
      oauth: summary,
      accounts: accounts.map((a) => ({
        ...a,
        hasGmailScope: hasGoogleScopes(a.scopes, GMAIL_REQUIRED_SCOPES),
        hasSheetsScope: hasGoogleScopes(a.scopes, SHEETS_REQUIRED_SCOPES),
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ orgSlug: string }> }
) {
  try {
    const { orgSlug } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug, "org.manage");
    const body = await request.json();
    const parsed = upsertGoogleOAuthConfigSchema.parse(body);
    const oauth = await upsertOrgGoogleOAuthConfig(ctx, parsed);
    return NextResponse.json({ oauth });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ orgSlug: string }> }
) {
  try {
    const { orgSlug } = await context.params;
    const emailAccountId = request.nextUrl.searchParams.get("emailAccountId");

    if (emailAccountId) {
      const ctx = await requireWorkspaceContext(orgSlug, "campaigns.manage");
      const { error } = await ctx.supabase
        .from("email_accounts")
        .delete()
        .eq("id", emailAccountId)
        .eq("organisation_id", ctx.organisation.id)
        .eq("user_id", ctx.user.id);
      if (error) throw new Error(error.message);

      await recordAuditLog(ctx.supabase, {
        organisationId: ctx.organisation.id,
        actorUserId: ctx.user.id,
        eventType: "google_oauth.account_disconnected",
        resourceType: "email_account",
        resourceId: emailAccountId,
      });

      return NextResponse.json({ disconnected: true });
    }

    const ctx = await requireWorkspaceContext(orgSlug, "org.manage");
    await deleteOrgGoogleOAuthConfig(ctx);
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
