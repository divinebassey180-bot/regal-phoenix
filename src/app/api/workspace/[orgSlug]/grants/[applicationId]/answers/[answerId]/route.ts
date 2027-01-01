import { NextResponse, type NextRequest } from "next/server";
import { requireWorkspaceContext } from "@/server/auth/context";
import { handleApiError } from "@/server/http/api-response";
import { answerActionSchema } from "@/lib/validation/phase7";
import {
  approveApplicationAnswers,
  editApplicationAnswer,
  generateApplicationAnswers,
  getApplicationDetail,
} from "@/server/grants/service";

export async function PATCH(
  request: NextRequest,
  context: {
    params: Promise<{
      orgSlug: string;
      applicationId: string;
      answerId: string;
    }>;
  }
) {
  try {
    const { orgSlug, applicationId, answerId } = await context.params;
    const body = await request.json();
    const parsed = answerActionSchema.parse(body);

    if (parsed.action === "approve") {
      const ctx = await requireWorkspaceContext(orgSlug, "grants.approve");
      const detail = await getApplicationDetail(ctx, applicationId);
      const ans = detail.answers.find((a) => a.id === answerId);
      if (!ans) {
        return NextResponse.json({ error: "Answer not found" }, { status: 404 });
      }
      const answers = await approveApplicationAnswers(ctx, applicationId, [
        ans.question_id,
      ]);
      return NextResponse.json({ answer: answers[0] ?? null });
    }

    const ctx = await requireWorkspaceContext(orgSlug, "grants.manage");
    if (parsed.action === "edit") {
      const answer = await editApplicationAnswer(
        ctx,
        applicationId,
        answerId,
        parsed.finalAnswer
      );
      return NextResponse.json({ answer });
    }

    const detail = await getApplicationDetail(ctx, applicationId);
    const ans = detail.answers.find((a) => a.id === answerId);
    if (!ans) {
      return NextResponse.json({ error: "Answer not found" }, { status: 404 });
    }
    const answers = await generateApplicationAnswers(ctx, applicationId, {
      questionIds: [ans.question_id],
      writingProfileId: parsed.writingProfileId,
      writingInstructions: parsed.writingInstructions,
    });
    return NextResponse.json({ answer: answers[0] ?? null });
  } catch (err) {
    return handleApiError(err);
  }
}
