import { NextResponse, type NextRequest } from "next/server";
import { requireWorkspaceContext } from "@/server/auth/context";
import { handleApiError } from "@/server/http/api-response";
import { campaignActionSchema } from "@/lib/validation/phase5";
import {
  assignLeadsToCampaign,
  generateOutreachDraft,
  getCampaignDetail,
} from "@/server/campaigns/service";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ orgSlug: string; campaignId: string }> }
) {
  try {
    const { orgSlug, campaignId } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug);
    const detail = await getCampaignDetail(ctx, campaignId);
    return NextResponse.json(detail);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ orgSlug: string; campaignId: string }> }
) {
  try {
    const { orgSlug, campaignId } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug, "campaigns.manage");
    const body = await request.json();
    const parsed = campaignActionSchema.parse(body);

    if (parsed.action === "assign_leads") {
      const assigned = await assignLeadsToCampaign(ctx, campaignId, {
        leadIds: parsed.leadIds,
        initialStageKey: parsed.initialStageKey,
      });
      return NextResponse.json({ assigned }, { status: 201 });
    }

    const message = await generateOutreachDraft(ctx, campaignId, {
      campaignLeadId: parsed.campaignLeadId,
      emailAccountId: parsed.emailAccountId,
      writingProfileId: parsed.writingProfileId,
      instructions: parsed.instructions,
    });
    return NextResponse.json({ message }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
