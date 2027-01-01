import { z } from "zod";

export const programmeTypes = [
  "grant",
  "accelerator",
  "incubator",
  "funding",
  "competition",
  "sponsorship",
  "institutional",
] as const;

export const applicationStatuses = [
  "researching",
  "screenshots_uploaded",
  "questions_extracted",
  "drafting",
  "awaiting_information",
  "under_review",
  "ready_for_submission",
  "submitted",
  "successful",
  "unsuccessful",
  "withdrawn",
] as const;

export const createApplicationSchema = z.object({
  projectId: z.string().uuid().nullable().optional(),
  programmeName: z.string().trim().min(2).max(200),
  programmeType: z.enum(programmeTypes).optional().default("grant"),
  identificationSource: z
    .enum(["screenshot", "prompt", "manual", "url"])
    .optional()
    .default("manual"),
  identificationNotes: z.string().trim().max(2000).optional().default(""),
  applicationUrl: z.string().trim().url().nullable().optional(),
});

export const updateApplicationSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("identify_programme"),
    programmeName: z.string().trim().min(2).max(200),
    programmeType: z.enum(programmeTypes),
    identificationSource: z.enum(["prompt", "manual", "url"]),
    identificationNotes: z.string().trim().max(2000).optional().default(""),
    applicationUrl: z.string().trim().url().nullable().optional(),
  }),
  z.object({
    action: z.literal("update_status"),
    status: z.enum(applicationStatuses),
    confirmManualSubmission: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("reorder_screenshots"),
    screenshotIds: z.array(z.string().uuid()).min(1),
  }),
  z.object({
    action: z.literal("correct_ocr"),
    screenshotId: z.string().uuid(),
    correctedText: z.string().trim().min(1).max(40000),
  }),
  z.object({
    action: z.literal("extract_from_screenshot"),
    screenshotId: z.string().uuid(),
  }),
  z.object({
    action: z.literal("add_question"),
    questionText: z.string().trim().min(3).max(4000),
    instructions: z.string().trim().max(2000).optional().default(""),
    sectionName: z.string().trim().max(200).optional().default(""),
    pageNumber: z.number().int().min(1).max(200).nullable().optional(),
    wordLimit: z.number().int().min(1).max(50000).nullable().optional(),
    characterLimit: z.number().int().min(1).max(200000).nullable().optional(),
    isRequired: z.boolean().optional().default(true),
  }),
  z.object({
    action: z.literal("generate_answers"),
    questionIds: z.array(z.string().uuid()).optional(),
    writingProfileId: z.string().uuid().nullable().optional(),
    writingInstructions: z.string().trim().max(2000).optional().default(""),
  }),
  z.object({
    action: z.literal("batch_approve_answers"),
    questionIds: z.array(z.string().uuid()).min(1),
  }),
  z.object({
    action: z.literal("run_consistency_check"),
  }),
]);

export const answerActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("edit"),
    finalAnswer: z.string().trim().max(40000),
  }),
  z.object({
    action: z.literal("regenerate"),
    writingProfileId: z.string().uuid().nullable().optional(),
    writingInstructions: z.string().trim().max(2000).optional().default(""),
  }),
  z.object({
    action: z.literal("approve"),
  }),
]);

export const resolveMissingInfoSchema = z.object({
  missingInfoId: z.string().uuid(),
  resolutionType: z.enum(["answered", "no", "not_applicable"]),
  userResponse: z.string().trim().max(5000).optional().default(""),
  reusableWithinApp: z.boolean().optional().default(true),
});
