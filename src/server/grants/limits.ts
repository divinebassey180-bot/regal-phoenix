import type {
  ApplicationAnswerRecord,
  ApplicationConsistencyReport,
  ApplicationEvidenceRecord,
  ApplicationMissingInfoRecord,
  ApplicationQuestionRecord,
  ApplicationRecord,
} from "@/types/platform";

export const ALLOWED_SCREENSHOT_MIME_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
] as const;

export const MAX_SCREENSHOT_BYTES = 15 * 1024 * 1024; // 15 MB

export function validateScreenshotFile(params: {
  mimeType: string;
  byteSize: number;
  fileName: string;
}):
  | { ok: true; mimeType: "image/png" | "image/jpeg" | "image/webp" }
  | { ok: false; error: string } {
  const mime = params.mimeType.toLowerCase();
  if (
    mime !== "image/png" &&
    mime !== "image/jpeg" &&
    mime !== "image/webp"
  ) {
    return {
      ok: false,
      error: `Unsupported screenshot format "${params.mimeType}". Upload PNG, JPEG, or WEBP.`,
    };
  }
  if (params.byteSize <= 0) {
    return { ok: false, error: "Screenshot file is empty." };
  }
  if (params.byteSize > MAX_SCREENSHOT_BYTES) {
    return {
      ok: false,
      error: `Screenshot "${params.fileName}" exceeds the 15 MB maximum limit.`,
    };
  }
  return { ok: true, mimeType: mime };
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function checkAnswerLimits(params: {
  answer: string;
  wordLimit: number | null;
  characterLimit: number | null;
}): {
  wordCount: number;
  characterCount: number;
  withinLimits: boolean;
  wordOverage: number;
  charOverage: number;
} {
  const trimmed = params.answer.trim();
  const wordCount = countWords(trimmed);
  const characterCount = trimmed.length;
  const wordOverage =
    params.wordLimit && wordCount > params.wordLimit
      ? wordCount - params.wordLimit
      : 0;
  const charOverage =
    params.characterLimit && characterCount > params.characterLimit
      ? characterCount - params.characterLimit
      : 0;

  return {
    wordCount,
    characterCount,
    withinLimits: wordOverage === 0 && charOverage === 0,
    wordOverage,
    charOverage,
  };
}

export function formatApplicationAnswerPackMarkdown(params: {
  organisationName: string;
  application: ApplicationRecord;
  questions: ApplicationQuestionRecord[];
  answers: ApplicationAnswerRecord[];
  evidence: ApplicationEvidenceRecord[];
  missingInfo: ApplicationMissingInfoRecord[];
}): string {
  const answerByQ = new Map(params.answers.map((a) => [a.question_id, a]));
  const consistency = params.application
    .consistency_report as ApplicationConsistencyReport;

  const lines: string[] = [
    `# ${params.application.programme_name} — Application Answer Pack`,
    `- **Organisation:** ${params.organisationName}`,
    `- **Programme Type:** ${params.application.programme_type}`,
    `- **Application Status:** ${params.application.status}`,
    `- **Version:** v${params.application.version_number}`,
    params.application.application_url
      ? `- **Application URL:** ${params.application.application_url}`
      : "",
    "",
  ].filter((x) => x !== "");

  if (consistency?.conflicts && consistency.conflicts.length > 0) {
    lines.push("## Consistency Audit Warnings");
    for (const c of consistency.conflicts) {
      lines.push(
        `- **[${c.severity.toUpperCase()} / ${c.category}]** ${c.summary} — *Resolution:* ${c.recommendedResolution}`
      );
    }
    lines.push("");
  }

  const openMissing = params.missingInfo.filter((m) => m.status === "open");
  if (openMissing.length > 0) {
    lines.push("## Open Missing Information");
    for (const m of openMissing) {
      lines.push(`- **${m.missing_fact_key}:** ${m.targeted_question}`);
    }
    lines.push("");
  }

  lines.push("## Questions & Answers");
  for (const q of params.questions) {
    const ans = answerByQ.get(q.id);
    const ev = ans
      ? params.evidence.filter((e) => e.answer_id === ans.id)
      : [];

    lines.push(
      `### Q${q.question_order}. ${q.question_text}`,
      q.section_name ? `*Section:* ${q.section_name}` : "",
      q.word_limit || q.character_limit
        ? `*Limits:* ${q.word_limit ? `${q.word_limit} words` : "No word limit"} / ${q.character_limit ? `${q.character_limit} chars` : "No char limit"}`
        : "",
      "",
      ans
        ? ans.final_answer || ans.proposed_answer || "_No answer drafted yet._"
        : "_No answer drafted yet._",
      "",
      ans
        ? `- Status: \`${ans.status}\` | Evidence: \`${ans.evidence_sufficiency}\` | Words: ${ans.word_count} | Chars: ${ans.character_count} | Within limits: ${ans.within_limits ? "Yes" : "No"}`
        : "",
      ev.length > 0
        ? `- Citations: ${ev
            .map(
              (c) =>
                `${c.document_title}${c.page_number ? ` p.${c.page_number}` : ""}`
            )
            .join("; ")}`
        : "",
      ""
    );
  }

  return lines.filter((line, i, arr) => !(line === "" && arr[i - 1] === "")).join("\n");
}
