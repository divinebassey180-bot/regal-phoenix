import { NextResponse, type NextRequest } from "next/server";
import { requireWorkspaceContext } from "@/server/auth/context";
import { handleApiError } from "@/server/http/api-response";
import { updateOrganisationSettingsSchema } from "@/lib/validation/phase1";
import {
  listOrganisationAuditLogs,
  updateOrganisationSettings,
} from "@/server/tenancy/service";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ orgSlug: string }> }
) {
  try {
    const { orgSlug } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug, "audit.view");
    const auditLogs = await listOrganisationAuditLogs(ctx, 50);
    return NextResponse.json({
      organisation: ctx.organisation,
      auditLogs,
    });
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
    const ctx = await requireWorkspaceContext(orgSlug, "org.manage");
    const body = await request.json();
    const parsed = updateOrganisationSettingsSchema.parse(body);
    const organisation = await updateOrganisationSettings(ctx, parsed);
    return NextResponse.json({ organisation });
  } catch (err) {
    return handleApiError(err);
  }
}
