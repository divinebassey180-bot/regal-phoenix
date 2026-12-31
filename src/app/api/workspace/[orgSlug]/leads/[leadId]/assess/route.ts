import { NextResponse, type NextRequest } from "next/server";
import { requireWorkspaceContext } from "@/server/auth/context";
import { handleApiError } from "@/server/http/api-response";
import { assessLeadSchema } from "@/lib/validation/phase4";
import { assessLeadCompatibility } from "@/server/leads/service";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ orgSlug: string; leadId: string }> }
) {
  try {
    const { orgSlug, leadId } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug, "leads.manage");
    const body = await request.json();
    const parsed = assessLeadSchema.parse(body);
    const assessment = await assessLeadCompatibility(ctx, leadId, parsed);
    return NextResponse.json({ assessment }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
