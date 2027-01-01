import { NextResponse, type NextRequest } from "next/server";
import { requireWorkspaceContext } from "@/server/auth/context";
import { handleApiError } from "@/server/http/api-response";
import { uploadAndAnalyzeScreenshot } from "@/server/grants/service";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ orgSlug: string; applicationId: string }> }
) {
  try {
    const { orgSlug, applicationId } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug, "grants.manage");

    const formData = await request.formData();
    const files = formData.getAll("files");
    const singleFile = formData.get("file");
    const allFiles = [
      ...files.filter((f): f is File => f instanceof File),
      ...(singleFile instanceof File ? [singleFile] : []),
    ];

    if (allFiles.length === 0) {
      return NextResponse.json(
        { error: "Upload at least one PNG, JPEG, or WEBP screenshot." },
        { status: 400 }
      );
    }

    const results = [];
    for (const file of allFiles) {
      const arrayBuffer = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      const res = await uploadAndAnalyzeScreenshot(ctx, applicationId, {
        fileName: file.name || "screenshot.png",
        mimeType: file.type || "image/png",
        buffer,
      });
      results.push(res);
    }

    return NextResponse.json({ results }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
