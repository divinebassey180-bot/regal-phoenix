import { NextResponse, type NextRequest } from "next/server";
import { requireWorkspaceContext } from "@/server/auth/context";
import { handleApiError } from "@/server/http/api-response";
import { searchDocumentsSchema } from "@/lib/validation/phase2";
import { retrieveProjectKnowledge } from "@/server/documents/service";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ orgSlug: string }> }
) {
  try {
    const { orgSlug } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug);
    const body = await request.json();
    const parsed = searchDocumentsSchema.parse(body);

    const matches = await retrieveProjectKnowledge({
      ctx,
      projectId: parsed.project_id,
      query: parsed.query,
      matchCount: parsed.match_count,
      minSimilarity: parsed.min_similarity,
    });

    return NextResponse.json({ matches });
  } catch (err) {
    return handleApiError(err);
  }
}
