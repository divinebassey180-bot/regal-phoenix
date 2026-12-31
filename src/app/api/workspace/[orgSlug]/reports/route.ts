import { NextResponse, type NextRequest } from "next/server";
import { requireWorkspaceContext } from "@/server/auth/context";
import { handleApiError } from "@/server/http/api-response";
import { buildOperationalReport } from "@/server/reports/service";
import { generateAndLogCsvExport } from "@/server/sheets/service";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ orgSlug: string }> }
) {
  try {
    const { orgSlug } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug, "reports.view");
    const sp = request.nextUrl.searchParams;
    const dateFrom = sp.get("dateFrom");
    const dateTo = sp.get("dateTo");
    const projectId = sp.get("projectId");
    const campaignId = sp.get("campaignId");
    const format = sp.get("format");

    if (format === "csv") {
      const exportTypeRaw = sp.get("exportType") || "reports";
      const exportType =
        exportTypeRaw === "leads" ||
        exportTypeRaw === "campaigns" ||
        exportTypeRaw === "followups" ||
        exportTypeRaw === "reports"
          ? exportTypeRaw
          : "reports";

      const result = await generateAndLogCsvExport(ctx, {
        exportType,
        projectId,
        campaignId,
        dateFrom,
        dateTo,
      });

      return new NextResponse(result.csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${result.filename}"`,
          "Cache-Control": "no-store",
        },
      });
    }

    const report = await buildOperationalReport(ctx, {
      dateFrom,
      dateTo,
      projectId,
      campaignId,
    });
    return NextResponse.json({ report });
  } catch (err) {
    return handleApiError(err);
  }
}
