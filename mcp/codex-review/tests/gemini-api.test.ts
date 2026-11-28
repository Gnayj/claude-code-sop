// Unit tests for official Google Gemini REST API client and GeminiProvider API mode
// (design ccsop-gemini-antigravity-support §3.3, D2 / D7).

import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_GEMINI_API_MODEL,
  GEMINI_API_BASE_URL,
  GEMINI_API_MAX_RESPONSE_BYTES,
  GEMINI_API_THINKING_CAPABILITIES,
  GeminiApiRequestError,
  OfficialGeminiApiClient,
  buildGeminiApiThinkingConfig,
  validateGeminiApiModel,
} from "../src/gemini-api-client.js";
import { GeminiProvider } from "../src/providers/gemini.js";
import { defaultConfig } from "./test-helpers.js";

function jsonStreamResponse(body: unknown, status = 200): Response {
  const bytes = Buffer.from(typeof body === "string" ? body : JSON.stringify(body), "utf8");
  return new Response(
    new ReadableStream({
      start(controller) {
        controller.enqueue(bytes);
        controller.close();
      },
    }),
    { status, headers: { "Content-Type": "application/json" } },
  );
}

describe("validateGeminiApiModel & GEMINI_API_THINKING_CAPABILITIES (D7)", () => {
  it("accepts valid model ids and rejects path traversal or query injection before HTTP", () => {
    expect(validateGeminiApiModel("gemini-2.5-pro")).toBe("gemini-2.5-pro");
    expect(validateGeminiApiModel("gemini-3.1-pro-preview")).toBe("gemini-3.1-pro-preview");
    for (const bad of ["", "   ", "../models/x", "gemini/pro", "gemini?key=1", "gemini..pro"]) {
      expect(() => validateGeminiApiModel(bad)).toThrow(GeminiApiRequestError);
    }
  });

  it("maps Gemini 2.5 models to thinkingBudget and rejects budget >= maxTokens", () => {
    for (const model of ["gemini-2.5-pro", "gemini-2.5-flash", "gemini-2.5-flash-lite"]) {
      expect(buildGeminiApiThinkingConfig(model, "low", 16384)).toEqual({ thinkingBudget: 1024 });
      expect(buildGeminiApiThinkingConfig(model, "medium", 16384)).toEqual({
        thinkingBudget: 4096,
      });
      expect(buildGeminiApiThinkingConfig(model, "high", 16384)).toEqual({ thinkingBudget: 8192 });
      expect(buildGeminiApiThinkingConfig(model, "xhigh", 32768)).toEqual({
        thinkingBudget: 16384,
      });
      expect(buildGeminiApiThinkingConfig(model, "max", 32768)).toEqual({ thinkingBudget: 24576 });
      expect(() => buildGeminiApiThinkingConfig(model, "xhigh", 16384)).toThrow(
        /strictly less than max_tokens/,
      );
      expect(() => buildGeminiApiThinkingConfig(model, "max", 16384)).toThrow(
        /strictly less than max_tokens/,
      );
    }
  });

  it("maps exact Gemini 3 models to low|medium|high thinkingLevel and fails fast on xhigh/max", () => {
    for (const model of [
      "gemini-3.8-flash",
      "gemini-3.6-flash",
      "gemini-3.5-flash-lite",
      "gemini-3.1-pro-preview",
      "gemini-3-flash-preview",
      "gemini-3-pro-preview",
    ]) {
      expect(GEMINI_API_THINKING_CAPABILITIES[model]?.mode).toBe("level");
      expect(buildGeminiApiThinkingConfig(model, "low", 16384)).toEqual({ thinkingLevel: "low" });
      expect(buildGeminiApiThinkingConfig(model, "medium", 16384)).toEqual({
        thinkingLevel: "medium",
      });
      expect(buildGeminiApiThinkingConfig(model, "high", 16384)).toEqual({ thinkingLevel: "high" });
      expect(() => buildGeminiApiThinkingConfig(model, "xhigh", 16384)).toThrow(/not supported/);
      expect(() => buildGeminiApiThinkingConfig(model, "max", 16384)).toThrow(/not supported/);
    }
  });

  it("maps exact Gemini 4 models to low|medium|high|xhigh thinkingLevel and fails fast on max", () => {
    for (const model of [
      "gemini-4-neon",
      "gemini-4-carbon",
      "gemini-4-argon",
      "gemini-4-hydrogen",
    ]) {
      expect(buildGeminiApiThinkingConfig(model, "xhigh", 16384)).toEqual({
        thinkingLevel: "xhigh",
      });
      expect(() => buildGeminiApiThinkingConfig(model, "max", 16384)).toThrow(/not supported/);
    }
  });

  it("fails fast on unlisted/future models when effort is non-empty, and omits thinkingConfig when effort is empty", () => {
    for (const futureModel of ["gemini-5-pro", "gemini-9-ultra", "gemini-2.0-flash"]) {
      expect(buildGeminiApiThinkingConfig(futureModel, "", 16384)).toBeUndefined();
      expect(() => buildGeminiApiThinkingConfig(futureModel, "high", 16384)).toThrow(
        /not mapped for model/,
      );
    }
  });
});

describe("OfficialGeminiApiClient", () => {
  const KEY_ENV = "CCSOP_TEST_GEMINI_API_KEY";

  it("fails with zero HTTP calls when API key is missing or effort mapping is invalid", async () => {
    delete process.env[KEY_ENV];
    const fetchSpy = vi.fn();
    const client = new OfficialGeminiApiClient({ keyEnv: KEY_ENV, fetch: fetchSpy });

    await expect(
      client.runTurn({
        system: "sys",
        userPrompt: "prompt",
        model: "gemini-2.5-pro",
        effort: "high",
        maxTokens: 16384,
        timeoutSeconds: 10,
      }),
    ).rejects.toThrow(/Gemini API key missing/);
    expect(fetchSpy).not.toHaveBeenCalled();

    process.env[KEY_ENV] = "secret-key-xyz";
    try {
      await expect(
        client.runTurn({
          system: "sys",
          userPrompt: "prompt",
          model: "gemini-5-pro",
          effort: "high",
          maxTokens: 16384,
          timeoutSeconds: 10,
        }),
      ).rejects.toThrow(/not mapped/);
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      delete process.env[KEY_ENV];
    }
  });

  it("sends x-goog-api-key header (never in URL), filters thought parts, and sums output+thought tokens", async () => {
    process.env[KEY_ENV] = "AIzaTestSecretKey999";
    try {
      let seenUrl = "";
      let seenInit: RequestInit | undefined;
      const client = new OfficialGeminiApiClient({
        keyEnv: KEY_ENV,
        fetch: async (input, init) => {
          seenUrl = String(input);
          seenInit = init;
          return jsonStreamResponse({
            modelVersion: "gemini-2.5-pro-002",
            candidates: [
              {
                finishReason: "STOP",
                content: {
                  parts: [
                    { text: "internal reasoning", thought: true },
                    { text: '{"verdict":"Go"}' },
                  ],
                },
              },
            ],
            usageMetadata: {
              promptTokenCount: 500,
              candidatesTokenCount: 120,
              thoughtsTokenCount: 80,
              totalTokenCount: 700,
            },
          });
        },
      });

      const res = await client.runTurn({
        system: "SYS",
        userPrompt: "PROMPT",
        model: "",
        effort: "high",
        maxTokens: 16384,
        timeoutSeconds: 10,
      });

      expect(seenUrl).toBe(`${GEMINI_API_BASE_URL}/${DEFAULT_GEMINI_API_MODEL}:generateContent`);
      expect(seenUrl).not.toContain("AIzaTestSecretKey999");
      expect((seenInit?.headers as Record<string, string>)["x-goog-api-key"]).toBe(
        "AIzaTestSecretKey999",
      );
      expect(seenInit?.redirect).toBe("error");
      const reqBody = JSON.parse(String(seenInit?.body));
      expect(reqBody.generationConfig).toEqual({
        responseMimeType: "application/json",
        maxOutputTokens: 16384,
        thinkingConfig: { thinkingBudget: 8192 },
      });
      expect(res).toEqual({
        text: '{"verdict":"Go"}',
        model: "gemini-2.5-pro-002",
        usage: { inputTokens: 500, outputTokens: 200, totalTokens: 700 },
      });
    } finally {
      delete process.env[KEY_ENV];
    }
  });

  it("emits sanitized HTTP errors without leaking API key or raw body", async () => {
    process.env[KEY_ENV] = "SUPER_SECRET_API_KEY";
    try {
      for (const [status, snippet] of [
        [400, "invalid request"],
        [401, "check the API key"],
        [403, "check the API key"],
        [404, "model not found"],
        [429, "rate limited"],
        [500, "request failed"],
      ] as const) {
        const client = new OfficialGeminiApiClient({
          keyEnv: KEY_ENV,
          fetch: async () =>
            jsonStreamResponse({ error: { message: "raw upstream SUPER_SECRET_API_KEY" } }, status),
        });
        let thrown: Error | undefined;
        try {
          await client.runTurn({
            system: "s",
            userPrompt: "u",
            model: "gemini-2.5-pro",
            effort: "",
            maxTokens: 16384,
            timeoutSeconds: 10,
          });
        } catch (err) {
          thrown = err as Error;
        }
        expect(thrown).toBeInstanceOf(GeminiApiRequestError);
        expect(thrown?.message).toContain(`HTTP ${status}`);
        expect(thrown?.message).toContain(snippet);
        expect(thrown?.message).not.toContain("SUPER_SECRET_API_KEY");
        expect(thrown?.message).not.toContain("raw upstream");
      }
    } finally {
      delete process.env[KEY_ENV];
    }
  });

  it("rejects oversized (>4 MiB), MAX_TOKENS, SAFETY, functionCall, and timed-out responses", async () => {
    process.env[KEY_ENV] = "test-key";
    try {
      // >4 MiB
      const bigClient = new OfficialGeminiApiClient({
        keyEnv: KEY_ENV,
        fetch: async () =>
          jsonStreamResponse("a".repeat(GEMINI_API_MAX_RESPONSE_BYTES + 32), 200),
      });
      await expect(
        bigClient.runTurn({
          system: "s",
          userPrompt: "u",
          model: "gemini-2.5-pro",
          effort: "",
          maxTokens: 16384,
          timeoutSeconds: 10,
        }),
      ).rejects.toThrow(/4 MiB/);

      // MAX_TOKENS & SAFETY
      for (const reason of ["MAX_TOKENS", "SAFETY"]) {
        const c = new OfficialGeminiApiClient({
          keyEnv: KEY_ENV,
          fetch: async () =>
            jsonStreamResponse({
              candidates: [{ finishReason: reason, content: { parts: [{ text: "{}" }] } }],
              usageMetadata: { promptTokenCount: 10, totalTokenCount: 20 },
            }),
        });
        await expect(
          c.runTurn({
            system: "s",
            userPrompt: "u",
            model: "gemini-2.5-pro",
            effort: "",
            maxTokens: 16384,
            timeoutSeconds: 10,
          }),
        ).rejects.toThrow(new RegExp(reason));
      }

      // Unexpected functionCall
      const fcClient = new OfficialGeminiApiClient({
        keyEnv: KEY_ENV,
        fetch: async () =>
          jsonStreamResponse({
            candidates: [
              {
                finishReason: "STOP",
                content: { parts: [{ functionCall: { name: "shell", args: {} } }] },
              },
            ],
            usageMetadata: { promptTokenCount: 10, totalTokenCount: 20 },
          }),
      });
      await expect(
        fcClient.runTurn({
          system: "s",
          userPrompt: "u",
          model: "gemini-2.5-pro",
          effort: "",
          maxTokens: 16384,
          timeoutSeconds: 10,
        }),
      ).rejects.toThrow(/functionCall/);

      // Timeout
      const slowClient = new OfficialGeminiApiClient({
        keyEnv: KEY_ENV,
        fetch: async (_url, init) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
          }),
      });
      await expect(
        slowClient.runTurn({
          system: "s",
          userPrompt: "u",
          model: "gemini-2.5-pro",
          effort: "",
          maxTokens: 16384,
          timeoutSeconds: 0.05,
        }),
      ).rejects.toThrow(/timed out/);
    } finally {
      delete process.env[KEY_ENV];
    }
  });
});

describe("GeminiProvider API mode", () => {
  it("opens local audit session ID, sets can_read_repo=false, and formats provenance", async () => {
    const cfg = {
      ...defaultConfig().review.gemini,
      backend: "api" as const,
      model: "gemini-2.5-pro",
      effort: "high" as const,
    };
    const provider = new GeminiProvider({
      config: cfg,
      apiClient: {
        runTurn: async () => ({
          text: '{"ok":true}',
          model: "gemini-2.5-pro-002",
          usage: { inputTokens: 1000, outputTokens: 200, totalTokens: 1200 },
        }),
      },
    });
    expect(provider.kind).toBe("gemini");
    expect(provider.can_read_repo).toBe(false);
    expect(provider.reviewerProvenance()).toContain("backend=api");
    expect(provider.reviewerProvenance()).toContain("model=gemini-2.5-pro");

    const session = await provider.openSession("design", "d1");
    expect(session.externalSessionId).toMatch(/^gemini:/);
    const turn = await provider.runTurn({ text: "hi", workingDirectory: "/tmp" }, session);
    expect(turn.kind).toBe("turn");
    if (turn.kind === "turn") {
      expect(turn.text).toBe('{"ok":true}');
      expect(turn.provider_session_id).toBe(session.externalSessionId);
      expect(turn.warnings).toContain("Gemini API response model=gemini-2.5-pro-002");
    }
  });
});
