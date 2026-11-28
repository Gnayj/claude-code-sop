#!/usr/bin/env node
// Opt-in live smoke for `[review.gemini] backend="cli"` against the single-file dist/server.js.
// Uses dependency-free Node built-ins + JSON-RPC stdio framing so it runs cleanly in both
// source trees and clean public-export candidates without node_modules or multi-file dist/*.js.
// Uses the user's logged-in Antigravity CLI subscription (`agy`); never calls paid Gemini REST API.

import { execFileSync, spawn, spawnSync } from "node:child_process";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join, resolve } from "node:path";

const repoRoot = resolve(import.meta.dirname, "../../..");
const bundlePath = resolve(import.meta.dirname, "../dist/server.js");

if (!existsSync(bundlePath)) {
  console.error("Run `npm run bundle` first (requires single-file dist/server.js).");
  process.exit(1);
}

const agyProbe = spawnSync(process.platform === "win32" ? "agy.exe" : "agy", ["--version"], {
  timeout: 5000,
  encoding: "utf8",
  windowsHide: true,
});
if (agyProbe.error || agyProbe.status !== 0) {
  console.log("SKIP: Antigravity CLI (`agy`) not found or failed --version liveness probe.");
  process.exit(0);
}

const tokenPath = join(homedir(), ".gemini", "antigravity-cli", "antigravity-oauth-token");
let hasToken = false;
try {
  const ls = lstatSync(tokenPath);
  const st = statSync(tokenPath);
  hasToken = ls.isFile() && !ls.isSymbolicLink() && st.size > 0;
} catch {
  hasToken = false;
}
if (!hasToken) {
  console.log(
    "SKIP: Antigravity OAuth token not present in ~/.gemini/antigravity-cli/antigravity-oauth-token",
  );
  process.exit(0);
}

async function connectMcpServer(configPath, cwd) {
  const child = spawn(process.execPath, [bundlePath, "--config", configPath], {
    cwd,
    stdio: ["pipe", "pipe", "pipe"],
  });
  let nextId = 1;
  let buffer = "";
  const pending = new Map();
  child.stdout.setEncoding("utf8");
  child.stdout.on("data", (chunk) => {
    buffer += chunk;
    for (;;) {
      const nl = buffer.indexOf("\n");
      if (nl < 0) break;
      const line = buffer.slice(0, nl);
      buffer = buffer.slice(nl + 1);
      if (!line.trim()) continue;
      let msg;
      try {
        msg = JSON.parse(line);
      } catch (err) {
        for (const w of pending.values()) {
          clearTimeout(w.timer);
          w.reject(new Error(`invalid server JSON: ${err.message}`));
        }
        pending.clear();
        continue;
      }
      if (msg.id === undefined) continue;
      const waiter = pending.get(msg.id);
      if (!waiter) continue;
      pending.delete(msg.id);
      clearTimeout(waiter.timer);
      if (msg.error) waiter.reject(new Error(`MCP ${msg.error.code}: ${msg.error.message}`));
      else waiter.resolve(msg.result);
    }
  });
  child.on("exit", (code, signal) => {
    for (const w of pending.values()) {
      clearTimeout(w.timer);
      w.reject(new Error(`server exited code=${code} signal=${signal}`));
    }
    pending.clear();
  });

  const send = (msg) => child.stdin.write(`${JSON.stringify(msg)}\n`);
  const request = (method, params = {}, timeoutMs = 30_000) =>
    new Promise((resolveReq, rejectReq) => {
      const id = nextId++;
      const timer = setTimeout(() => {
        pending.delete(id);
        rejectReq(new Error(`timeout waiting for ${method}`));
      }, timeoutMs);
      pending.set(id, { resolve: resolveReq, reject: rejectReq, timer });
      send({ jsonrpc: "2.0", id, method, params });
    });

  await request("initialize", {
    protocolVersion: "2024-11-05",
    capabilities: {},
    clientInfo: { name: "smoke-gemini", version: "1.0.0" },
  });
  send({ jsonrpc: "2.0", method: "notifications/initialized", params: {} });

  return {
    callTool: (name, args, timeoutMs = 240_000) =>
      request("tools/call", { name, arguments: args }, timeoutMs),
    close: () => {
      try {
        child.kill("SIGTERM");
      } catch {
        // Already exited.
      }
    },
  };
}

const root = mkdtempSync(join(tmpdir(), "ccsop-smoke-gemini-"));
const git = (...args) =>
  execFileSync("git", ["-C", root, ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();

try {
  // Create a minimal fixture Git repo with an intentional off-by-one bug.
  git("init", "-b", "main");
  git("config", "user.name", "ccsop-smoke");
  git("config", "user.email", "smoke@example.invalid");

  mkdirSync(join(root, ".codex-review/templates"), { recursive: true });
  mkdirSync(join(root, "docs/design"), { recursive: true });
  mkdirSync(join(root, "docs/plans/active"), { recursive: true });
  mkdirSync(join(root, "docs/records"), { recursive: true });
  mkdirSync(join(root, "src"), { recursive: true });

  for (const name of ["design-review.md.tpl", "code-review.md.tpl", "fix-review.md.tpl"]) {
    writeFileSync(
      join(root, ".codex-review/templates", name),
      readFileSync(join(repoRoot, "templates/review-prompts", name), "utf8"),
      "utf8",
    );
  }

  const model = process.env.CCSOP_GEMINI_SMOKE_MODEL ?? "";
  const configPath = join(root, ".codex-review/config.toml");
  writeFileSync(
    configPath,
    `[meta]
project_id = "smoke-gemini"
project_name = "Smoke Gemini"
language = "en"
control_surface_schema = 2
repo_root = ".."
allowed_doc_roots = ["docs/", ".codex-review/templates/", "src/"]

[collaboration]
autonomy = "gated"
design_owner = "codex"
implement_owner = "codex"

[paths]
sop = "docs/sop.md"
collaboration_sop = "docs/collab.md"
handoff = "docs/records/current.md"
plans_active = "docs/plans/active"
plans_completed = "docs/plans/completed"
sessions_dir = ".codex-review/sessions"
backlog_dir = ".codex-review/backlog"
archive_dir = ".codex-review/archive"

[review]
provider = "gemini"

[review.design]
prompt_template = ".codex-review/templates/design-review.md.tpl"
verdict_enum = ["Go", "Go-after-fixes", "Rereview-after-fixes", "No-Go"]

[review.code]
prompt_template = ".codex-review/templates/code-review.md.tpl"
verdict_enum = ["Pass", "Pass-after-fixes", "Rereview-after-fixes", "No-Go"]

[review.fix]
prompt_template = ".codex-review/templates/fix-review.md.tpl"
verdict_enum = ["All-fixed", "Partial", "New-issues", "Rereview-after-fixes", "No-Go"]

[review.gemini]
backend = "cli"
model = ${JSON.stringify(model)}
effort = "low"
timeout_seconds = 180
context_window = 1000000
`,
    "utf8",
  );

  writeFileSync(
    join(root, "docs/design/inc.md"),
    "# Increment contract\n\n`increment(n)` must return `n + 1`.\n",
  );
  writeFileSync(
    join(root, "docs/plans/active/inc.txt"),
    "Goal: implement increment(n) returning n + 1.\n",
  );
  writeFileSync(join(root, "docs/records/current.md"), "# Current\n\nActive: inc.\n");
  writeFileSync(join(root, "src/inc.js"), "export function increment(n) { return n; }\n");
  git("add", "-A");
  git("commit", "-m", "chore: baseline");
  const baseSha = git("rev-parse", "HEAD");

  writeFileSync(join(root, "src/inc.js"), "export function increment(n) { return n - 1; }\n");
  git("add", "src/inc.js");
  git("commit", "-m", "feat: buggy increment");
  const buggySha = git("rev-parse", "HEAD");

  const client = await connectMcpServer(configPath, root);
  try {
    const statusRes = await client.callTool("ccsop_configure", { action: "status" }, 15_000);
    const statusJson = JSON.parse(statusRes.content[0].text);
    if (!statusJson.status?.config_valid || statusJson.status?.review_provider !== "gemini") {
      throw new Error(`Unexpected status: ${JSON.stringify(statusJson)}`);
    }

    const codeRes = await client.callTool(
      "codex_code_review",
      {
        design_id: "smoke-inc",
        task_card_path: "docs/plans/active/inc.txt",
        design_doc_paths: ["docs/design/inc.md"],
        handoff_path: "docs/records/current.md",
        diff_spec: `${baseSha}..${buggySha}`,
        changed_files: ["src/inc.js"],
        claude_output: { filesChanged: ["src/inc.js"] },
        tests_run: ["smoke fixture"],
        validation_evidence: "deliberate n-1 defect",
        docs_updated: [],
      },
      240_000,
    );
    const codeJson = JSON.parse(codeRes.content[0].text);
    const evidence = {
      model: model || "(host-default)",
      status: statusJson.status,
      code_review: {
        ok: codeJson.ok,
        review_id: codeJson.envelope?.review_id,
        verdict: codeJson.envelope?.verdict,
        tokens: codeJson.envelope?.tokens_used_estimate,
        warnings: codeJson.warnings,
      },
      api_live_verification:
        "NOT_VERIFIED (subscription CLI smoke only; no paid GEMINI_API_KEY used)",
    };
    console.log(JSON.stringify(evidence, null, 2));
    if (!codeJson.ok || !codeJson.envelope?.verdict) {
      throw new Error(`Gemini CLI smoke review failed: ${JSON.stringify(codeJson)}`);
    }
  } finally {
    client.close();
  }
} finally {
  if (process.env.KEEP_SMOKE_DIR !== "1") {
    rmSync(root, { recursive: true, force: true });
  } else {
    console.log(`Kept smoke dir: ${root}`);
  }
}
