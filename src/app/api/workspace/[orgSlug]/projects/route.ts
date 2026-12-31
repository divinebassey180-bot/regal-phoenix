import { NextResponse, type NextRequest } from "next/server";
import { requireWorkspaceContext } from "@/server/auth/context";
import { handleApiError } from "@/server/http/api-response";
import { createProjectSchema } from "@/lib/validation/phase1";
import {
  createProject,
  listOrganisationProjects,
} from "@/server/tenancy/service";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ orgSlug: string }> }
) {
  try {
    const { orgSlug } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug);
    const projects = await listOrganisationProjects(ctx);
    return NextResponse.json({ projects });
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
    const ctx = await requireWorkspaceContext(orgSlug, "projects.create");
    const body = await request.json();
    const parsed = createProjectSchema.parse(body);
    const project = await createProject(ctx, parsed);
    return NextResponse.json({ project }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
