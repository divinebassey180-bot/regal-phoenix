import { NextResponse, type NextRequest } from "next/server";
import { requireWorkspaceContext } from "@/server/auth/context";
import { handleApiError } from "@/server/http/api-response";
import { createCampaignSchema } from "@/lib/validation/phase5";
import {
  createCampaign,
  listCampaigns,
  listEmailAccounts,
} from "@/server/campaigns/service";
import {
  getGoogleOAuthConfigSummary,
  resolveRequestOrigin,
} from "@/server/email/google-oauth";
import { getLarkAdapter } from "@/server/integrations/lark";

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
    const [campaigns, emailAccounts, googleOAuth, larkStatus] =
      await Promise.all([
        listCampaigns(ctx),
        listEmailAccounts(ctx),
        getGoogleOAuthConfigSummary({
          supabase: ctx.supabase,
          organisationId: ctx.organisation.id,
          origin,
        }),
        getLarkAdapter().getStatus(ctx.organisation.id),
      ]);
    return NextResponse.json({
      campaigns,
      emailAccounts,
      googleOAuth,
      larkStatus,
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
    const parsed = createCampaignSchema.parse(body);
    const result = await createCampaign(ctx, parsed);
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
