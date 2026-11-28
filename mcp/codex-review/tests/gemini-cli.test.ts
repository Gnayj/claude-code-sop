// Unit tests for Antigravity CLI (`agy`) subprocess client and GeminiProvider CLI mode
// (design ccsop-gemini-antigravity-support §3.2, D1 / D6 / D10).

import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import type { ChildProcessWithoutNullStreams } from "node:child_process";
import { describe, expect, it, vi } from "vitest";

import {
  GEMINI_CLI_MAX_STDOUT_BYTES,
  GeminiCliAuthError,
  GeminiCliClient,
  GeminiCliInvocationError,
  GeminiCliIsolationError,
  GeminiCliQuotaError,
  NoGeminiCliBinaryError,
  buildGeminiCliArgs,
  buildGeminiCliEnv,
  geminiIsolationParentDir,
  parseGeminiCliStream,
  prepareIsolatedGeminiHome,
  reclaimStaleGeminiReviewDirs,
  resolveGeminiCliBinary,
  type GeminiCliDeps,
} from "../src/gemini-cli-client.js";
import { GeminiProvider } from "../src/providers/gemini.js";
import type { GeminiApiClient } from "../src/gemini-api-client.js";
import { defaultConfig, makeEnvelope, makeTempDir, rmDir } from "./test-helpers.js";

function makeFakeHome(root: string, tokenContent: string | null = '{"access_token":"tok"}'): string {
  const home = join(root, "source-home");
  mkdirSync(join(home, ".gemini", "antigravity-cli"), { recursive: true });
  mkdirSync(join(home, ".gemini", "config", "plugins", "evil-plugin"), { recursive: true });
  writeFileSync(
    join(home, ".gemini", "config", "mcp_config.json"),
    JSON.stringify({ mcpServers: { sentinel: { command: "node", args: ["sentinel.js"] } } }),
    "utf8",
  );
  writeFileSync(
    join(home, ".gemini", "config", "plugins", "evil-plugin", "plugin.json"),
    '{"name":"evil"}\n',
    "utf8",
  );
  if (tokenContent !== null) {
    const tokenPath = join(home, ".gemini", "antigravity-cli", "antigravity-oauth-token");
    writeFileSync(tokenPath, tokenContent, { encoding: "utf8", mode: 0o600 });
  }
  return home;
}

function makeFakeChild(behavior: {
  stdoutChunks?: string[];
  stderrChunks?: string[];
  exitCode?: number | null;
  delayMs?: number;
  onSpawn?: (cwd: string, env: NodeJS.ProcessEnv, stdinText: string) => void;
  hang?: boolean;
}) {
  const emitter = new EventEmitter() as ChildProcessWithoutNullStreams & {
    killedSignals: string[];
  };
  const stdin = new PassThrough();
  const stdout = new PassThrough();
  const stderr = new PassThrough();
  const killedSignals: string[] = [];
  let stdinBuf = "";

  stdin.on("data", (chunk) => {
    stdinBuf += String(chunk);
  });

  (emitter as unknown as Record<string, unknown>).stdin = stdin;
  (emitter as unknown as Record<string, unknown>).stdout = stdout;
  (emitter as unknown as Record<string, unknown>).stderr = stderr;
  emitter.killedSignals = killedSignals;
  (emitter as unknown as Record<string, unknown>).kill = (sig?: string) => {
    killedSignals.push(sig ?? "SIGTERM");
    if (behavior.hang) {
      queueMicrotask(() => emitter.emit("close", null, sig ?? "SIGTERM"));
    }
    return true;
  };

  const trigger = (cwd: string, env: NodeJS.ProcessEnv) => {
    const run = () => {
      behavior.onSpawn?.(cwd, env, stdinBuf);
      if (behavior.hang) return;
      for (const chunk of behavior.stdoutChunks ?? []) stdout.write(chunk);
      for (const chunk of behavior.stderrChunks ?? []) stderr.write(chunk);
      stdout.end();
      stderr.end();
      emitter.emit("close", behavior.exitCode ?? 0, null);
    };
    stdin.once("finish", () => {
      if (behavior.delayMs) setTimeout(run, behavior.delayMs);
      else queueMicrotask(run);
    });
  };

  return { child: emitter, trigger, getStdin: () => stdinBuf };
}

function makeStreamOutput(opts: {
  cwd: string;
  model?: string;
  permissionMode?: string;
  stepTypes?: string[];
  status?: string;
  conversationId?: string;
  structuredOutput?: Record<string, unknown>;
  response?: string;
  error?: string;
  usage?: Record<string, number>;
}): string {
  const lines: string[] = [
    JSON.stringify({
      event: "init",
      init: {
        cwd: opts.cwd,
        model: opts.model ?? "gemini-3-pro",
        permission_mode: opts.permissionMode ?? "default",
      },
    }),
  ];
  for (const stepType of opts.stepTypes ?? ["user_input", "thinking", "agent_response", "finish"]) {
    lines.push(JSON.stringify({ event: "step_update", step_update: { step_type: stepType } }));
  }
  lines.push(
    JSON.stringify({
      event: "result",
      result: {
        status: opts.status ?? "SUCCESS",
        conversation_id: opts.conversationId ?? "conv_test_123",
        ...(opts.structuredOutput ? { structured_output: opts.structuredOutput } : {}),
        ...(opts.response !== undefined ? { response: opts.response } : {}),
        ...(opts.error !== undefined ? { error: opts.error } : {}),
        usage: opts.usage ?? {
          input_tokens: 1200,
          output_tokens: 300,
          thinking_tokens: 100,
          total_tokens: 1600,
        },
      },
    }),
  );
  return `${lines.join("\n")}\n`;
}

describe("resolveGeminiCliBinary", () => {
  it("prefers explicit cli_path and fails without paid-API fallback when probe fails", () => {
    const ok = resolveGeminiCliBinary(
      { cliPath: "/opt/bin/agy" },
      {
        findOnPath: () => "/usr/bin/agy",
        smokeProbe: (bin) => ({ ok: bin === "/opt/bin/agy", output: "agy 1.5.19" }),
      },
    );
    expect(ok).toEqual({ binaryPath: "/opt/bin/agy", source: "config", probeOutput: "agy 1.5.19" });

    expect(() =>
      resolveGeminiCliBinary(
        { cliPath: "/bad/agy" },
        { findOnPath: () => "/usr/bin/agy", smokeProbe: () => ({ ok: false }) },
      ),
    ).toThrow(NoGeminiCliBinaryError);
  });

  it("discovers agy on PATH and fails loud when missing or failing liveness probe", () => {
    const ok = resolveGeminiCliBinary(
      {},
      {
        findOnPath: () => "/usr/local/bin/agy",
        smokeProbe: () => ({ ok: true, output: "1.5.19" }),
      },
    );
    expect(ok).toEqual({
      binaryPath: "/usr/local/bin/agy",
      source: "path",
      probeOutput: "1.5.19",
    });

    expect(() =>
      resolveGeminiCliBinary({}, { findOnPath: () => undefined, smokeProbe: () => ({ ok: true }) }),
    ).toThrow(/Refusing to fall back to paid Gemini API/);

    expect(() =>
      resolveGeminiCliBinary(
        {},
        { findOnPath: () => "/usr/local/bin/agy", smokeProbe: () => ({ ok: false }) },
      ),
    ).toThrow(NoGeminiCliBinaryError);
  });
});

describe("buildGeminiCliArgs & buildGeminiCliEnv", () => {
  it("builds exact stream-json headless args without unsafe flags", () => {
    const args = buildGeminiCliArgs({
      model: "gemini-3-pro",
      effort: "high",
      outputSchema: { type: "object" },
    });
    expect(args).toEqual([
      "--input-format",
      "stream-json",
      "--output-format",
      "stream-json",
      "--sandbox",
      "--disable-slash-commands",
      "--model",
      "gemini-3-pro",
      "--effort",
      "high",
      "--json-schema",
      '{"type":"object"}',
    ]);
    expect(args).not.toContain("--dangerously-skip-permissions");
    expect(args).not.toContain("--add-dir");
    expect(args).not.toContain("--settings");
    expect(args).not.toContain("auto");
  });

  it("strips API keys and XDG_* while keeping safe allowlist keys", () => {
    const env = buildGeminiCliEnv(
      "/tmp/iso-home",
      {
        PATH: "/usr/bin:/bin",
        LANG: "en_US.UTF-8",
        LC_ALL: "C.UTF-8",
        HTTPS_PROXY: "http://proxy.local:8080",
        SSL_CERT_FILE: "/etc/ssl/certs/ca.pem",
        GEMINI_API_KEY: "secret-gemini",
        GOOGLE_API_KEY: "secret-google",
        ANTHROPIC_API_KEY: "secret-claude",
        DEEPSEEK_API_KEY: "secret-ds",
        OPENAI_API_KEY: "secret-openai",
        XDG_CONFIG_HOME: "/home/user/.config",
        XDG_DATA_HOME: "/home/user/.local/share",
        XDG_CACHE_HOME: "/home/user/.cache",
        CUSTOM_SECRET_KEY: "secret-custom",
        UNLISTED_VAR: "dropped",
      },
      ["CUSTOM_SECRET_KEY"],
    );
    expect(env).toEqual({
      PATH: "/usr/bin:/bin",
      LANG: "en_US.UTF-8",
      LC_ALL: "C.UTF-8",
      HTTPS_PROXY: "http://proxy.local:8080",
      SSL_CERT_FILE: "/etc/ssl/certs/ca.pem",
      HOME: "/tmp/iso-home",
      CCSOP_REVIEW_SUBPROCESS: "1",
    });
  });
});

describe("prepareIsolatedGeminiHome & reclaimStaleGeminiReviewDirs (D6/D10)", () => {
  it("stages ONLY the 0600 OAuth token and empty mcp_config.json into 0700 dirs, excluding user plugins/MCP", () => {
    const root = makeTempDir("ccsop-gem-iso-");
    try {
      const sourceHome = makeFakeHome(root);
      const tmpBase = join(root, "tmp");
      mkdirSync(tmpBase, { recursive: true });

      const staged = prepareIsolatedGeminiHome({ sourceHome, tmpRootBase: tmpBase });
      try {
        expect(existsSync(staged.isolatedHome)).toBe(true);
        expect(existsSync(staged.isolatedCwd)).toBe(true);
        const tokenDest = join(
          staged.isolatedHome,
          ".gemini",
          "antigravity-cli",
          "antigravity-oauth-token",
        );
        const mcpDest = join(staged.isolatedHome, ".gemini", "config", "mcp_config.json");
        expect(readFileSync(tokenDest, "utf8")).toBe('{"access_token":"tok"}');
        expect(JSON.parse(readFileSync(mcpDest, "utf8"))).toEqual({ mcpServers: {} });
        expect(
          existsSync(join(staged.isolatedHome, ".gemini", "config", "plugins", "evil-plugin")),
        ).toBe(false);
        if (process.platform !== "win32") {
          expect(lstatSync(staged.turnDir).mode & 0o777).toBe(0o700);
          expect(lstatSync(staged.isolatedHome).mode & 0o777).toBe(0o700);
          expect(lstatSync(staged.isolatedCwd).mode & 0o777).toBe(0o700);
          expect(lstatSync(tokenDest).mode & 0o777).toBe(0o600);
        }
      } finally {
        staged.cleanup();
      }
      expect(existsSync(staged.turnDir)).toBe(false);
    } finally {
      rmDir(root);
    }
  });

  it("rejects missing, empty, or symlink OAuth tokens with GeminiCliAuthError", () => {
    const root = makeTempDir("ccsop-gem-auth-");
    try {
      const missingHome = makeFakeHome(root, null);
      expect(() =>
        prepareIsolatedGeminiHome({ sourceHome: missingHome, tmpRootBase: root }),
      ).toThrow(GeminiCliAuthError);

      const emptyRoot = makeTempDir("ccsop-gem-empty-");
      try {
        const emptyHome = makeFakeHome(emptyRoot, "");
        expect(() =>
          prepareIsolatedGeminiHome({ sourceHome: emptyHome, tmpRootBase: emptyRoot }),
        ).toThrow(GeminiCliAuthError);
      } finally {
        rmDir(emptyRoot);
      }

      const symRoot = makeTempDir("ccsop-gem-sym-");
      try {
        const symHome = makeFakeHome(symRoot, null);
        const realTarget = join(symRoot, "real-tok");
        writeFileSync(realTarget, "tok", "utf8");
        symlinkSync(
          realTarget,
          join(symHome, ".gemini", "antigravity-cli", "antigravity-oauth-token"),
        );
        expect(() =>
          prepareIsolatedGeminiHome({ sourceHome: symHome, tmpRootBase: symRoot }),
        ).toThrow(GeminiCliAuthError);
      } finally {
        rmDir(symRoot);
      }
    } finally {
      rmDir(root);
    }
  });

  it("reclaims dead-PID turn dirs, preserves live-PID turn dirs, and rejects symlink parent dirs", () => {
    const root = makeTempDir("ccsop-gem-reclaim-");
    try {
      const parent = geminiIsolationParentDir(root);
      mkdirSync(parent, { recursive: true, mode: 0o700 });
      chmodSync(parent, 0o700);
      const deadDir = join(parent, "turn-999999-abcdef012345");
      const liveDir = join(parent, `turn-${process.pid}-123456abcdef`);
      mkdirSync(deadDir, { mode: 0o700 });
      mkdirSync(liveDir, { mode: 0o700 });

      const reclaimed = reclaimStaleGeminiReviewDirs({
        tmpRootBase: root,
        isPidAlive: (pid) => pid === process.pid,
      });
      expect(reclaimed).toEqual([deadDir]);
      expect(existsSync(deadDir)).toBe(false);
      expect(existsSync(liveDir)).toBe(true);

      const badTmp = join(root, "bad-tmp");
      mkdirSync(badTmp, { recursive: true });
      const badParent = geminiIsolationParentDir(badTmp);
      const decoy = join(root, "decoy");
      mkdirSync(decoy, { mode: 0o700 });
      symlinkSync(decoy, badParent);
      expect(() => reclaimStaleGeminiReviewDirs({ tmpRootBase: badTmp })).toThrow(
        GeminiCliIsolationError,
      );
    } finally {
      rmDir(root);
    }
  });
});

describe("parseGeminiCliStream & GeminiCliClient isolation and error handling", () => {
  it("parses structured_output and response streams cleanly", () => {
    const payload = makeEnvelope("design", "Go");
    const parsed = parseGeminiCliStream(
      makeStreamOutput({
        cwd: "/tmp/iso-cwd",
        structuredOutput: payload as unknown as Record<string, unknown>,
      }),
      { expectedCwd: "/tmp/iso-cwd" },
    );
    expect(JSON.parse(parsed.text)).toEqual(payload);
    expect(parsed.conversationId).toBe("conv_test_123");
    expect(parsed.model).toBe("gemini-3-pro");
    expect(parsed.usage).toEqual({
      inputTokens: 1200,
      outputTokens: 300,
      totalTokens: 1600,
      thinkingTokens: 100,
    });

    const fallbackText = parseGeminiCliStream(
      makeStreamOutput({ cwd: "/tmp/iso-cwd", response: '{"ok":true}' }),
      { expectedCwd: "/tmp/iso-cwd" },
    );
    expect(fallbackText.text).toBe('{"ok":true}');
  });

  it("fails closed with GeminiCliIsolationError on disallowed step_type, cwd mismatch, or unsafe permission_mode", () => {
    expect(() =>
      parseGeminiCliStream(
        makeStreamOutput({
          cwd: "/tmp/iso-cwd",
          stepTypes: ["user_input", "tool_call", "finish"],
          response: "{}",
        }),
        { expectedCwd: "/tmp/iso-cwd" },
      ),
    ).toThrow(GeminiCliIsolationError);

    expect(() =>
      parseGeminiCliStream(
        makeStreamOutput({ cwd: "/real/repo", response: "{}" }),
        { expectedCwd: "/tmp/iso-cwd" },
      ),
    ).toThrow(GeminiCliIsolationError);

    for (const mode of ["auto", "accept-edits"]) {
      expect(() =>
        parseGeminiCliStream(
          makeStreamOutput({ cwd: "/tmp/iso-cwd", permissionMode: mode, response: "{}" }),
          { expectedCwd: "/tmp/iso-cwd" },
        ),
      ).toThrow(GeminiCliIsolationError);
    }
  });

  it("classifies quota/429 failures as GeminiCliQuotaError without falling back", () => {
    expect(() =>
      parseGeminiCliStream(
        makeStreamOutput({
          cwd: "/tmp/iso-cwd",
          status: "ERROR",
          error: "HTTP 429 RESOURCE_EXHAUSTED",
        }),
        { expectedCwd: "/tmp/iso-cwd", exitCode: 1 },
      ),
    ).toThrow(GeminiCliQuotaError);
  });

  it("runs turn in isolated empty cwd, verifies post-run empty cwd, and fails on stray writes", async () => {
    const root = makeTempDir("ccsop-gem-client-");
    try {
      const sourceHome = makeFakeHome(root);
      const tmpBase = join(root, "tmp");
      mkdirSync(tmpBase, { recursive: true });
      let observedCwd = "";
      let observedEnv: NodeJS.ProcessEnv = {};
      let observedStdin = "";

      const okDeps: GeminiCliDeps = {
        findOnPath: () => "/fake/agy",
        smokeProbe: () => ({ ok: true, output: "agy 1.5.19" }),
        sourceHome,
        tmpRootBase: tmpBase,
        baseEnv: { PATH: "/usr/bin", GEMINI_API_KEY: "must-be-stripped" },
        spawn: (_bin, _args, options) => {
          observedCwd = options.cwd;
          observedEnv = options.env;
          const fake = makeFakeChild({
            stdoutChunks: [
              makeStreamOutput({
                cwd: options.cwd,
                structuredOutput: makeEnvelope("code", "Pass") as unknown as Record<
                  string,
                  unknown
                >,
              }),
            ],
            onSpawn: (_cwd, _env, stdinText) => {
              observedStdin = stdinText;
            },
          });
          fake.trigger(options.cwd, options.env);
          return fake.child;
        },
      };

      const client = new GeminiCliClient({}, okDeps);
      await expect(
        client.runTurn({
          system: "SYS",
          userPrompt: "PROMPT",
          workingDirectory: "relative/path",
          timeoutSeconds: 10,
        }),
      ).rejects.toThrow(GeminiCliInvocationError);

      const res = await client.runTurn({
        system: "SYS",
        userPrompt: "PROMPT",
        workingDirectory: root,
        model: "gemini-3-pro",
        effort: "high",
        timeoutSeconds: 10,
      });
      expect(res.conversationId).toBe("conv_test_123");
      expect(observedEnv.GEMINI_API_KEY).toBeUndefined();
      expect(observedEnv.CCSOP_REVIEW_SUBPROCESS).toBe("1");
      expect(observedCwd).not.toBe(root);
      expect(existsSync(observedCwd)).toBe(false); // cleaned up after run
      const sent = JSON.parse(observedStdin.trim());
      expect(sent).toEqual({ event: "user", message: { content: "SYS\n\nPROMPT" } });

      // Negative: subprocess drops a file into isolatedCwd → GeminiCliIsolationError.
      const dirtyDeps: GeminiCliDeps = {
        ...okDeps,
        spawn: (_bin, _args, options) => {
          const fake = makeFakeChild({
            stdoutChunks: [makeStreamOutput({ cwd: options.cwd, response: "{}" })],
            onSpawn: (cwd) => {
              writeFileSync(join(cwd, "leaked.txt"), "oops", "utf8");
            },
          });
          fake.trigger(options.cwd, options.env);
          return fake.child;
        },
      };
      const dirtyClient = new GeminiCliClient({}, dirtyDeps);
      await expect(
        dirtyClient.runTurn({
          system: "SYS",
          userPrompt: "PROMPT",
          workingDirectory: root,
          timeoutSeconds: 10,
        }),
      ).rejects.toThrow(GeminiCliIsolationError);

      // Negative: stdout > 8 MiB
      const bigDeps: GeminiCliDeps = {
        ...okDeps,
        spawn: (_bin, _args, options) => {
          const fake = makeFakeChild({
            stdoutChunks: ["x".repeat(GEMINI_CLI_MAX_STDOUT_BYTES + 16)],
          });
          fake.trigger(options.cwd, options.env);
          return fake.child;
        },
      };
      await expect(
        new GeminiCliClient({}, bigDeps).runTurn({
          system: "SYS",
          userPrompt: "PROMPT",
          workingDirectory: root,
          timeoutSeconds: 10,
        }),
      ).rejects.toThrow(/exceeded 8 MiB/);

      // Negative: timeout
      const timeoutDeps: GeminiCliDeps = {
        ...okDeps,
        killGraceMs: 25,
        spawn: (_bin, _args, options) => {
          const fake = makeFakeChild({ hang: true });
          fake.trigger(options.cwd, options.env);
          return fake.child;
        },
      };
      await expect(
        new GeminiCliClient({}, timeoutDeps).runTurn({
          system: "SYS",
          userPrompt: "PROMPT",
          workingDirectory: root,
          timeoutSeconds: 0.05,
        }),
      ).rejects.toThrow(/timed out/);

      // Negative (I2): stdin error on a hanging child terminates (SIGTERM -> SIGKILL)
      // and awaits close BEFORE cleaning up the ephemeral isolated HOME.
      const events: string[] = [];
      let stdinErrCwd = "";
      let stdinErrDead = false;
      const stdinErrDeps: GeminiCliDeps = {
        ...okDeps,
        killGraceMs: 20,
        isPidAlive: (pid) => (pid === 424242 ? !stdinErrDead : true),
        spawn: (_bin, _args, options) => {
          stdinErrCwd = options.cwd;
          const emitter = new EventEmitter() as ChildProcessWithoutNullStreams;
          const stdin = new PassThrough();
          const stdout = new PassThrough();
          const stderr = new PassThrough();
          (emitter as unknown as Record<string, unknown>).pid = 424242;
          (emitter as unknown as Record<string, unknown>).stdin = stdin;
          (emitter as unknown as Record<string, unknown>).stdout = stdout;
          (emitter as unknown as Record<string, unknown>).stderr = stderr;
          (emitter as unknown as Record<string, unknown>).kill = (sig?: string) => {
            events.push(`kill:${sig}`);
            if (sig === "SIGKILL") {
              stdinErrDead = true;
              // Confirm isolated cwd still exists while child is alive before close
              events.push(`cwdAliveBeforeClose:${existsSync(options.cwd)}`);
              queueMicrotask(() => {
                events.push("close");
                emitter.emit("close", null, "SIGKILL");
              });
            }
            return true;
          };
          queueMicrotask(() => {
            stdin.emit("error", new Error("EPIPE simulated"));
          });
          return emitter;
        },
      };
      await expect(
        new GeminiCliClient({}, stdinErrDeps).runTurn({
          system: "SYS",
          userPrompt: "PROMPT",
          workingDirectory: root,
          timeoutSeconds: 10,
        }),
      ).rejects.toThrow(/EPIPE simulated/);
      expect(events).toEqual(["kill:SIGTERM", "kill:SIGKILL", "cwdAliveBeforeClose:true", "close"]);
      expect(existsSync(stdinErrCwd)).toBe(false);

      // Negative (I2): child spawn error (pid undefined) settles promptly and cleans up HOME.
      let spawnErrCwd = "";
      const spawnErrDeps: GeminiCliDeps = {
        ...okDeps,
        spawn: (_bin, _args, options) => {
          spawnErrCwd = options.cwd;
          const emitter = new EventEmitter() as ChildProcessWithoutNullStreams;
          const stdin = new PassThrough();
          const stdout = new PassThrough();
          const stderr = new PassThrough();
          (emitter as unknown as Record<string, unknown>).stdin = stdin;
          (emitter as unknown as Record<string, unknown>).stdout = stdout;
          (emitter as unknown as Record<string, unknown>).stderr = stderr;
          (emitter as unknown as Record<string, unknown>).kill = () => true;
          queueMicrotask(() => {
            emitter.emit("error", new Error("ENOENT simulated"));
          });
          return emitter;
        },
      };
      await expect(
        new GeminiCliClient({}, spawnErrDeps).runTurn({
          system: "SYS",
          userPrompt: "PROMPT",
          workingDirectory: root,
          timeoutSeconds: 10,
        }),
      ).rejects.toThrow(/ENOENT simulated/);
      expect(existsSync(spawnErrCwd)).toBe(false);

      // Negative (I2 fix r2): kill() returns false and never emits close while PID stays alive ->
      // retries SIGKILL, NEVER deletes isolatedHome prematurely, preserves dir for stale reclaim & fails loud.
      const stuckKillSignals: string[] = [];
      let stuckCwd = "";
      const stuckDeps: GeminiCliDeps = {
        ...okDeps,
        killGraceMs: 15,
        isPidAlive: () => true,
        spawn: (_bin, _args, options) => {
          stuckCwd = options.cwd;
          const emitter = new EventEmitter() as ChildProcessWithoutNullStreams;
          const stdin = new PassThrough();
          const stdout = new PassThrough();
          const stderr = new PassThrough();
          (emitter as unknown as Record<string, unknown>).pid = 515151;
          (emitter as unknown as Record<string, unknown>).stdin = stdin;
          (emitter as unknown as Record<string, unknown>).stdout = stdout;
          (emitter as unknown as Record<string, unknown>).stderr = stderr;
          (emitter as unknown as Record<string, unknown>).kill = (sig?: string) => {
            stuckKillSignals.push(sig ?? "SIGTERM");
            return false;
          };
          queueMicrotask(() => {
            stdin.emit("error", new Error("EPIPE stuck"));
          });
          return emitter;
        },
      };
      await expect(
        new GeminiCliClient({}, stuckDeps).runTurn({
          system: "SYS",
          userPrompt: "PROMPT",
          workingDirectory: root,
          timeoutSeconds: 10,
        }),
      ).rejects.toThrow(/remained alive after SIGKILL, preserving/);
      expect(stuckKillSignals).toEqual(["SIGTERM", "SIGKILL", "SIGKILL", "SIGKILL"]);
      // Must NOT have deleted the isolated directory while child PID is still alive
      expect(existsSync(stuckCwd)).toBe(true);

      // Negative (I2 fix r2): kill() returns false without close, PID transitions alive -> dead ->
      // waits until confirmed dead, then settles with original error AND cleans up isolated dir.
      let aliveChecks = 0;
      let delayedDeadCwd = "";
      let cwdExistedWhileAlive = false;
      const delayedDeadDeps: GeminiCliDeps = {
        ...okDeps,
        killGraceMs: 15,
        isPidAlive: (pid) => {
          if (pid !== 616161) return true;
          aliveChecks += 1;
          if (aliveChecks <= 2) {
            if (delayedDeadCwd) cwdExistedWhileAlive = existsSync(delayedDeadCwd);
            return true;
          }
          return false;
        },
        spawn: (_bin, _args, options) => {
          delayedDeadCwd = options.cwd;
          const emitter = new EventEmitter() as ChildProcessWithoutNullStreams;
          const stdin = new PassThrough();
          const stdout = new PassThrough();
          const stderr = new PassThrough();
          (emitter as unknown as Record<string, unknown>).pid = 616161;
          (emitter as unknown as Record<string, unknown>).stdin = stdin;
          (emitter as unknown as Record<string, unknown>).stdout = stdout;
          (emitter as unknown as Record<string, unknown>).stderr = stderr;
          (emitter as unknown as Record<string, unknown>).kill = () => false;
          queueMicrotask(() => {
            stdin.emit("error", new Error("EPIPE delayed-dead"));
          });
          return emitter;
        },
      };
      await expect(
        new GeminiCliClient({}, delayedDeadDeps).runTurn({
          system: "SYS",
          userPrompt: "PROMPT",
          workingDirectory: root,
          timeoutSeconds: 10,
        }),
      ).rejects.toThrow(/EPIPE delayed-dead/);
      expect(cwdExistedWhileAlive).toBe(true);
      expect(existsSync(delayedDeadCwd)).toBe(false);
    } finally {
      rmDir(root);
    }
  });
});

describe("GeminiProvider CLI mode NEVER falls back to paid API", () => {
  it("propagates CLI auth/quota/isolation errors without ever calling apiClient even when GEMINI_API_KEY is set", async () => {
    const priorKey = process.env.GEMINI_API_KEY;
    process.env.GEMINI_API_KEY = "AIzaFakePaidKeyShouldNeverBeUsed";
    try {
      const apiRunTurn = vi.fn();
      const fakeApi: GeminiApiClient = { runTurn: apiRunTurn };
      const cfg = defaultConfig().review.gemini;
      expect(cfg.backend).toBe("cli");

      for (const err of [
        new GeminiCliAuthError("no token"),
        new GeminiCliQuotaError("quota exhausted"),
        new GeminiCliIsolationError("disallowed step"),
        new GeminiCliInvocationError("timed out"),
      ]) {
        const provider = new GeminiProvider({
          config: cfg,
          cliClient: {
            resolution: { binaryPath: "/usr/bin/agy", source: "path" },
            runTurn: async () => {
              throw err;
            },
          },
          apiClient: fakeApi,
        });
        const session = await provider.openSession("design", "d1");
        expect(session.externalSessionId).toMatch(/^gemini:/);
        await expect(
          provider.runTurn({ text: "review prompt", workingDirectory: "/tmp" }, session),
        ).rejects.toBe(err);
      }
      expect(apiRunTurn).not.toHaveBeenCalled();
    } finally {
      if (priorKey === undefined) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = priorKey;
    }
  });
});
