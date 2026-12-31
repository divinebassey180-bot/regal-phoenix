import { NextResponse, type NextRequest } from "next/server";
import { requireWorkspaceContext } from "@/server/auth/context";
import { handleApiError } from "@/server/http/api-response";
import {
  advancePlaybookRunSchema,
  startPlaybookRunSchema,
} from "@/lib/validation/phase3";
import {
  executePlaybookRunAction,
  listPlaybookRuns,
  startPlaybookRun,
} from "@/server/playbooks/service";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ orgSlug: string }> }
) {
  try {
    const { orgSlug } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug);
    const playbookId =
      request.nextUrl.searchParams.get("playbook_id") ?? undefined;
    const runs = await listPlaybookRuns(ctx, playbookId);
    return NextResponse.json({ runs });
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
    const parsed = startPlaybookRunSchema.parse(body);
    const run = await startPlaybookRun(ctx, parsed);
    return NextResponse.json({ run }, { status: 201 });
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
    const ctx = await requireWorkspaceContext(orgSlug);
    const body = await request.json();
    const parsed = advancePlaybookRunSchema.parse(body);
    const result = await executePlaybookRunAction(ctx, parsed);
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
