import { NextResponse, type NextRequest } from "next/server";
import { requireWorkspaceContext } from "@/server/auth/context";
import { handleApiError } from "@/server/http/api-response";
import { createPlaybookVersionSchema } from "@/lib/validation/phase3";
import { createPlaybookVersion } from "@/server/playbooks/service";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ orgSlug: string; playbookId: string }> }
) {
  try {
    const { orgSlug, playbookId } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug, "campaigns.manage");
    const body = await request.json();
    const parsed = createPlaybookVersionSchema.parse(body);
    const updated = await createPlaybookVersion(ctx, playbookId, parsed);
    return NextResponse.json(updated, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
