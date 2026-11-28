// Antigravity CLI (`agy`) subprocess client for `[review.gemini] backend = "cli"`
// (design ccsop-gemini-antigravity-support §3.2, D1 / D6 / D10).
//
// Runs `agy` in non-interactive stream-json mode against an ephemeral isolated HOME
// containing ONLY a 0600 copy of the user's Antigravity OAuth token and an empty
// mcp_config.json, with an empty 0700 working directory and a stripped allowlist env.
// This blocks user-level MCP servers, plugins, hooks, skills, and workspace configs
// BEFORE execution; stream step_update auditing and post-run empty-cwd checks provide
// defense in depth. Never silently falls back to the paid Gemini REST API.

import {
  chmodSync,
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { randomBytes } from "node:crypto";
import { homedir, tmpdir } from "node:os";
import { isAbsolute, join } from "node:path";
import { spawn, spawnSync, type ChildProcessWithoutNullStreams } from "node:child_process";

import { findExecutableOnPath } from "./codex-resolve.js";
import type { GeminiEffort } from "./config.js";

export type GeminiCliBinarySource = "config" | "path";

export interface GeminiCliResolution {
  binaryPath: string;
  source: GeminiCliBinarySource;
  /** Liveness probe output for provenance only; never interpreted as a version gate. */
  probeOutput?: string;
}

export interface GeminiCliDeps {
  findOnPath(binaryName: string): string | undefined;
  smokeProbe(binaryPath: string): { ok: boolean; output?: string };
  spawn(
    binaryPath: string,
    args: readonly string[],
    options: {
      stdio: ["pipe", "pipe", "pipe"];
      windowsHide: boolean;
      cwd: string;
      env: NodeJS.ProcessEnv;
    },
  ): ChildProcessWithoutNullStreams;
  sourceHome?: string;
  tmpRootBase?: string;
  baseEnv?: NodeJS.ProcessEnv;
  uid?: number | undefined;
  isPidAlive?: (pid: number) => boolean;
  /** Grace period between SIGTERM and SIGKILL on subprocess abort (default 2000ms). */
  killGraceMs?: number;
}

export const GEMINI_CLI_MAX_STDOUT_BYTES = 8 * 1024 * 1024;
export const GEMINI_CLI_ALLOWED_STEP_TYPES = new Set([
  "user_input",
  "agent_response",
  "finish",
  "thinking",
]);

const TURN_DIR_PATTERN = /^turn-(\d+)-[a-f0-9]+$/;

export class NoGeminiCliBinaryError extends Error {
  constructor(configAttempt: string, pathAttempt: string) {
    super(
      "ccsop review bridge: no usable Antigravity CLI (`agy`) binary found. Resolution attempts:\n" +
        `  1. [review.gemini] cli_path: ${configAttempt}\n` +
        `  2. PATH agy: ${pathAttempt}\n` +
        "Set `[review.gemini] cli_path` to a working `agy` binary, or put `agy` on PATH and log in. " +
        "Refusing to fall back to paid Gemini API.",
    );
    this.name = "NoGeminiCliBinaryError";
  }
}

export class GeminiCliAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GeminiCliAuthError";
  }
}

export class GeminiCliIsolationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GeminiCliIsolationError";
  }
}

export class GeminiCliQuotaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GeminiCliQuotaError";
  }
}

export class GeminiCliInvocationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GeminiCliInvocationError";
  }
}

function truncate(value: string, limit = 500): string {
  const compact = value.trim().replace(/\s+/g, " ");
  return compact.length <= limit ? compact : `${compact.slice(0, limit)}…`;
}

function defaultSmokeProbe(binaryPath: string): { ok: boolean; output?: string } {
  try {
    const result = spawnSync(binaryPath, ["--version"], {
      timeout: 5000,
      encoding: "utf8",
      windowsHide: true,
    });
    if (result.error || result.status !== 0) return { ok: false };
    const output = `${result.stdout ?? ""}${result.stderr ?? ""}`.trim();
    return { ok: true, ...(output ? { output: truncate(output) } : {}) };
  } catch {
    return { ok: false };
  }
}

function defaultIsPidAlive(pid: number): boolean {
  if (!Number.isSafeInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return (err as NodeJS.ErrnoException).code !== "ESRCH";
  }
}

const defaultDeps: GeminiCliDeps = {
  findOnPath: findExecutableOnPath,
  smokeProbe: defaultSmokeProbe,
  spawn: (binaryPath, args, options) =>
    spawn(binaryPath, args, options) as ChildProcessWithoutNullStreams,
};

const resolutionCache = new Map<string, GeminiCliResolution>();

export function resolveGeminiCliBinary(
  opts: { cliPath?: string },
  deps: Pick<GeminiCliDeps, "findOnPath" | "smokeProbe"> = defaultDeps,
): GeminiCliResolution {
  const configured = (opts.cliPath ?? "").trim();
  if (configured) {
    const probe = deps.smokeProbe(configured);
    if (!probe.ok) {
      throw new NoGeminiCliBinaryError(
        `${configured} failed the liveness probe`,
        "not attempted because cli_path has precedence",
      );
    }
    return {
      binaryPath: configured,
      source: "config",
      ...(probe.output ? { probeOutput: probe.output } : {}),
    };
  }

  const binaryName = process.platform === "win32" ? "agy.exe" : "agy";
  const onPath = deps.findOnPath(binaryName);
  if (!onPath) {
    throw new NoGeminiCliBinaryError("not set", `${binaryName} was not found`);
  }
  const probe = deps.smokeProbe(onPath);
  if (!probe.ok) {
    throw new NoGeminiCliBinaryError("not set", `${onPath} failed the liveness probe`);
  }
  return {
    binaryPath: onPath,
    source: "path",
    ...(probe.output ? { probeOutput: probe.output } : {}),
  };
}

function resolveGeminiCliOnce(
  opts: { cliPath?: string },
  deps: GeminiCliDeps,
): GeminiCliResolution {
  if (deps !== defaultDeps) return resolveGeminiCliBinary(opts, deps);
  const key = (opts.cliPath ?? "").trim();
  const cached = resolutionCache.get(key);
  if (cached) return cached;
  const resolution = resolveGeminiCliBinary(opts, deps);
  resolutionCache.set(key, resolution);
  return resolution;
}

function currentUid(override?: number): number | undefined {
  if (override !== undefined) return override;
  return typeof process.getuid === "function" ? process.getuid() : undefined;
}

export function geminiIsolationParentDir(tmpRootBase?: string, uidOverride?: number): string {
  const base = tmpRootBase ?? tmpdir();
  const uid = currentUid(uidOverride);
  const suffix = uid === undefined ? "user" : String(uid);
  return join(base, `ccsop-gemini-review-${suffix}`);
}

function ensureTrustedParentDir(parentDir: string, uidOverride?: number): void {
  const uid = currentUid(uidOverride);
  if (!existsSync(parentDir)) {
    mkdirSync(parentDir, { recursive: true, mode: 0o700 });
    try {
      chmodSync(parentDir, 0o700);
    } catch {
      // Best-effort on non-POSIX filesystems.
    }
  }
  const stat = lstatSync(parentDir);
  if (!stat.isDirectory() || stat.isSymbolicLink()) {
    throw new GeminiCliIsolationError(
      `Gemini CLI isolation parent dir must be a real directory, not a symlink: ${parentDir}`,
    );
  }
  if (process.platform !== "win32") {
    if (uid !== undefined && stat.uid !== uid) {
      throw new GeminiCliIsolationError(
        `Gemini CLI isolation parent dir is not owned by uid ${uid}: ${parentDir}`,
      );
    }
    if ((stat.mode & 0o077) !== 0) {
      throw new GeminiCliIsolationError(
        `Gemini CLI isolation parent dir permissions must be 0700 (no group/other access): ${parentDir}`,
      );
    }
  }
}

/**
 * Reclaims stale per-turn ephemeral dirs left behind after SIGKILL / host crash / power loss
 * (design §3.2 D10). Scans ONLY the trusted UID-owned 0700 parent dir and removes turn dirs
 * whose owner PID is confirmed dead. Cleanup errors fail explicitly.
 */
export function reclaimStaleGeminiReviewDirs(opts: {
  tmpRootBase?: string;
  uid?: number;
  isPidAlive?: (pid: number) => boolean;
} = {}): string[] {
  const parentDir = geminiIsolationParentDir(opts.tmpRootBase, opts.uid);
  if (!existsSync(parentDir)) return [];
  ensureTrustedParentDir(parentDir, opts.uid);
  const isAlive = opts.isPidAlive ?? defaultIsPidAlive;
  const uid = currentUid(opts.uid);
  const reclaimed: string[] = [];

  for (const entry of readdirSync(parentDir)) {
    const match = entry.match(TURN_DIR_PATTERN);
    if (!match) continue;
    const ownerPid = Number(match[1]);
    if (isAlive(ownerPid)) continue;
    const target = join(parentDir, entry);
    const stat = lstatSync(target);
    if (stat.isSymbolicLink() || !stat.isDirectory()) continue;
    if (process.platform !== "win32" && uid !== undefined && stat.uid !== uid) {
      continue;
    }
    try {
      rmSync(target, { recursive: true, force: false });
      reclaimed.push(target);
    } catch (error) {
      throw new GeminiCliIsolationError(
        `Failed to reclaim stale Gemini CLI isolation directory ${target}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }
  return reclaimed;
}

export interface IsolatedGeminiSessionDirs {
  turnDir: string;
  isolatedHome: string;
  isolatedCwd: string;
  cleanup: () => void;
}

/**
 * Pre-execution isolation staging (design §3.2 D6/D10):
 * copies ONLY the verified regular non-symlink OAuth token into a fresh 0700 ephemeral HOME
 * with an empty mcp_config.json and an empty 0700 cwd. Never copies user plugins, hooks,
 * skills, settings, or MCP server registrations.
 */
export function prepareIsolatedGeminiHome(opts: {
  sourceHome?: string;
  tmpRootBase?: string;
  uid?: number;
  isPidAlive?: (pid: number) => boolean;
} = {}): IsolatedGeminiSessionDirs {
  const sourceHome = opts.sourceHome ?? homedir();
  const sourceToken = join(sourceHome, ".gemini", "antigravity-cli", "antigravity-oauth-token");
  if (!existsSync(sourceToken)) {
    throw new GeminiCliAuthError(
      `Antigravity OAuth token not found at ${sourceToken}; run \`agy\` interactively to log in. ` +
        "Refusing to fall back to paid Gemini API.",
    );
  }
  const tokenStat = lstatSync(sourceToken);
  if (!tokenStat.isFile() || tokenStat.isSymbolicLink()) {
    throw new GeminiCliAuthError(
      `Antigravity OAuth token must be a regular non-symlink file: ${sourceToken}. ` +
        "Refusing to fall back to paid Gemini API.",
    );
  }
  if (tokenStat.size <= 0) {
    throw new GeminiCliAuthError(
      `Antigravity OAuth token file is empty: ${sourceToken}; re-authenticate with \`agy\`. ` +
        "Refusing to fall back to paid Gemini API.",
    );
  }

  reclaimStaleGeminiReviewDirs({
    tmpRootBase: opts.tmpRootBase,
    uid: opts.uid,
    isPidAlive: opts.isPidAlive,
  });

  const parentDir = geminiIsolationParentDir(opts.tmpRootBase, opts.uid);
  ensureTrustedParentDir(parentDir, opts.uid);

  let strictTurnDir = "";
  for (let attempt = 0; attempt < 3; attempt++) {
    const nonce = randomBytes(6).toString("hex");
    const candidate = join(parentDir, `turn-${process.pid}-${nonce}`);
    try {
      mkdirSync(candidate, { mode: 0o700 });
      strictTurnDir = candidate;
      break;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "EEXIST" && attempt < 2) continue;
      throw new GeminiCliIsolationError(
        `Failed to create isolated Gemini CLI turn dir: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
  }

  const isolatedHome = join(strictTurnDir, "home");
  const isolatedAgyDir = join(isolatedHome, ".gemini", "antigravity-cli");
  const isolatedConfigDir = join(isolatedHome, ".gemini", "config");
  const isolatedCwd = join(strictTurnDir, "cwd");

  try {
    mkdirSync(isolatedAgyDir, { recursive: true, mode: 0o700 });
    mkdirSync(isolatedConfigDir, { recursive: true, mode: 0o700 });
    mkdirSync(isolatedCwd, { mode: 0o700 });
    chmodSync(strictTurnDir, 0o700);
    chmodSync(isolatedHome, 0o700);
    chmodSync(isolatedCwd, 0o700);

    const destToken = join(isolatedAgyDir, "antigravity-oauth-token");
    copyFileSync(sourceToken, destToken);
    chmodSync(destToken, 0o600);

    const emptyMcpPath = join(isolatedConfigDir, "mcp_config.json");
    writeFileSync(emptyMcpPath, '{"mcpServers":{}}\n', { encoding: "utf8", mode: 0o600 });
    chmodSync(emptyMcpPath, 0o600);
  } catch (error) {
    let cleanupErr: unknown;
    try {
      if (existsSync(strictTurnDir)) {
        rmSync(strictTurnDir, { recursive: true, force: false });
      }
    } catch (err) {
      cleanupErr = err;
    }
    const baseMsg = error instanceof Error ? error.message : String(error);
    const suffix =
      cleanupErr !== undefined
        ? `; cleanup also failed: ${cleanupErr instanceof Error ? cleanupErr.message : String(cleanupErr)}`
        : "";
    throw new GeminiCliIsolationError(
      `Failed to stage isolated Antigravity HOME: ${baseMsg}${suffix}`,
    );
  }

  return {
    turnDir: strictTurnDir,
    isolatedHome,
    isolatedCwd,
    cleanup: () => {
      if (!existsSync(strictTurnDir)) return;
      try {
        rmSync(strictTurnDir, { recursive: true, force: false });
      } catch (error) {
        throw new GeminiCliIsolationError(
          `Failed to clean up isolated Gemini CLI directory ${strictTurnDir}: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    },
  };
}

const ENV_ALLOWLIST_EXACT = new Set([
  "PATH",
  "USER",
  "LOGNAME",
  "LANG",
  "TMPDIR",
  "TEMP",
  "TMP",
  "TERM",
  "NODE_EXTRA_CA_CERTS",
  "HTTP_PROXY",
  "HTTPS_PROXY",
  "NO_PROXY",
  "http_proxy",
  "https_proxy",
  "no_proxy",
]);

const ENV_ALLOWLIST_PREFIXES = ["LC_", "SSL_"];

const SENSITIVE_KEYS_BLOCKLIST = new Set([
  "GEMINI_API_KEY",
  "GOOGLE_API_KEY",
  "DEEPSEEK_API_KEY",
  "ANTHROPIC_API_KEY",
  "OPENAI_API_KEY",
  "XDG_CONFIG_HOME",
  "XDG_DATA_HOME",
  "XDG_CACHE_HOME",
]);

export function buildGeminiCliEnv(
  isolatedHome: string,
  baseEnv: NodeJS.ProcessEnv = process.env,
  extraStripKeys: readonly string[] = [],
): NodeJS.ProcessEnv {
  const blocked = new Set(SENSITIVE_KEYS_BLOCKLIST);
  for (const key of extraStripKeys) {
    if (key.trim()) blocked.add(key.trim());
  }
  const env: NodeJS.ProcessEnv = {};
  for (const [key, value] of Object.entries(baseEnv)) {
    if (value === undefined || blocked.has(key)) continue;
    if (
      ENV_ALLOWLIST_EXACT.has(key) ||
      ENV_ALLOWLIST_PREFIXES.some((prefix) => key.startsWith(prefix))
    ) {
      env[key] = value;
    }
  }
  env.HOME = isolatedHome;
  env.CCSOP_REVIEW_SUBPROCESS = "1";
  return env;
}

export interface GeminiCliRunInput {
  system: string;
  userPrompt: string;
  workingDirectory: string;
  model?: string;
  effort?: GeminiEffort | "";
  timeoutSeconds: number;
  outputSchema?: Record<string, unknown>;
  extraStripEnvKeys?: readonly string[];
}

export interface GeminiCliRunResult {
  text: string;
  conversationId: string;
  model?: string;
  usage: {
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
    thinkingTokens?: number;
  };
  warnings: string[];
}

/**
 * Exact headless stream-json argv contract (design §3.2 D1/D6).
 * Never passes `--dangerously-skip-permissions`, `--mode auto`, `--mode accept-edits`,
 * `--add-dir`, or unprobed `--settings`.
 */
export function buildGeminiCliArgs(input: {
  model?: string;
  effort?: GeminiEffort | "";
  outputSchema?: Record<string, unknown>;
}): string[] {
  const args = [
    "--input-format",
    "stream-json",
    "--output-format",
    "stream-json",
    "--sandbox",
    "--disable-slash-commands",
  ];
  const model = (input.model ?? "").trim();
  if (model) args.push("--model", model);
  if (input.effort) args.push("--effort", input.effort);
  if (input.outputSchema) args.push("--json-schema", JSON.stringify(input.outputSchema));
  return args;
}

const QUOTA_PATTERNS = [
  /\b429\b/,
  /\bresource[_ -]?exhausted\b/i,
  /\b(?:rate|usage)[_-]limit(?:ed|_error)?\b/i,
  /\b(?:rate|usage)[ -]limit(?:ed| (?:error|reached|exceeded|exhausted))\b/i,
  /\bquota[\s_-]*(?:exhausted|exceeded)\b/i,
];

function isQuotaDiagnostic(text: string): boolean {
  return QUOTA_PATTERNS.some((pattern) => pattern.test(text));
}

function finiteNonNeg(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? value
    : undefined;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Parse and audit the NDJSON stream emitted by `agy --output-format stream-json`.
 * Enforces fail-closed isolation checks on `init` and every `step_update` event.
 */
export function parseGeminiCliStream(
  stdout: string,
  opts: { expectedCwd: string; stderr?: string; exitCode?: number },
): GeminiCliRunResult {
  const stderr = opts.stderr ?? "";
  const exitCode = opts.exitCode ?? 0;
  let observedModel: string | undefined;
  let finalResult: Record<string, unknown> | null = null;

  for (const rawLine of stdout.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || !line.startsWith("{")) continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      continue;
    }
    if (!isPlainObject(parsed)) continue;
    const event = parsed.event;

    if (event === "init" && isPlainObject(parsed.init)) {
      const init = parsed.init;
      if (typeof init.model === "string" && init.model.trim()) {
        observedModel = init.model.trim();
      }
      if (typeof init.cwd === "string" && init.cwd !== opts.expectedCwd) {
        throw new GeminiCliIsolationError(
          `Gemini CLI init cwd mismatch: expected=${opts.expectedCwd} actual=${init.cwd}`,
        );
      }
      if (
        init.permission_mode === "auto" ||
        init.permission_mode === "accept-edits"
      ) {
        throw new GeminiCliIsolationError(
          `Gemini CLI ran with disallowed permission_mode=${String(init.permission_mode)}`,
        );
      }
      continue;
    }

    if (event === "step_update" && isPlainObject(parsed.step_update)) {
      const stepType = parsed.step_update.step_type;
      if (typeof stepType !== "string" || !GEMINI_CLI_ALLOWED_STEP_TYPES.has(stepType)) {
        throw new GeminiCliIsolationError(
          `Gemini CLI attempted disallowed step_type=${String(stepType)} during tool-less review`,
        );
      }
      continue;
    }

    if (event === "result" && isPlainObject(parsed.result)) {
      finalResult = parsed.result;
    }
  }

  if (!finalResult) {
    const diagnostic = `${truncate(stdout)} ${truncate(stderr)}`.trim();
    if (isQuotaDiagnostic(diagnostic)) {
      throw new GeminiCliQuotaError(
        `Antigravity CLI hit subscription quota/rate limit (exit=${exitCode}); ` +
          "refusing to fall back to paid Gemini API.",
      );
    }
    throw new GeminiCliInvocationError(
      `Antigravity CLI did not emit a terminal stream-json result event` +
        `${exitCode !== 0 ? ` (exit=${exitCode})` : ""}` +
        `${stderr.trim() ? `; stderr=${truncate(stderr)}` : ""}`,
    );
  }

  const status = finalResult.status;
  const errField = typeof finalResult.error === "string" ? truncate(finalResult.error) : "";
  if (status !== "SUCCESS" || exitCode !== 0) {
    const diagnostic = `${errField} ${truncate(stderr)}`.trim();
    if (isQuotaDiagnostic(diagnostic)) {
      throw new GeminiCliQuotaError(
        `Antigravity CLI hit subscription quota/rate limit: ${diagnostic || "quota exhausted"}. ` +
          "Refusing to fall back to paid Gemini API.",
      );
    }
    throw new GeminiCliInvocationError(
      `Antigravity CLI review failed: status=${String(status)} exit=${exitCode}` +
        `${errField ? `; error=${errField}` : ""}` +
        `${stderr.trim() ? `; stderr=${truncate(stderr)}` : ""}`,
    );
  }

  const conversationId =
    typeof finalResult.conversation_id === "string"
      ? finalResult.conversation_id.trim()
      : "";
  if (!conversationId) {
    throw new GeminiCliInvocationError(
      "Antigravity CLI result is missing a non-empty conversation_id",
    );
  }

  let text = "";
  if (isPlainObject(finalResult.structured_output)) {
    text = JSON.stringify(finalResult.structured_output);
  } else if (typeof finalResult.response === "string") {
    text = finalResult.response.trim();
  }
  if (!text) {
    throw new GeminiCliInvocationError(
      "Antigravity CLI returned an empty review response",
    );
  }

  const rawUsage = isPlainObject(finalResult.usage) ? finalResult.usage : {};
  const inputTokens = finiteNonNeg(rawUsage.input_tokens) ?? 0;
  const outputTokens = finiteNonNeg(rawUsage.output_tokens) ?? 0;
  const thinkingTokens = finiteNonNeg(rawUsage.thinking_tokens);
  const totalTokens = finiteNonNeg(rawUsage.total_tokens) ?? inputTokens + outputTokens;

  return {
    text,
    conversationId,
    ...(observedModel ? { model: observedModel } : {}),
    usage: {
      inputTokens,
      outputTokens,
      totalTokens,
      ...(thinkingTokens !== undefined ? { thinkingTokens } : {}),
    },
    warnings: observedModel ? [`Antigravity CLI model=${observedModel}`] : [],
  };
}

export class GeminiCliClient {
  readonly resolution: GeminiCliResolution;

  constructor(
    opts: { cliPath?: string } = {},
    private readonly deps: GeminiCliDeps = defaultDeps,
  ) {
    this.resolution = resolveGeminiCliOnce(opts, deps);
  }

  async runTurn(input: GeminiCliRunInput): Promise<GeminiCliRunResult> {
    if (!input.workingDirectory || !isAbsolute(input.workingDirectory)) {
      throw new GeminiCliInvocationError(
        `Gemini CLI workingDirectory must be a non-empty absolute path (got: ${String(input.workingDirectory)})`,
      );
    }

    const staged = prepareIsolatedGeminiHome({
      sourceHome: this.deps.sourceHome,
      tmpRootBase: this.deps.tmpRootBase,
      uid: this.deps.uid,
      isPidAlive: this.deps.isPidAlive,
    });

    const args = buildGeminiCliArgs({
      model: input.model,
      effort: input.effort,
      outputSchema: input.outputSchema,
    });
    const env = buildGeminiCliEnv(
      staged.isolatedHome,
      this.deps.baseEnv ?? process.env,
      input.extraStripEnvKeys,
    );
    const combinedPrompt = `${input.system}\n\n${input.userPrompt}`;
    const ndjsonLine = `${JSON.stringify({
      event: "user",
      message: { content: combinedPrompt },
    })}\n`;

    let turnError: unknown;
    let parsedResult: GeminiCliRunResult | undefined;
    let preserveDirForStaleReclaim = false;
    const isAlive = this.deps.isPidAlive ?? defaultIsPidAlive;

    try {
      parsedResult = await new Promise<GeminiCliRunResult>((resolve, reject) => {
        let child: ChildProcessWithoutNullStreams;
        try {
          child = this.deps.spawn(this.resolution.binaryPath, args, {
            stdio: ["pipe", "pipe", "pipe"],
            windowsHide: true,
            cwd: staged.isolatedCwd,
            env,
          });
        } catch (error) {
          reject(
            new GeminiCliInvocationError(
              `Failed to start Antigravity CLI: ${String(error)}`,
            ),
          );
          return;
        }

        let stdout = "";
        let stdoutBytes = 0;
        let stderr = "";
        let settled = false;
        let childClosed = false;
        let terminationStarted = false;
        let abortError: Error | undefined;
        let killGraceTimer: NodeJS.Timeout | undefined;
        let postKillTimer: NodeJS.Timeout | undefined;
        const killGraceMs = this.deps.killGraceMs ?? 2000;
        const pollIntervalMs = Math.min(250, Math.max(10, killGraceMs));
        const maxPostKillPolls = 3;

        const clearAllTimers = (): void => {
          clearTimeout(timeoutTimer);
          if (killGraceTimer) clearTimeout(killGraceTimer);
          if (postKillTimer) clearTimeout(postKillTimer);
        };

        const settleReject = (error: Error): void => {
          if (settled) return;
          settled = true;
          clearAllTimers();
          reject(error);
        };

        const checkProcessGone = (): boolean => {
          if (childClosed) return true;
          if (typeof child.pid !== "number" || child.pid <= 0) return true;
          return !isAlive(child.pid);
        };

        const terminateAndAwaitClose = (error: Error, allowImmediateIfNoPid = false): void => {
          abortError ??= error;
          clearTimeout(timeoutTimer);
          if (childClosed || (allowImmediateIfNoPid && child.pid === undefined)) {
            settleReject(abortError);
            return;
          }
          if (terminationStarted) return;
          terminationStarted = true;
          try {
            child.kill("SIGTERM");
          } catch {
            // Process may have already exited.
          }
          killGraceTimer = setTimeout(() => {
            if (checkProcessGone()) {
              settleReject(abortError!);
              return;
            }
            let polls = 0;
            const pollAfterSigkill = (): void => {
              if (settled) return;
              try {
                child.kill("SIGKILL");
              } catch {
                // Ignore if already dead.
              }
              postKillTimer = setTimeout(() => {
                if (settled) return;
                if (checkProcessGone()) {
                  settleReject(abortError!);
                  return;
                }
                polls += 1;
                if (polls < maxPostKillPolls) {
                  pollAfterSigkill();
                  return;
                }
                // Subprocess is confirmed still alive after repeated SIGKILLs: do NOT
                // delete isolatedHome while running; preserve for stale reclaimer and fail loud.
                preserveDirForStaleReclaim = true;
                settleReject(
                  new GeminiCliIsolationError(
                    `${abortError!.message}; Antigravity CLI subprocess pid=${String(child.pid)} remained alive after SIGKILL, preserving ${staged.turnDir} for stale reclaim`,
                  ),
                );
              }, pollIntervalMs);
              postKillTimer.unref?.();
            };
            pollAfterSigkill();
          }, killGraceMs);
          killGraceTimer.unref?.();
        };

        const timeoutTimer = setTimeout(() => {
          terminateAndAwaitClose(
            new GeminiCliInvocationError(
              `Antigravity CLI timed out after ${input.timeoutSeconds}s; ` +
                "refusing to fall back to paid Gemini API.",
            ),
          );
        }, input.timeoutSeconds * 1000);

        child.stdout.on("data", (chunk: Buffer | string) => {
          if (settled || abortError) return;
          const bytes = Buffer.isBuffer(chunk)
            ? chunk.byteLength
            : Buffer.byteLength(chunk, "utf8");
          stdoutBytes += bytes;
          if (stdoutBytes > GEMINI_CLI_MAX_STDOUT_BYTES) {
            terminateAndAwaitClose(
              new GeminiCliInvocationError(
                "Antigravity CLI stdout exceeded 8 MiB limit",
              ),
            );
            return;
          }
          stdout += String(chunk);
        });

        child.stderr.on("data", (chunk: Buffer | string) => {
          if (stderr.length < 16_384) stderr += String(chunk);
        });

        child.once("error", (error) => {
          terminateAndAwaitClose(
            new GeminiCliInvocationError(
              `Failed to start Antigravity CLI: ${error.message}` +
                `${stderr.trim() ? `; stderr=${truncate(stderr)}` : ""}`,
            ),
            true,
          );
        });

        child.stdin.once("error", (error) => {
          terminateAndAwaitClose(
            new GeminiCliInvocationError(
              `Failed to write Antigravity CLI stdin: ${error.message}`,
            ),
          );
        });

        child.once("close", (code) => {
          childClosed = true;
          if (settled) {
            clearAllTimers();
            return;
          }
          if (abortError) {
            settleReject(abortError);
            return;
          }
          settled = true;
          clearAllTimers();
          try {
            const parsed = parseGeminiCliStream(stdout, {
              expectedCwd: staged.isolatedCwd,
              stderr,
              exitCode: code ?? -1,
            });
            resolve(parsed);
          } catch (error) {
            reject(error);
          }
        });

        try {
          child.stdin.end(ndjsonLine);
        } catch (error) {
          terminateAndAwaitClose(
            new GeminiCliInvocationError(
              `Failed to write Antigravity CLI stdin: ${String(error)}`,
            ),
          );
        }
      });

      // Defense in depth: verify isolated scratch cwd remained completely empty.
      const residualEntries = existsSync(staged.isolatedCwd)
        ? readdirSync(staged.isolatedCwd)
        : [];
      if (residualEntries.length > 0) {
        throw new GeminiCliIsolationError(
          `Antigravity CLI mutated isolated scratch directory (${residualEntries.length} unexpected entries)`,
        );
      }
    } catch (error) {
      turnError = error;
    } finally {
      // Honest boundary (D10): guarantees cleanup on normal completion & catchable errors
      // once the subprocess is confirmed gone; if a child stays alive past repeated SIGKILLs,
      // preserve the turn dir for reclaimStaleGeminiReviewDirs rather than deleting under it.
      if (!preserveDirForStaleReclaim) {
        let cleanupError: unknown;
        try {
          staged.cleanup();
        } catch (err) {
          cleanupError = err;
        }
        if (cleanupError !== undefined && turnError === undefined) {
          turnError = cleanupError;
        } else if (cleanupError !== undefined && turnError !== undefined) {
          const primaryMsg = turnError instanceof Error ? turnError.message : String(turnError);
          const cleanMsg = cleanupError instanceof Error ? cleanupError.message : String(cleanupError);
          turnError = new GeminiCliIsolationError(`${primaryMsg}; cleanup also failed: ${cleanMsg}`);
        }
      }
    }

    if (turnError !== undefined) throw turnError;
    return parsedResult!;
  }
}

/** Check whether a real non-symlink OAuth token is present (for diagnostics only, never prints content). */
export function hasAntigravityOAuthToken(sourceHome: string = homedir()): boolean {
  const tokenPath = join(sourceHome, ".gemini", "antigravity-cli", "antigravity-oauth-token");
  try {
    const stat = statSync(tokenPath);
    const lstat = lstatSync(tokenPath);
    return lstat.isFile() && !lstat.isSymbolicLink() && stat.size > 0;
  } catch {
    return false;
  }
}
