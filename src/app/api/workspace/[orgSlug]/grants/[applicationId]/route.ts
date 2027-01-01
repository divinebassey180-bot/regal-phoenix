import { NextResponse, type NextRequest } from "next/server";
import { requireWorkspaceContext } from "@/server/auth/context";
import { handleApiError } from "@/server/http/api-response";
import { updateApplicationSchema } from "@/lib/validation/phase7";
import { formatApplicationAnswerPackMarkdown } from "@/server/grants/limits";
import {
  addManualQuestion,
  approveApplicationAnswers,
  correctScreenshotOcr,
  extractQuestionsFromScreenshotText,
  generateApplicationAnswers,
  getApplicationDetail,
  identifyApplicationProgramme,
  reorderScreenshots,
  runApplicationConsistencyAudit,
  updateApplicationStatus,
} from "@/server/grants/service";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ orgSlug: string; applicationId: string }> }
) {
  try {
    const { orgSlug, applicationId } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug);
    const detail = await getApplicationDetail(ctx, applicationId);
    const format = request.nextUrl.searchParams.get("format");

    if (format === "markdown") {
      const md = formatApplicationAnswerPackMarkdown({
        organisationName: ctx.organisation.name,
        application: detail.application,
        questions: detail.questions,
        answers: detail.answers,
        evidence: detail.evidence,
        missingInfo: detail.missingInfo,
      });
      const safeName = detail.application.programme_name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-");
      return new NextResponse(md, {
        status: 200,
        headers: {
          "Content-Type": "text/markdown; charset=utf-8",
          "Content-Disposition": `attachment; filename="${ctx.organisation.slug}-${safeName}-answers.md"`,
          "Cache-Control": "no-store",
        },
      });
    }

    return NextResponse.json(detail);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ orgSlug: string; applicationId: string }> }
) {
  try {
    const { orgSlug, applicationId } = await context.params;
    const body = await request.json();
    const parsed = updateApplicationSchema.parse(body);

    if (parsed.action === "batch_approve_answers") {
      const ctx = await requireWorkspaceContext(orgSlug, "grants.approve");
      const answers = await approveApplicationAnswers(
        ctx,
        applicationId,
        parsed.questionIds
      );
      return NextResponse.json({ answers });
    }

    if (parsed.action === "update_status") {
      const perm = ["ready_for_submission", "submitted", "successful", "unsuccessful"].includes(
        parsed.status
      )
        ? "grants.approve"
        : "grants.manage";
      const ctx = await requireWorkspaceContext(orgSlug, perm);
      const application = await updateApplicationStatus(
        ctx,
        applicationId,
        parsed.status,
        parsed.confirmManualSubmission
      );
      return NextResponse.json({ application });
    }

    const ctx = await requireWorkspaceContext(orgSlug, "grants.manage");

    if (parsed.action === "identify_programme") {
      const application = await identifyApplicationProgramme(ctx, applicationId, {
        programmeName: parsed.programmeName,
        programmeType: parsed.programmeType,
        identificationSource: parsed.identificationSource,
        identificationNotes: parsed.identificationNotes,
        applicationUrl: parsed.applicationUrl,
      });
      return NextResponse.json({ application });
    }

    if (parsed.action === "reorder_screenshots") {
      const screenshots = await reorderScreenshots(
        ctx,
        applicationId,
        parsed.screenshotIds
      );
      return NextResponse.json({ screenshots });
    }

    if (parsed.action === "correct_ocr") {
      const screenshot = await correctScreenshotOcr(
        ctx,
        applicationId,
        parsed.screenshotId,
        parsed.correctedText
      );
      return NextResponse.json({ screenshot });
    }

    if (parsed.action === "extract_from_screenshot") {
      const questions = await extractQuestionsFromScreenshotText(
        ctx,
        applicationId,
        parsed.screenshotId
      );
      return NextResponse.json({ questions });
    }

    if (parsed.action === "add_question") {
      const question = await addManualQuestion(ctx, applicationId, {
        questionText: parsed.questionText,
        instructions: parsed.instructions,
        sectionName: parsed.sectionName,
        pageNumber: parsed.pageNumber,
        wordLimit: parsed.wordLimit,
        characterLimit: parsed.characterLimit,
        isRequired: parsed.isRequired,
      });
      return NextResponse.json({ question }, { status: 201 });
    }

    if (parsed.action === "generate_answers") {
      const answers = await generateApplicationAnswers(ctx, applicationId, {
        questionIds: parsed.questionIds,
        writingProfileId: parsed.writingProfileId,
        writingInstructions: parsed.writingInstructions,
      });
      return NextResponse.json({ answers });
    }

    const consistencyReport = await runApplicationConsistencyAudit(
      ctx,
      applicationId
    );
    return NextResponse.json({ consistencyReport });
  } catch (err) {
    return handleApiError(err);
  }
}
