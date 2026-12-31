import { NextResponse, type NextRequest } from "next/server";
import { requireWorkspaceContext } from "@/server/auth/context";
import { handleApiError } from "@/server/http/api-response";
import {
  deleteDocument,
  getDocumentDetails,
} from "@/server/documents/service";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ orgSlug: string; documentId: string }> }
) {
  try {
    const { orgSlug, documentId } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug);
    const details = await getDocumentDetails(ctx, documentId);
    return NextResponse.json(details);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ orgSlug: string; documentId: string }> }
) {
  try {
    const { orgSlug, documentId } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug, "documents.manage");
    await deleteDocument(ctx, documentId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
