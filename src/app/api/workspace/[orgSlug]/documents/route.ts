import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireWorkspaceContext } from "@/server/auth/context";
import { handleApiError } from "@/server/http/api-response";
import {
  ingestUploadedDocument,
  listProjectDocuments,
} from "@/server/documents/service";

const projectIdSchema = z.string().uuid("Valid project_id is required.");

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ orgSlug: string }> }
) {
  try {
    const { orgSlug } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug);
    const projectId = projectIdSchema.parse(
      request.nextUrl.searchParams.get("project_id")
    );
    const documents = await listProjectDocuments(ctx, projectId);
    return NextResponse.json({ documents });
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
    const ctx = await requireWorkspaceContext(orgSlug, "documents.manage");

    const formData = await request.formData();
    const file = formData.get("file");
    const projectIdRaw = formData.get("project_id");
    const titleRaw = formData.get("title");
    const existingDocIdRaw = formData.get("document_id");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "A file upload is required." },
        { status: 400 }
      );
    }

    const projectId = projectIdSchema.parse(projectIdRaw);
    const existingDocumentId =
      typeof existingDocIdRaw === "string" && existingDocIdRaw.trim()
        ? z.string().uuid().parse(existingDocIdRaw.trim())
        : undefined;

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const result = await ingestUploadedDocument({
      ctx,
      projectId,
      title: typeof titleRaw === "string" ? titleRaw : undefined,
      fileName: file.name,
      mimeType: file.type || "application/octet-stream",
      buffer,
      existingDocumentId,
    });

    return NextResponse.json(result, {
      status: result.deduplicated ? 200 : 201,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
