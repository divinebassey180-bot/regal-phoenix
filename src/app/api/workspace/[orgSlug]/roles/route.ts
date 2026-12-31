import { NextResponse, type NextRequest } from "next/server";
import { requireWorkspaceContext } from "@/server/auth/context";
import { handleApiError } from "@/server/http/api-response";
import { createRoleSchema, updateRoleSchema } from "@/lib/validation/phase1";
import { createCustomRole, updateCustomRole } from "@/server/tenancy/service";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ orgSlug: string }> }
) {
  try {
    const { orgSlug } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug, "roles.manage");
    const body = await request.json();
    const parsed = createRoleSchema.parse(body);
    const role = await createCustomRole(ctx, parsed);
    return NextResponse.json({ role }, { status: 201 });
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
    const ctx = await requireWorkspaceContext(orgSlug, "roles.manage");
    const body = await request.json();
    const parsed = updateRoleSchema.parse(body);
    const role = await updateCustomRole(ctx, parsed);
    return NextResponse.json({ role });
  } catch (err) {
    return handleApiError(err);
  }
}
