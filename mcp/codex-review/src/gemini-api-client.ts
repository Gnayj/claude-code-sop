// Official Google Gemini REST API client (`backend = "api"`, design §3.3, D2 / D7).
//
// Zero runtime npm dependencies (uses Node native fetch). Connects strictly to the official
// generativelanguage.googleapis.com endpoint, sends the API key via `x-goog-api-key` header
// (never in URL), enforces an exact official model×effort capability table (fail-fast before
// any HTTP request on unverified models or unsupported effort tiers), and emits fixed
// sanitized error messages without leaking credentials or raw upstream bodies.

import { z } from "zod";
import type { GeminiEffort } from "./config.js";

export const DEFAULT_GEMINI_API_MODEL = "gemini-2.5-pro";
export const GEMINI_API_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models";
export const GEMINI_API_MAX_RESPONSE_BYTES = 4 * 1024 * 1024;

export interface GeminiApiRunInput {
  system: string;
  userPrompt: string;
  model: string;
  effort?: GeminiEffort | "";
  maxTokens: number;
  timeoutSeconds: number;
}

export interface GeminiApiRunResult {
  text: string;
  model: string;
  usage: {
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
  };
}

export interface GeminiApiClient {
  runTurn(input: GeminiApiRunInput): Promise<GeminiApiRunResult>;
}

export class GeminiApiRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GeminiApiRequestError";
  }
}

type ThinkingCapability =
  | {
      mode: "budget";
      budgets: Readonly<Record<GeminiEffort, number>>;
    }
  | {
      mode: "level";
      levels: Readonly<Partial<Record<GeminiEffort, string>>>;
    };

const GEMINI_25_BUDGETS: Readonly<Record<GeminiEffort, number>> = {
  low: 1024,
  medium: 4096,
  high: 8192,
  xhigh: 16384,
  max: 24576,
};

const GEMINI_3_LEVELS: Readonly<Partial<Record<GeminiEffort, string>>> = {
  low: "low",
  medium: "medium",
  high: "high",
};

const GEMINI_4_LEVELS: Readonly<Partial<Record<GeminiEffort, string>>> = {
  low: "low",
  medium: "medium",
  high: "high",
  xhigh: "xhigh",
};

/**
 * Exact official model×thinking capability table (D7: no future-major regex wildcards).
 * Models absent from this table work with effort="" (thinkingConfig omitted) and fail-fast
 * before any HTTP request when a non-empty effort is supplied.
 */
export const GEMINI_API_THINKING_CAPABILITIES: Readonly<Record<string, ThinkingCapability>> = {
  // Gemini 2.5 family (ai.google.dev: uses thinkingBudget, NOT thinkingLevel)
  "gemini-2.5-pro": { mode: "budget", budgets: GEMINI_25_BUDGETS },
  "gemini-2.5-flash": { mode: "budget", budgets: GEMINI_25_BUDGETS },
  "gemini-2.5-flash-lite": { mode: "budget", budgets: GEMINI_25_BUDGETS },
  // Gemini 3 family (ai.google.dev: uses thinkingLevel low|medium|high)
  "gemini-3.8-flash": { mode: "level", levels: GEMINI_3_LEVELS },
  "gemini-3.6-flash": { mode: "level", levels: GEMINI_3_LEVELS },
  "gemini-3.5-flash-lite": { mode: "level", levels: GEMINI_3_LEVELS },
  "gemini-3.1-pro-preview": { mode: "level", levels: GEMINI_3_LEVELS },
  "gemini-3-flash-preview": { mode: "level", levels: GEMINI_3_LEVELS },
  "gemini-3-pro-preview": { mode: "level", levels: GEMINI_3_LEVELS },
  // Gemini 4 family (ai.google.dev: uses thinkingLevel low|medium|high|xhigh)
  "gemini-4-neon": { mode: "level", levels: GEMINI_4_LEVELS },
  "gemini-4-carbon": { mode: "level", levels: GEMINI_4_LEVELS },
  "gemini-4-argon": { mode: "level", levels: GEMINI_4_LEVELS },
  "gemini-4-hydrogen": { mode: "level", levels: GEMINI_4_LEVELS },
};

const SAFE_MODEL_PATTERN = /^[A-Za-z0-9._-]+$/;

export function validateGeminiApiModel(model: string): string {
  const trimmed = model.trim();
  if (!trimmed || !SAFE_MODEL_PATTERN.test(trimmed) || trimmed.includes("..")) {
    throw new GeminiApiRequestError(
      "Gemini API model id is invalid; expected letters, digits, dots, hyphens, or underscores without '..'",
    );
  }
  return trimmed;
}

export function buildGeminiApiThinkingConfig(
  model: string,
  effort: GeminiEffort | "" | undefined,
  maxTokens: number,
): Record<string, unknown> | undefined {
  if (!effort) return undefined;
  const capability = GEMINI_API_THINKING_CAPABILITIES[model.toLowerCase()];
  if (!capability) {
    throw new GeminiApiRequestError(
      `Gemini API effort="${effort}" is not mapped for model "${model}"; ` +
        `leave effort="" or choose a verified Gemini 2.5/3/4 model in the capability table`,
    );
  }
  if (capability.mode === "budget") {
    const budget = capability.budgets[effort];
    if (budget >= maxTokens) {
      throw new GeminiApiRequestError(
        `Gemini API thinkingBudget (${budget}) for effort="${effort}" must be strictly less than max_tokens (${maxTokens}); ` +
          "increase [review.gemini].max_tokens or lower effort",
      );
    }
    return { thinkingBudget: budget };
  }
  const level = capability.levels[effort];
  if (!level) {
    const supported = Object.keys(capability.levels).join("|");
    throw new GeminiApiRequestError(
      `Gemini API effort="${effort}" is not supported for model "${model}" (supported: ${supported}); ` +
        'lower effort or leave effort=""',
    );
  }
  return { thinkingLevel: level };
}

const NonNegInt = z.number().int().nonnegative().safe();

const GeminiPartSchema = z
  .object({
    text: z.string().optional(),
    thought: z.boolean().optional(),
    functionCall: z.unknown().optional(),
  })
  .passthrough();

const GeminiResponseSchema = z.object({
  modelVersion: z.string().min(1).optional(),
  candidates: z
    .array(
      z.object({
        finishReason: z.string().min(1),
        content: z.object({
          parts: z.array(GeminiPartSchema).min(1),
        }),
      }),
    )
    .min(1),
  usageMetadata: z.object({
    promptTokenCount: NonNegInt,
    candidatesTokenCount: NonNegInt.optional(),
    thoughtsTokenCount: NonNegInt.optional(),
    totalTokenCount: NonNegInt,
  }),
});

export class OfficialGeminiApiClient implements GeminiApiClient {
  constructor(
    private readonly opts: {
      keyEnv: string;
      fetch?: typeof globalThis.fetch;
    },
  ) {}

  async runTurn(input: GeminiApiRunInput): Promise<GeminiApiRunResult> {
    const key = process.env[this.opts.keyEnv]?.trim();
    if (!key) {
      throw new GeminiApiRequestError(
        `Gemini API key missing: set ${this.opts.keyEnv} in the review bridge process environment (or use default backend="cli")`,
      );
    }

    const model = validateGeminiApiModel(input.model || DEFAULT_GEMINI_API_MODEL);
    const thinkingConfig = buildGeminiApiThinkingConfig(model, input.effort, input.maxTokens);

    const endpoint = `${GEMINI_API_BASE_URL}/${encodeURIComponent(model)}:generateContent`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), input.timeoutSeconds * 1000);

    try {
      const response = await (this.opts.fetch ?? globalThis.fetch)(endpoint, {
        method: "POST",
        redirect: "error",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": key,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: input.system }] },
          contents: [{ role: "user", parts: [{ text: input.userPrompt }] }],
          generationConfig: {
            responseMimeType: "application/json",
            maxOutputTokens: input.maxTokens,
            ...(thinkingConfig ? { thinkingConfig } : {}),
          },
        }),
      });

      if (!response.ok) {
        await response.body?.cancel();
        const hint =
          response.status === 400
            ? "invalid request or unsupported model parameters"
            : response.status === 401 || response.status === 403
              ? "check the API key and model permissions"
              : response.status === 404
                ? "model not found"
                : response.status === 429
                  ? "rate limited or quota exceeded"
                  : "request failed";
        throw new GeminiApiRequestError(`Gemini API HTTP ${response.status}: ${hint}`);
      }

      if (!response.body) {
        throw new GeminiApiRequestError("Gemini API response body missing");
      }

      const reader = response.body.getReader();
      const chunks: Uint8Array[] = [];
      let size = 0;
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          size += value.byteLength;
          if (size > GEMINI_API_MAX_RESPONSE_BYTES) {
            await reader.cancel();
            throw new GeminiApiRequestError("Gemini API response exceeds 4 MiB limit");
          }
          chunks.push(value);
        }
      } finally {
        reader.releaseLock();
      }

      let raw: unknown;
      try {
        raw = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      } catch {
        throw new GeminiApiRequestError("Gemini API returned invalid response JSON");
      }

      const parsed = GeminiResponseSchema.safeParse(raw);
      if (!parsed.success) {
        throw new GeminiApiRequestError(
          "Gemini API returned incomplete or invalid completion structure",
        );
      }

      const candidate = parsed.data.candidates[0]!;
      if (candidate.finishReason !== "STOP") {
        const knownReasons = new Set([
          "MAX_TOKENS",
          "SAFETY",
          "RECITATION",
          "BLOCKLIST",
          "PROHIBITED_CONTENT",
          "SPII",
          "MALFORMED_FUNCTION_CALL",
        ]);
        const safeReason = knownReasons.has(candidate.finishReason)
          ? candidate.finishReason
          : "NON_STOP";
        throw new GeminiApiRequestError(
          `Gemini API completion stopped: ${safeReason}` +
            (safeReason === "MAX_TOKENS"
              ? "; increase max_tokens or reduce review scope"
              : "; no review accepted"),
        );
      }

      if (candidate.content.parts.some((part) => part.functionCall !== undefined)) {
        throw new GeminiApiRequestError(
          "Gemini API returned unexpected functionCall in tool-less review",
        );
      }

      const text = candidate.content.parts
        .filter((part) => part.thought !== true && typeof part.text === "string")
        .map((part) => part.text as string)
        .join("")
        .trim();

      if (!text) {
        throw new GeminiApiRequestError("Gemini API returned empty review text");
      }

      const u = parsed.data.usageMetadata;
      const inputTokens = u.promptTokenCount;
      const outputTokens = (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0);
      const totalTokens = u.totalTokenCount;
      if (totalTokens < inputTokens) {
        throw new GeminiApiRequestError("Gemini API returned inconsistent usageMetadata");
      }

      return {
        text,
        model: parsed.data.modelVersion ?? model,
        usage: {
          inputTokens,
          outputTokens,
          totalTokens,
        },
      };
    } catch (error) {
      if (error instanceof GeminiApiRequestError) throw error;
      throw new GeminiApiRequestError(
        controller.signal.aborted
          ? "Gemini API request timed out"
          : "Gemini API network or response read failed",
      );
    } finally {
      clearTimeout(timer);
    }
  }
}
