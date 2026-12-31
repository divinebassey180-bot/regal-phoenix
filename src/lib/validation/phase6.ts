import { z } from "zod";

export const upsertGoogleOAuthConfigSchema = z.object({
  clientId: z.string().trim().min(10, "Valid Google OAuth Client ID is required"),
  clientSecret: z
    .string()
    .trim()
    .min(6, "Valid Google OAuth Client Secret is required"),
  redirectUriOverride: z
    .string()
    .trim()
    .url()
    .nullable()
    .optional(),
});

export const connectSpreadsheetSchema = z.object({
  action: z.literal("connect_spreadsheet"),
  emailAccountId: z.string().uuid(),
  spreadsheetIdOrUrl: z.string().trim().min(5),
  projectId: z.string().uuid().nullable().optional(),
});

export const readWorksheetSchema = z.object({
  action: z.literal("read_worksheet"),
  emailAccountId: z.string().uuid(),
  spreadsheetRecordId: z.string().uuid(),
  sheetName: z.string().trim().min(1).max(200),
});

export const leadColumnMappingSchema = z.object({
  company_name: z.string().trim().min(1),
  website: z.string().trim().optional(),
  description: z.string().trim().optional(),
  industry: z.string().trim().optional(),
  location: z.string().trim().optional(),
  public_email: z.string().trim().optional(),
  opportunity: z.string().trim().optional(),
});

export const previewSheetImportSchema = z.object({
  action: z.literal("preview_import"),
  emailAccountId: z.string().uuid(),
  spreadsheetRecordId: z.string().uuid(),
  sheetName: z.string().trim().min(1).max(200),
  projectId: z.string().uuid().nullable().optional(),
  columnMapping: leadColumnMappingSchema,
});

export const executeSheetImportSchema = z.object({
  action: z.literal("execute_import"),
  importJobId: z.string().uuid(),
  confirmImport: z.literal(true),
  enrichExistingMissingFields: z.boolean().optional().default(true),
});

export const createSheetExportSchema = z.object({
  action: z.literal("export_google_sheet"),
  emailAccountId: z.string().uuid(),
  exportType: z.enum(["leads", "campaigns", "followups", "reports"]),
  projectId: z.string().uuid().nullable().optional(),
  campaignId: z.string().uuid().nullable().optional(),
  targetMode: z.enum(["create_new", "update_existing"]),
  newSpreadsheetTitle: z.string().trim().min(2).max(160).optional(),
  spreadsheetRecordId: z.string().uuid().optional(),
  sheetName: z.string().trim().min(1).max(200).optional().default("Export"),
  writeMode: z.enum(["overwrite", "append"]).optional().default("overwrite"),
});

export const sheetsActionSchema = z.discriminatedUnion("action", [
  connectSpreadsheetSchema,
  readWorksheetSchema,
  previewSheetImportSchema,
  executeSheetImportSchema,
  createSheetExportSchema,
]);
