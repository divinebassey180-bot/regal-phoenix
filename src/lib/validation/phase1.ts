import { z } from "zod";
import { ALL_PERMISSIONS } from "@/types/platform";

const hexColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9A-Fa-f]{6}$/, "Must be a valid 6-digit hex colour (#RRGGBB)")
  .transform((val) => val.toUpperCase());

export const slugSchema = z
  .string()
  .trim()
  .min(2, "Slug must be at least 2 characters")
  .max(64, "Slug cannot exceed 64 characters")
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "Slug may only contain lowercase letters, numbers, and hyphens"
  );

export const createOrganisationSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Organisation name must be at least 2 characters")
    .max(80, "Organisation name cannot exceed 80 characters"),
  slug: slugSchema.optional(),
  description: z.string().trim().max(500).optional().default(""),
});

export const updateOrganisationSettingsSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(500).default(""),
  monthly_ai_token_limit: z.coerce
    .number()
    .int()
    .min(10_000, "Minimum token quota is 10,000")
    .max(500_000_000),
  monthly_ai_budget_usd: z.coerce
    .number()
    .min(0, "Budget cannot be negative")
    .max(100_000),
});

export const createProjectSchema = z.object({
  name: z.string().trim().min(2, "Project name is required").max(100),
  slug: slugSchema.optional(),
  description: z.string().trim().max(1000).optional().default(""),
  status: z
    .enum(["active", "paused", "completed", "archived"])
    .optional()
    .default("active"),
  visibility: z
    .enum(["organisation", "restricted"])
    .optional()
    .default("organisation"),
});

export const updateProjectSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  description: z.string().trim().max(1000).optional(),
  status: z.enum(["active", "paused", "completed", "archived"]).optional(),
  visibility: z.enum(["organisation", "restricted"]).optional(),
});

export const assignProjectMemberSchema = z.object({
  user_id: z.string().uuid("Valid user ID required"),
  project_role: z.enum(["lead", "contributor", "viewer"]),
});

export const createInvitationSchema = z.object({
  email: z.string().trim().email("Valid email address required").toLowerCase(),
  role_id: z.string().uuid("Valid role ID required"),
});

export const updateMemberSchema = z.object({
  member_id: z.string().uuid(),
  role_id: z.string().uuid().optional(),
  status: z.enum(["active", "suspended"]).optional(),
});

const permissionEnum = z.enum(ALL_PERMISSIONS);

export const createRoleSchema = z.object({
  name: z.string().trim().min(2).max(60),
  key: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .regex(/^[a-z0-9_]+$/, "Role key must be lowercase alphanumeric/underscore"),
  description: z.string().trim().max(300).optional().default(""),
  permissions: z.array(permissionEnum).min(1, "Select at least one permission"),
});

export const updateRoleSchema = z.object({
  role_id: z.string().uuid(),
  name: z.string().trim().min(2).max(60).optional(),
  description: z.string().trim().max(300).optional(),
  permissions: z.array(permissionEnum).min(1).optional(),
});

export const updateThemeSchema = z.object({
  obsidian: hexColorSchema,
  charcoal: hexColorSchema,
  antique_gold: hexColorSchema,
  deep_antique_gold: hexColorSchema,
  champagne: hexColorSchema,
  ivory: hexColorSchema,
  muted_ivory: hexColorSchema,
});

export const acceptInvitationSchema = z.object({
  token: z.string().trim().min(16, "Invalid invitation token"),
});
