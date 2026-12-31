import { NextResponse, type NextRequest } from "next/server";
import { requireWorkspaceContext } from "@/server/auth/context";
import { handleApiError } from "@/server/http/api-response";
import { createPlaybookSchema } from "@/lib/validation/phase3";
import {
  createPlaybook,
  listPlaybooksWithStages,
} from "@/server/playbooks/service";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ orgSlug: string }> }
) {
  try {
    const { orgSlug } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug);
    const playbooks = await listPlaybooksWithStages(ctx);
    return NextResponse.json({ playbooks });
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
    const ctx = await requireWorkspaceContext(orgSlug, "campaigns.manage");
    const body = await request.json();
    const parsed = createPlaybookSchema.parse(body);
    const created = await createPlaybook(ctx, parsed);
    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
