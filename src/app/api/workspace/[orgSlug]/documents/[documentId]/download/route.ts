import { NextResponse, type NextRequest } from "next/server";
import { requireWorkspaceContext } from "@/server/auth/context";
import { handleApiError } from "@/server/http/api-response";
import { getSignedDocumentDownloadUrl } from "@/server/documents/service";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ orgSlug: string; documentId: string }> }
) {
  try {
    const { orgSlug, documentId } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug);
    const versionId = request.nextUrl.searchParams.get("version_id") ?? undefined;
    const signed = await getSignedDocumentDownloadUrl(
      ctx,
      documentId,
      versionId
    );
    return NextResponse.json(signed);
  } catch (err) {
    return handleApiError(err);
  }
}
