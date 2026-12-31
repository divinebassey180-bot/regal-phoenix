import { z } from "zod";

export const createConversationSchema = z.object({
  project_id: z.string().uuid().nullable().optional().default(null),
  title: z.string().trim().min(1).max(120).optional().default("Project Assistant"),
  model_tier: z
    .enum(["routine", "reasoning", "frontier"])
    .optional()
    .default("routine"),
});

export const sendMessageSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, "Message cannot be empty")
    .max(12000, "Message exceeds 12,000 characters"),
  model_tier: z.enum(["routine", "reasoning", "frontier"]).optional(),
});

const branchRuleSchema = z.object({
  next_stage: z.string().trim().min(1).max(80),
  guidance: z.string().trim().min(1).max(1000),
});

export const playbookStageInputSchema = z.object({
  stage_order: z.coerce.number().int().min(1).max(50),
  stage_key: z
    .string()
    .trim()
    .min(2)
    .max(60)
    .regex(/^[a-z0-9_]+$/, "Stage key must be lowercase alphanumeric/underscore"),
  name: z.string().trim().min(2).max(100),
  instructions: z.string().trim().max(4000).default(""),
  required_inputs: z.array(z.string().trim().min(1)).default([]),
  allowed_actions: z.array(z.string().trim().min(1)).default([]),
  prohibited_actions: z.array(z.string().trim().min(1)).default([]),
  requires_approval: z.boolean().default(false),
  completion_conditions: z.array(z.string().trim().min(1)).default([]),
  branch_rules: z
    .object({
      positive: branchRuleSchema.optional(),
      negative: branchRuleSchema.optional(),
      objection: branchRuleSchema.optional(),
      no_response: branchRuleSchema.optional(),
      request_for_information: branchRuleSchema.optional(),
      follow_up: branchRuleSchema.optional(),
    })
    .default({}),
});

export const createPlaybookSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(1000).optional().default(""),
  project_id: z.string().uuid().nullable().optional().default(null),
  category: z
    .enum(["outreach", "partnership", "grant", "research", "operations"])
    .default("operations"),
  stages: z
    .array(playbookStageInputSchema)
    .min(1, "Playbook requires at least one stage"),
});

export const createPlaybookVersionSchema = z.object({
  summary: z.string().trim().max(500).optional().default("Updated stages"),
  stages: z.array(playbookStageInputSchema).min(1),
});

export const startPlaybookRunSchema = z.object({
  playbook_id: z.string().uuid(),
  project_id: z.string().uuid().nullable().optional().default(null),
  target_label: z.string().trim().min(2).max(140),
  initial_inputs: z.record(z.string(), z.unknown()).optional().default({}),
});

export const advancePlaybookRunSchema = z.object({
  run_id: z.string().uuid(),
  action: z.enum(["advance", "approve", "assist"]),
  target_stage_key: z.string().trim().optional(),
  scenario: z
    .enum([
      "positive",
      "negative",
      "objection",
      "no_response",
      "request_for_information",
      "follow_up",
    ])
    .optional(),
  inputs: z.record(z.string(), z.unknown()).optional().default({}),
  note: z.string().trim().max(1000).optional(),
  question: z.string().trim().max(2000).optional(),
});
