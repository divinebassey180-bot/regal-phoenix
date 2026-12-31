import { NextResponse, type NextRequest } from "next/server";
import { requireWorkspaceContext } from "@/server/auth/context";
import { handleApiError } from "@/server/http/api-response";
import { updateMemberSchema } from "@/lib/validation/phase1";
import {
  listOrganisationMembersAndRoles,
  updateOrganisationMember,
} from "@/server/tenancy/service";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ orgSlug: string }> }
) {
  try {
    const { orgSlug } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug);
    const data = await listOrganisationMembersAndRoles(ctx);
    return NextResponse.json(data);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ orgSlug: string }> }
) {
  try {
    const { orgSlug } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug, "members.manage");
    const body = await request.json();
    const parsed = updateMemberSchema.parse(body);
    await updateOrganisationMember(ctx, parsed);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
