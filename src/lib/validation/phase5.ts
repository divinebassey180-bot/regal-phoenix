import { z } from "zod";

export const createCampaignSchema = z.object({
  name: z.string().trim().min(2).max(160),
  description: z.string().trim().max(2000).optional().default(""),
  goal: z.string().trim().max(1000).optional().default(""),
  projectId: z.string().uuid().nullable().optional(),
  playbookId: z.string().uuid().nullable().optional(),
  status: z
    .enum(["draft", "active", "paused", "completed", "archived"])
    .optional()
    .default("draft"),
});

export const assignCampaignLeadsSchema = z.object({
  action: z.literal("assign_leads"),
  leadIds: z.array(z.string().uuid()).min(1).max(100),
  initialStageKey: z.string().trim().min(1).max(80).optional(),
});

export const generateDraftSchema = z.object({
  action: z.literal("generate_draft"),
  campaignLeadId: z.string().uuid(),
  emailAccountId: z.string().uuid().nullable().optional(),
  writingProfileId: z.string().uuid().nullable().optional(),
  instructions: z.string().trim().max(2000).optional().default(""),
});

export const campaignActionSchema = z.discriminatedUnion("action", [
  assignCampaignLeadsSchema,
  generateDraftSchema,
]);

export const editDraftMessageSchema = z.object({
  action: z.literal("edit"),
  subject: z.string().trim().min(1).max(300),
  bodyText: z.string().trim().min(1).max(20000),
  recipientEmail: z.string().trim().email().optional(),
});

export const approveMessageSchema = z.object({
  action: z.literal("approve"),
});

export const pushGmailDraftSchema = z.object({
  action: z.literal("push_gmail_draft"),
  emailAccountId: z.string().uuid(),
});

export const confirmSendMessageSchema = z.object({
  action: z.literal("send"),
  emailAccountId: z.string().uuid(),
  confirm_send: z.literal(true),
  idempotency_key: z.string().trim().min(8).max(128),
});

export const outreachMessageActionSchema = z.discriminatedUnion("action", [
  editDraftMessageSchema,
  approveMessageSchema,
  pushGmailDraftSchema,
  confirmSendMessageSchema,
]);

export const syncGmailInboundSchema = z.object({
  mode: z.literal("sync_gmail"),
  emailAccountId: z.string().uuid(),
  maxResults: z.number().int().min(1).max(25).optional().default(10),
});

export const ingestInboundReplySchema = z.object({
  mode: z.literal("ingest_reply"),
  fromEmail: z.string().trim().email(),
  subject: z.string().trim().min(1).max(300),
  bodyText: z.string().trim().min(1).max(20000),
  campaignId: z.string().uuid().nullable().optional(),
  leadId: z.string().uuid().nullable().optional(),
  emailAccountId: z.string().uuid().nullable().optional(),
  gmailMessageId: z.string().trim().max(255).nullable().optional(),
  gmailThreadId: z.string().trim().max(255).nullable().optional(),
});

export const inboundEmailActionSchema = z.discriminatedUnion("mode", [
  syncGmailInboundSchema,
  ingestInboundReplySchema,
]);

export const createFollowUpSchema = z.object({
  title: z.string().trim().min(2).max(200),
  projectId: z.string().uuid().nullable().optional(),
  campaignId: z.string().uuid().nullable().optional(),
  leadId: z.string().uuid().nullable().optional(),
  dueAt: z.string().datetime().optional(),
  notes: z.string().trim().max(2000).optional().default(""),
});

export const updateFollowUpSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(["pending", "completed", "cancelled"]),
  notes: z.string().trim().max(2000).optional(),
});
