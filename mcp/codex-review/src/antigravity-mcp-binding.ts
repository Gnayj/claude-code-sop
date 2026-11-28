// Transactional 4-file Antigravity workspace MCP binding (design §3.6, D3 / D8 / D9).
//
// Bound into the shipped single-file `dist/server.js` via `--bind-antigravity-mcp`, so
// Antigravity lifecycle skills (`sop-init` / `sop-update`), fault-injection unit tests,
// and isolated dogfood runs all execute the exact same preflight, hashing, and 4-file
// rollback implementation (.gitignore + plugin.json + mcp_config.json + provenance).

import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import {
  closeSync,
  existsSync,
  fsyncSync,
  lstatSync,
  mkdirSync,
  openSync,
  readFileSync,
  realpathSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { parseConfigText } from "./config.js";

export type AntigravityMcpErrorCode =
  | "antigravity-mcp-invalid"
  | "antigravity-mcp-provenance-invalid"
  | "antigravity-mcp-conflict"
  | "antigravity-mcp-env-tracked"
  | "antigravity-mcp-env-invalid"
  | "antigravity-mcp-write-failed";

export class AntigravityMcpBindingError extends Error {
  constructor(
    readonly code: AntigravityMcpErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "AntigravityMcpBindingError";
  }
}

export type AntigravityMcpFaultPoint =
  | "after-gitignore"
  | "after-check-ignore"
  | "after-plugin-json"
  | "after-mcp-config"
  | "after-provenance";

export interface AntigravityMcpProvenance {
  schema_version: 1;
  server_key: "ccsop-review";
  command: "node";
  args: string[];
  plugin_root: string;
  plugin_version: string;
  registration_sha256: string;
}

export interface BindAntigravityMcpOptions {
  targetDir: string;
  pluginRoot: string;
  replaceConflict?: boolean;
  /** Deterministic test-only fault injection point. */
  faultAt?: AntigravityMcpFaultPoint;
  env?: NodeJS.ProcessEnv;
  /** Optional git executable override for deterministic failure-mode tests. */
  gitBin?: string;
}

export interface BindAntigravityMcpResult {
  ok: true;
  status: "bound" | "noop";
  registration_sha256: string;
  command: "node";
  args: string[];
  plugin_version: string;
  env_status: "not-needed" | "bound-env-file" | "inherited-env" | "pending";
  changed_files: string[];
}

export function registrationSha256(command: string, args: readonly string[]): string {
  // Exact key order `command,args`, no whitespace (design §3.6 D3).
  const canonical = JSON.stringify({ command, args });
  return createHash("sha256").update(canonical, "utf8").digest("hex");
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function lstatOptional(filePath: string) {
  return lstatSync(filePath, { throwIfNoEntry: false });
}

function isRealPathContained(realRoot: string, realCandidate: string): boolean {
  const rel = relative(realRoot, realCandidate);
  return rel === "" || (rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel));
}

function assertTrustedRootDir(
  rawDir: string,
  label: string,
  code: AntigravityMcpErrorCode,
): { resolved: string; real: string } {
  if (!rawDir || !isAbsolute(rawDir)) {
    throw new AntigravityMcpBindingError(
      code,
      `${label} must be an absolute path (got: ${String(rawDir)})`,
    );
  }
  const resolved = resolve(rawDir);
  const stat = lstatOptional(resolved);
  if (!stat) {
    throw new AntigravityMcpBindingError(code, `${label} does not exist: ${resolved}`);
  }
  if (stat.isSymbolicLink() || !stat.isDirectory()) {
    throw new AntigravityMcpBindingError(
      code,
      `${label} must be a real non-symlink directory: ${resolved}`,
    );
  }
  return { resolved, real: realpathSync(resolved) };
}

/**
 * Walks every segment from rootDir down to the leaf, rejecting any symlink (including
 * dangling symlinks) and verifying realpath containment inside realRoot (C1).
 */
function assertNoFollowContainedPath(
  rootDir: string,
  realRoot: string,
  segments: readonly string[],
  code: AntigravityMcpErrorCode,
  expectDir = false,
): boolean {
  let cursor = rootDir;
  for (let i = 0; i < segments.length; i++) {
    cursor = join(cursor, segments[i]!);
    const stat = lstatOptional(cursor);
    if (!stat) return false;
    if (stat.isSymbolicLink()) {
      throw new AntigravityMcpBindingError(code, `Path must not be a symlink: ${cursor}`);
    }
    const isLeaf = i === segments.length - 1;
    if (!isLeaf && !stat.isDirectory()) {
      throw new AntigravityMcpBindingError(code, `Ancestor path must be a directory: ${cursor}`);
    }
    if (isLeaf && expectDir && !stat.isDirectory()) {
      throw new AntigravityMcpBindingError(code, `Path must be a directory: ${cursor}`);
    }
    if (isLeaf && !expectDir && !stat.isFile()) {
      throw new AntigravityMcpBindingError(code, `Path must be a regular file: ${cursor}`);
    }
    const realCursor = realpathSync(cursor);
    if (!isRealPathContained(realRoot, realCursor)) {
      throw new AntigravityMcpBindingError(
        code,
        `Path escapes trusted root ${realRoot}: ${cursor} -> ${realCursor}`,
      );
    }
  }
  return true;
}

function validatePluginPackage(
  pluginRoot: string,
  realPluginRoot: string,
): { version: string; bundlePath: string } {
  if (
    lstatOptional(join(pluginRoot, ".orphaned_at")) !== undefined
  ) {
    throw new AntigravityMcpBindingError(
      "antigravity-mcp-invalid",
      `Installed plugin root is orphaned (.orphaned_at present): ${pluginRoot}`,
    );
  }
  const hasAgyManifest = assertNoFollowContainedPath(
    pluginRoot,
    realPluginRoot,
    [".antigravity-plugin", "plugin.json"],
    "antigravity-mcp-invalid",
  );
  const hasClaudeManifest = assertNoFollowContainedPath(
    pluginRoot,
    realPluginRoot,
    [".claude-plugin", "plugin.json"],
    "antigravity-mcp-invalid",
  );
  const hasBundle = assertNoFollowContainedPath(
    pluginRoot,
    realPluginRoot,
    ["mcp", "codex-review", "dist", "server.js"],
    "antigravity-mcp-invalid",
  );
  const agyManifestPath = join(pluginRoot, ".antigravity-plugin", "plugin.json");
  const claudeManifestPath = join(pluginRoot, ".claude-plugin", "plugin.json");
  const bundlePath = join(pluginRoot, "mcp", "codex-review", "dist", "server.js");
  if (!hasAgyManifest || !hasClaudeManifest || !hasBundle) {
    throw new AntigravityMcpBindingError(
      "antigravity-mcp-invalid",
      `Installed plugin root is incomplete (missing manifest or prebuilt server.js): ${pluginRoot}`,
    );
  }
  let agyManifest: Record<string, unknown>;
  let claudeManifest: Record<string, unknown>;
  try {
    agyManifest = JSON.parse(readFileSync(agyManifestPath, "utf8")) as Record<string, unknown>;
    claudeManifest = JSON.parse(readFileSync(claudeManifestPath, "utf8")) as Record<string, unknown>;
  } catch (error) {
    throw new AntigravityMcpBindingError(
      "antigravity-mcp-invalid",
      `Failed to parse plugin manifest JSON: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  if (
    agyManifest.name !== "ccsop" ||
    claudeManifest.name !== "ccsop" ||
    typeof agyManifest.version !== "string" ||
    !agyManifest.version ||
    agyManifest.version !== claudeManifest.version
  ) {
    throw new AntigravityMcpBindingError(
      "antigravity-mcp-invalid",
      "Plugin manifests must both name ccsop and share an identical non-empty version",
    );
  }
  return { version: agyManifest.version, bundlePath };
}

function runGitProbe(
  gitBin: string,
  targetDir: string,
  args: readonly string[],
  errCode: AntigravityMcpErrorCode,
  label: string,
  isDocumentedFalse: (status: number, stderr: string) => boolean,
): boolean {
  const res = spawnSync(gitBin, ["-C", targetDir, ...args], {
    encoding: "utf8",
    windowsHide: true,
  });
  if (res.error) {
    throw new AntigravityMcpBindingError(
      errCode,
      `Git probe (${label}) failed to execute ${gitBin}: ${res.error.message}`,
    );
  }
  if (res.signal || res.status === null) {
    throw new AntigravityMcpBindingError(
      errCode,
      `Git probe (${label}) terminated abnormally (signal=${String(res.signal)})`,
    );
  }
  if (res.status === 0) return true;
  const stderr = (res.stderr ?? "").trim();
  if (isDocumentedFalse(res.status, stderr)) return false;
  throw new AntigravityMcpBindingError(
    errCode,
    `Git probe (${label}) failed with exit=${res.status}${stderr ? `: ${stderr}` : ""}`,
  );
}

function isGitRepo(gitBin: string, targetDir: string): boolean {
  const hasLocalDotGit = lstatOptional(join(targetDir, ".git")) !== undefined;
  return runGitProbe(
    gitBin,
    targetDir,
    ["rev-parse", "--git-dir"],
    "antigravity-mcp-invalid",
    "rev-parse --git-dir",
    (status, stderr) =>
      !hasLocalDotGit &&
      status === 128 &&
      /not a git repository \(or any/i.test(stderr),
  );
}

function isGitTracked(gitBin: string, targetDir: string, relPath: string): boolean {
  return runGitProbe(
    gitBin,
    targetDir,
    ["ls-files", "--error-unmatch", "--", relPath],
    "antigravity-mcp-env-invalid",
    `ls-files ${relPath}`,
    (status, stderr) => status === 1 && /did not match any file/i.test(stderr),
  );
}

function isGitIgnored(gitBin: string, targetDir: string, relPath: string): boolean {
  return runGitProbe(
    gitBin,
    targetDir,
    ["check-ignore", "-q", "--", relPath],
    "antigravity-mcp-env-invalid",
    `check-ignore ${relPath}`,
    (status, stderr) => status === 1 && stderr.length === 0,
  );
}

function appendIgnoreLine(existing: string | null, ignoreLine: string): { changed: boolean; next: string } {
  if (existing === null) {
    return { changed: true, next: `${ignoreLine}\n` };
  }
  const lines = existing.split(/\r?\n/);
  if (lines.includes(ignoreLine)) {
    return { changed: false, next: existing };
  }
  const needsNewline = existing.length > 0 && !existing.endsWith("\n");
  return {
    changed: true,
    next: `${existing}${needsNewline ? "\n" : ""}${ignoreLine}\n`,
  };
}

function parseProvenance(path: string): AntigravityMcpProvenance | null {
  const stat = lstatOptional(path);
  if (!stat) return null;
  if (stat.isSymbolicLink() || !stat.isFile()) {
    throw new AntigravityMcpBindingError(
      "antigravity-mcp-provenance-invalid",
      `Provenance must be a regular non-symlink file: ${path}`,
    );
  }
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    throw new AntigravityMcpBindingError(
      "antigravity-mcp-provenance-invalid",
      `Malformed provenance JSON at ${path}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  if (!isPlainObject(raw)) {
    throw new AntigravityMcpBindingError(
      "antigravity-mcp-provenance-invalid",
      `Provenance must be a JSON object: ${path}`,
    );
  }
  if (
    raw.schema_version !== 1 ||
    raw.server_key !== "ccsop-review" ||
    raw.command !== "node" ||
    !Array.isArray(raw.args) ||
    !raw.args.every((item) => typeof item === "string") ||
    typeof raw.plugin_root !== "string" ||
    !raw.plugin_root ||
    typeof raw.plugin_version !== "string" ||
    !raw.plugin_version ||
    typeof raw.registration_sha256 !== "string"
  ) {
    throw new AntigravityMcpBindingError(
      "antigravity-mcp-provenance-invalid",
      `Invalid provenance schema fields in ${path}`,
    );
  }
  const expectedSha = registrationSha256(raw.command, raw.args as string[]);
  if (raw.registration_sha256 !== expectedSha) {
    throw new AntigravityMcpBindingError(
      "antigravity-mcp-provenance-invalid",
      `Provenance registration_sha256 mismatch in ${path}`,
    );
  }
  return raw as unknown as AntigravityMcpProvenance;
}

function sameBinding(
  left: { command: string; args: readonly string[] },
  right: { command: string; args: readonly string[] },
): boolean {
  return (
    left.command === right.command &&
    left.args.length === right.args.length &&
    left.args.every((value, idx) => value === right.args[idx])
  );
}

interface Preimage {
  path: string;
  existed: boolean;
  bytes: Buffer | null;
  mode: number;
}

function capturePreimage(filePath: string, defaultMode: number): Preimage {
  if (!existsSync(filePath)) {
    return { path: filePath, existed: false, bytes: null, mode: defaultMode };
  }
  const stat = lstatSync(filePath);
  return {
    path: filePath,
    existed: true,
    bytes: readFileSync(filePath),
    mode: stat.mode & 0o777,
  };
}

function atomicWriteFile(filePath: string, content: Buffer | string, mode: number): void {
  const dir = dirname(filePath);
  mkdirSync(dir, { recursive: true });
  const tmpPath = join(dir, `.ccsop-bind-${process.pid}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}.tmp`);
  let tmpCreated = false;
  try {
    writeFileSync(tmpPath, content, { flag: "wx", mode });
    tmpCreated = true;
    const fd = openSync(tmpPath, "r");
    try {
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    renameSync(tmpPath, filePath);
    tmpCreated = false;
  } finally {
    if (tmpCreated && existsSync(tmpPath)) {
      try {
        unlinkSync(tmpPath);
      } catch {
        // Ignore cleanup failure.
      }
    }
  }
}

function restorePreimage(pre: Preimage): void {
  if (pre.existed && pre.bytes !== null) {
    atomicWriteFile(pre.path, pre.bytes, pre.mode);
  } else if (!pre.existed && existsSync(pre.path)) {
    unlinkSync(pre.path);
  }
}

function injectFault(
  faultAt: AntigravityMcpFaultPoint | undefined,
  point: AntigravityMcpFaultPoint,
): void {
  if (faultAt === point) {
    throw new AntigravityMcpBindingError(
      "antigravity-mcp-write-failed",
      `Injected Antigravity MCP binding fault: ${point}`,
    );
  }
}

export function bindAntigravityMcp(opts: BindAntigravityMcpOptions): BindAntigravityMcpResult {
  const gitBin = opts.gitBin ?? "git";
  const target = assertTrustedRootDir(
    opts.targetDir,
    "Target directory",
    "antigravity-mcp-invalid",
  );
  const plugin = assertTrustedRootDir(
    opts.pluginRoot,
    "Plugin root",
    "antigravity-mcp-invalid",
  );
  const targetDir = target.resolved;
  const realTargetRoot = target.real;
  const pluginRoot = plugin.resolved;
  const realPluginRoot = plugin.real;

  const { version: pluginVersion, bundlePath } = validatePluginPackage(
    pluginRoot,
    realPluginRoot,
  );

  // ---------- Full preflight BEFORE ANY WRITE (C1 / I1 / I3 / D3 / D8) ----------
  const hasProjectConfig = assertNoFollowContainedPath(
    targetDir,
    realTargetRoot,
    [".codex-review", "config.toml"],
    "antigravity-mcp-invalid",
  );
  const projectConfigPath = join(targetDir, ".codex-review", "config.toml");
  if (!hasProjectConfig) {
    throw new AntigravityMcpBindingError(
      "antigravity-mcp-invalid",
      `Project review config is missing: ${projectConfigPath}`,
    );
  }
  let projectConfig;
  try {
    projectConfig = parseConfigText(readFileSync(projectConfigPath, "utf8"), projectConfigPath).config;
  } catch (error) {
    throw new AntigravityMcpBindingError(
      "antigravity-mcp-invalid",
      `Project config.toml is invalid: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  const gitignorePath = join(targetDir, ".gitignore");
  const pluginDir = join(targetDir, ".agents", "plugins", "ccsop-review");
  const pluginJsonPath = join(pluginDir, "plugin.json");
  const mcpConfigPath = join(pluginDir, "mcp_config.json");
  const provenancePath = join(targetDir, ".ccsop", "antigravity-mcp.json");

  assertNoFollowContainedPath(targetDir, realTargetRoot, [".gitignore"], "antigravity-mcp-invalid");
  assertNoFollowContainedPath(
    targetDir,
    realTargetRoot,
    [".agents", "plugins", "ccsop-review", "plugin.json"],
    "antigravity-mcp-invalid",
  );
  assertNoFollowContainedPath(
    targetDir,
    realTargetRoot,
    [".agents", "plugins", "ccsop-review", "mcp_config.json"],
    "antigravity-mcp-invalid",
  );
  assertNoFollowContainedPath(
    targetDir,
    realTargetRoot,
    [".ccsop", "antigravity-mcp.json"],
    "antigravity-mcp-provenance-invalid",
  );

  // Determine optional env-file requirement (only DeepSeek or Gemini API backend).
  const needsDeepSeekEnv = projectConfig.review.provider === "deepseek";
  const needsGeminiApiEnv =
    projectConfig.review.provider === "gemini" &&
    projectConfig.review.gemini.backend === "api";

  const envRelSegments = needsDeepSeekEnv
    ? ([".codex-review", "deepseek.env"] as const)
    : needsGeminiApiEnv
      ? ([".codex-review", "gemini.env"] as const)
      : null;
  const envRelPath = envRelSegments ? envRelSegments.join("/") : null;
  const envKeyName = needsDeepSeekEnv
    ? projectConfig.review.deepseek.key_env
    : needsGeminiApiEnv
      ? projectConfig.review.gemini.key_env
      : null;

  const repoIsGit = isGitRepo(gitBin, targetDir);
  let envStatus: BindAntigravityMcpResult["env_status"] = "not-needed";
  let envFileArg: string | null = null;
  let desiredIgnoreLine: string | null = null;

  if (envRelSegments && envRelPath && envKeyName) {
    desiredIgnoreLine = `/${envRelPath}`;
    if (repoIsGit && isGitTracked(gitBin, targetDir, envRelPath)) {
      throw new AntigravityMcpBindingError(
        "antigravity-mcp-env-tracked",
        `Credential env file ${envRelPath} is tracked by Git; untrack and remove it from Git before binding`,
      );
    }
    const envPresent = assertNoFollowContainedPath(
      targetDir,
      realTargetRoot,
      envRelSegments,
      "antigravity-mcp-env-invalid",
    );
    const envAbsPath = join(targetDir, ...envRelSegments);
    if (envPresent) {
      const stat = lstatSync(envAbsPath);
      if (process.platform !== "win32" && (stat.mode & 0o077) !== 0) {
        throw new AntigravityMcpBindingError(
          "antigravity-mcp-env-invalid",
          `Credential env file must have mode 0600 (got ${(stat.mode & 0o777).toString(8)}): ${envAbsPath}`,
        );
      }
      envFileArg = `--env-file=${envAbsPath}`;
      envStatus = "bound-env-file";
    } else if (Boolean((opts.env ?? process.env)[envKeyName]?.trim())) {
      envStatus = "inherited-env";
    } else {
      envStatus = "pending";
    }
  }

  // Validate existing plugin.json & mcp_config.json before writing anything.
  let existingPluginJson: Record<string, unknown> | null = null;
  if (existsSync(pluginJsonPath)) {
    try {
      const parsed = JSON.parse(readFileSync(pluginJsonPath, "utf8")) as unknown;
      if (!isPlainObject(parsed)) throw new Error("plugin.json must be an object");
      existingPluginJson = parsed;
    } catch (error) {
      throw new AntigravityMcpBindingError(
        "antigravity-mcp-invalid",
        `Invalid JSON in ${pluginJsonPath}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  let existingMcpConfig: Record<string, unknown> | null = null;
  let existingEntry: { command: string; args: string[]; rest: Record<string, unknown> } | null = null;
  if (existsSync(mcpConfigPath)) {
    try {
      const parsed = JSON.parse(readFileSync(mcpConfigPath, "utf8")) as unknown;
      if (!isPlainObject(parsed)) throw new Error("mcp_config.json must be an object");
      existingMcpConfig = parsed;
      const servers = parsed.mcpServers;
      if (servers !== undefined && !isPlainObject(servers)) {
        throw new Error("mcpServers must be an object");
      }
      const entry = isPlainObject(servers) ? servers["ccsop-review"] : undefined;
      if (entry !== undefined) {
        if (
          !isPlainObject(entry) ||
          typeof entry.command !== "string" ||
          !Array.isArray(entry.args) ||
          !entry.args.every((item) => typeof item === "string")
        ) {
          throw new Error("mcpServers.ccsop-review must have string command and string[] args");
        }
        const { command, args, ...rest } = entry;
        existingEntry = {
          command: command as string,
          args: args as string[],
          rest,
        };
      }
    } catch (error) {
      throw new AntigravityMcpBindingError(
        "antigravity-mcp-invalid",
        `Invalid JSON in ${mcpConfigPath}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  const existingProvenance = parseProvenance(provenancePath);

  // Desired ordered args & sha.
  const desiredCommand = "node" as const;
  const desiredArgs: string[] = [
    ...(envFileArg ? [envFileArg] : []),
    bundlePath,
    "--config",
    projectConfigPath,
  ];
  const desiredSha = registrationSha256(desiredCommand, desiredArgs);

  // Conflict & no-op check BEFORE ANY WRITE.
  const existingGitignoreText = existsSync(gitignorePath)
    ? readFileSync(gitignorePath, "utf8")
    : null;
  const gitignorePlan = desiredIgnoreLine
    ? appendIgnoreLine(existingGitignoreText, desiredIgnoreLine)
    : { changed: false, next: existingGitignoreText ?? "" };

  const entryMatchesDesired =
    existingEntry !== null &&
    sameBinding(existingEntry, { command: desiredCommand, args: desiredArgs });
  const pluginJsonMatchesDesired =
    existingPluginJson !== null &&
    existingPluginJson.name === "ccsop-review" &&
    existingPluginJson.version === pluginVersion;
  const provenanceMatchesDesired =
    existingProvenance === null ||
    (existingProvenance.plugin_version === pluginVersion &&
      existingProvenance.plugin_root === pluginRoot &&
      existingProvenance.registration_sha256 === desiredSha);

  // Strict provenance & conflict verification BEFORE ANY WRITE (I3):
  // Any existing provenance MUST match the live on-disk entry; missing entry or mismatch
  // is a zero-write conflict unless the user explicitly confirmed --replace-conflict.
  if (existingProvenance !== null) {
    if (existingEntry === null) {
      if (!opts.replaceConflict) {
        throw new AntigravityMcpBindingError(
          "antigravity-mcp-conflict",
          `Existing provenance at ${provenancePath} references ccsop-review, but ${mcpConfigPath} has no ccsop-review entry; pass --replace-conflict after explicit user confirmation`,
        );
      }
    } else if (!sameBinding(existingProvenance, existingEntry)) {
      if (!opts.replaceConflict) {
        throw new AntigravityMcpBindingError(
          "antigravity-mcp-conflict",
          `Existing provenance at ${provenancePath} does not match the on-disk ccsop-review MCP binding in ${mcpConfigPath}; pass --replace-conflict after explicit user confirmation`,
        );
      }
    }
  } else if (existingEntry !== null && !entryMatchesDesired && !opts.replaceConflict) {
    throw new AntigravityMcpBindingError(
      "antigravity-mcp-conflict",
      `Existing ccsop-review MCP binding in ${mcpConfigPath} differs from desired binding and is not owned by valid provenance; pass --replace-conflict after explicit user confirmation`,
    );
  }

  // Exact match no-op: do not claim ownership of an unrecorded matching entry, and keep
  // valid provenance byte-identical if no .gitignore addition or version refresh is needed.
  if (
    entryMatchesDesired &&
    !gitignorePlan.changed &&
    pluginJsonMatchesDesired &&
    provenanceMatchesDesired
  ) {
    return {
      ok: true,
      status: "noop",
      registration_sha256: desiredSha,
      command: desiredCommand,
      args: desiredArgs,
      plugin_version: pluginVersion,
      env_status: envStatus,
      changed_files: [],
    };
  }

  const nextPluginJsonObj = {
    ...(existingPluginJson ?? {}),
    name: "ccsop-review",
    version: pluginVersion,
    description: "Project-local ccsop review bridge MCP binding",
  };
  const nextPluginJsonText = `${JSON.stringify(nextPluginJsonObj, null, 2)}\n`;

  const existingServers = isPlainObject(existingMcpConfig?.mcpServers)
    ? (existingMcpConfig!.mcpServers as Record<string, unknown>)
    : {};
  const nextMcpConfigObj = {
    ...(existingMcpConfig ?? {}),
    mcpServers: {
      ...existingServers,
      "ccsop-review": {
        ...(existingEntry?.rest ?? {}),
        command: desiredCommand,
        args: desiredArgs,
      },
    },
  };
  const nextMcpConfigText = `${JSON.stringify(nextMcpConfigObj, null, 2)}\n`;

  // Only write provenance when we actually own/write the binding (don't invent ownership on
  // an identical unrecorded entry that only needed a .gitignore append).
  const shouldWriteProvenance = !entryMatchesDesired || existingProvenance !== null;
  const nextProvenanceObj: AntigravityMcpProvenance = {
    schema_version: 1,
    server_key: "ccsop-review",
    command: desiredCommand,
    args: desiredArgs,
    plugin_root: pluginRoot,
    plugin_version: pluginVersion,
    registration_sha256: desiredSha,
  };
  const nextProvenanceText = `${JSON.stringify(nextProvenanceObj, null, 2)}\n`;

  // ---------- 4-file unified atomic transaction with full preimage rollback (D8) ----------
  const preimages: Preimage[] = [
    capturePreimage(gitignorePath, 0o644),
    capturePreimage(pluginJsonPath, 0o644),
    capturePreimage(mcpConfigPath, 0o644),
    capturePreimage(provenancePath, 0o600),
  ];

  const changedFiles: string[] = [];
  try {
    if (gitignorePlan.changed) {
      atomicWriteFile(gitignorePath, gitignorePlan.next, preimages[0]!.mode);
      changedFiles.push(".gitignore");
      injectFault(opts.faultAt, "after-gitignore");
    }

    if (envRelPath && repoIsGit) {
      if (!isGitIgnored(gitBin, targetDir, envRelPath)) {
        throw new AntigravityMcpBindingError(
          "antigravity-mcp-env-invalid",
          `git check-ignore did not confirm ${envRelPath} is ignored after updating .gitignore`,
        );
      }
      injectFault(opts.faultAt, "after-check-ignore");
    }

    if (!pluginJsonMatchesDesired) {
      atomicWriteFile(pluginJsonPath, nextPluginJsonText, preimages[1]!.mode);
      changedFiles.push(".agents/plugins/ccsop-review/plugin.json");
      injectFault(opts.faultAt, "after-plugin-json");
    }

    if (!entryMatchesDesired) {
      atomicWriteFile(mcpConfigPath, nextMcpConfigText, preimages[2]!.mode);
      changedFiles.push(".agents/plugins/ccsop-review/mcp_config.json");
      injectFault(opts.faultAt, "after-mcp-config");
    }

    if (shouldWriteProvenance && (!provenanceMatchesDesired || !entryMatchesDesired || existingProvenance === null)) {
      atomicWriteFile(provenancePath, nextProvenanceText, 0o600);
      changedFiles.push(".ccsop/antigravity-mcp.json");
      injectFault(opts.faultAt, "after-provenance");
    }

    return {
      ok: true,
      status: changedFiles.length > 0 ? "bound" : "noop",
      registration_sha256: desiredSha,
      command: desiredCommand,
      args: desiredArgs,
      plugin_version: pluginVersion,
      env_status: envStatus,
      changed_files: changedFiles,
    };
  } catch (err) {
    // Roll back ALL 4 files to their exact captured preimages.
    const rollbackErrors: string[] = [];
    for (const pre of preimages) {
      try {
        restorePreimage(pre);
      } catch (rbErr) {
        rollbackErrors.push(
          `${pre.path}: ${rbErr instanceof Error ? rbErr.message : String(rbErr)}`,
        );
      }
    }
    if (rollbackErrors.length > 0) {
      const orig = err instanceof Error ? err.message : String(err);
      throw new AntigravityMcpBindingError(
        "antigravity-mcp-write-failed",
        `${orig}; rollback failed: ${rollbackErrors.join("; ")}`,
      );
    }
    if (err instanceof AntigravityMcpBindingError) throw err;
    throw new AntigravityMcpBindingError(
      "antigravity-mcp-write-failed",
      err instanceof Error ? err.message : String(err),
    );
  }
}

export function runBindAntigravityMcpCli(argv: readonly string[]): number {
  let targetDir = "";
  let pluginRoot = "";
  let replaceConflict = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--bind-antigravity-mcp") continue;
    if (arg === "--target" && i + 1 < argv.length) {
      targetDir = argv[++i]!;
    } else if (arg === "--plugin-root" && i + 1 < argv.length) {
      pluginRoot = argv[++i]!;
    } else if (arg === "--replace-conflict") {
      replaceConflict = true;
    } else {
      const payload = {
        ok: false,
        code: "antigravity-mcp-invalid",
        error: `Unknown or incomplete argument: ${arg}`,
      };
      process.stderr.write(`${JSON.stringify(payload, null, 2)}\n`);
      return 2;
    }
  }

  if (!targetDir || !pluginRoot) {
    const payload = {
      ok: false,
      code: "antigravity-mcp-invalid",
      error:
        "Usage: node server.js --bind-antigravity-mcp --target <abs-target-repo> --plugin-root <abs-plugin-root> [--replace-conflict]",
    };
    process.stderr.write(`${JSON.stringify(payload, null, 2)}\n`);
    return 2;
  }

  try {
    const result = bindAntigravityMcp({ targetDir, pluginRoot, replaceConflict });
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    return 0;
  } catch (err) {
    const code =
      err instanceof AntigravityMcpBindingError ? err.code : "antigravity-mcp-write-failed";
    const payload = {
      ok: false,
      code,
      error: err instanceof Error ? err.message : String(err),
    };
    process.stderr.write(`${JSON.stringify(payload, null, 2)}\n`);
    return 1;
  }
}
