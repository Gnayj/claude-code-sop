#!/usr/bin/env node
// Opt-in live MCP smoke. Creates only a temporary Git fixture; never edits the caller repo.
// Run after build/bundle, with DEEPSEEK_API_KEY in this process environment.
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn, execFileSync } from "node:child_process";
import assert from "node:assert/strict";

if (!process.env.DEEPSEEK_API_KEY?.trim()) {
  console.log("[deepseek-smoke] SKIP: load DEEPSEEK_API_KEY in the launch environment");
  process.exit(0);
}
const pkg = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const root = mkdtempSync(join(tmpdir(), "ccsop-deepseek-smoke-"));
const control = join(root, ".codex-review");
mkdirSync(join(control, "templates"), { recursive: true });
mkdirSync(join(root, "docs"));
for (const name of ["design", "code", "fix"]) {
  writeFileSync(join(control, `templates/${name}-review.md.tpl`),
    `Review this isolated arithmetic fixture at stage=${name}. Design: increment(n) returns n+1 for finite numbers in [-1000,1000].\n` +
    "No product infrastructure is required. Inspect the supplied code/diff against that contract.\n" +
    "Previous conclusions: {{previous_round_conclusions_json}}\nValidation: {{validation_evidence}}\n");
}
// This fixture is deliberately independent of the producer checkout and its private config.
const stageConfig = ["design", "code", "fix"].map(stage => `
[review.${stage}]
prompt_template = ".codex-review/templates/${stage}-review.md.tpl"
verdict_enum = ${JSON.stringify(stage === "design" ? ["Go", "Go-after-fixes", "Rereview-after-fixes", "No-Go"]
  : stage === "code" ? ["Pass", "Pass-after-fixes", "Rereview-after-fixes", "No-Go"]
  : ["All-fixed", "Partial", "New-issues", "Rereview-after-fixes", "No-Go"])}
`).join("");
const configPath = join(control, "config.toml");
writeFileSync(configPath, `[meta]
project_id = "deepseek-smoke"
project_name = "deepseek-smoke"
language = "en"
control_surface_schema = 2
repo_root = ".."
allowed_doc_roots = ["docs/", ".codex-review/templates/"]
[paths]
sop = "docs/design.md"
collaboration_sop = "docs/design.md"
handoff = "docs/current.md"
plans_active = "docs"
plans_completed = "docs"
sessions_dir = ".codex-review/sessions"
backlog_dir = ".codex-review/backlog"
archive_dir = ".codex-review/archive"
[collaboration]
design_owner = "codex"
implement_owner = "codex"
[review]
provider = "deepseek"
[review.deepseek]
context_window = 828000
${stageConfig}`);
writeFileSync(join(root, "docs/design.md"), "increment(n) must return n + 1 for finite numbers from -1000 to 1000. No handling of other input types is required. Test -1, 0 and 1.\n");
writeFileSync(join(root, "docs/task.md"), "Isolated acceptance fixture, scope only increment.mjs. Implement increment as specified; review injected diff then review its correction.\n");
writeFileSync(join(root, "docs/current.md"), "Temporary DeepSeek acceptance fixture; no real product or release.\n");
writeFileSync(join(root, ".gitignore"), ".codex-review/\n");
writeFileSync(join(root, "increment.mjs"), "// Implementation pending\n");
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
git("init", "-b", "main");
git("config", "user.name", "ccsop smoke fixture");
git("config", "user.email", "smoke@example.invalid");
git("add", "."); git("commit", "-m", "fixture baseline");
const base = git("rev-parse", "HEAD");

async function connect() {
  const child = spawn(process.execPath, [join(pkg, "dist/server.js"), "--config", configPath], {
    cwd: root, stdio: ["pipe", "pipe", "ignore"],
  });
  let seq = 0, buffer = "";
  const pending = new Map();
  const rejectAll = () => {
    for (const item of pending.values()) { clearTimeout(item.timer); item.reject(new Error("MCP child closed")); }
    pending.clear();
  };
  child.on("error", rejectAll); child.on("exit", rejectAll);
  child.stdout.setEncoding("utf8");
  child.stdout.on("data", chunk => {
    buffer += chunk;
    for (;;) {
      const end = buffer.indexOf("\n"); if (end < 0) break;
      const line = buffer.slice(0, end); buffer = buffer.slice(end + 1);
      let message;
      try { message = JSON.parse(line); } catch { rejectAll(); child.kill(); return; }
      const item = pending.get(message.id); if (!item) continue;
      clearTimeout(item.timer); pending.delete(message.id);
      if (message.error) item.reject(new Error("MCP request failed")); else item.resolve(message.result);
    }
  });
  const request = (method, params) => new Promise((resolveRequest, reject) => {
    const id = ++seq;
    const timer = setTimeout(() => { pending.delete(id); reject(new Error("MCP deadline exceeded")); child.kill(); }, method === "tools/call" ? 660000 : 10000);
    pending.set(id, { resolve: resolveRequest, reject, timer });
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
  });
  const close = () => { child.stdin.end(); child.kill(); };
  try {
    await request("initialize", { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "deepseek-smoke", version: "1" } });
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
  } catch (error) { close(); throw error; }
  return { close, async call(name, args) {
    const result = await request("tools/call", { name, arguments: args });
    assert.notEqual(result.isError, true, "MCP tool error (body omitted)");
    return JSON.parse(result.content.filter(c => c.type === "text").map(c => c.text).join("\n"));
  } };
}

let mcp;
try {
  mcp = await connect();
  const status = await mcp.call("ccsop_configure", { action: "status" });
  assert.equal(status.status.review_provider, "deepseek");
  assert.equal(status.status.review_deepseek.context_window, 828000);
  const common = { design_id: "live-fixture", task_card_path: "docs/task.md", design_doc_paths: ["docs/design.md"], handoff_path: "docs/current.md" };
  const evidence = [];
  const record = (stage, result) => {
    writeFileSync(join(root, `${stage}.json`), JSON.stringify(result, null, 2) + "\n", { mode: 0o600 });
    assert.equal(result.ok, true, `${stage} result failed`);
    assert.match(result.envelope.thread_id, /^deepseek:/);
    const state = JSON.parse(readFileSync(join(control, "sessions/live-fixture.json"), "utf8"));
    assert.equal(state.provider_kind, "deepseek");
    assert.equal(state.thread_id, result.envelope.thread_id);
    evidence.push({ stage, verdict: result.envelope.verdict, tokens: result.envelope.tokens_used_estimate, context_usage_pct: result.envelope.context_usage_pct });
    console.log(JSON.stringify(evidence.at(-1)));
    return result.envelope;
  };
  console.log(JSON.stringify({ event: "started", fixture: root, provider: "deepseek", context_window: 828000 }));
  const design = record("design", await mcp.call("codex_design_review", { ...common, triggers_hit: ["new public function contract in acceptance fixture"] }));
  assert.equal(design.verdict, "Go");
  writeFileSync(join(root, "increment.mjs"), "export function increment(n) { return n - 1; }\n");
  execFileSync(process.execPath, ["--check", "increment.mjs"], { cwd: root, stdio: "pipe" });
  git("add", "increment.mjs"); git("commit", "-m", "fixture implementation");
  const buggy = git("rev-parse", "HEAD");
  const code = record("code", await mcp.call("codex_code_review", {
    ...common, diff_spec: `${base}..${buggy}`, changed_files: ["increment.mjs"],
    claude_output: { mode: "fixture" }, tests_run: ["node --check increment.mjs"],
    validation_evidence: "Syntax checked; behavior requires independent review.", docs_updated: [],
  }));
  assert(code.conclusions.some(c => c.level === "Critical" || c.level === "Important"), "review must detect the injected arithmetic defect");
  writeFileSync(join(root, "increment.mjs"), "export function increment(n) { return n + 1; }\n");
  execFileSync(process.execPath, ["--input-type=module", "-e", "import {increment} from './increment.mjs'; import assert from 'node:assert/strict'; for(const n of [-1,0,1]) assert.equal(increment(n),n+1);"], { cwd: root, stdio: "pipe" });
  git("add", "increment.mjs"); git("commit", "-m", "fixture correction");
  mcp.close(); mcp = await connect(); // Persisted reviewer survives a real server restart.
  const fix = record("fix", await mcp.call("codex_fix_review", {
    ...common, fix_diff_spec: `${buggy}..HEAD`, changed_files: ["increment.mjs"], fix_diff_lines: 2,
    docs_updated: [], claude_output: { mode: "fixture" },
    previous_round_id: code.review_id, previous_round_conclusions: code.conclusions,
    claude_fix_notes: code.conclusions.map(c => ({ conclusion_id: c.conclusion_id, action: "fixed", evidence: "increment.mjs returns n+1; -1,0,1 tested", rationale: "matches design contract" })),
    tests_run: ["node assertions for increment(-1), increment(0), increment(1)"],
    validation_evidence: "All three assertions passed in a real Node process.",
  }));
  assert.equal(fix.verdict, "All-fixed");
  writeFileSync(join(root, "evidence.json"), JSON.stringify({ ok: true, context_window: 828000, evidence }, null, 2) + "\n");
  console.log(JSON.stringify({ ok: true, artifact: join(root, "evidence.json") }));
} catch (error) {
  console.error(JSON.stringify({ ok: false, error: error.message, fixture: root }));
  process.exitCode = 1;
} finally { mcp?.close(); }
