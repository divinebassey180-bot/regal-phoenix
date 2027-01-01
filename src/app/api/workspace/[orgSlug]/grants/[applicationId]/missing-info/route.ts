import { NextResponse, type NextRequest } from "next/server";
import { requireWorkspaceContext } from "@/server/auth/context";
import { handleApiError } from "@/server/http/api-response";
import { resolveMissingInfoSchema } from "@/lib/validation/phase7";
import { resolveMissingInformation } from "@/server/grants/service";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ orgSlug: string; applicationId: string }> }
) {
  try {
    const { orgSlug, applicationId } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug, "grants.manage");
    const body = await request.json();
    const parsed = resolveMissingInfoSchema.parse(body);

    const item = await resolveMissingInformation(ctx, applicationId, {
      missingInfoId: parsed.missingInfoId,
      resolutionType: parsed.resolutionType,
      userResponse: parsed.userResponse,
      reusableWithinApp: parsed.reusableWithinApp,
    });

    return NextResponse.json({ missingInfo: item });
  } catch (err) {
    return handleApiError(err);
  }
}
