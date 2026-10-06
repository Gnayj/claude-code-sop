// Official DeepSeek Chat Completions transport. No retries, redirects or provider fallback.
import { z } from "zod";
import type { DeepSeekEffort } from "./config.js";

export const DEEPSEEK_ENDPOINT = "https://api.deepseek.com/chat/completions";
export const DEEPSEEK_MAX_RESPONSE_BYTES = 4 * 1024 * 1024;

export interface DeepSeekRunInput {
  system: string;
  userPrompt: string;
  model: string;
  effort: DeepSeekEffort;
  maxTokens: number;
  timeoutSeconds: number;
}

export interface DeepSeekRunResult {
  text: string;
  model: string;
  usage: { inputTokens: number; outputTokens: number; totalTokens: number };
}

export interface DeepSeekClient {
  runTurn(input: DeepSeekRunInput): Promise<DeepSeekRunResult>;
}

const Tokens = z.number().int().nonnegative().safe();
const Completion = z.object({
  model: z.string().min(1),
  choices: z.array(z.object({
    finish_reason: z.literal("stop"),
    message: z.object({
      content: z.string().trim().min(1),
      tool_calls: z.array(z.unknown()).max(0).nullish(),
      function_call: z.null().optional(),
    }),
  })).length(1),
  usage: z.object({
    prompt_tokens: Tokens,
    completion_tokens: Tokens,
    total_tokens: Tokens,
  }).refine(v => v.total_tokens === v.prompt_tokens + v.completion_tokens),
});

// Error messages are fixed strings: upstream bodies/headers and fetch errors may contain secrets.
export class DeepSeekRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DeepSeekRequestError";
  }
}

export class OfficialDeepSeekClient implements DeepSeekClient {
  constructor(private readonly opts: {
    keyEnv: string;
    fetch?: typeof globalThis.fetch;
  }) {}

  async runTurn(input: DeepSeekRunInput): Promise<DeepSeekRunResult> {
    const key = process.env[this.opts.keyEnv]?.trim();
    if (!key) {
      throw new DeepSeekRequestError(
        `DeepSeek API key missing: set ${this.opts.keyEnv} in the review bridge process environment`,
      );
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), input.timeoutSeconds * 1000);
    try {
      const response = await (this.opts.fetch ?? globalThis.fetch)(DEEPSEEK_ENDPOINT, {
        method: "POST",
        redirect: "error",
        signal: controller.signal,
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model: input.model,
          thinking: { type: "enabled" },
          reasoning_effort: input.effort,
          max_tokens: input.maxTokens,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: input.system },
            { role: "user", content: input.userPrompt },
          ],
        }),
      });
      if (!response.ok) {
        await response.body?.cancel();
        const hint = response.status === 401 ? "check the API key"
          : response.status === 402 ? "check API balance"
          : response.status === 429 ? "rate limited; retry later"
          : "request failed";
        throw new DeepSeekRequestError(`DeepSeek HTTP ${response.status}: ${hint}`);
      }
      if (!response.body) throw new DeepSeekRequestError("DeepSeek response body missing");
      const reader = response.body.getReader();
      const chunks: Uint8Array[] = [];
      let size = 0;
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          size += value.byteLength;
          if (size > DEEPSEEK_MAX_RESPONSE_BYTES) {
            await reader.cancel();
            throw new DeepSeekRequestError("DeepSeek response exceeds 4 MiB limit");
          }
          chunks.push(value);
        }
      } finally {
        reader.releaseLock();
      }
      let raw: unknown;
      try { raw = JSON.parse(Buffer.concat(chunks).toString("utf8")); }
      catch { throw new DeepSeekRequestError("DeepSeek returned invalid response JSON"); }
      // Only echo a documented enum, never an arbitrary upstream error/message.
      const stopped = z.object({ choices: z.array(z.object({
        finish_reason: z.enum(["length", "content_filter", "tool_calls", "insufficient_system_resource", "aborted"]),
      })).min(1) }).safeParse(raw);
      if (stopped.success) {
        const reason = stopped.data.choices[0]!.finish_reason;
        throw new DeepSeekRequestError(`DeepSeek completion stopped: ${reason}` +
          (reason === "length" ? "; increase max_tokens or reduce review scope" : "; no review accepted"));
      }
      const parsed = Completion.safeParse(raw);
      if (!parsed.success) {
        throw new DeepSeekRequestError(
          "DeepSeek incomplete or invalid completion: expected stop, nonempty text, no tools and valid usage",
        );
      }
      const data = parsed.data;
      return {
        text: data.choices[0]!.message.content,
        model: data.model,
        usage: {
          inputTokens: data.usage.prompt_tokens,
          outputTokens: data.usage.completion_tokens,
          totalTokens: data.usage.total_tokens,
        },
      };
    } catch (error) {
      if (error instanceof DeepSeekRequestError) throw error;
      throw new DeepSeekRequestError(controller.signal.aborted
        ? "DeepSeek request timed out"
        : "DeepSeek network or response read failed");
    } finally {
      clearTimeout(timer);
    }
  }
}
