import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod";
import { estimateTokenCount } from "@/server/documents/chunker";
import {
  checkOrganisationAiQuota,
  getGeminiClient,
  getModelFallbackChain,
  isModelFallbackEligibleError,
  markModelQuotaExhausted,
  recordAiUsage,
} from "@/server/gemini/client";

export type GeminiTaskType =
  | "classification"
  | "extraction"
  | "summarization"
  | "chat_routine"
  | "document_reasoning"
  | "compatibility_assessment"
  | "email_generation"
  | "grant_answer"
  | "writing_analysis"
  | "playbook_assistance"
  | "consistency_audit"
  | "screenshot_analysis";

export type GeminiRoutingTier = "lite" | "routine" | "reasoning" | "frontier";

export function routeModelForTask(
  taskType: GeminiTaskType,
  overrideTier?: GeminiRoutingTier | "routine" | "reasoning" | "frontier"
): string {
  if (overrideTier === "frontier") return "gemini-4-carbon";
  if (overrideTier === "reasoning") return "gemini-4-neon";
  if (overrideTier === "lite") return "gemini-3.5-flash-lite";
  if (overrideTier === "routine") return "gemini-helium";

  switch (taskType) {
    case "classification":
    case "extraction":
      return "gemini-3.5-flash-lite";
    case "summarization":
    case "chat_routine":
    case "email_generation":
      return "gemini-helium";
    case "document_reasoning":
    case "compatibility_assessment":
    case "grant_answer":
    case "writing_analysis":
    case "playbook_assistance":
    case "screenshot_analysis":
      return "gemini-4-neon";
    case "consistency_audit":
      return "gemini-4-carbon";
    default:
      return "gemini-helium";
  }
}

// Sliding-window in-memory rate limiter per organisation (burst protection)
const orgRequestTimestamps = new Map<string, number[]>();

export function checkOrganisationRateLimit(
  organisationId: string,
  maxRequestsPerMinute = 30
): { allowed: boolean; retryAfterMs: number } {
  const now = Date.now();
  const windowStart = now - 60_000;
  const recent = (orgRequestTimestamps.get(organisationId) ?? []).filter(
    (ts) => ts > windowStart
  );

  if (recent.length >= maxRequestsPerMinute) {
    const oldest = recent[0];
    return {
      allowed: false,
      retryAfterMs: Math.max(1000, oldest + 60_000 - now),
    };
  }

  recent.push(now);
  orgRequestTimestamps.set(organisationId, recent);
  return { allowed: true, retryAfterMs: 0 };
}

export function resetRateLimiterForTests(): void {
  orgRequestTimestamps.clear();
}

export class AiQuotaExceededError extends Error {
  status = 429;
  constructor(message: string) {
    super(message);
    this.name = "AiQuotaExceededError";
  }
}

export class AiRateLimitError extends Error {
  status = 429;
  constructor(message: string) {
    super(message);
    this.name = "AiRateLimitError";
  }
}

function isTransientError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message.toLowerCase() : "";
  return (
    msg.includes("429") ||
    msg.includes("503") ||
    msg.includes("504") ||
    msg.includes("timeout") ||
    msg.includes("temporarily") ||
    msg.includes("econnreset")
  );
}

async function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    throw new Error("Request cancelled.");
  }
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(new Error("Request cancelled."));
      },
      { once: true }
    );
  });
}

export interface GeminiGenerationResult {
  text: string;
  model: string;
  interactionId: string | null;
  inputTokens: number;
  outputTokens: number;
}

export async function generateGeminiText(params: {
  supabase: SupabaseClient;
  organisationId: string;
  projectId?: string | null;
  userId: string;
  taskType: GeminiTaskType;
  tierOverride?: GeminiRoutingTier;
  systemInstruction: string;
  prompt: string;
  previousInteractionId?: string | null;
  maxOutputTokens?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
}): Promise<GeminiGenerationResult> {
  const rate = checkOrganisationRateLimit(params.organisationId);
  if (!rate.allowed) {
    await recordAiUsage(params.supabase, {
      organisationId: params.organisationId,
      projectId: params.projectId,
      userId: params.userId,
      model: routeModelForTask(params.taskType, params.tierOverride),
      taskType: params.taskType,
      inputTokens: 0,
      outputTokens: 0,
      status: "rate_limited",
      errorMessage: `Rate limited; retry in ${Math.ceil(rate.retryAfterMs / 1000)}s`,
    });
    throw new AiRateLimitError(
      `Organisation AI rate limit reached. Retry in ${Math.ceil(
        rate.retryAfterMs / 1000
      )}s.`
    );
  }

  const quota = await checkOrganisationAiQuota(
    params.supabase,
    params.organisationId
  );
  if (!quota.allowed) {
    await recordAiUsage(params.supabase, {
      organisationId: params.organisationId,
      projectId: params.projectId,
      userId: params.userId,
      model: routeModelForTask(params.taskType, params.tierOverride),
      taskType: params.taskType,
      inputTokens: 0,
      outputTokens: 0,
      status: "quota_exceeded",
      errorMessage: `Monthly quota exceeded (${quota.usedTokens}/${quota.tokenLimit})`,
    });
    throw new AiQuotaExceededError(
      `Organisation monthly AI quota exceeded (${quota.usedTokens.toLocaleString()} / ${quota.tokenLimit.toLocaleString()} tokens).`
    );
  }

  const primaryModel = routeModelForTask(params.taskType, params.tierOverride);
  const candidateModels = getModelFallbackChain(primaryModel);
  const ai = getGeminiClient();
  const timeoutMs = params.timeoutMs ?? 60_000;
  const startedAt = Date.now();

  // Enforce prompt character budget to guard token spend
  const trimmedPrompt =
    params.prompt.length > 60_000
      ? `${params.prompt.slice(0, 60_000)}\n\n[Content truncated to fit token budget]`
      : params.prompt;

  let lastError: unknown;
  for (let mIdx = 0; mIdx < candidateModels.length; mIdx += 1) {
    const model = candidateModels[mIdx];
    let switchedModel = false;

    for (let attempt = 0; attempt <= 2; attempt++) {
      if (params.signal?.aborted) {
        await recordAiUsage(params.supabase, {
          organisationId: params.organisationId,
          projectId: params.projectId,
          userId: params.userId,
          model,
          taskType: params.taskType,
          inputTokens: estimateTokenCount(trimmedPrompt),
          outputTokens: 0,
          latencyMs: Date.now() - startedAt,
          status: "cancelled",
          errorMessage: "Cancelled by caller",
        });
        throw new Error("Gemini request was cancelled.");
      }

      try {
        const interaction = await ai.interactions.create(
          {
            model,
            input: trimmedPrompt,
            system_instruction: params.systemInstruction,
            ...(params.previousInteractionId
              ? { previous_interaction_id: params.previousInteractionId }
              : {}),
            generation_config: {
              max_output_tokens: params.maxOutputTokens ?? 2048,
            },
          },
          {
            timeout: Math.min(timeoutMs, 25_000),
            maxRetries: 0,
            signal: params.signal,
          }
        );

        const text = interaction.output_text?.trim() ?? "";
        const inputTokens =
          interaction.usage?.total_input_tokens ??
          estimateTokenCount(params.systemInstruction + trimmedPrompt);
        const outputTokens =
          interaction.usage?.total_output_tokens ?? estimateTokenCount(text);

        await recordAiUsage(params.supabase, {
          organisationId: params.organisationId,
          projectId: params.projectId,
          userId: params.userId,
          model,
          taskType: params.taskType,
          inputTokens,
          outputTokens,
          latencyMs: Date.now() - startedAt,
          status: "completed",
        });

        return {
          text,
          model,
          interactionId: interaction.id ?? null,
          inputTokens,
          outputTokens,
        };
      } catch (err) {
        lastError = err;
        if (params.signal?.aborted) {
          await recordAiUsage(params.supabase, {
            organisationId: params.organisationId,
            projectId: params.projectId,
            userId: params.userId,
            model,
            taskType: params.taskType,
            inputTokens: estimateTokenCount(trimmedPrompt),
            outputTokens: 0,
            latencyMs: Date.now() - startedAt,
            status: "cancelled",
            errorMessage: "Request aborted",
          });
          throw new Error("Gemini request cancelled.");
        }

        // Switch immediately to fallback model if this model is out of quota / unavailable / overloaded
        if (
          mIdx < candidateModels.length - 1 &&
          isModelFallbackEligibleError(err)
        ) {
          markModelQuotaExhausted(model);
          switchedModel = true;
          break;
        }

        if (attempt < 2 && isTransientError(err)) {
          const backoffMs = 500 * Math.pow(2, attempt) + Math.random() * 250;
          await sleep(backoffMs, params.signal);
          continue;
        }
        break;
      }
    }

    if (!switchedModel) {
      break;
    }
  }

  const errMsg =
    lastError instanceof Error ? lastError.message : "Gemini request failed.";
  await recordAiUsage(params.supabase, {
    organisationId: params.organisationId,
    projectId: params.projectId,
    userId: params.userId,
    model: primaryModel,
    taskType: params.taskType,
    inputTokens: estimateTokenCount(trimmedPrompt),
    outputTokens: 0,
    latencyMs: Date.now() - startedAt,
    status: "failed",
    errorMessage: errMsg,
  });
  throw lastError instanceof Error ? lastError : new Error(errMsg);
}

export async function generateStructuredJson<T>(params: {
  supabase: SupabaseClient;
  organisationId: string;
  projectId?: string | null;
  userId: string;
  taskType: GeminiTaskType;
  tierOverride?: GeminiRoutingTier;
  systemInstruction: string;
  prompt: string;
  jsonSchema: Record<string, unknown>;
  zodSchema: z.ZodType<T>;
  maxOutputTokens?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
}): Promise<{
  data: T;
  model: string;
  inputTokens: number;
  outputTokens: number;
}> {
  const rate = checkOrganisationRateLimit(params.organisationId);
  if (!rate.allowed) {
    throw new AiRateLimitError(
      `Organisation AI rate limit reached. Retry in ${Math.ceil(
        rate.retryAfterMs / 1000
      )}s.`
    );
  }

  const quota = await checkOrganisationAiQuota(
    params.supabase,
    params.organisationId
  );
  if (!quota.allowed) {
    throw new AiQuotaExceededError(
      `Organisation monthly AI quota exceeded (${quota.usedTokens.toLocaleString()} / ${quota.tokenLimit.toLocaleString()} tokens).`
    );
  }

  const primaryModel = routeModelForTask(params.taskType, params.tierOverride);
  const candidateModels = getModelFallbackChain(primaryModel);
  const ai = getGeminiClient();
  const startedAt = Date.now();
  let lastError: unknown;

  for (let mIdx = 0; mIdx < candidateModels.length; mIdx += 1) {
    const model = candidateModels[mIdx];
    try {
      const interaction = await ai.interactions.create(
        {
          model,
          input: params.prompt,
          system_instruction: params.systemInstruction,
          generation_config: {
            max_output_tokens: params.maxOutputTokens ?? 2048,
          },
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: params.jsonSchema,
          },
        },
        {
          timeout: Math.min(params.timeoutMs ?? 25_000, 25_000),
          maxRetries: 0,
          signal: params.signal,
        }
      );

      const rawText = interaction.output_text?.trim() ?? "{}";
      const parsedJson = JSON.parse(rawText);
      const validated = params.zodSchema.parse(parsedJson);

      const inputTokens =
        interaction.usage?.total_input_tokens ??
        estimateTokenCount(params.systemInstruction + params.prompt);
      const outputTokens =
        interaction.usage?.total_output_tokens ?? estimateTokenCount(rawText);

      await recordAiUsage(params.supabase, {
        organisationId: params.organisationId,
        projectId: params.projectId,
        userId: params.userId,
        model,
        taskType: params.taskType,
        inputTokens,
        outputTokens,
        latencyMs: Date.now() - startedAt,
        status: "completed",
      });

      return {
        data: validated,
        model,
        inputTokens,
        outputTokens,
      };
    } catch (err) {
      lastError = err;
      if (
        !params.signal?.aborted &&
        mIdx < candidateModels.length - 1 &&
        isModelFallbackEligibleError(err)
      ) {
        markModelQuotaExhausted(model);
        continue;
      }
      break;
    }
  }

  const errMsg =
    lastError instanceof Error
      ? lastError.message
      : "Structured JSON generation failed.";
  await recordAiUsage(params.supabase, {
    organisationId: params.organisationId,
    projectId: params.projectId,
    userId: params.userId,
    model: primaryModel,
    taskType: params.taskType,
    inputTokens: estimateTokenCount(params.prompt),
    outputTokens: 0,
    latencyMs: Date.now() - startedAt,
    status: params.signal?.aborted ? "cancelled" : "failed",
    errorMessage: errMsg,
  });
  throw lastError instanceof Error ? lastError : new Error(errMsg);
}

export async function generateGeminiVisionStructuredJson<T>(params: {
  supabase: SupabaseClient;
  organisationId: string;
  projectId?: string | null;
  userId: string;
  taskType: GeminiTaskType;
  tierOverride?: GeminiRoutingTier;
  systemInstruction: string;
  prompt: string;
  imageBuffer: Buffer;
  mimeType: "image/png" | "image/jpeg" | "image/webp";
  jsonSchema: Record<string, unknown>;
  zodSchema: z.ZodType<T>;
  maxOutputTokens?: number;
  timeoutMs?: number;
}): Promise<{
  data: T;
  model: string;
  inputTokens: number;
  outputTokens: number;
}> {
  const rate = checkOrganisationRateLimit(params.organisationId);
  if (!rate.allowed) {
    throw new AiRateLimitError(
      `Organisation AI rate limit reached. Retry in ${Math.ceil(
        rate.retryAfterMs / 1000
      )}s.`
    );
  }

  const quota = await checkOrganisationAiQuota(
    params.supabase,
    params.organisationId
  );
  if (!quota.allowed) {
    throw new AiQuotaExceededError(
      `Organisation monthly AI quota exceeded (${quota.usedTokens.toLocaleString()} / ${quota.tokenLimit.toLocaleString()} tokens).`
    );
  }

  const primaryModel = routeModelForTask(params.taskType, params.tierOverride);
  const candidateModels = getModelFallbackChain(primaryModel);
  const ai = getGeminiClient();
  const startedAt = Date.now();
  const base64Data = params.imageBuffer.toString("base64");
  let lastError: unknown;

  for (let mIdx = 0; mIdx < candidateModels.length; mIdx += 1) {
    const model = candidateModels[mIdx];
    try {
      const interaction = await ai.interactions.create(
        {
          model,
          input: [
            { type: "text", text: params.prompt },
            {
              type: "image",
              data: base64Data,
              mime_type: params.mimeType,
            },
          ],
          system_instruction: params.systemInstruction,
          generation_config: {
            max_output_tokens: params.maxOutputTokens ?? 3500,
          },
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: params.jsonSchema,
          },
        },
        {
          timeout: Math.min(params.timeoutMs ?? 25_000, 25_000),
          maxRetries: 0,
        }
      );

      const rawText = interaction.output_text?.trim() ?? "{}";
      const parsedJson = JSON.parse(rawText);
      const validated = params.zodSchema.parse(parsedJson);

      const inputTokens =
        interaction.usage?.total_input_tokens ??
        Math.ceil(params.imageBuffer.length / 512) +
          estimateTokenCount(params.systemInstruction + params.prompt);
      const outputTokens =
        interaction.usage?.total_output_tokens ?? estimateTokenCount(rawText);

      await recordAiUsage(params.supabase, {
        organisationId: params.organisationId,
        projectId: params.projectId,
        userId: params.userId,
        model,
        taskType: params.taskType,
        inputTokens,
        outputTokens,
        latencyMs: Date.now() - startedAt,
        status: "completed",
      });

      return {
        data: validated,
        model,
        inputTokens,
        outputTokens,
      };
    } catch (err) {
      lastError = err;
      if (
        mIdx < candidateModels.length - 1 &&
        isModelFallbackEligibleError(err)
      ) {
        markModelQuotaExhausted(model);
        continue;
      }
      break;
    }
  }

  const errMsg =
    lastError instanceof Error
      ? lastError.message
      : "Multimodal vision JSON generation failed.";
  await recordAiUsage(params.supabase, {
    organisationId: params.organisationId,
    projectId: params.projectId,
    userId: params.userId,
    model: primaryModel,
    taskType: params.taskType,
    inputTokens: Math.ceil(params.imageBuffer.length / 512) + 200,
    outputTokens: 0,
    latencyMs: Date.now() - startedAt,
    status: "failed",
    errorMessage: errMsg,
  });
  throw lastError instanceof Error ? lastError : new Error(errMsg);
}

