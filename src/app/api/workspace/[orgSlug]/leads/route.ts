import { NextResponse, type NextRequest } from "next/server";
import { requireWorkspaceContext } from "@/server/auth/context";
import { handleApiError } from "@/server/http/api-response";
import { createManualLeadSchema } from "@/lib/validation/phase4";
import { createOrMergeManualLead, listLeads } from "@/server/leads/service";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ orgSlug: string }> }
) {
  try {
    const { orgSlug } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug);
    const projectId = request.nextUrl.searchParams.get("project_id");
    const status = request.nextUrl.searchParams.get("status");
    const leads = await listLeads(ctx, { projectId, status });
    return NextResponse.json({ leads });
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
    const ctx = await requireWorkspaceContext(orgSlug, "leads.manage");
    const body = await request.json();
    const parsed = createManualLeadSchema.parse(body);
    const result = await createOrMergeManualLead(ctx, parsed);
    return NextResponse.json(result, {
      status: result.merged ? 200 : 201,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
