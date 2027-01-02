import { z } from "zod";

export const createAutonomousAssignmentSchema = z.object({
  title: z.string().trim().min(3).max(180).optional(),
  objective: z.string().trim().min(10).max(6000),
  projectId: z.string().uuid().nullable().optional(),
  playbookId: z.string().uuid().nullable().optional(),
  emailAccountId: z.string().uuid().nullable().optional(),
  autonomyMode: z
    .enum(["supervised", "policy_autonomous"])
    .optional()
    .default("supervised"),
  allowAutoSend: z.boolean().optional().default(false),
  targetLeadCount: z.number().int().min(1).max(25).optional(),
  maxEmails: z.number().int().min(0).max(50).optional(),
  runImmediately: z.boolean().optional().default(true),
  instructions: z.string().trim().max(2000).optional(),
});

export const assignmentActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("run_step"),
    maxSteps: z.number().int().min(1).max(8).optional().default(3),
  }),
  z.object({
    action: z.literal("resume"),
    maxSteps: z.number().int().min(1).max(8).optional().default(3),
  }),
  z.object({
    action: z.literal("cancel"),
    reason: z.string().trim().max(500).optional(),
  }),
  z.object({
    action: z.literal("replan"),
    reason: z.string().trim().min(3).max(1000).optional(),
  }),
  z.object({
    action: z.literal("recover_interrupted"),
    maxSteps: z.number().int().min(1).max(8).optional().default(3),
    reason: z.string().trim().max(500).optional(),
  }),
]);

export const decideApprovalSchema = z.object({
  decision: z.enum(["approved", "rejected"]),
  note: z.string().trim().max(1000).optional().default(""),
  executeNow: z.boolean().optional().default(true),
  emailAccountId: z.string().uuid().nullable().optional(),
  editedSubject: z.string().trim().min(1).max(300).optional(),
  editedBodyText: z.string().trim().min(1).max(20000).optional(),
});

export const batchDecideApprovalSchema = z.object({
  approvalIds: z.array(z.string().uuid()).min(1).max(50),
  decision: z.enum(["approved", "rejected"]),
  note: z.string().trim().max(1000).optional().default(""),
  executeNow: z.boolean().optional().default(true),
  emailAccountId: z.string().uuid().nullable().optional(),
});

export const updateAutonomyPolicySchema = z.object({
  projectId: z.string().uuid().nullable().optional(),
  mode: z.enum(["manual_only", "supervised", "policy_autonomous"]).optional(),
  allow_autonomous_research: z.boolean().optional(),
  allow_autonomous_drafting: z.boolean().optional(),
  allow_autonomous_outreach_send: z.boolean().optional(),
  allow_autonomous_routine_reply: z.boolean().optional(),
  allow_autonomous_followup: z.boolean().optional(),
  max_emails_per_assignment: z.number().int().min(0).max(200).optional(),
  max_emails_per_day: z.number().int().min(0).max(1000).optional(),
  max_followups_per_lead: z.number().int().min(0).max(10).optional(),
  min_compatibility_score: z.number().min(0).max(100).optional(),
  min_email_confidence: z.number().min(0).max(1).optional(),
  require_verified_email_source: z.boolean().optional(),
  require_human_approval_for: z.array(z.string().trim().min(1).max(80)).optional(),
  blocked_domains: z.array(z.string().trim().min(2).max(120)).optional(),
  allowed_recipient_domains: z.array(z.string().trim().min(2).max(120)).optional(),
});
