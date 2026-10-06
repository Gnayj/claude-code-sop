import { randomUUID } from "node:crypto";
import type { DeepSeekClient } from "../deepseek-client.js";
import type { ResolvedConfig } from "../config.js";
import type {
  PersistedProviderSession, ProviderRunResult, ProviderSession,
  RenderedReviewPrompt, ReviewProvider,
} from "../review-provider.js";
import type { ReviewStage } from "../types.js";

const REVIEW_SYSTEM = [
  "You are an independent software reviewer. You did not write the material under review.",
  "Check correctness, missing requirements, regressions and tests using the supplied evidence.",
  "Report concrete findings with file/line evidence; do not invent repository access or issues.",
  "Follow the authoritative reviewer contract in the user message.",
  "Return ONLY its required JSON object, without prose, markdown fences or hidden reasoning.",
].join(" ");

export class DeepSeekProvider implements ReviewProvider {
  readonly kind = "deepseek" as const;
  readonly can_read_repo = false;

  constructor(
    private readonly client: DeepSeekClient,
    private readonly config: ResolvedConfig["review"]["deepseek"],
  ) {}

  async openSession(
    stage: ReviewStage, designId: string, prior?: PersistedProviderSession,
  ): Promise<ProviderSession> {
    return {
      kind: this.kind, stage, designId,
      // A local audit identity only. Every HTTP request is fresh; no remote resume exists.
      externalSessionId: prior?.provider_kind === this.kind && prior.external_session_id
        ? prior.external_session_id : `deepseek:${randomUUID()}`,
    };
  }

  async runTurn(input: RenderedReviewPrompt, session: ProviderSession): Promise<ProviderRunResult> {
    const result = await this.client.runTurn({
      system: REVIEW_SYSTEM, userPrompt: input.text,
      model: this.config.model, effort: this.config.effort,
      maxTokens: this.config.max_tokens, timeoutSeconds: this.config.timeout_seconds,
    });
    return {
      kind: "turn", text: result.text,
      provider_session_id: session.externalSessionId,
      usage: {
        input: result.usage.inputTokens, output: result.usage.outputTokens,
        total: result.usage.totalTokens,
        context_usage_pct: Math.min(1, result.usage.inputTokens / this.config.context_window),
      },
      warnings: [`DeepSeek response model=${result.model}`],
    };
  }

  reviewerProvenance(): string {
    return `DeepSeek reviewer backend=api model=${this.config.model} effort=${this.config.effort} ` +
      `context_window=${this.config.context_window} context_usage_source=estimated`;
  }

  closeSession(_session: ProviderSession): void {
    // No remote resources or resumable HTTP conversation.
  }
}
