import { NextResponse, type NextRequest } from "next/server";
import {
  requireProjectAccess,
  requireWorkspaceContext,
} from "@/server/auth/context";
import { handleApiError } from "@/server/http/api-response";
import {
  assignProjectMemberSchema,
  updateProjectSchema,
} from "@/lib/validation/phase1";
import {
  assignProjectMember,
  listProjectMembers,
  updateProject,
} from "@/server/tenancy/service";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ orgSlug: string; projectId: string }> }
) {
  try {
    const { orgSlug, projectId } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug);
    const project = await requireProjectAccess(ctx, projectId);
    const members = await listProjectMembers(ctx, project.id);
    return NextResponse.json({ project, members });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ orgSlug: string; projectId: string }> }
) {
  try {
    const { orgSlug, projectId } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug, "projects.manage");
    const body = await request.json();
    const parsed = updateProjectSchema.parse(body);
    const project = await updateProject(ctx, projectId, parsed);
    return NextResponse.json({ project });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ orgSlug: string; projectId: string }> }
) {
  try {
    const { orgSlug, projectId } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug, "projects.manage");
    await requireProjectAccess(ctx, projectId);
    const body = await request.json();
    const parsed = assignProjectMemberSchema.parse(body);
    await assignProjectMember(ctx, projectId, parsed);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
