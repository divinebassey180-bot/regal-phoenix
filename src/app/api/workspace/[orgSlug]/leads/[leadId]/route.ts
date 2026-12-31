import { NextResponse, type NextRequest } from "next/server";
import { requireWorkspaceContext } from "@/server/auth/context";
import { handleApiError } from "@/server/http/api-response";
import { updateLeadStatusSchema } from "@/lib/validation/phase4";
import {
  deleteLead,
  getLeadDetails,
  updateLeadStatus,
} from "@/server/leads/service";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ orgSlug: string; leadId: string }> }
) {
  try {
    const { orgSlug, leadId } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug);
    const details = await getLeadDetails(ctx, leadId);
    return NextResponse.json(details);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ orgSlug: string; leadId: string }> }
) {
  try {
    const { orgSlug, leadId } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug, "leads.manage");
    const body = await request.json();
    const parsed = updateLeadStatusSchema.parse(body);
    const lead = await updateLeadStatus(ctx, leadId, parsed.verification_status);
    return NextResponse.json({ lead });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ orgSlug: string; leadId: string }> }
) {
  try {
    const { orgSlug, leadId } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug, "leads.manage");
    await deleteLead(ctx, leadId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
