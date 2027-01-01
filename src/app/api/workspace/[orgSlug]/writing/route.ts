import { NextResponse, type NextRequest } from "next/server";
import { requireWorkspaceContext } from "@/server/auth/context";
import { handleApiError } from "@/server/http/api-response";
import {
  correspondenceTypes,
  createWritingProfileSchema,
} from "@/lib/validation/phase8";
import {
  createWritingProfile,
  listWritingProfiles,
  resolveWritingStyleForContext,
} from "@/server/writing/service";
import type { CorrespondenceType } from "@/types/platform";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ orgSlug: string }> }
) {
  try {
    const { orgSlug } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug);
    const { searchParams } = new URL(request.url);

    const projectId = searchParams.get("projectId");
    const campaignId = searchParams.get("campaignId");
    const manualOverrideProfileId = searchParams.get("manualOverrideProfileId");
    const rawCorr = searchParams.get("correspondenceType");
    const correspondenceType =
      rawCorr &&
      (correspondenceTypes as readonly string[]).includes(rawCorr)
        ? (rawCorr as CorrespondenceType)
        : null;

    const [profiles, resolved] = await Promise.all([
      listWritingProfiles(ctx),
      resolveWritingStyleForContext(ctx, {
        projectId,
        campaignId,
        correspondenceType,
        manualOverrideProfileId,
      }),
    ]);

    return NextResponse.json({ profiles, resolved });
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
    const ctx = await requireWorkspaceContext(orgSlug);
    const body = await request.json();
    const parsed = createWritingProfileSchema.parse(body);

    const profile = await createWritingProfile(ctx, {
      name: parsed.name,
      description: parsed.description,
      scopeType: parsed.scopeType,
      scopeEntityId: parsed.scopeEntityId ?? null,
      correspondenceType: parsed.correspondenceType ?? null,
      plainTextInstructions: parsed.plainTextInstructions,
    });

    return NextResponse.json({ profile }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
