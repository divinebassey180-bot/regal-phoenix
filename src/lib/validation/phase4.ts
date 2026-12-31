import { z } from "zod";
import type { CompatibilityWeights } from "@/types/platform";

export const DEFAULT_COMPATIBILITY_WEIGHTS: CompatibilityWeights = {
  problem_fit: 30,
  market_alignment: 25,
  operational_readiness: 20,
  impact_potential: 15,
  compliance_risk: 10,
};

export const compatibilityWeightsSchema = z.object({
  problem_fit: z.coerce.number().min(0).max(100),
  market_alignment: z.coerce.number().min(0).max(100),
  operational_readiness: z.coerce.number().min(0).max(100),
  impact_potential: z.coerce.number().min(0).max(100),
  compliance_risk: z.coerce.number().min(0).max(100),
});

export const safeHttpUrlSchema = z
  .string()
  .trim()
  .url("Valid URL required")
  .refine(
    (u) => u.startsWith("https://") || u.startsWith("http://"),
    "Only HTTP/HTTPS URLs are permitted"
  );

export const createManualLeadSchema = z.object({
  project_id: z.string().uuid().nullable().optional().default(null),
  company_name: z.string().trim().min(2).max(160),
  website: safeHttpUrlSchema.nullable().optional().default(null),
  description: z.string().trim().max(2000).optional().default(""),
  industry: z.string().trim().max(120).optional().default(""),
  location: z.string().trim().max(120).optional().default(""),
  public_email: z
    .string()
    .trim()
    .email("Invalid email")
    .nullable()
    .optional()
    .default(null),
  email_source: safeHttpUrlSchema.nullable().optional().default(null),
  opportunity: z.string().trim().max(1000).optional().default(""),
});

export const researchLeadsSchema = z
  .object({
    project_id: z.string().uuid().nullable().optional().default(null),
    query: z.string().trim().max(500).optional().default(""),
    website_url: safeHttpUrlSchema.nullable().optional().default(null),
    max_results: z.coerce.number().int().min(1).max(10).optional().default(5),
  })
  .refine((d) => Boolean(d.query.trim() || d.website_url), {
    message: "Provide either a search query or a target website URL.",
  });

export const assessLeadSchema = z.object({
  project_id: z.string().uuid().nullable().optional().default(null),
  weights: compatibilityWeightsSchema
    .optional()
    .default(DEFAULT_COMPATIBILITY_WEIGHTS),
});

export const updateLeadStatusSchema = z.object({
  verification_status: z.enum([
    "unverified",
    "researched",
    "verified",
    "qualified",
    "rejected",
  ]),
});
