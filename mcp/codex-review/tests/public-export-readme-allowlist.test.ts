import { existsSync, readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "../../..");
const syncPublicScript = resolve(root, "scripts/sync-public.sh");
const syncPublicAvailable = existsSync(syncPublicScript);
const maintainerSourceTree = syncPublicAvailable;
const readinessScript = resolve(root, "scripts/check-codex-skill-readiness.mjs");
const hostSurfaceContract = resolve(
  root,
  "mcp/codex-review/contracts/host-surface-contract.json",
);

function maintainedReadmes(): string[] {
  return readdirSync(resolve(root, "templates/i18n"), {
    withFileTypes: true,
  })
    .filter(
      (entry) =>
        entry.isDirectory() &&
        !entry.isSymbolicLink() &&
        existsSync(
          resolve(
            root,
            "templates/i18n",
            entry.name,
            "i18n-manifest.json",
          ),
        ),
    )
    .map((entry) => `README.${entry.name}.md`)
    .sort();
}

describe("public export host-surface boundary", () => {
  it("ships the machine contract but keeps the readiness probe maintainer-only", () => {
    expect(existsSync(hostSurfaceContract)).toBe(true);
    expect(
      existsSync(readinessScript),
      "readiness probe presence must match the private sync-public boundary",
    ).toBe(maintainerSourceTree);
  });
});

describe.skipIf(!syncPublicAvailable)("public export README allowlist", () => {
  it("strips only producer .agents while preserving the shipped agents directory", () => {
    const script = readFileSync(syncPublicScript, "utf8");
    expect(script).toContain('rm -rf "$TARGET/.agents"');
    expect(script).not.toContain('rm -rf "$TARGET/agents"');
    const expectedAssignment = script.match(
      /^EXPECTED="\$\(printf '%s\\n'[\s\S]*?\| sort\)"$/m,
    )?.[0];
    expect(expectedAssignment).toMatch(/(?:^|\s)agents(?:\s|$)/);
    expect(expectedAssignment).toMatch(/(?:^|\s)\.codex-plugin(?:\s|$)/);
    expect(expectedAssignment).toMatch(/(?:^|\s)codex-skills(?:\s|$)/);
    expect(expectedAssignment).not.toMatch(/(?:^|\s)\.agents(?:\s|$)/);
  });

  it("keeps every manifest-derived maintained README in the shipped top-level layout", () => {
    const script = readFileSync(syncPublicScript, "utf8");
    const expectedAssignment = script.match(
      /^EXPECTED="\$\(printf '%s\\n'[\s\S]*?\| sort\)"$/m,
    )?.[0];
    expect(expectedAssignment, "sync-public EXPECTED allowlist").toBeDefined();
    const readmes = maintainedReadmes();
    expect(readmes).toEqual([
      "README.de-DE.md",
      "README.zh-CN.md",
    ]);
    expect(
      expectedAssignment?.match(/\bREADME(?:\.[A-Za-z0-9-]+)?\.md\b/g)?.sort(),
    ).toEqual(["README.md", ...readmes].sort());
  });
});
