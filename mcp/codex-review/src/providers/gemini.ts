// GeminiProvider — independent reviewer via Antigravity CLI (`backend = "cli"`, default)
// or official Google Gemini REST API (`backend = "api"`, explicit opt-in only).
//
// Design ccsop-gemini-antigravity-support §3.4:
//   - `can_read_repo = false`: bridge injects authoritative contract, docs, and committed diff.
//   - Local audit session ID `gemini:<UUID>` for both backends (CLI runs in a fresh destroyed
//     ephemeral HOME per turn for pre-execution isolation; API is stateless HTTP per turn).
//   - NEVER silently falls back from subscription `cli` to paid `api` on any failure.

import { randomUUID } from "node:crypto";
import type { ResolvedConfig } from "../config.js";
import type { GeminiApiClient } from "../gemini-api-client.js";
import { DEFAULT_GEMINI_API_MODEL } from "../gemini-api-client.js";
import type { GeminiCliClient } from "../gemini-cli-client.js";
import { reviewOutputSchema } from "../review-output-schema.js";
import type {
  PersistedProviderSession,
  ProviderRunResult,
  ProviderSession,
  RenderedReviewPrompt,
  ReviewProvider,
} from "../review-provider.js";
import type { ReviewStage } from "../types.js";

export const GEMINI_REVIEW_SYSTEM = [
  "You are an independent, adversarial software reviewer for a delivery SOP.",
  "You did not write the material under review. Do not call any tools, do not read or write files, and do not execute commands.",
  "Evaluate correctness, missing requirements, security/isolation boundaries, regressions, and tests using ONLY the supplied evidence.",
  "Report concrete findings with file/line or missing_artifact evidence; never invent repository access or issues.",
  "Follow the authoritative reviewer contract in the prompt and return ONLY its single required JSON object with no prose or markdown fences.",
].join(" ");

export type GeminiCliRunner = Pick<GeminiCliClient, "resolution" | "runTurn">;

export interface GeminiProviderDeps {
  config: ResolvedConfig["review"]["gemini"];
  cliClient?: GeminiCliRunner;
  apiClient?: GeminiApiClient;
}

export class GeminiProvider implements ReviewProvider {
  readonly kind = "gemini" as const;
  readonly can_read_repo = false;

  constructor(private readonly deps: GeminiProviderDeps) {}

  async openSession(
    stage: ReviewStage,
    designId: string,
    prior?: PersistedProviderSession,
  ): Promise<ProviderSession> {
    const reuseId =
      prior?.provider_kind === this.kind &&
      prior.external_session_id.startsWith("gemini:")
        ? prior.external_session_id
        : `gemini:${randomUUID()}`;
    return {
      kind: this.kind,
      stage,
      designId,
      externalSessionId: reuseId,
    };
  }

  async runTurn(
    input: RenderedReviewPrompt,
    session: ProviderSession,
  ): Promise<ProviderRunResult> {
    const cfg = this.deps.config;
    if (cfg.backend === "cli") {
      const cli = this.deps.cliClient;
      if (!cli) {
        throw new Error("Gemini CLI backend was constructed without a CLI client");
      }
      // Subscription CLI path: NEVER catches and falls back to paid API.
      const result = await cli.runTurn({
        system: GEMINI_REVIEW_SYSTEM,
        userPrompt: input.text,
        workingDirectory: input.workingDirectory,
        model: cfg.model,
        effort: cfg.effort,
        timeoutSeconds: cfg.timeout_seconds,
        outputSchema: reviewOutputSchema(session.stage),
        extraStripEnvKeys: [cfg.key_env],
      });
      return {
        kind: "turn",
        text: result.text,
        provider_session_id: session.externalSessionId,
        usage: {
          input: result.usage.inputTokens,
          output: result.usage.outputTokens,
          total: result.usage.totalTokens,
          context_usage_pct: Math.min(1, result.usage.inputTokens / cfg.context_window),
        },
        ...(result.warnings.length ? { warnings: result.warnings } : {}),
      };
    }

    const api = this.deps.apiClient;
    if (!api) {
      throw new Error("Gemini API backend was constructed without an API client");
    }
    const result = await api.runTurn({
      system: GEMINI_REVIEW_SYSTEM,
      userPrompt: input.text,
      model: cfg.model || DEFAULT_GEMINI_API_MODEL,
      effort: cfg.effort,
      maxTokens: cfg.max_tokens,
      timeoutSeconds: cfg.timeout_seconds,
    });
    return {
      kind: "turn",
      text: result.text,
      provider_session_id: session.externalSessionId,
      usage: {
        input: result.usage.inputTokens,
        output: result.usage.outputTokens,
        total: result.usage.totalTokens,
        context_usage_pct: Math.min(1, result.usage.inputTokens / cfg.context_window),
      },
      warnings: [`Gemini API response model=${result.model}`],
    };
  }

  reviewerProvenance(): string {
    const cfg = this.deps.config;
    if (cfg.backend === "cli") {
      const res = this.deps.cliClient?.resolution;
      return (
        `Gemini reviewer backend=cli binary_source=${res?.source ?? "unknown"} ` +
        `binary=${res?.binaryPath ?? "unknown"} ` +
        `model=${cfg.model || "(host-default)"} effort=${cfg.effort || "(default)"} ` +
        `context_window=${cfg.context_window} context_usage_source=estimated`
      );
    }
    return (
      `Gemini reviewer backend=api model=${cfg.model || DEFAULT_GEMINI_API_MODEL} ` +
      `effort=${cfg.effort || "(default)"} context_window=${cfg.context_window} ` +
      "context_usage_source=estimated"
    );
  }

  closeSession(_session: ProviderSession): void {
    // Ephemeral isolation dirs are cleaned up per turn inside GeminiCliClient.
  }
}
