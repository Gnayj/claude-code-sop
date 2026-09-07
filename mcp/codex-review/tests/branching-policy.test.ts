import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { devNull, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import {
  SIMPLIFY_CONTRACT_V1,
  renderSimplifyContract,
  renderSimplifyReadableCriteria,
} from "../src/control-surface-contract.js";

// These fixtures execute the documented Git evidence recipes. Hosting PR authorization and
// model-executed lifecycle behavior need separate live/behavioral evidence; this is not a bot.
const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const policy = readFileSync(join(root, "templates/docs-scaffold/methodology/project-delivery-sop.md"), "utf8");
const temporary: string[] = [];
const gitEnv = {
  ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_"))),
  GIT_CONFIG_GLOBAL: devNull,
  GIT_CONFIG_SYSTEM: devNull,
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_AUTHOR_NAME: "Branch fixture",
  GIT_AUTHOR_EMAIL: "fixture@example.invalid",
  GIT_COMMITTER_NAME: "Branch fixture",
  GIT_COMMITTER_EMAIL: "fixture@example.invalid",
  GIT_TERMINAL_PROMPT: "0",
};
afterEach(() => {
  for (const repo of temporary.splice(0)) rmSync(repo, { recursive: true, force: true });
});

function git(repo: string, ...args: string[]): string {
  return execFileSync("git", args, { cwd: repo, env: gitEnv, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}
function isAncestor(repo: string, from: string, to: string): boolean {
  const result = spawnSync("git", ["merge-base", "--is-ancestor", from, to], { cwd: repo, env: gitEnv });
  if (result.status !== 0 && result.status !== 1) throw new Error(String(result.stderr));
  return result.status === 0;
}
function commit(repo: string, path: string, content: string): string {
  writeFileSync(join(repo, path), content);
  git(repo, "add", "--", path);
  git(repo, "commit", "-m", path);
  return git(repo, "rev-parse", "HEAD");
}
function repository(): string {
  const repo = mkdtempSync(join(tmpdir(), "ccsop-branch-policy-"));
  temporary.push(repo);
  git(repo, "init", "-b", "main");
  git(repo, "config", "user.name", "Branch fixture");
  git(repo, "config", "user.email", "fixture@example.invalid");
  commit(repo, "stable.ts", "export const stable = true;\n");
  git(repo, "tag", "v1.0.0");
  return repo;
}
function numbered(prefix: string, count: number): string {
  return Array.from({ length: count }, (_, i) => `export const ${prefix}${i} = ${i};`).join("\n") + "\n";
}
function route(profile: string, kind: string): string[] {
  const row = policy.split("\n").find((line) => line.startsWith(`| ${profile} / ${kind} |`));
  if (!row) throw new Error(`Missing documented route: ${profile}/${kind}`);
  return row.split("|").slice(1, -1).map((cell) => cell.trim());
}

describe("branch policy Git evidence", () => {
  it("keeps the legacy skip token byte-stable and separate from exemption", () => {
    const marker = renderSimplifyContract().legacy_target_skip_status;
    expect(marker).toBe("simplify skipped: V1 does not support the existing target");
    expect(marker).not.toContain("EXEMPT");
    for (const locale of ["en", "zh-CN", "de-DE"] as const) {
      expect(renderSimplifyReadableCriteria(locale)).toContain(`\`${marker}\``);
    }
    // The literal's canonical prose location is the generated §5.A criteria (S2).
    const start = policy.indexOf("### 5.A");
    const end = policy.indexOf("## 6.", start);
    expect(start).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(start);
    expect(policy.slice(start, end)).toContain(`\`${marker}\``);
    const row = policy.split("\n").find((line) => line.startsWith("| Complete V1, verified existing non-main target |"));
    expect(row).toContain("§5.A `legacy_target_skip_status`");
    expect(row).toMatch(/never (?:report )?`EXEMPT`/);
  });

  it("distinguishes an unchanged legacy raw manifest from an unverified body edit", () => {
    // Hash-evidence regression for the model-executed compatibility recipe; actual command
    // publication/rollback is evaluated independently, not simulated as a shipped parser here.
    const repo = mkdtempSync(join(tmpdir(), "ccsop-legacy-hash-"));
    temporary.push(repo);
    const pure = "# Rules\n\n### 9.A Branch policy\n\n";
    const block = '<!-- consumer:begin local-note anchor="9.A" -->\nkeep these bytes\r\n<!-- consumer:end local-note -->\n';
    const hash = (text: string) => createHash("sha256").update(text.replace(/\r\n/g, "\n")).digest("hex");
    writeFileSync(join(repo, "rules.md"), pure + block);
    writeFileSync(join(repo, "manifest.json"), JSON.stringify({ rendered_sha: hash(pure + block) }));
    const old = JSON.parse(readFileSync(join(repo, "manifest.json"), "utf8")).rendered_sha;
    const raw = readFileSync(join(repo, "rules.md"), "utf8");
    expect(hash(raw.replace(block, ""))).not.toBe(old); // The previous pure-only check rejects it.
    expect(hash(raw)).toBe(old); // Whole-file identity is positive legacy evidence.
    const changed = raw.replace("# Rules", "# Consumer body edit");
    expect(hash(changed)).not.toBe(old);
    expect(hash(changed.replace(block, ""))).not.toBe(old);
    const command = readFileSync(join(root, "commands/sop-update.md"), "utf8");
    expect(command).toContain("| effective differs; current raw SHA equals recorded rendered_sha | verified unchanged legacy raw baseline | accepted pure-render SHA |");
    expect(command).toContain("| neither SHA equals recorded rendered_sha | local conflict; preserve until resolved | none before accepted resolution |");
  });

  it("isolates a feature from unrelated integration changes across all four segments", () => {
    expect(route("git-flow", "feature, fix, docs, chore").slice(1)).toEqual([
      "integration branch", "integration branch",
    ]);
    const repo = repository();
    git(repo, "switch", "-c", "develop");
    commit(repo, "other-task.ts", numbered("other", 80));
    const base = git(repo, "rev-parse", "HEAD");
    git(repo, "update-ref", "refs/remotes/origin/develop", base);
    git(repo, "switch", "-c", "feature/account-view");
    commit(repo, "account.ts", numbered("account", 14));
    writeFileSync(join(repo, "staged.ts"), numbered("staged", 12));
    git(repo, "add", "--", "staged.ts");
    writeFileSync(join(repo, "account.ts"), numbered("account", 14) + numbered("extra", 6));
    writeFileSync(join(repo, "scratch.ts"), numbered("scratch", 5));
    writeFileSync(join(repo, "notes.md"), "notes\n".repeat(120));

    const contract = renderSimplifyContract();
    const task: Record<string, string> = {
      "review-base-ref": "refs/remotes/origin/develop",
      "review-base-sha": base,
    };
    const ref = task[contract.base_ref_source.slice("task.".length)];
    const sha = task[contract.base_sha_source.slice("task.".length)];
    expect(git(repo, "rev-parse", ref)).toBe(sha);
    const mergeBase = git(repo, "merge-base", sha, "HEAD");
    const committed = git(repo, "diff", "--numstat", `${mergeBase}..HEAD`);
    expect(committed).toBe("14\t0\taccount.ts");
    expect(git(repo, "diff", "--numstat", "main..HEAD")).toContain("80\t0\tother-task.ts");
    expect(git(repo, "diff", "--cached", "--numstat")).toBe("12\t0\tstaged.ts");
    expect(git(repo, "diff", "--numstat")).toBe("6\t0\taccount.ts");
    const eligible = git(repo, "ls-files", "--others", "--exclude-standard").split("\n")
      .filter((path) => contract.code_suffixes.some((suffix) => path.endsWith(suffix)));
    expect(eligible).toEqual(["scratch.ts"]);
    expect(14 + 12 + 6 + readFileSync(join(repo, eligible[0]), "utf8").split("\n").length - 1)
      .toBeGreaterThanOrEqual(contract.line_threshold);
    expect(SIMPLIFY_CONTRACT_V1.base_ref).toBe("main");
    expect(contract).not.toHaveProperty("base_ref");
  });

  it("keeps release fixes and an active-release hotfix in every required Git-flow target", () => {
    expect(route("git-flow", "release")[2]).toContain("release fixes back to integration");
    expect(route("git-flow", "hotfix")[2]).toBe("stable + integration + each affected active release");
    const repo = repository();
    git(repo, "switch", "-c", "develop");
    commit(repo, "next.ts", "export const next = true;\n");
    git(repo, "switch", "-c", "release/1.1.0");
    const releaseFix = commit(repo, "release-fix.ts", "export const releaseFix = true;\n");
    for (const target of ["main", "develop"]) {
      git(repo, "switch", target);
      git(repo, "merge", "--no-ff", "release/1.1.0", "-m", `release into ${target}`);
      expect(isAncestor(repo, releaseFix, target)).toBe(true);
      expect(git(repo, "show", `${target}:release-fix.ts`)).toContain("releaseFix");
    }
    git(repo, "tag", "v1.1.0", "main");
    git(repo, "switch", "-c", "release/1.2.0", "develop");
    commit(repo, "next-release.ts", "export const nextRelease = true;\n");
    git(repo, "switch", "-c", "hotfix/1.1.1", "refs/tags/v1.1.0");
    const fix = commit(repo, "hotfix.ts", "export const hotfix = true;\n");
    for (const target of ["main", "develop", "release/1.2.0"]) {
      git(repo, "switch", target);
      git(repo, "merge", "--no-ff", "hotfix/1.1.1", "-m", `hotfix into ${target}`);
      expect(isAncestor(repo, fix, target)).toBe(true);
      expect(git(repo, "show", `${target}:hotfix.ts`)).toContain("hotfix");
    }
    expect(git(repo, "show", "release/1.2.0:next-release.ts")).toContain("nextRelease");
    expect(git(repo, "rev-parse", "refs/tags/v1.1.0")).not.toBe(git(repo, "rev-parse", "main"));
  });

  it("records the resulting squash commit instead of demanding source-tip ancestry", () => {
    expect(route("github-flow", "hotfix")[2])
      .toBe("stable branch; explicitly record any affected supported line");
    expect(route("github-flow", "feature, fix, docs, chore").slice(1)).toEqual([
      "stable branch", "same stable branch",
    ]);
    const repo = repository();
    git(repo, "switch", "-c", "feature/squash");
    const source = commit(repo, "feature.ts", "export const feature = true;\n");
    git(repo, "switch", "main");
    git(repo, "merge", "--squash", "feature/squash");
    git(repo, "commit", "-m", "squashed feature");
    const merged = git(repo, "rev-parse", "HEAD");
    expect(merged).not.toBe(source);
    expect(isAncestor(repo, source, merged)).toBe(false);
    expect(git(repo, "show", `${merged}:feature.ts`)).toBe("export const feature = true;");
  });

  it("distinguishes normal target advancement from rewritten history with a common ancestor", () => {
    const repo = repository();
    git(repo, "switch", "-c", "develop");
    const old = commit(repo, "integration.ts", "export const integration = true;\n");
    git(repo, "branch", "feature/pending");
    const next = commit(repo, "other.ts", "export const other = true;\n");
    expect(isAncestor(repo, old, next)).toBe(true);
    git(repo, "switch", "-c", "replacement", "main");
    const rewritten = commit(repo, "replacement.ts", "export const replacement = true;\n");
    expect(git(repo, "merge-base", rewritten, "feature/pending")).toBe(git(repo, "rev-parse", "main"));
    expect(isAncestor(repo, old, rewritten)).toBe(false);
    expect(spawnSync("git", ["rev-parse", "--verify", "refs/remotes/missing/develop^{commit}"], { cwd: repo, env: gitEnv }).status).not.toBe(0);
    // --branch accepts contextual previous-checkout shorthand, while full-ref validation rejects it.
    expect(git(repo, "check-ref-format", "--branch", "@{-1}")).toBe("develop");
    expect(spawnSync("git", ["check-ref-format", "refs/heads/@{-1}"], { cwd: repo, env: gitEnv }).status).not.toBe(0);
  });
});
