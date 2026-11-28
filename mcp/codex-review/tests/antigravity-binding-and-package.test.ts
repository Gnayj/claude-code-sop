// Packaging parity + transactional 4-file Antigravity MCP binding tests
// (design ccsop-gemini-antigravity-support §3.6, D3 / D8 / D9).

import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

import {
  AntigravityMcpBindingError,
  bindAntigravityMcp,
  registrationSha256,
  runBindAntigravityMcpCli,
  type AntigravityMcpFaultPoint,
} from "../src/antigravity-mcp-binding.js";
import { makeTempDir, rmDir } from "./test-helpers.js";

const REPO_ROOT = resolve(import.meta.dirname, "../../..");

function readRepo(rel: string): string {
  return readFileSync(resolve(REPO_ROOT, rel), "utf8");
}

function makeFakePluginRoot(base: string, version = "0.5.0"): string {
  const pluginRoot = join(base, "installed-plugin");
  mkdirSync(join(pluginRoot, ".antigravity-plugin"), { recursive: true });
  mkdirSync(join(pluginRoot, ".claude-plugin"), { recursive: true });
  mkdirSync(join(pluginRoot, "mcp", "codex-review", "dist"), { recursive: true });
  writeFileSync(
    join(pluginRoot, ".antigravity-plugin", "plugin.json"),
    JSON.stringify({ name: "ccsop", version, skills: ["./antigravity-skills/"] }),
    "utf8",
  );
  writeFileSync(
    join(pluginRoot, ".claude-plugin", "plugin.json"),
    JSON.stringify({ name: "ccsop", version }),
    "utf8",
  );
  writeFileSync(
    join(pluginRoot, "mcp", "codex-review", "dist", "server.js"),
    "// bundled server stub\n",
    "utf8",
  );
  return pluginRoot;
}

function makeTargetRepo(
  base: string,
  opts: {
    git?: boolean;
    provider?: "codex" | "gemini" | "deepseek";
    geminiBackend?: "cli" | "api";
  } = {},
): string {
  const repo = join(base, "target-repo");
  mkdirSync(join(repo, ".codex-review"), { recursive: true });
  if (opts.git !== false) {
    const init = spawnSync("git", ["-C", repo, "init", "-q"], { encoding: "utf8" });
    expect(init.status, init.stderr).toBe(0);
  }
  const provider = opts.provider ?? "codex";
  const geminiBackend = opts.geminiBackend ?? "cli";
  writeFileSync(
    join(repo, ".codex-review", "config.toml"),
    [
      "[meta]",
      'project_id = "demo"',
      'project_name = "demo"',
      'language = "en"',
      'repo_root = "."',
      'allowed_doc_roots = ["docs/", ".codex-review/templates/"]',
      "",
      "[paths]",
      'sop = "docs/methodology/project-delivery-sop.md"',
      'collaboration_sop = "docs/methodology/claude-code-sop-collaboration.md"',
      'handoff = "docs/records/current.md"',
      'plans_active = "docs/plans/active"',
      'plans_completed = "docs/plans/completed"',
      'sessions_dir = ".codex-review/sessions"',
      'backlog_dir = ".codex-review/backlog"',
      'archive_dir = ".codex-review/archive"',
      "",
      "[review]",
      `provider = "${provider}"`,
      "",
      "[review.design]",
      'prompt_template = ".codex-review/templates/design-review.md.tpl"',
      'verdict_enum = ["Go", "Go-after-fixes", "Rereview-after-fixes", "No-Go"]',
      'trigger_clauses = "claude-code-sop-collaboration.md#4.5"',
      "",
      "[review.code]",
      'prompt_template = ".codex-review/templates/code-review.md.tpl"',
      'verdict_enum = ["Pass", "Pass-after-fixes", "Rereview-after-fixes", "No-Go"]',
      'rule_sections = ["9.A", "9.B", "9.C"]',
      "",
      "[review.fix]",
      'prompt_template = ".codex-review/templates/fix-review.md.tpl"',
      'verdict_enum = ["All-fixed", "Partial", "New-issues", "Rereview-after-fixes", "No-Go"]',
      "",
      "[review.gemini]",
      `backend = "${geminiBackend}"`,
      'model = ""',
      'effort = ""',
      'cli_path = ""',
      'key_env = "GEMINI_API_KEY"',
      "max_tokens = 16384",
      "timeout_seconds = 600",
      "context_window = 1000000",
      "",
    ].join("\n"),
    "utf8",
  );
  return repo;
}

describe("Antigravity native plugin packaging parity", () => {
  it("pins identical 0.5.0 version across Claude, Codex, and Antigravity plugin manifests", () => {
    const claude = JSON.parse(readRepo(".claude-plugin/plugin.json"));
    const codex = JSON.parse(readRepo(".codex-plugin/plugin.json"));
    const agy = JSON.parse(readRepo(".antigravity-plugin/plugin.json"));
    expect(claude.name).toBe("ccsop");
    expect(codex.name).toBe("ccsop");
    expect(agy.name).toBe("ccsop");
    expect(agy.version).toBe(claude.version);
    expect(codex.version).toBe(claude.version);
    expect(agy.skills).toEqual(["./antigravity-skills/"]);
  });

  it("ships valid Antigravity lifecycle skills referencing shared lifecycle.md and allows them in sync-public.sh", () => {
    expect(existsSync(resolve(REPO_ROOT, "antigravity-skills/references/lifecycle.md"))).toBe(true);
    for (const skill of ["sop-init", "sop-update", "sop-lang"]) {
      const path = `antigravity-skills/${skill}/SKILL.md`;
      const content = readRepo(path);
      expect(content, path).toMatch(/^---\nname: [a-z0-9-]+\ndescription: .+\n---\n/);
      expect(content, path).toContain(`name: ${skill}`);
      expect(content, path).toContain("../references/lifecycle.md");
    }
    const syncPublic = readRepo("scripts/sync-public.sh");
    expect(syncPublic).toContain(".antigravity-plugin");
    expect(syncPublic).toContain("antigravity-skills");
  });
});

describe("bindAntigravityMcp transactional 4-file binding (D3/D8)", () => {
  it("computes canonical registration_sha256 with exact command,args key order", () => {
    const sha = registrationSha256("node", ["/a/server.js", "--config", "/b/config.toml"]);
    expect(sha).toMatch(/^[a-f0-9]{64}$/);
    expect(sha).toBe(registrationSha256("node", ["/a/server.js", "--config", "/b/config.toml"]));
    expect(sha).not.toBe(registrationSha256("node", ["/a/server.js", "--config", "/c/config.toml"]));
  });

  it("binds default CLI mode cleanly, stays idempotent on repeat, and writes valid plugin.json/mcp_config.json/provenance", () => {
    const root = makeTempDir("ccsop-agy-bind-");
    try {
      const pluginRoot = makeFakePluginRoot(root);
      const repo = makeTargetRepo(root, { provider: "gemini", geminiBackend: "cli" });

      const first = bindAntigravityMcp({ targetDir: repo, pluginRoot });
      expect(first.ok).toBe(true);
      expect(first.status).toBe("bound");
      expect(first.env_status).toBe("not-needed");
      expect(first.changed_files).toEqual([
        ".agents/plugins/ccsop-review/plugin.json",
        ".agents/plugins/ccsop-review/mcp_config.json",
        ".ccsop/antigravity-mcp.json",
      ]);

      const pluginJson = JSON.parse(
        readFileSync(join(repo, ".agents/plugins/ccsop-review/plugin.json"), "utf8"),
      );
      expect(pluginJson).toMatchObject({ name: "ccsop-review", version: "0.5.0" });

      const mcpJson = JSON.parse(
        readFileSync(join(repo, ".agents/plugins/ccsop-review/mcp_config.json"), "utf8"),
      );
      expect(mcpJson.mcpServers["ccsop-review"]).toEqual({
        command: "node",
        args: [
          join(pluginRoot, "mcp/codex-review/dist/server.js"),
          "--config",
          join(repo, ".codex-review/config.toml"),
        ],
      });

      const prov = JSON.parse(readFileSync(join(repo, ".ccsop/antigravity-mcp.json"), "utf8"));
      expect(prov.registration_sha256).toBe(first.registration_sha256);

      const second = bindAntigravityMcp({ targetDir: repo, pluginRoot });
      expect(second.status).toBe("noop");
      expect(second.changed_files).toEqual([]);

      // In-place plugin version upgrade at the same pluginRoot refreshes plugin.json & provenance.
      for (const manifestRel of [".antigravity-plugin/plugin.json", ".claude-plugin/plugin.json"]) {
        const p = join(pluginRoot, manifestRel);
        const parsed = JSON.parse(readFileSync(p, "utf8"));
        parsed.version = "0.5.1";
        writeFileSync(p, JSON.stringify(parsed), "utf8");
      }
      const inPlaceUpgrade = bindAntigravityMcp({ targetDir: repo, pluginRoot });
      expect(inPlaceUpgrade.status).toBe("bound");
      expect(inPlaceUpgrade.plugin_version).toBe("0.5.1");
      expect(inPlaceUpgrade.changed_files).toEqual([
        ".agents/plugins/ccsop-review/plugin.json",
        ".ccsop/antigravity-mcp.json",
      ]);
      expect(
        JSON.parse(readFileSync(join(repo, ".agents/plugins/ccsop-review/plugin.json"), "utf8"))
          .version,
      ).toBe("0.5.1");
      expect(
        JSON.parse(readFileSync(join(repo, ".ccsop/antigravity-mcp.json"), "utf8")).plugin_version,
      ).toBe("0.5.1");
    } finally {
      rmDir(root);
    }
  });

  it("handles Gemini API & DeepSeek env files, .gitignore enforcement, and tracked/symlink/permission guards", () => {
    const root = makeTempDir("ccsop-agy-env-");
    try {
      const pluginRoot = makeFakePluginRoot(root);
      const repo = makeTargetRepo(root, { provider: "gemini", geminiBackend: "api" });

      // 1) Neither env file nor inherited env → pending, adds /.codex-review/gemini.env to .gitignore
      const pending = bindAntigravityMcp({ targetDir: repo, pluginRoot, env: {} });
      expect(pending.env_status).toBe("pending");
      expect(readFileSync(join(repo, ".gitignore"), "utf8")).toContain("/.codex-review/gemini.env");

      // 2) Inherited env → inherited-env
      const inherited = bindAntigravityMcp({
        targetDir: repo,
        pluginRoot,
        env: { GEMINI_API_KEY: "from-env" },
      });
      expect(inherited.env_status).toBe("inherited-env");

      // 3) 0644 env file → antigravity-mcp-env-invalid
      const envFile = join(repo, ".codex-review/gemini.env");
      writeFileSync(envFile, "GEMINI_API_KEY=from-file\n", { mode: 0o644 });
      chmodSync(envFile, 0o644);
      if (process.platform !== "win32") {
        expect(() => bindAntigravityMcp({ targetDir: repo, pluginRoot, env: {} })).toThrowError(
          AntigravityMcpBindingError,
        );
        try {
          bindAntigravityMcp({ targetDir: repo, pluginRoot, env: {} });
        } catch (err) {
          expect((err as AntigravityMcpBindingError).code).toBe("antigravity-mcp-env-invalid");
        }
      }

      // 4) 0600 env file → bound-env-file with --env-file arg
      chmodSync(envFile, 0o600);
      const bound = bindAntigravityMcp({ targetDir: repo, pluginRoot, env: {} });
      expect(bound.env_status).toBe("bound-env-file");
      expect(bound.args[0]).toBe(`--env-file=${envFile}`);

      // 5) Git-tracked env file → antigravity-mcp-env-tracked
      const trackedRepo = makeTargetRepo(join(root, "tracked-case"), {
        provider: "deepseek",
      });
      const dsEnv = join(trackedRepo, ".codex-review/deepseek.env");
      writeFileSync(dsEnv, "DEEPSEEK_API_KEY=leak\n", { mode: 0o600 });
      chmodSync(dsEnv, 0o600);
      expect(
        spawnSync("git", ["-C", trackedRepo, "add", "-f", ".codex-review/deepseek.env"]).status,
      ).toBe(0);
      try {
        bindAntigravityMcp({ targetDir: trackedRepo, pluginRoot, env: {} });
        expect.unreachable();
      } catch (err) {
        expect(err).toBeInstanceOf(AntigravityMcpBindingError);
        expect((err as AntigravityMcpBindingError).code).toBe("antigravity-mcp-env-tracked");
      }
      expect(existsSync(join(trackedRepo, ".agents/plugins/ccsop-review/mcp_config.json"))).toBe(
        false,
      );

      // 6) Symlink env file → antigravity-mcp-env-invalid
      const symRepo = makeTargetRepo(join(root, "sym-case"), {
        provider: "gemini",
        geminiBackend: "api",
      });
      const outsideSecret = join(root, "outside.env");
      writeFileSync(outsideSecret, "GEMINI_API_KEY=secret\n", { mode: 0o600 });
      symlinkSync(outsideSecret, join(symRepo, ".codex-review/gemini.env"));
      try {
        bindAntigravityMcp({ targetDir: symRepo, pluginRoot, env: {} });
        expect.unreachable();
      } catch (err) {
        expect((err as AntigravityMcpBindingError).code).toBe("antigravity-mcp-env-invalid");
      }
    } finally {
      rmDir(root);
    }
  });

  it("refuses unowned conflict unless --replace-conflict is passed, and updates owned bindings seamlessly", () => {
    const root = makeTempDir("ccsop-agy-conflict-");
    try {
      const pluginRoot = makeFakePluginRoot(root, "0.5.0");
      const repo = makeTargetRepo(root);
      const mcpDir = join(repo, ".agents/plugins/ccsop-review");
      mkdirSync(mcpDir, { recursive: true });
      const customMcp = JSON.stringify({
        mcpServers: {
          "ccsop-review": { command: "node", args: ["/custom/server.js"] },
          other: { command: "python3", args: ["other.py"] },
        },
      });
      writeFileSync(join(mcpDir, "mcp_config.json"), customMcp, "utf8");

      try {
        bindAntigravityMcp({ targetDir: repo, pluginRoot });
        expect.unreachable();
      } catch (err) {
        expect((err as AntigravityMcpBindingError).code).toBe("antigravity-mcp-conflict");
      }
      // Zero writes on conflict.
      expect(readFileSync(join(mcpDir, "mcp_config.json"), "utf8")).toBe(customMcp);
      expect(existsSync(join(repo, ".ccsop/antigravity-mcp.json"))).toBe(false);

      // With replaceConflict: preserves sibling server `other` and writes provenance.
      const replaced = bindAntigravityMcp({
        targetDir: repo,
        pluginRoot,
        replaceConflict: true,
      });
      expect(replaced.status).toBe("bound");
      const updated = JSON.parse(readFileSync(join(mcpDir, "mcp_config.json"), "utf8"));
      expect(updated.mcpServers.other).toEqual({ command: "python3", args: ["other.py"] });

      // Subsequent upgrade to a new pluginRoot succeeds without replaceConflict because provenance owns it.
      const pluginV2 = makeFakePluginRoot(join(root, "v2"), "0.6.0");
      const upgraded = bindAntigravityMcp({ targetDir: repo, pluginRoot: pluginV2 });
      expect(upgraded.status).toBe("bound");
      expect(upgraded.plugin_version).toBe("0.6.0");
    } finally {
      rmDir(root);
    }
  });

  it("rolls back ALL 4 files to exact preimages on injected faults at every write boundary (D8)", () => {
    const faultPoints: AntigravityMcpFaultPoint[] = [
      "after-gitignore",
      "after-check-ignore",
      "after-plugin-json",
      "after-mcp-config",
      "after-provenance",
    ];

    for (const faultAt of faultPoints) {
      // Case A: fresh repo (none of the 4 files exist initially)
      const freshRoot = makeTempDir(`ccsop-agy-fault-fresh-${faultAt}-`);
      try {
        const pluginRoot = makeFakePluginRoot(freshRoot);
        const repo = makeTargetRepo(freshRoot, { provider: "gemini", geminiBackend: "api" });
        expect(() =>
          bindAntigravityMcp({ targetDir: repo, pluginRoot, faultAt, env: {} }),
        ).toThrow(AntigravityMcpBindingError);

        expect(existsSync(join(repo, ".gitignore"))).toBe(false);
        expect(existsSync(join(repo, ".agents/plugins/ccsop-review/plugin.json"))).toBe(false);
        expect(existsSync(join(repo, ".agents/plugins/ccsop-review/mcp_config.json"))).toBe(false);
        expect(existsSync(join(repo, ".ccsop/antigravity-mcp.json"))).toBe(false);
      } finally {
        rmDir(freshRoot);
      }

      // Case B: pre-existing owned binding + pre-existing .gitignore (all 4 files must restore byte-for-byte)
      const preRoot = makeTempDir(`ccsop-agy-fault-pre-${faultAt}-`);
      try {
        const pluginV1 = makeFakePluginRoot(join(preRoot, "v1"), "0.5.0");
        const pluginV2 = makeFakePluginRoot(join(preRoot, "v2"), "0.6.0");
        const repo = makeTargetRepo(preRoot, { provider: "gemini", geminiBackend: "cli" });
        writeFileSync(join(repo, ".gitignore"), "node_modules/\n", "utf8");
        bindAntigravityMcp({ targetDir: repo, pluginRoot: pluginV1 });

        // Switch config to api so .gitignore will also be modified in this transaction.
        const cfgPath = join(repo, ".codex-review/config.toml");
        writeFileSync(
          cfgPath,
          readFileSync(cfgPath, "utf8").replace('backend = "cli"', 'backend = "api"'),
          "utf8",
        );

        const files = [
          join(repo, ".gitignore"),
          join(repo, ".agents/plugins/ccsop-review/plugin.json"),
          join(repo, ".agents/plugins/ccsop-review/mcp_config.json"),
          join(repo, ".ccsop/antigravity-mcp.json"),
        ];
        const preBytes = files.map((f) => readFileSync(f, "utf8"));

        expect(() =>
          bindAntigravityMcp({ targetDir: repo, pluginRoot: pluginV2, faultAt, env: {} }),
        ).toThrow(AntigravityMcpBindingError);

        files.forEach((f, idx) => {
          expect(readFileSync(f, "utf8"), `${faultAt}:${f}`).toBe(preBytes[idx]);
        });
      } finally {
        rmDir(preRoot);
      }
    }
  });

  it("exposes runBindAntigravityMcpCli with deterministic exit codes", () => {
    const root = makeTempDir("ccsop-agy-cli-");
    try {
      const pluginRoot = makeFakePluginRoot(root);
      const repo = makeTargetRepo(root);
      expect(runBindAntigravityMcpCli(["--bind-antigravity-mcp"])).toBe(2);
      expect(
        runBindAntigravityMcpCli([
          "--bind-antigravity-mcp",
          "--target",
          repo,
          "--plugin-root",
          pluginRoot,
        ]),
      ).toBe(0);
      expect(
        runBindAntigravityMcpCli([
          "--bind-antigravity-mcp",
          "--target",
          join(root, "nonexistent"),
          "--plugin-root",
          pluginRoot,
        ]),
      ).toBe(1);
    } finally {
      rmDir(root);
    }
  });

  it("rejects relative paths, root symlinks, and .codex-review ancestor symlinks with zero writes (C1)", () => {
    const root = makeTempDir("ccsop-agy-c1-");
    try {
      const pluginRoot = makeFakePluginRoot(root);
      const repo = makeTargetRepo(root, { provider: "gemini", geminiBackend: "api" });

      // Relative targetDir / pluginRoot rejected before resolve()
      for (const badOpts of [
        { targetDir: "./relative-repo", pluginRoot },
        { targetDir: repo, pluginRoot: "./relative-plugin" },
      ]) {
        try {
          bindAntigravityMcp(badOpts);
          expect.unreachable();
        } catch (err) {
          expect(err).toBeInstanceOf(AntigravityMcpBindingError);
          expect((err as AntigravityMcpBindingError).code).toBe("antigravity-mcp-invalid");
        }
      }

      // Symlink target root rejected
      const symlinkTarget = join(root, "symlink-repo");
      symlinkSync(repo, symlinkTarget);
      expect(() => bindAntigravityMcp({ targetDir: symlinkTarget, pluginRoot })).toThrow(
        AntigravityMcpBindingError,
      );

      // Symlink plugin root rejected
      const symlinkPlugin = join(root, "symlink-plugin");
      symlinkSync(pluginRoot, symlinkPlugin);
      expect(() => bindAntigravityMcp({ targetDir: repo, pluginRoot: symlinkPlugin })).toThrow(
        AntigravityMcpBindingError,
      );

      // Malicious .codex-review ancestor symlink pointing outside repo (config + env outside repo)
      const outside = join(root, "outside-secret-dir");
      mkdirSync(outside, { recursive: true });
      writeFileSync(
        join(outside, "config.toml"),
        readFileSync(join(repo, ".codex-review", "config.toml"), "utf8"),
        "utf8",
      );
      const outsideEnv = join(outside, "gemini.env");
      writeFileSync(outsideEnv, "GEMINI_API_KEY=escaped\n", { mode: 0o600 });
      chmodSync(outsideEnv, 0o600);

      const attackRepo = join(root, "attack-repo");
      mkdirSync(attackRepo, { recursive: true });
      expect(spawnSync("git", ["-C", attackRepo, "init", "-q"]).status).toBe(0);
      symlinkSync(outside, join(attackRepo, ".codex-review"));

      try {
        bindAntigravityMcp({ targetDir: attackRepo, pluginRoot });
        expect.unreachable();
      } catch (err) {
        expect(err).toBeInstanceOf(AntigravityMcpBindingError);
        expect((err as AntigravityMcpBindingError).code).toBe("antigravity-mcp-invalid");
      }
      expect(existsSync(join(attackRepo, ".agents"))).toBe(false);
      expect(existsSync(join(attackRepo, ".ccsop"))).toBe(false);
    } finally {
      rmDir(root);
    }
  });

  it("fails closed with zero writes when git is missing or repository metadata is corrupted (I1)", () => {
    const root = makeTempDir("ccsop-agy-i1-");
    try {
      const pluginRoot = makeFakePluginRoot(root);
      const repo = makeTargetRepo(root, { provider: "gemini", geminiBackend: "api" });
      const envFile = join(repo, ".codex-review", "gemini.env");
      writeFileSync(envFile, "GEMINI_API_KEY=secret\n", { mode: 0o600 });
      chmodSync(envFile, 0o600);

      // Missing git binary must NOT be treated as "non-git repo"
      try {
        bindAntigravityMcp({
          targetDir: repo,
          pluginRoot,
          gitBin: join(root, "does-not-exist-git"),
        });
        expect.unreachable();
      } catch (err) {
        expect(err).toBeInstanceOf(AntigravityMcpBindingError);
        expect((err as AntigravityMcpBindingError).code).toBe("antigravity-mcp-invalid");
      }
      expect(existsSync(join(repo, ".agents/plugins/ccsop-review/mcp_config.json"))).toBe(false);

      // Corrupted .git file pointing to invalid gitdir must fail loud
      const corruptRepo = makeTargetRepo(join(root, "corrupt"), {
        git: false,
        provider: "gemini",
        geminiBackend: "api",
      });
      writeFileSync(join(corruptRepo, ".git"), "gitdir: /nonexistent/corrupt/gitdir\n", "utf8");
      try {
        bindAntigravityMcp({ targetDir: corruptRepo, pluginRoot });
        expect.unreachable();
      } catch (err) {
        expect(err).toBeInstanceOf(AntigravityMcpBindingError);
        expect((err as AntigravityMcpBindingError).code).toBe("antigravity-mcp-invalid");
      }
      expect(existsSync(join(corruptRepo, ".agents/plugins/ccsop-review/mcp_config.json"))).toBe(
        false,
      );
    } finally {
      rmDir(root);
    }
  });

  it("refuses stale provenance (even when entry equals desired) and orphan provenance without entry unless --replace-conflict (I3)", () => {
    const root = makeTempDir("ccsop-agy-i3-");
    try {
      const pluginRoot = makeFakePluginRoot(root, "0.5.0");
      const repo = makeTargetRepo(root, { provider: "gemini", geminiBackend: "cli" });
      bindAntigravityMcp({ targetDir: repo, pluginRoot });

      // Case 1: provenance exists with valid SHA for a DIFFERENT command/args while on-disk entry already equals desired
      const provPath = join(repo, ".ccsop/antigravity-mcp.json");
      const staleArgs = ["/other/server.js", "--config", "/other/config.toml"];
      const staleProv = JSON.stringify(
        {
          schema_version: 1,
          server_key: "ccsop-review",
          command: "node",
          args: staleArgs,
          plugin_root: "/other",
          plugin_version: "0.5.0",
          registration_sha256: registrationSha256("node", staleArgs),
        },
        null,
        2,
      );
      writeFileSync(provPath, staleProv, "utf8");

      try {
        bindAntigravityMcp({ targetDir: repo, pluginRoot });
        expect.unreachable();
      } catch (err) {
        expect((err as AntigravityMcpBindingError).code).toBe("antigravity-mcp-conflict");
      }
      // Zero writes on conflict
      expect(readFileSync(provPath, "utf8")).toBe(staleProv);

      // Explicit --replace-conflict succeeds and refreshes provenance
      const replaced1 = bindAntigravityMcp({
        targetDir: repo,
        pluginRoot,
        replaceConflict: true,
      });
      expect(replaced1.status).toBe("bound");

      // Case 2: provenance exists while mcp_config.json is missing the ccsop-review entry
      const mcpPath = join(repo, ".agents/plugins/ccsop-review/mcp_config.json");
      writeFileSync(mcpPath, JSON.stringify({ mcpServers: {} }, null, 2), "utf8");
      try {
        bindAntigravityMcp({ targetDir: repo, pluginRoot });
        expect.unreachable();
      } catch (err) {
        expect((err as AntigravityMcpBindingError).code).toBe("antigravity-mcp-conflict");
      }
      expect(JSON.parse(readFileSync(mcpPath, "utf8"))).toEqual({ mcpServers: {} });

      // Explicit --replace-conflict repairs it
      const replaced2 = bindAntigravityMcp({
        targetDir: repo,
        pluginRoot,
        replaceConflict: true,
      });
      expect(replaced2.status).toBe("bound");
      expect(JSON.parse(readFileSync(mcpPath, "utf8")).mcpServers["ccsop-review"]).toBeTruthy();
    } finally {
      rmDir(root);
    }
  });

  it("runs smoke-gemini.mjs in a clean single-file dist/server.js export layout without multi-file dist imports (I4)", () => {
    const smokeSrc = readRepo("mcp/codex-review/scripts/smoke-gemini.mjs");
    expect(smokeSrc).not.toMatch(/dist\/(?!server\.js)[A-Za-z0-9_.-]+\.js/);

    const root = makeTempDir("ccsop-smoke-export-");
    try {
      // Public export candidate layout: ONLY dist/server.js, NO multi-file dist/*.js
      mkdirSync(join(root, "mcp/codex-review/scripts"), { recursive: true });
      mkdirSync(join(root, "mcp/codex-review/dist"), { recursive: true });
      writeFileSync(join(root, "mcp/codex-review/scripts/smoke-gemini.mjs"), smokeSrc, "utf8");
      writeFileSync(join(root, "mcp/codex-review/dist/server.js"), "// single-file bundle stub\n");
      const emptyHome = join(root, "empty-home");
      mkdirSync(emptyHome, { recursive: true });

      const res = spawnSync(
        process.execPath,
        [join(root, "mcp/codex-review/scripts/smoke-gemini.mjs")],
        {
          encoding: "utf8",
          env: { ...process.env, HOME: emptyHome },
        },
      );
      expect(res.status, res.stderr).toBe(0);
      expect(res.stdout).toContain("SKIP:");
      expect(res.stderr).not.toContain("ERR_MODULE_NOT_FOUND");
    } finally {
      rmDir(root);
    }
  });
});
