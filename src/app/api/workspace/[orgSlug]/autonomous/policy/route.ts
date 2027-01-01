import { NextResponse, type NextRequest } from "next/server";
import { requireWorkspaceContext } from "@/server/auth/context";
import { handleApiError } from "@/server/http/api-response";
import { updateAutonomyPolicySchema } from "@/lib/validation/autonomous";
import {
  getEffectiveAutonomyPolicy,
  upsertAutonomyPolicy,
} from "@/server/autonomous/decision-engine";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ orgSlug: string }> }
) {
  try {
    const { orgSlug } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug);
    const projectId = request.nextUrl.searchParams.get("project_id");
    const policy = await getEffectiveAutonomyPolicy(
      ctx.supabase,
      ctx.organisation.id,
      projectId
    );
    return NextResponse.json({ policy });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ orgSlug: string }> }
) {
  try {
    const { orgSlug } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug);
    const body = await request.json();
    const parsed = updateAutonomyPolicySchema.parse(body);
    const policy = await upsertAutonomyPolicy(ctx, parsed);
    return NextResponse.json({ policy });
  } catch (err) {
    return handleApiError(err);
  }
}
