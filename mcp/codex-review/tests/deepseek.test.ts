import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { ConfigSchema } from "../src/config.js";
import {
  DEEPSEEK_ENDPOINT, DEEPSEEK_MAX_RESPONSE_BYTES, OfficialDeepSeekClient,
} from "../src/deepseek-client.js";
import { createReviewProvider } from "../src/providers/factory.js";
import { ThreadState } from "../src/types.js";
import { ThreadManager } from "../src/thread-manager.js";
import { defaultConfig, makeTempDir, rmDir } from "./test-helpers.js";
import { join } from "node:path";

const KEY_ENV = "CCSOP_TEST_DEEPSEEK_KEY";
const secret = "sk-test-must-never-appear-in-errors";
const input = {
  system: "Return JSON", userPrompt: "injected docs and diff", model: "deepseek-flash",
  effort: "high" as const, maxTokens: 32768, timeoutSeconds: 600,
};
const completion = () => ({
  model: "deepseek-flash",
  choices: [{ finish_reason: "stop", message: { content: '{"verdict":"Pass"}', reasoning_content: "private" } }],
  usage: { prompt_tokens: 82800, completion_tokens: 100, total_tokens: 82900 },
});
function client(fetch: typeof globalThis.fetch) {
  vi.stubEnv(KEY_ENV, secret);
  return new OfficialDeepSeekClient({ keyEnv: KEY_ENV, fetch });
}
afterEach(() => { vi.unstubAllEnvs(); vi.useRealTimers(); });

describe("DeepSeek official transport", () => {
  it("sends bounded thinking/JSON requests only to the official API and retains server usage", async () => {
    const fetch = vi.fn(async () => Response.json(completion()));
    const result = await client(fetch).runTurn(input);
    const [url, init] = fetch.mock.calls[0]! as unknown as [string, RequestInit];
    expect(url).toBe(DEEPSEEK_ENDPOINT);
    expect(init.redirect).toBe("error");
    expect(JSON.parse(init.body as string)).toEqual({
      model: input.model, thinking: { type: "enabled" }, reasoning_effort: "high", max_tokens: 32768,
      response_format: { type: "json_object" },
      messages: [{ role: "system", content: input.system }, { role: "user", content: input.userPrompt }],
    });
    expect(result.usage).toEqual({ inputTokens: 82800, outputTokens: 100, totalTokens: 82900 });
    expect(JSON.stringify(result)).not.toContain("private");
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("fails before sending when the bridge process lacks a key", async () => {
    vi.stubEnv(KEY_ENV, "  ");
    const fetch = vi.fn();
    await expect(new OfficialDeepSeekClient({ keyEnv: KEY_ENV, fetch }).runTurn(input))
      .rejects.toThrow(`set ${KEY_ENV}`);
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([401, 402, 429, 500, 503])("sanitizes HTTP %s without retries", async status => {
    const fetch = vi.fn(async () => new Response(secret, { status }));
    const promise = client(fetch).runTurn(input);
    await expect(promise).rejects.toThrow(`HTTP ${status}`);
    await expect(promise).rejects.not.toThrow(secret);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("sanitizes network exceptions", async () => {
    await expect(client(vi.fn(async () => { throw new Error(secret); })).runTurn(input))
      .rejects.toThrow(/^DeepSeek network or response read failed$/);
  });

  it("aborts an overdue request with no retry", async () => {
    vi.useFakeTimers();
    const fetch = vi.fn((_url, init) => new Promise<Response>((_resolve, reject) => {
      init!.signal!.addEventListener("abort", () => reject(new Error(secret)));
    }));
    const pending = client(fetch).runTurn({ ...input, timeoutSeconds: 1 });
    const assertion = expect(pending).rejects.toThrow(/^DeepSeek request timed out$/);
    await vi.advanceTimersByTimeAsync(1000);
    await assertion;
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("bounds the response stream and cancels it before reading more bytes", async () => {
    const cancel = vi.fn();
    const body = new ReadableStream({
      start(controller) { controller.enqueue(new Uint8Array(DEEPSEEK_MAX_RESPONSE_BYTES + 1)); },
      cancel,
    });
    await expect(client(vi.fn(async () => new Response(body))).runTurn(input))
      .rejects.toThrow("4 MiB limit");
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["truncated", (r: any) => { r.choices[0].finish_reason = "length"; }],
    ["tool call", (r: any) => { r.choices[0].message.tool_calls = [{ function: secret }]; }],
    ["empty text", (r: any) => { r.choices[0].message.content = " "; }],
    ["missing usage", (r: any) => { delete r.usage; }],
    ["inconsistent usage", (r: any) => { r.usage.total_tokens = 0; }],
    ["invalid usage", (r: any) => { r.usage.prompt_tokens = -1; }],
  ])("rejects %s, without trusting a seemingly valid report", async (_label, change) => {
    const raw = completion(); change(raw);
    await expect(client(vi.fn(async () => Response.json(raw))).runTurn(input))
      .rejects.toThrow(/^DeepSeek (incomplete or invalid completion:|completion stopped: length; increase max_tokens)/);
  });

  it("sanitizes malformed transport JSON", async () => {
    await expect(client(vi.fn(async () => new Response(secret))).runTurn(input))
      .rejects.toThrow(/^DeepSeek returned invalid response JSON$/);
  });
});

describe("DeepSeek config and provider", () => {
  it("defaults old configs without changing their reviewer; validates separate effort/bounds", () => {
    const raw = defaultConfig(); delete (raw.review as any).deepseek;
    const config = ConfigSchema.parse(raw);
    expect(config.review.provider).toBe("codex");
    expect(config.review.deepseek).toMatchObject({ context_window: 828000, effort: "high" });
    for (const patch of [{ effort: "ultra" }, { context_window: 0 }, { max_tokens: 393217 },
      { timeout_seconds: 0 }, { key_env: "bad-key" }, { model: " " }]) {
      expect(ConfigSchema.safeParse({ ...raw, review: { ...raw.review, deepseek: patch } }).success).toBe(false);
    }
  });

  it("uses a local audit identity, fresh prompts and authoritative 828K context estimation", async () => {
    const config = defaultConfig(); config.review.provider = "deepseek";
    const runTurn = vi.fn(async () => ({
      text: '{"context_usage_pct":0.9}', model: "deepseek-flash",
      usage: { inputTokens: 82800, outputTokens: 100, totalTokens: 82900 },
    }));
    const provider = createReviewProvider({ config, workingDirectory: "/tmp", sessionsDir: "/tmp",
      deepseekClient: { runTurn } });
    expect(provider.can_read_repo).toBe(false);
    const session = await provider.openSession("code", "deepseek-test", {
      provider_kind: "claude", external_session_id: "old-claude", context_usage_source: "estimated", created_at: "",
    });
    expect(session.externalSessionId).toMatch(/^deepseek:.+/);
    const next = await provider.openSession("fix", "deepseek-test", {
      provider_kind: "deepseek", external_session_id: session.externalSessionId,
      context_usage_source: "estimated", created_at: "",
    });
    expect(next.externalSessionId).toBe(session.externalSessionId);
    const rebuilt = await provider.openSession("fix", "deepseek-test");
    expect(rebuilt.externalSessionId).not.toBe(session.externalSessionId);
    const result = await provider.runTurn({
      text: "authority + docs + diff", workingDirectory: "/tmp", designId: "deepseek-test", stage: "code", round: 1,
    }, session);
    expect(result).toMatchObject({ kind: "turn", provider_session_id: session.externalSessionId,
      usage: { input: 82800, output: 100, total: 82900, context_usage_pct: 0.1 } });
    expect(runTurn.mock.calls[0]?.[0]).toMatchObject({ userPrompt: "authority + docs + diff", effort: "high", maxTokens: 32768 });
    expect(provider.reviewerProvenance?.()).toContain("context_window=828000 context_usage_source=estimated");
  });

  it("documents the downgrade boundary: legacy provider enum rejects DeepSeek states", () => {
    const root = makeTempDir("deepseek-state-");
    try {
      const tm = new ThreadManager({ sessionsDir: join(root, "sessions"), archiveDir: join(root, "archive"), lockTimeoutSeconds: 2 });
      tm.write(tm.newState("ds-persist", "deepseek:local-audit", "deepseek"));
      const persisted = tm.read("ds-persist");
      expect(persisted?.provider_kind).toBe("deepseek");
      // Pre-DeepSeek provider domain, with otherwise unchanged ThreadState fields.
      const legacy = ThreadState.extend({ provider_kind: z.enum(["codex", "claude", "manual"]).default("codex") });
      const rejected = legacy.safeParse(persisted);
      expect(rejected.success).toBe(false);
      if (!rejected.success) expect(rejected.error.issues.map(i => i.path)).toEqual([["provider_kind"]]);
    } finally { rmDir(root); }
  });
});
