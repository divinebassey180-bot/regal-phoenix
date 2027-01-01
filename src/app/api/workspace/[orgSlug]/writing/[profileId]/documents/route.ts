import { NextResponse, type NextRequest } from "next/server";
import { requireWorkspaceContext } from "@/server/auth/context";
import { handleApiError } from "@/server/http/api-response";
import {
  getWritingProfileDetail,
  uploadAndProcessWritingDocument,
} from "@/server/writing/service";

const MAX_WRITING_DOC_BYTES = 12 * 1024 * 1024;

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ orgSlug: string; profileId: string }> }
) {
  try {
    const { orgSlug, profileId } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug);
    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Upload a PDF, DOCX, Markdown, or TXT writing sample file." },
        { status: 400 }
      );
    }

    if (file.size <= 0 || file.size > MAX_WRITING_DOC_BYTES) {
      return NextResponse.json(
        { error: "File must be between 1 byte and 12 MB." },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const result = await uploadAndProcessWritingDocument(ctx, profileId, {
      fileName: file.name,
      mimeType: file.type,
      buffer,
    });
    const detail = await getWritingProfileDetail(ctx, profileId);

    return NextResponse.json({ ...result, detail }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
