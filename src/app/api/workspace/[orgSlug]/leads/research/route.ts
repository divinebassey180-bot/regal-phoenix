import { NextResponse, type NextRequest } from "next/server";
import { requireWorkspaceContext } from "@/server/auth/context";
import { handleApiError } from "@/server/http/api-response";
import { researchLeadsSchema } from "@/lib/validation/phase4";
import { researchAndIngestLeads } from "@/server/leads/service";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ orgSlug: string }> }
) {
  try {
    const { orgSlug } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug, "leads.manage");
    const body = await request.json();
    const parsed = researchLeadsSchema.parse(body);
    const result = await researchAndIngestLeads(ctx, parsed);
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
