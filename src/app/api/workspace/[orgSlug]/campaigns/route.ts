import { NextResponse, type NextRequest } from "next/server";
import { requireWorkspaceContext } from "@/server/auth/context";
import { handleApiError } from "@/server/http/api-response";
import { createCampaignSchema } from "@/lib/validation/phase5";
import {
  createCampaign,
  listCampaigns,
  listEmailAccounts,
} from "@/server/campaigns/service";
import { getGoogleOAuthReadiness } from "@/server/email/gmail-adapter";
import { getLarkAdapter } from "@/server/integrations/lark";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ orgSlug: string }> }
) {
  try {
    const { orgSlug } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug);
    const [campaigns, emailAccounts, larkStatus] = await Promise.all([
      listCampaigns(ctx),
      listEmailAccounts(ctx),
      getLarkAdapter().getStatus(ctx.organisation.id),
    ]);
    return NextResponse.json({
      campaigns,
      emailAccounts,
      googleOAuth: getGoogleOAuthReadiness(request.nextUrl.origin),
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
