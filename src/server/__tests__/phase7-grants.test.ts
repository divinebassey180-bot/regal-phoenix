import { describe, expect, it } from "@/test-utils/test-runner";
import {
  checkAnswerLimits,
  countWords,
  formatApplicationAnswerPackMarkdown,
  MAX_SCREENSHOT_BYTES,
  validateScreenshotFile,
} from "@/server/grants/limits";
import {
  createApplicationSchema,
  resolveMissingInfoSchema,
  updateApplicationSchema,
} from "@/lib/validation/phase7";

describe("Phase 7: Screenshot Validation & Limit Checking", () => {
  it("validates allowed screenshot image formats and size bounds", () => {
    expect(
      validateScreenshotFile({
        mimeType: "image/png",
        byteSize: 1024,
        fileName: "yc-page-1.png",
      })
    ).toEqual({ ok: true, mimeType: "image/png" });

    expect(
      validateScreenshotFile({
        mimeType: "image/webp",
        byteSize: 2048,
        fileName: "yc-page-2.webp",
      })
    ).toEqual({ ok: true, mimeType: "image/webp" });

    expect(
      validateScreenshotFile({
        mimeType: "image/svg+xml",
        byteSize: 512,
        fileName: "vector.svg",
      }).ok
    ).toBe(false);

    expect(
      validateScreenshotFile({
        mimeType: "image/jpeg",
        byteSize: MAX_SCREENSHOT_BYTES + 1,
        fileName: "huge.jpg",
      }).ok
    ).toBe(false);
  });

  it("checks word and character limits strictly", () => {
    expect(countWords("MedixDeck automates clinical triage workflows.")).toBe(5);

    const okRes = checkAnswerLimits({
      answer: "MedixDeck builds AI triage infrastructure for clinics.",
      wordLimit: 10,
      characterLimit: 100,
    });
    expect(okRes.withinLimits).toBe(true);
    expect(okRes.wordCount).toBe(7);

    const overWords = checkAnswerLimits({
      answer: "One two three four five six",
      wordLimit: 5,
      characterLimit: null,
    });
    expect(overWords.withinLimits).toBe(false);
    expect(overWords.wordOverage).toBe(1);

    const overChars = checkAnswerLimits({
      answer: "12345678901",
      wordLimit: null,
      characterLimit: 10,
    });
    expect(overChars.withinLimits).toBe(false);
    expect(overChars.charOverage).toBe(1);
  });

  it("formats structured markdown answer pack with citations and warnings", () => {
    const md = formatApplicationAnswerPackMarkdown({
      organisationName: "MedixDeck",
      application: {
        id: "app-1",
        organisation_id: "org-1",
        project_id: "proj-1",
        programme_id: null,
        programme_name: "Y Combinator",
        programme_type: "accelerator",
        identification_confidence: 1,
        identification_source: "prompt",
        identification_notes: "",
        application_url: "https://apply.ycombinator.com",
        status: "under_review",
        consistency_report: {
          checkedAt: "2026-12-31T00:00:00Z",
          hasConflicts: true,
          overallStatus: "conflicts_detected",
          conflicts: [
            {
              category: "team_size",
              severity: "high",
              summary: "Answer 1 states 4 engineers; Answer 3 states 6.",
              affectedQuestionIds: ["q-1"],
              recommendedResolution: "Confirm exact FTE headcount.",
            },
          ],
          notes: "Review headcount.",
        },
        working_facts: {},
        version_number: 2,
        submitted_at: null,
        created_by: "user-1",
        created_at: "2026-12-31T00:00:00Z",
        updated_at: "2026-12-31T00:00:00Z",
      },
      questions: [
        {
          id: "q-1",
          organisation_id: "org-1",
          application_id: "app-1",
          screenshot_id: null,
          page_number: 1,
          section_name: "Company",
          question_order: 1,
          question_text: "Describe what your company makes.",
          instructions: "",
          word_limit: 50,
          character_limit: null,
          is_required: true,
          multiple_choice_options: [],
          created_at: "2026-12-31T00:00:00Z",
          updated_at: "2026-12-31T00:00:00Z",
        },
      ],
      answers: [
        {
          id: "ans-1",
          organisation_id: "org-1",
          project_id: "proj-1",
          application_id: "app-1",
          question_id: "q-1",
          proposed_answer: "Clinical triage software.",
          final_answer: "Clinical triage software.",
          word_count: 3,
          character_count: 25,
          within_limits: true,
          confidence: 0.9,
          evidence_sufficiency: "sufficient",
          unsupported_flags: [],
          missing_info_summary: "",
          status: "approved",
          model: "gemini-4-neon",
          writing_profile_id: null,
          approved_by: "user-1",
          approved_at: "2026-12-31T00:00:00Z",
          created_at: "2026-12-31T00:00:00Z",
          updated_at: "2026-12-31T00:00:00Z",
        },
      ],
      evidence: [
        {
          id: "ev-1",
          organisation_id: "org-1",
          project_id: "proj-1",
          application_id: "app-1",
          answer_id: "ans-1",
          document_id: "doc-1",
          document_version_id: "ver-1",
          chunk_id: "chk-1",
          document_title: "MedixDeck Overview.pdf",
          page_number: 2,
          section_title: "Product",
          excerpt: "Clinical triage software reduces intake wait times.",
          similarity: 0.88,
          created_at: "2026-12-31T00:00:00Z",
        },
      ],
      missingInfo: [],
    });

    expect(md).toContain("# Y Combinator — Application Answer Pack");
    expect(md).toContain("Consistency Audit Warnings");
    expect(md).toContain("MedixDeck Overview.pdf p.2");
  });
});

describe("Phase 7: Validation Schemas", () => {
  it("validates application creation, OCR correction, and missing-info resolution", () => {
    expect(
      createApplicationSchema.safeParse({
        programmeName: "Y Combinator",
        programmeType: "accelerator",
      }).success
    ).toBe(true);

    expect(
      updateApplicationSchema.safeParse({
        action: "identify_programme",
        programmeName: "Y Combinator W27",
        programmeType: "accelerator",
        identificationSource: "prompt",
        identificationNotes:
          "These screenshots are from the Y Combinator application for MedixDeck.",
      }).success
    ).toBe(true);

    expect(
      resolveMissingInfoSchema.safeParse({
        missingInfoId: "00000000-0000-4000-8000-000000000001",
        resolutionType: "not_applicable",
        userResponse: "",
        reusableWithinApp: true,
      }).success
    ).toBe(true);
  });
});
