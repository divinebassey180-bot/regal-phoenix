import { NextResponse, type NextRequest } from "next/server";
import { requireWorkspaceContext } from "@/server/auth/context";
import { handleApiError } from "@/server/http/api-response";
import { createApplicationSchema } from "@/lib/validation/phase7";
import {
  createApplication,
  listApplications,
  listProgrammes,
} from "@/server/grants/service";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ orgSlug: string }> }
) {
  try {
    const { orgSlug } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug);
    const [applications, programmes] = await Promise.all([
      listApplications(ctx),
      listProgrammes(ctx),
    ]);
    return NextResponse.json({ applications, programmes });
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
    const ctx = await requireWorkspaceContext(orgSlug, "grants.manage");
    const body = await request.json();
    const parsed = createApplicationSchema.parse(body);
    const application = await createApplication(ctx, parsed);
    return NextResponse.json({ application }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
