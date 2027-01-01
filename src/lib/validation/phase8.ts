import { z } from "zod";

export const writingScopeTypes = [
  "personal",
  "organisation",
  "project",
  "campaign",
  "correspondence_type",
] as const;

export const correspondenceTypes = [
  "email",
  "follow_up",
  "partnership_proposal",
  "grant_application",
  "accelerator_application",
  "customer_correspondence",
  "positive_response",
  "negative_response",
  "objection_handling",
  "letter",
  "report",
  "internal",
] as const;

export const createWritingProfileSchema = z.object({
  name: z.string().trim().min(2).max(160),
  description: z.string().trim().max(1000).optional().default(""),
  scopeType: z.enum(writingScopeTypes).optional().default("organisation"),
  scopeEntityId: z.string().uuid().nullable().optional(),
  correspondenceType: z.enum(correspondenceTypes).nullable().optional(),
  plainTextInstructions: z.string().trim().max(8000).optional().default(""),
});

export const updateWritingProfileSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("update_basics"),
    name: z.string().trim().min(2).max(160),
    description: z.string().trim().max(1000).optional().default(""),
    plainTextInstructions: z.string().trim().max(8000).optional().default(""),
    isActive: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("toggle_active"),
    isActive: z.boolean(),
  }),
  z.object({
    action: z.literal("add_sample"),
    title: z.string().trim().min(2).max(200),
    sampleText: z.string().trim().min(20).max(50000),
    sampleType: z
      .enum([
        "approved_email",
        "proposal",
        "grant_answer",
        "letter",
        "report",
        "general",
      ])
      .optional()
      .default("general"),
  }),
  z.object({
    action: z.literal("add_rule"),
    ruleCategory: z.enum([
      "prefer",
      "avoid",
      "formatting",
      "terminology",
      "greeting",
      "closing",
    ]),
    ruleText: z.string().trim().min(2).max(1000),
  }),
  z.object({
    action: z.literal("reprocess_analysis"),
  }),
  z.object({
    action: z.literal("edit_analysis"),
    vocabulary: z.array(z.string()).optional(),
    sentence_length: z.string().trim().max(500).optional(),
    sentence_complexity: z.string().trim().max(500).optional(),
    formality: z.string().trim().max(500).optional(),
    tone: z.string().trim().max(500).optional(),
    directness: z.string().trim().max(500).optional(),
    paragraph_structure: z.string().trim().max(500).optional(),
    terminology: z.array(z.string()).optional(),
    greetings: z.array(z.string()).optional(),
    closings: z.array(z.string()).optional(),
    examples_usage: z.string().trim().max(500).optional(),
    case_scenarios: z.string().trim().max(500).optional(),
    spelling_conventions: z.string().trim().max(200).optional(),
    preferred_formatting: z.array(z.string()).optional(),
    expressions_to_avoid: z.array(z.string()).optional(),
    summary: z.string().trim().max(3000).optional(),
  }),
  z.object({
    action: z.literal("assign_scope"),
    scopeType: z.enum(writingScopeTypes),
    targetProjectId: z.string().uuid().nullable().optional(),
    targetCampaignId: z.string().uuid().nullable().optional(),
    correspondenceType: z.enum(correspondenceTypes).nullable().optional(),
  }),
  z.object({
    action: z.literal("preview_sample"),
    samplePrompt: z.string().trim().min(5).max(2000),
    correspondenceType: z.enum(correspondenceTypes).optional().default("email"),
  }),
]);
