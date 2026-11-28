import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";

import {
  CANONICAL_CODEX_SKILL_ROOT,
  CODEX_SKILL_LIFECYCLE_FIXTURE_BINDINGS,
  CONTROL_SURFACE_CONTRACT_V1,
  CONTROL_SURFACE_CONTRACT_V2,
  HOST_SURFACE_CONTRACT_V1,
  HOST_SURFACE_CONTRACT_VERSION_V1,
  HOST_SURFACE_SCHEMA_V1,
  LEGACY_CODEX_SKILL_ROOT,
  MAINTAINED_LANGUAGE_ALIASES,
  MIN_CODEX_SKILL_HOST_VERSION,
  deriveHostSurfaceInvocation,
  type HostSurfaceCapability,
  type MaintainedLocale,
  type RenderLocale,
  classifyCodexSkillHostVersion,
  renderCodexSkillHostContract,
  renderFlowContract,
  renderHostSurfaceContractJson,
  renderHostSurfaceReadmeBlock,
  renderSimplifyReadableCriteria,
  renderSimplifyContract,
  renderTierContract,
} from "../src/control-surface-contract.js";

const root = resolve(import.meta.dirname, "../../..");
const readinessScriptPath = resolve(
  root,
  "scripts/check-codex-skill-readiness.mjs",
);
const readinessAvailable = existsSync(readinessScriptPath);
const sourceSkillSyncScriptPath = resolve(
  root,
  "scripts/sync-source-codex-skills.mjs",
);
const sourceSkillSyncAvailable = existsSync(sourceSkillSyncScriptPath);
const mkfifoAvailable =
  spawnSync("mkfifo", [], { encoding: "utf8" }).error === undefined;
const sourceSkillFiles = [
  "handoff/SKILL.md",
  "project-sop/SKILL.md",
  "project-sop/references/host-contract.md",
  "simplify/SKILL.md",
  "simplify/references/contract.json",
  "sop-flow/SKILL.md",
  "sop-flow/references/contract.md",
  "sop-tier/SKILL.md",
  "sop-tier/references/contract.md",
] as const;
type ReadinessModule = {
  classifySkillReadiness(facts: Record<string, unknown>): string;
  parseMountInfo(text: string): Array<{
    mount_id: number;
    parent_id: number;
    mount_point: string;
    options: string[];
  }>;
  probeCodexSkillReadiness(
    repoPath: string,
    contract?: unknown,
    options?: { mountInfoText?: string },
  ): any;
  readinessWarnings(
    filesystemStatus: string,
    mountAccess: string,
    dacAccess: string,
  ): string[];
  validateHostSurfaceContract(contract: unknown): unknown;
};
const readinessModule = readinessAvailable
  ? ((await import(pathToFileURL(readinessScriptPath).href)) as ReadinessModule)
  : null;
const maintainedLocales = Object.keys(
  MAINTAINED_LANGUAGE_ALIASES,
) as MaintainedLocale[];

function read(path: string): string {
  return readFileSync(resolve(root, path), "utf8");
}

function sha256(text: string): string {
  return createHash("sha256").update(text.replace(/\r\n/g, "\n")).digest("hex");
}

function namedNodeImports(source: string): Record<string, string[]> {
  const bindingsByModule = new Map<string, Set<string>>();
  for (const match of source.matchAll(
    /import\s*\{([\s\S]*?)\}\s*from\s*"(node:[^"]+)";/g,
  )) {
    const bindings = bindingsByModule.get(match[2]) ?? new Set<string>();
    for (const binding of match[1].split(",")) {
      const normalized = binding.trim();
      if (normalized) bindings.add(normalized);
    }
    bindingsByModule.set(match[2], bindings);
  }
  return Object.fromEntries(
    [...bindingsByModule.entries()].map(([module, bindings]) => [
      module,
      [...bindings].sort(),
    ]),
  );
}

function importedModuleSpecifiers(source: string): string[] {
  return [
    ...source.matchAll(
      /(?:\bfrom\s+|\bimport\s*\(\s*|\bimport\s*)["']([^"']+)["']/g,
    ),
  ].map((match) => match[1]);
}

function filesBelow(path: string): string[] {
  return readdirSync(path, { withFileTypes: true }).flatMap((entry) => {
    const child = join(path, entry.name);
    return entry.isDirectory() ? filesBelow(child) : [child];
  });
}

function extractHostSurfaceBlock(text: string): string {
  const match = text.match(
    /<!-- ccsop:host-surface:start -->[\s\S]*?<!-- ccsop:host-surface:end -->\n/,
  );
  if (!match) throw new Error("missing ccsop host-surface README block");
  return match[0];
}

function snapshotFiles(path: string): Array<[string, string]> {
  if (!existsSync(path)) return [];
  return filesBelow(path)
    .map((file) => [
      relative(path, file),
      createHash("sha256").update(readFileSync(file)).digest("hex"),
    ] as [string, string])
    .sort(([left], [right]) => left.localeCompare(right));
}

function writeReadySkillTree(path: string, names: readonly string[]): void {
  for (const name of names) {
    const directory = resolve(path, CANONICAL_CODEX_SKILL_ROOT, name);
    mkdirSync(directory, { recursive: true });
    writeFileSync(
      resolve(directory, "SKILL.md"),
      `---\nname: ${name}\ndescription: fixture\n---\n`,
    );
  }
}

function writeSourceSkillFixture(path: string): void {
  const contractTarget = resolve(
    path,
    "mcp/codex-review/contracts/host-surface-contract.json",
  );
  mkdirSync(dirname(contractTarget), { recursive: true });
  writeFileSync(
    contractTarget,
    readFileSync(
      resolve(root, "mcp/codex-review/contracts/host-surface-contract.json"),
    ),
  );
  for (const relativePath of sourceSkillFiles) {
    const target = resolve(
      path,
      "templates/codex-scaffold/skills",
      relativePath,
    );
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(
      target,
      readFileSync(
        resolve(root, "templates/codex-scaffold/skills", relativePath),
      ),
    );
  }
}

function runSourceSkillSync(path: string, mode: "--check" | "--write") {
  return spawnSync(
    process.execPath,
    [sourceSkillSyncScriptPath, mode, "--repo", path],
    { encoding: "utf8" },
  );
}

function gitFixture(path: string, args: string[]) {
  return spawnSync("git", ["-C", path, ...args], { encoding: "utf8" });
}

describe("Codex control-surface scaffold", () => {
  it("ships five canonical repo skills with valid discoverable frontmatter", () => {
    for (const name of ["project-sop", "handoff", "simplify", "sop-flow", "sop-tier"]) {
      for (const skillRoot of [
        "templates/codex-scaffold",
        ...maintainedLocales.map(
          (locale) => `templates/i18n/${locale}/codex-scaffold`,
        ),
      ]) {
        const path = `${skillRoot}/skills/${name}/SKILL.md`;
        const text = read(path);
        expect(text, path).toMatch(
          /^---\nname: [a-z0-9-]+\ndescription: .+\n---\n/,
        );
        expect(text, path).toContain(`name: ${name}`);
        const description = text.match(/^description: (.+)$/m)?.[1] ?? "";
        expect(description, `${path}: quote YAML descriptions containing colon-space`).not.toMatch(
          /^[^"'].*:\s/,
        );
      }
    }
  });

  it("renders checked-in machine contracts without drift", () => {
    expect(read("templates/control-surface/flow-contract.md")).toBe(renderFlowContract("en"));
    expect(read("templates/control-surface/tier-contract.md")).toBe(renderTierContract("en"));
    expect(read("templates/control-surface/codex-skill-host-contract.md")).toBe(
      renderCodexSkillHostContract("en"),
    );
    expect(read("mcp/codex-review/contracts/host-surface-contract.json")).toBe(
      renderHostSurfaceContractJson(),
    );
    expect(
      read("templates/codex-scaffold/skills/sop-flow/references/contract.md"),
    ).toBe(renderFlowContract("en"));
    expect(
      read("templates/codex-scaffold/skills/sop-tier/references/contract.md"),
    ).toBe(renderTierContract("en"));
    expect(
      read("templates/codex-scaffold/skills/project-sop/references/host-contract.md"),
    ).toBe(renderCodexSkillHostContract("en"));
    for (const locale of maintainedLocales) {
      expect(
        read(`templates/i18n/${locale}/control-surface/flow-contract.md`),
      ).toBe(renderFlowContract(locale));
      expect(
        read(`templates/i18n/${locale}/control-surface/tier-contract.md`),
      ).toBe(renderTierContract(locale));
      expect(
        read(
          `templates/i18n/${locale}/codex-scaffold/skills/project-sop/references/host-contract.md`,
        ),
      ).toBe(renderCodexSkillHostContract(locale));
      expect(
        read(
          `templates/i18n/${locale}/control-surface/codex-skill-host-contract.md`,
        ),
      ).toBe(renderCodexSkillHostContract(locale));
    }
    for (const [locale, path] of [
      ["en", "README.md"],
      ["zh-CN", "README.zh-CN.md"],
      ["de-DE", "README.de-DE.md"],
    ] as const satisfies ReadonlyArray<readonly [RenderLocale, string]>) {
      expect(extractHostSurfaceBlock(read(path))).toBe(
        renderHostSurfaceReadmeBlock(locale),
      );
    }
    expect(
      JSON.parse(
        read("templates/codex-scaffold/skills/simplify/references/contract.json"),
      ),
    ).toEqual(renderSimplifyContract());
    for (const renderer of [
      renderFlowContract,
      renderTierContract,
      renderCodexSkillHostContract,
      renderHostSurfaceReadmeBlock,
    ]) {
      expect(renderer("de-DE")).not.toBe(renderer("en"));
      expect(() => renderer("fr" as RenderLocale)).toThrow(
        "unsupported render locale: fr",
      );
    }
    expect(renderSimplifyReadableCriteria("de-DE")).not.toBe(
      renderSimplifyReadableCriteria("en"),
    );
    const simplifyAllowlistScopes: Record<RenderLocale, string> = {
      en: "allowlisted code",
      "zh-CN": "allowlist code",
      "de-DE": "des erlaubten Codes",
    };
    for (const locale of [
      "en",
      ...maintainedLocales,
    ] satisfies RenderLocale[]) {
      const triggerLine = renderSimplifyReadableCriteria(locale).split("\n")[1];
      expect(triggerLine, `${locale} simplify trigger`).toContain(
        simplifyAllowlistScopes[locale],
      );
    }
    expect(() =>
      renderSimplifyReadableCriteria("fr" as RenderLocale),
    ).toThrow("unsupported render locale: fr");
  });

  it("has no stale closed Codex effort domain in shipping documentation", () => {
    const stale: string[] = [];
    const scan = (relativePath: string): void => {
      const path = resolve(root, relativePath);
      if (lstatSync(path).isDirectory()) {
        for (const name of readdirSync(path)) scan(`${relativePath}/${name}`);
      } else if (/\.(md|tpl)$/.test(path)) {
        // minimal identifies the Codex domain; Claude legitimately still ends at max.
        if (readFileSync(path, "utf8").includes("minimal|low|medium|high|xhigh|max`")) {
          stale.push(relativePath);
        }
      }
    };
    for (const path of ["README.md", "README.zh-CN.md", "README.de-DE.md", "templates", "commands", "skills", "agents"]) scan(path);
    expect(stale).toEqual([]);
  });

  it("publishes model-dependent max and ultra across every Codex tier surface", () => {
    for (const scope of ["codex-review", "codex-dispatch", "codex-default"] as const) {
      expect(CONTROL_SURFACE_CONTRACT_V1.tiers[scope].effort_values).toContain("max");
      expect(CONTROL_SURFACE_CONTRACT_V1.tiers[scope].effort_values).toContain("ultra");
    }

    for (const path of [
      "commands/sop-tier.md",
      "templates/codex-scaffold/skills/sop-tier/SKILL.md",
      "templates/codex-scaffold/skills/sop-tier/references/contract.md",
      "templates/control-surface/tier-contract.md",
    ]) {
      expect(read(path), path).toContain("xhigh|max|ultra");
      expect(read(path), path).toContain("model-dependent");
    }

    for (const [locale, marker] of [
      ["zh-CN", "依赖具体模型"],
      ["de-DE", "modellabhängig"],
    ] as const) {
      for (const path of [
        `templates/i18n/${locale}/codex-scaffold/skills/sop-tier/SKILL.md`,
        `templates/i18n/${locale}/codex-scaffold/skills/sop-tier/references/contract.md`,
        `templates/i18n/${locale}/control-surface/tier-contract.md`,
      ]) {
        expect(read(path), path).toContain("xhigh|max|ultra");
        expect(read(path), path).toContain(marker);
      }
    }
  });

  it("closes ownership-aware host surfaces with derived invocations", () => {
    expect(HOST_SURFACE_CONTRACT_V1.schema_version).toBe(HOST_SURFACE_SCHEMA_V1);
    expect(HOST_SURFACE_CONTRACT_V1.contract_version).toBe(
      HOST_SURFACE_CONTRACT_VERSION_V1,
    );
    expect(
      HOST_SURFACE_CONTRACT_V1.required_control_surface_contract_version,
    ).toBe(CONTROL_SURFACE_CONTRACT_V2.contract_version);
    expect(JSON.parse(renderHostSurfaceContractJson())).toEqual(
      HOST_SURFACE_CONTRACT_V1,
    );

    const capabilities =
      HOST_SURFACE_CONTRACT_V1.capabilities as readonly HostSurfaceCapability[];
    for (const capability of capabilities) {
      const surfaces = Object.values(capability.surfaces);
      if (capability.policy === "managed-dual") {
        expect(Object.keys(capability.surfaces).sort(), capability.id).toEqual([
          "antigravity",
          "claude",
          "codex",
        ]);
        expect(
          surfaces.every((surface) => surface.artifact_ownership === "ccsop"),
          capability.id,
        ).toBe(true);
        expect(capability.shared_contract, capability.id).not.toBeNull();
      } else if (capability.policy === "host-native-equivalent") {
        expect(Object.keys(capability.surfaces).sort(), capability.id).toEqual([
          "antigravity",
          "claude",
          "codex",
        ]);
        expect(capability.divergence_residual, capability.id).toBeTruthy();
        expect(
          surfaces.some((surface) => surface.artifact_ownership === "host"),
          capability.id,
        ).toBe(true);
      } else {
        expect(surfaces, capability.id).toHaveLength(1);
        expect(capability.rationale, capability.id).toBeTruthy();
        expect(capability.follow_up, capability.id).toBeTruthy();
      }

      for (const surface of surfaces) {
        const invocation = deriveHostSurfaceInvocation(surface);
        expect(invocation.entry_id, capability.id).toBe(capability.id);
        if (surface.artifact_ownership === "host") {
          expect(surface.artifact, capability.id).toBeUndefined();
          expect(surface.literal_token, capability.id).toBeTruthy();
          continue;
        }
        expect(surface.artifact, capability.id).toBeTruthy();
        const artifact = resolve(root, surface.artifact!);
        const stat = lstatSync(artifact);
        expect(stat.isFile(), surface.artifact).toBe(true);
        expect(stat.isSymbolicLink(), surface.artifact).toBe(false);
        if (surface.entry_kind === "skill") {
          expect(read(surface.artifact!), surface.artifact).toContain(
            `name: ${invocation.entry_id}`,
          );
        }
      }

      if (capability.shared_contract?.kind === "repository-path") {
        expect(capability.shared_contract.artifacts, capability.id).toEqual([
          "docs/records/current.md",
        ]);
        continue;
      }
      for (const artifact of capability.shared_contract?.artifacts ?? []) {
        expect(existsSync(resolve(root, artifact)), artifact).toBe(true);
      }
    }

    const codexEntries = capabilities
      .flatMap((capability) => {
        const surface = capability.surfaces.codex;
        return surface?.entry_kind === "skill"
          ? [deriveHostSurfaceInvocation(surface).entry_id]
          : [];
      })
      .sort();
    expect(codexEntries).toEqual(
      [
        ...HOST_SURFACE_CONTRACT_V1.codex_skills.required_entries,
        ...HOST_SURFACE_CONTRACT_V1.codex_plugin.required_entries,
      ].sort(),
    );

    const antigravityEntries = capabilities
      .flatMap((capability) => {
        const surface = capability.surfaces.antigravity;
        return surface?.entry_kind === "skill"
          ? [deriveHostSurfaceInvocation(surface).entry_id]
          : [];
      })
      .sort();
    expect(antigravityEntries).toEqual(
      [
        ...HOST_SURFACE_CONTRACT_V1.codex_skills.required_entries,
        ...HOST_SURFACE_CONTRACT_V1.antigravity_plugin.required_entries,
      ].sort(),
    );

    for (const capabilityId of ["sop-flow", "sop-tier"]) {
      const capability = capabilities.find(({ id }) => id === capabilityId)!;
      expect(
        capability.shared_contract?.required_control_surface_contract_version,
      ).toBe(CONTROL_SURFACE_CONTRACT_V2.contract_version);
      expect(capability.shared_contract?.tool).toBe("ccsop_configure");
      for (const surface of Object.values(capability.surfaces)) {
        expect(read(surface.artifact!), surface.artifact).toContain(
          "ccsop_configure",
        );
      }
    }
  });

  it("fails loud on invalid ownership and derives invocation prefixes from the host", () => {
    const claudeBuiltin: HostSurfaceSpec = {
      host: "claude",
      entry_kind: "builtin",
      artifact_ownership: "host",
      activation: "explicit",
      literal_token: "/simplify",
    };
    expect(() =>
      deriveHostSurfaceInvocation({
        ...claudeBuiltin,
        artifact: "skills/simplify/SKILL.md",
      }),
    ).toThrow("host built-ins cannot declare a ccsop artifact");
    expect(() =>
      deriveHostSurfaceInvocation({
        ...claudeBuiltin,
        literal_token: undefined,
      }),
    ).toThrow("host built-ins require a literal token");
    expect(() =>
      deriveHostSurfaceInvocation({
        ...claudeBuiltin,
        literal_token: "$simplify",
      }),
    ).toThrow("host built-ins require a host-prefixed literal token");
    expect(() =>
      deriveHostSurfaceInvocation({
        host: "codex",
        entry_kind: "skill",
        artifact_ownership: "ccsop",
        activation: "explicit",
      }),
    ).toThrow("managed surfaces require a ccsop artifact");
    expect(() =>
      deriveHostSurfaceInvocation({
        host: "codex",
        entry_kind: "command",
        artifact_ownership: "ccsop",
        activation: "explicit",
        artifact: "commands/sop-flow.md",
      }),
    ).toThrow("Codex managed surfaces must use skill artifacts");
    expect(
      deriveHostSurfaceInvocation({
        host: "codex",
        entry_kind: "skill",
        artifact_ownership: "ccsop",
        activation: "explicit",
        artifact: "skills/sop-flow/SKILL.md",
      }).logical_token,
    ).toBe("$sop-flow");
    expect(
      deriveHostSurfaceInvocation({
        host: "claude",
        entry_kind: "command",
        artifact_ownership: "ccsop",
        activation: "explicit",
        artifact: "commands/sop-flow.md",
      }).logical_token,
    ).toBe("/sop-flow");
  });

  it("fails loud when a maintained locale lacks a host-only rationale", () => {
    const capabilities = HOST_SURFACE_CONTRACT_V1.capabilities as unknown as HostSurfaceCapability[];
    capabilities.push({
      id: "missing-locale-rationale",
      policy: "host-only",
      surfaces: {},
      shared_contract: null,
      rationale: "English-only fixture",
      follow_up: "none",
    });
    try {
      expect(() => renderCodexSkillHostContract("zh-CN")).toThrow(
        "missing zh-CN host-only rationale for missing-locale-rationale",
      );
    } finally {
      capabilities.pop();
    }
  });

  it("keeps the consumer seed target set unchanged and both project skills navigable", () => {
    const seedRoot = resolve(root, "templates/codex-scaffold/skills");
    const consumerTargets = filesBelow(seedRoot)
      .map((path) => relative(seedRoot, path))
      .sort();
    expect(consumerTargets).toEqual([
      "handoff/SKILL.md",
      "project-sop/SKILL.md",
      "project-sop/references/host-contract.md",
      "simplify/SKILL.md",
      "simplify/references/contract.json",
      "sop-flow/SKILL.md",
      "sop-flow/references/contract.md",
      "sop-tier/SKILL.md",
      "sop-tier/references/contract.md",
    ]);
    const contractPath = resolve(
      root,
      "mcp/codex-review/contracts/host-surface-contract.json",
    );
    expect(existsSync(contractPath)).toBe(true);
    expect(relative(seedRoot, contractPath)).toMatch(/^\.\./);

    expect(read("skills/project-sop/SKILL.md")).toContain(
      "templates/control-surface/codex-skill-host-contract.md",
    );
    for (const skillPath of [
      "templates/codex-scaffold/skills/project-sop/SKILL.md",
      ...maintainedLocales.map(
        (locale) =>
          `templates/i18n/${locale}/codex-scaffold/skills/project-sop/SKILL.md`,
      ),
    ]) {
      expect(read(skillPath), skillPath).toContain("references/host-contract.md");
      expect(
        existsSync(resolve(dirname(resolve(root, skillPath)), "references/host-contract.md")),
        skillPath,
      ).toBe(true);
    }
  });

  it.skipIf(!sourceSkillSyncAvailable)("materializes the source Codex mirror deterministically and refuses dirty overwrite", () => {
    const fixture = mkdtempSync(join(tmpdir(), "ccsop-source-skill-sync-"));
    try {
      writeSourceSkillFixture(fixture);
      expect(gitFixture(fixture, ["init", "-q"]).status).toBe(0);
      expect(gitFixture(fixture, ["add", "-A"]).status).toBe(0);
      const sourceBaseline = gitFixture(fixture, [
        "-c",
        "user.name=ccsop fixture",
        "-c",
        "user.email=fixture@example.invalid",
        "commit",
        "-qm",
        "source baseline",
      ]);
      expect(sourceBaseline.status, sourceBaseline.stderr).toBe(0);
      expect(runSourceSkillSync(fixture, "--check").status).toBe(1);

      const firstWrite = runSourceSkillSync(fixture, "--write");
      expect(firstWrite.status, firstWrite.stderr).toBe(0);
      expect(JSON.parse(firstWrite.stdout).written).toBe(9);
      const canonicalRoot = resolve(fixture, CANONICAL_CODEX_SKILL_ROOT);
      for (const relativePath of sourceSkillFiles) {
        expect(
          readFileSync(resolve(canonicalRoot, relativePath)).equals(
            readFileSync(
              resolve(
                fixture,
                "templates/codex-scaffold/skills",
                relativePath,
              ),
            ),
          ),
          relativePath,
        ).toBe(true);
      }
      expect(runSourceSkillSync(fixture, "--check").status).toBe(0);
      const repeated = runSourceSkillSync(fixture, "--write");
      expect(repeated.status, repeated.stderr).toBe(0);
      expect(JSON.parse(repeated.stdout).written).toBe(0);

      const sourceProjectSop = resolve(
        fixture,
        "templates/codex-scaffold/skills/project-sop/SKILL.md",
      );
      writeFileSync(
        sourceProjectSop,
        `${readFileSync(sourceProjectSop, "utf8")}\n<!-- fixture untracked mirror update -->\n`,
      );
      const sourceHeadWrite = runSourceSkillSync(fixture, "--write");
      expect(sourceHeadWrite.status, sourceHeadWrite.stderr).toBe(0);
      expect(JSON.parse(sourceHeadWrite.stdout).written).toBe(1);

      expect(gitFixture(fixture, ["add", "-A"]).status).toBe(0);
      const committed = gitFixture(fixture, [
        "-c",
        "user.name=ccsop fixture",
        "-c",
        "user.email=fixture@example.invalid",
        "commit",
        "-qm",
        "fixture baseline",
      ]);
      expect(committed.status, committed.stderr).toBe(0);

      writeFileSync(
        sourceProjectSop,
        `${readFileSync(sourceProjectSop, "utf8")}\n<!-- fixture source update -->\n`,
      );
      const cleanHeadWrite = runSourceSkillSync(fixture, "--write");
      expect(cleanHeadWrite.status, cleanHeadWrite.stderr).toBe(0);
      expect(JSON.parse(cleanHeadWrite.stdout).written).toBe(1);

      const targetProjectSop = resolve(
        canonicalRoot,
        "project-sop/SKILL.md",
      );
      writeFileSync(
        targetProjectSop,
        `${readFileSync(targetProjectSop, "utf8")}dirty target\n`,
      );
      const beforeConflict = snapshotFiles(canonicalRoot);
      const conflict = runSourceSkillSync(fixture, "--write");
      expect(conflict.status).toBe(1);
      expect(conflict.stderr).toContain("refusing to overwrite divergent target");
      expect(snapshotFiles(canonicalRoot)).toEqual(beforeConflict);
    } finally {
      rmSync(fixture, { recursive: true, force: true });
    }
  });

  it.skipIf(!sourceSkillSyncAvailable)("fails loud on invalid source/contract and unsafe target fixtures", () => {
    const fixtures: string[] = [];
    const makeFixture = () => {
      const fixture = mkdtempSync(join(tmpdir(), "ccsop-source-skill-invalid-"));
      fixtures.push(fixture);
      writeSourceSkillFixture(fixture);
      return fixture;
    };
    try {
      const missingContract = makeFixture();
      rmSync(
        resolve(missingContract, "mcp/codex-review/contracts/host-surface-contract.json"),
      );
      expect(runSourceSkillSync(missingContract, "--write").status).toBe(2);

      const skewedContract = makeFixture();
      const skewedPath = resolve(
        skewedContract,
        "mcp/codex-review/contracts/host-surface-contract.json",
      );
      const skewed = JSON.parse(readFileSync(skewedPath, "utf8"));
      skewed.codex_skills.canonical_root = ".agents/other";
      writeFileSync(skewedPath, JSON.stringify(skewed));
      expect(runSourceSkillSync(skewedContract, "--write").status).toBe(2);

      const duplicateContract = makeFixture();
      const duplicatePath = resolve(
        duplicateContract,
        "mcp/codex-review/contracts/host-surface-contract.json",
      );
      const duplicate = JSON.parse(readFileSync(duplicatePath, "utf8"));
      duplicate.codex_skills.required_entries.push("handoff");
      writeFileSync(duplicatePath, JSON.stringify(duplicate));
      expect(runSourceSkillSync(duplicateContract, "--write").status).toBe(2);

      const missingSource = makeFixture();
      rmSync(
        resolve(
          missingSource,
          "templates/codex-scaffold/skills/handoff/SKILL.md",
        ),
      );
      expect(runSourceSkillSync(missingSource, "--write").status).toBe(2);

      const extraSource = makeFixture();
      writeFileSync(
        resolve(extraSource, "templates/codex-scaffold/skills/extra.txt"),
        "unexpected\n",
      );
      expect(runSourceSkillSync(extraSource, "--write").status).toBe(2);

      const sourceSymlink = makeFixture();
      const sourceSkill = resolve(
        sourceSymlink,
        "templates/codex-scaffold/skills/handoff/SKILL.md",
      );
      rmSync(sourceSkill);
      symlinkSync(
        resolve(
          sourceSymlink,
          "templates/codex-scaffold/skills/project-sop/SKILL.md",
        ),
        sourceSkill,
      );
      expect(runSourceSkillSync(sourceSymlink, "--write").status).toBe(2);

      const partialTarget = makeFixture();
      const partialFile = resolve(
        partialTarget,
        CANONICAL_CODEX_SKILL_ROOT,
        "handoff/SKILL.md",
      );
      mkdirSync(dirname(partialFile), { recursive: true });
      writeFileSync(
        partialFile,
        readFileSync(
          resolve(
            partialTarget,
            "templates/codex-scaffold/skills/handoff/SKILL.md",
          ),
        ),
      );
      expect(runSourceSkillSync(partialTarget, "--write").status).toBe(0);
      expect(runSourceSkillSync(partialTarget, "--check").status).toBe(0);

      const unexpectedTarget = makeFixture();
      const unexpected = resolve(
        unexpectedTarget,
        CANONICAL_CODEX_SKILL_ROOT,
        "unknown.txt",
      );
      mkdirSync(dirname(unexpected), { recursive: true });
      writeFileSync(unexpected, "unknown\n");
      expect(runSourceSkillSync(unexpectedTarget, "--write").status).toBe(1);

      const interruptedTarget = makeFixture();
      const interruptedRoot = resolve(
        interruptedTarget,
        CANONICAL_CODEX_SKILL_ROOT,
      );
      const interruptedTemporary = resolve(
        interruptedRoot,
        "handoff/SKILL.md.ccsop-sync-999-0.tmp",
      );
      mkdirSync(dirname(interruptedTemporary), { recursive: true });
      writeFileSync(interruptedTemporary, "interrupted write\n");
      const interruptedPreimage = snapshotFiles(interruptedRoot);
      const interrupted = runSourceSkillSync(interruptedTarget, "--write");
      expect(interrupted.status).toBe(1);
      expect(interrupted.stderr).toContain(
        "handoff/SKILL.md.ccsop-sync-999-0.tmp",
      );
      expect(snapshotFiles(interruptedRoot)).toEqual(interruptedPreimage);

      const targetSymlink = makeFixture();
      const targetLink = resolve(
        targetSymlink,
        CANONICAL_CODEX_SKILL_ROOT,
        "handoff",
      );
      mkdirSync(dirname(targetLink), { recursive: true });
      symlinkSync(
        resolve(targetSymlink, "templates/codex-scaffold/skills/handoff"),
        targetLink,
      );
      expect(runSourceSkillSync(targetSymlink, "--write").status).toBe(1);

      const danglingTargetRoot = makeFixture();
      const danglingParent = resolve(danglingTargetRoot, ".agents");
      mkdirSync(danglingParent, { recursive: true });
      symlinkSync("missing-skill-tree", resolve(danglingParent, "skills"));
      expect(runSourceSkillSync(danglingTargetRoot, "--write").status).toBe(1);

      const targetParentSymlink = makeFixture();
      const externalTarget = resolve(targetParentSymlink, "external-target");
      mkdirSync(externalTarget, { recursive: true });
      symlinkSync(externalTarget, resolve(targetParentSymlink, ".agents"));
      expect(runSourceSkillSync(targetParentSymlink, "--write").status).toBe(1);
      expect(filesBelow(externalTarget)).toEqual([]);

    } finally {
      for (const fixture of fixtures) {
        rmSync(fixture, { recursive: true, force: true });
      }
    }
  });

  it.skipIf(!sourceSkillSyncAvailable || !mkfifoAvailable)(
    "rejects special files in the source skill tree",
    () => {
      const fixture = mkdtempSync(join(tmpdir(), "ccsop-source-skill-special-"));
      try {
        writeSourceSkillFixture(fixture);
        const fifo = resolve(
          fixture,
          "templates/codex-scaffold/skills/source-special",
        );
        const mkfifo = spawnSync("mkfifo", [fifo], { encoding: "utf8" });
        expect(mkfifo.status, mkfifo.stderr).toBe(0);
        expect(runSourceSkillSync(fixture, "--write").status).toBe(2);
      } finally {
        rmSync(fixture, { recursive: true, force: true });
      }
    },
  );

  it.skipIf(!sourceSkillSyncAvailable)("keeps the producer mirror exact, regular, and outside consumer ownership", () => {
    const sourceRoot = resolve(root, "templates/codex-scaffold/skills");
    const mirrorRoot = resolve(root, CANONICAL_CODEX_SKILL_ROOT);
    expect(
      filesBelow(mirrorRoot)
        .map((path) => relative(mirrorRoot, path))
        .sort(),
    ).toEqual([...sourceSkillFiles].sort());
    for (const relativePath of sourceSkillFiles) {
      const target = resolve(mirrorRoot, relativePath);
      const stat = lstatSync(target);
      expect(stat.isFile(), relativePath).toBe(true);
      expect(stat.isSymbolicLink(), relativePath).toBe(false);
      expect(readFileSync(target).equals(readFileSync(resolve(sourceRoot, relativePath)))).toBe(true);
    }
    for (const relativePath of [
      "sop-tier/SKILL.md",
      "sop-tier/references/contract.md",
    ]) {
      const mirror = readFileSync(resolve(mirrorRoot, relativePath), "utf8");
      expect(mirror, relativePath).toContain("xhigh|max|ultra");
      expect(mirror, relativePath).toContain("model-dependent");
    }

    const contract = JSON.parse(
      read("mcp/codex-review/contracts/host-surface-contract.json"),
    ) as {
      capabilities: Array<{
        surfaces: { codex?: { artifact?: string } };
      }>;
    };
    const consumerArtifacts = contract.capabilities
      .flatMap(({ surfaces }) => surfaces.codex?.artifact ?? [])
      .sort();
    expect(consumerArtifacts).not.toContainEqual(
      expect.stringMatching(/^\.agents\//),
    );
    expect(
      consumerArtifacts.filter((artifact) => artifact.includes("codex-scaffold/skills/")),
    ).toHaveLength(5);

    const snapshot = Buffer.from(
      read(
        "docs/records/archive/source-repo-codex-skill-bootstrap-legacy-project-sop.SKILL.md.b64",
      ).replace(/\s/g, ""),
      "base64",
    );
    expect(snapshot).toHaveLength(8078);
    expect(createHash("sha256").update(snapshot).digest("hex")).toBe(
      "bae4dc7958e4d94c093c4481777f1cbb22062ca67793a8f5ac3aec0afe84c77b",
    );
    const restoreNote = read(
      "docs/records/archive/source-repo-codex-skill-bootstrap-legacy-restore.md",
    );
    expect(restoreNote).toContain(".codex/skills/project-sop/SKILL.md");
    expect(restoreNote).toContain(
      "bae4dc7958e4d94c093c4481777f1cbb22062ca67793a8f5ac3aec0afe84c77b",
    );
    expect(restoreNote).toContain("never leave both entries active");
  });

  it.skipIf(!sourceSkillSyncAvailable)("resolves portable project-sop rule roots and headings for producer and maintained consumers", () => {
    const tuples = [
      {
        mode: "producer fresh-clone fallback",
        skill: ".agents/skills/project-sop/SKILL.md",
        methodology: "templates/docs-scaffold/methodology/claude-code-sop-collaboration.md",
        anchors: [
          /^## 1\.D Flow matrix/m,
          /^## 4\.1 Task-card convention/m,
          /^## 4\.2 Phased execution/m,
          /^- \*\*`closeout`\*\* — only after the user replies "test passed"/m,
          /^## 6\. Output contract/m,
          /^## 9\. Review framework/m,
          /^### 9\.A Spec compliance/m,
          /^### 9\.E Convergence \+ stop-loss/m,
        ],
      },
      {
        mode: "consumer EN",
        skill: "templates/codex-scaffold/skills/project-sop/SKILL.md",
        methodology: "templates/docs-scaffold/methodology/claude-code-sop-collaboration.md",
        anchors: [
          /^## 1\.D Flow matrix/m,
          /^## 4\.1 Task-card convention/m,
          /^## 4\.2 Phased execution/m,
          /^- \*\*`closeout`\*\* — only after the user replies "test passed"/m,
          /^## 6\. Output contract/m,
          /^## 9\. Review framework/m,
          /^### 9\.A Spec compliance/m,
          /^### 9\.E Convergence \+ stop-loss/m,
        ],
      },
      {
        mode: "consumer zh-CN",
        skill: "templates/i18n/zh-CN/codex-scaffold/skills/project-sop/SKILL.md",
        methodology: "templates/i18n/zh-CN/docs-scaffold/methodology/claude-code-sop-collaboration.md",
        anchors: [
          /^## 1\.D 流程矩阵/m,
          /^## 4\.1 任务卡约定/m,
          /^## 4\.2 分阶段执行/m,
          /^- \*\*`closeout`\*\* —— 仅在用户回"test passed"后/m,
          /^## 6\. 输出契约/m,
          /^## 9\. 评审框架/m,
          /^### 9\.A 规范符合/m,
          /^### 9\.E 收敛 \+ 止损/m,
        ],
      },
      {
        mode: "consumer de-DE",
        skill: "templates/i18n/de-DE/codex-scaffold/skills/project-sop/SKILL.md",
        methodology: "templates/i18n/de-DE/docs-scaffold/methodology/claude-code-sop-collaboration.md",
        anchors: [
          /^## 1\.D Flussmatrix/m,
          /^## 4\.1 Aufgabenkartenkonvention/m,
          /^## 4\.2 Phasenweise Ausführung/m,
          /^- \*\*`closeout`\*\* – erst nachdem der Benutzer mit „Test bestanden“ geantwortet hat/m,
          /^## 6\. Ausgabevertrag/m,
          /^## 9\. Überprüfungsrahmen/m,
          /^### 9\.A Spezifikationskonformität/m,
          /^### 9\.E Konvergenz \+ Stop-Loss/m,
        ],
      },
    ];
    const liveDogfoodMethodology = "docs/methodology/claude-code-sop-collaboration.md";
    if (existsSync(resolve(root, liveDogfoodMethodology))) {
      tuples.unshift({
        mode: "producer live dogfood",
        skill: ".agents/skills/project-sop/SKILL.md",
        methodology: liveDogfoodMethodology,
        anchors: [
          /^## 1\.3 流程矩阵/m,
          /^## 3\.1 任务卡使用约定/m,
          /^### 4\.4 .*closeout/m,
          /^## 6\. 输出契约/m,
          /^### 9\.A 规范符合 review/m,
          /^### 9\.E Review 收敛与止损口径/m,
        ],
      });
    }
    const resolvedRuleReferences = (
      skill: string,
      skillPath: string,
      methodologyPath: string,
    ) => {
      const ruleRoot = dirname(resolve(root, methodologyPath));
      return [
        ...new Set(
          [...skill.matchAll(/`(<RULE_ROOT>\/[^`]+|\.\.\/sop-tier\/references\/contract\.md)`/g)]
            .map((match) => match[1]),
        ),
      ].map((reference) => ({
        reference,
        target: reference.startsWith("<RULE_ROOT>/")
          ? resolve(ruleRoot, reference.slice("<RULE_ROOT>/".length))
          : resolve(dirname(resolve(root, skillPath)), reference),
      }));
    };
    for (const tuple of tuples) {
      const skill = read(tuple.skill);
      expect(skill, tuple.skill).not.toMatch(/§(?:1\.D|1\.3|4\.1|4\.2)\b/);
      expect(skill, tuple.skill).not.toMatch(/§1(?:\.[A-Za-z0-9]+)?\b/);
      const liveRoot = skill.indexOf("docs/methodology/");
      const fallbackRoot = skill.indexOf("templates/docs-scaffold/methodology/");
      expect(liveRoot, `${tuple.mode}: live rule root`).toBeGreaterThanOrEqual(0);
      expect(fallbackRoot, `${tuple.mode}: fallback rule root`).toBeGreaterThan(liveRoot);
      expect(skill, `${tuple.mode}: resolved rule-root references`).toContain("<RULE_ROOT>/");
      const methodology = read(tuple.methodology);
      for (const anchor of tuple.anchors) {
        expect(methodology, `${tuple.mode}: ${tuple.methodology}: ${anchor}`).toMatch(anchor);
      }
      const ruleReferences = resolvedRuleReferences(skill, tuple.skill, tuple.methodology);
      expect(ruleReferences.length, `${tuple.mode}: rule references`).toBeGreaterThanOrEqual(4);
      for (const { reference, target } of ruleReferences) {
        expect(existsSync(target), `${tuple.mode}: dangling rule reference ${reference}`).toBe(true);
        expect(lstatSync(target).isFile(), `${tuple.mode}: non-file rule reference ${reference}`).toBe(true);
      }
    }

    if (existsSync(resolve(root, liveDogfoodMethodology))) {
      const currentSkill = read(".agents/skills/project-sop/SKILL.md");
      const priorDanglingSkill = currentSkill.replace(
        "`../sop-tier/references/contract.md`",
        "`<RULE_ROOT>/model-tier-strategy.md`",
      );
      const priorTargets = resolvedRuleReferences(
        priorDanglingSkill,
        ".agents/skills/project-sop/SKILL.md",
        liveDogfoodMethodology,
      );
      expect(
        priorTargets.some(({ reference, target }) =>
          reference === "<RULE_ROOT>/model-tier-strategy.md" && !existsSync(target),
        ),
        "the pre-fix producer model-tier pointer must be proven dangling",
      ).toBe(true);
    }

    const ignoredLiveRules = gitFixture(root, [
      "check-ignore",
      "docs/methodology/claude-code-sop-collaboration.md",
    ]);
    expect(ignoredLiveRules.status, ignoredLiveRules.stderr).toBe(0);
    const trackedFallback = gitFixture(root, [
      "ls-files",
      "--error-unmatch",
      "templates/docs-scaffold/methodology/claude-code-sop-collaboration.md",
    ]);
    expect(trackedFallback.status, trackedFallback.stderr).toBe(0);
  });

  it.skipIf(!sourceSkillSyncAvailable)("classifies every legacy pointer as migration/history rather than a live entry", () => {
    const listed = spawnSync(
      "git",
      ["-C", root, "ls-files", "--cached", "--others", "--exclude-standard"],
      { encoding: "utf8" },
    );
    expect(listed.status, listed.stderr).toBe(0);
    const legacyPointer = `${LEGACY_CODEX_SKILL_ROOT}/project-sop`;
    const paths = listed.stdout
      .trim()
      .split("\n")
      .filter(Boolean)
      .filter((path) => {
        const target = resolve(root, path);
        return existsSync(target) && lstatSync(target).isFile();
      })
      .filter((path) =>
        readFileSync(resolve(root, path), "utf8").includes(LEGACY_CODEX_SKILL_ROOT),
      );

    for (const livePath of ["AGENTS.md", "docs/records/current.md"].filter((path) =>
      existsSync(resolve(root, path)),
    )) {
      expect(read(livePath), livePath).not.toContain(legacyPointer);
    }
    const liveMethodologyRoot = resolve(root, "docs/methodology");
    if (existsSync(liveMethodologyRoot)) {
      for (const path of filesBelow(liveMethodologyRoot)) {
        const repoPath = relative(root, path);
        expect(read(repoPath), repoPath).not.toContain(legacyPointer);
      }
    }
    const activePlansRoot = resolve(root, "docs/plans/active");
    if (existsSync(activePlansRoot)) {
      for (const path of filesBelow(activePlansRoot)) {
        const text = read(relative(root, path));
        const mustReadMatch = text.match(
          /## 1\. (?:必须先读|Read first|Zuerst lesen)[^\n]*\n([\s\S]*?)(?=\n## 2\.)/,
        );
        expect(
          mustReadMatch,
          `${relative(root, path)}: missing bounded must-read section`,
        ).not.toBeNull();
        const mustRead = mustReadMatch![1];
        expect(mustRead, relative(root, path)).not.toContain(legacyPointer);
      }
    }

    const templatePaths = paths.filter((path) => path.startsWith("templates/"));
    expect(templatePaths.sort()).toEqual([
      "templates/codex-scaffold/skills/project-sop/references/host-contract.md",
      "templates/control-surface/codex-skill-host-contract.md",
      "templates/i18n/de-DE/codex-scaffold/skills/project-sop/references/host-contract.md",
      "templates/i18n/de-DE/control-surface/codex-skill-host-contract.md",
      "templates/i18n/zh-CN/codex-scaffold/skills/project-sop/references/host-contract.md",
      "templates/i18n/zh-CN/control-surface/codex-skill-host-contract.md",
    ]);

    const isAllowedHistoryOrMigration = (path: string) =>
      path === "README.md" ||
      path === "README.zh-CN.md" ||
      path === "README.de-DE.md" ||
      path.startsWith("commands/") ||
      path.startsWith("docs/design/") ||
      path.startsWith("docs/plans/active/") ||
      path.startsWith("docs/plans/completed/") ||
      path.startsWith("docs/records/archive/") ||
      path.startsWith("docs/references/release-notes/") ||
      path.startsWith("mcp/codex-review/tests/") ||
      path === "mcp/codex-review/contracts/host-surface-contract.json" ||
      path === "mcp/codex-review/src/control-surface-contract.ts" ||
      path === "scripts/sync-source-codex-skills.mjs" ||
      path === ".agents/skills/project-sop/references/host-contract.md" ||
      templatePaths.includes(path);
    expect(paths.filter((path) => !isAllowedHistoryOrMigration(path))).toEqual([]);

    const testCorpus = filesBelow(resolve(root, "mcp/codex-review/tests"))
      .map((path) => readFileSync(path, "utf8"))
      .join("\n");
    expect(testCorpus).not.toMatch(
      /existsSync\(resolve\(root,\s*LEGACY_CODEX_SKILL_ROOT/,
    );
  });

  it("activates Claude implement UX only with the real Phase 2 contract", () => {
    const paths = [
      "templates/codex-scaffold/skills/sop-flow/SKILL.md",
      "templates/codex-scaffold/skills/sop-flow/references/contract.md",
      "templates/codex-scaffold/skills/sop-tier/SKILL.md",
      "templates/codex-scaffold/skills/sop-tier/references/contract.md",
      "templates/control-surface/flow-contract.md",
      "templates/control-surface/tier-contract.md",
      "templates/control-surface/codex-skill-host-contract.md",
      "templates/codex-scaffold/skills/project-sop/references/host-contract.md",
      ...maintainedLocales.flatMap((locale) => [
        `templates/i18n/${locale}/control-surface/codex-skill-host-contract.md`,
        `templates/i18n/${locale}/codex-scaffold/skills/project-sop/references/host-contract.md`,
      ]),
    ];
    const corpus = paths.map(read).join("\n");
    expect(corpus).toContain("[implement.claude]");
    expect(corpus).toContain("claude_implement");
    expect(corpus).toContain("claude-implement");
    expect(JSON.stringify(CONTROL_SURFACE_CONTRACT_V1)).not.toContain("claude-implement");
  });

  it("uses one canonical simplify JSON for every language", () => {
    for (const locale of maintainedLocales) {
      const skill = read(
        `templates/i18n/${locale}/codex-scaffold/skills/simplify/SKILL.md`,
      );
      expect(skill).toContain("references/contract.json");
      const manifest = read(
        `templates/i18n/${locale}/i18n-manifest.json`,
      );
      expect(manifest).not.toContain("simplify/references/contract.json");
    }
    const simplifyJsonFiles = filesBelow(resolve(root, "templates")).filter(
      (path) => path.endsWith("simplify/references/contract.json"),
    );
    expect(simplifyJsonFiles).toHaveLength(1);
  });

  it("points AGENTS at the canonical .agents skill path", () => {
    for (const path of [
      "templates/codex-scaffold/AGENTS-snippet.md",
      ...maintainedLocales.map(
        (locale) =>
          `templates/i18n/${locale}/codex-scaffold/AGENTS-snippet.md`,
      ),
    ]) {
      expect(read(path)).toContain(".agents/skills/project-sop/SKILL.md");
      expect(read(path)).not.toContain(".codex/skills/project-sop/SKILL.md");
    }
  });

  it.each([
    ["codex-cli 0.145.0-alpha.1", "below-minimum"],
    ["codex-cli 0.145.0-alpha.2", "supported"],
    ["codex-cli 0.145.0", "supported"],
    ["codex-cli 0.146.0-alpha.1", "supported"],
    ["not-a-version", "unparseable"],
    ["", "missing"],
  ] as const)("applies the prerelease-aware host gate to %s", (output, status) => {
    expect(classifyCodexSkillHostVersion(output).status).toBe(status);
  });

  describe.skipIf(!readinessModule)("source-only readiness classifier", () => {
    it.each([
      [
        "complete wins over read-only facts",
        {
          required_entries: ["a", "b"],
          present_entries: ["a", "b"],
          legacy_project_sop_present: true,
          mount_access: "read-only",
          dac_access: "denied",
        },
        "ready",
      ],
      [
        "partial wins over read-only facts",
        {
          required_entries: ["a", "b"],
          present_entries: ["a"],
          legacy_project_sop_present: true,
          mount_access: "read-only",
          dac_access: "denied",
        },
        "partial",
      ],
      [
        "read-only wins over legacy-only",
        {
          required_entries: ["a", "b"],
          present_entries: [],
          legacy_project_sop_present: true,
          mount_access: "read-only",
          dac_access: "allowed",
        },
        "read-only-root",
      ],
      [
        "legacy-only is distinct",
        {
          required_entries: ["a", "b"],
          present_entries: [],
          legacy_project_sop_present: true,
          mount_access: "read-write",
          dac_access: "allowed",
        },
        "legacy-only",
      ],
      [
        "missing is the writable empty state",
        {
          required_entries: ["a", "b"],
          present_entries: [],
          legacy_project_sop_present: false,
          mount_access: "unknown",
          dac_access: "allowed",
        },
        "missing",
      ],
    ])("classifies readiness with exclusive precedence: %s", (_label, facts, status) => {
      expect(readinessModule!.classifySkillReadiness(facts)).toBe(status);
    });

    it("warns when a ready tree cannot be lifecycle-written by mount or DAC", () => {
      expect(
        readinessModule!.readinessWarnings("ready", "unknown", "denied"),
      ).toEqual(["lifecycle-write-unavailable"]);
      expect(
        readinessModule!.readinessWarnings("ready", "read-only", "allowed"),
      ).toEqual(["lifecycle-write-unavailable"]);
      expect(
        readinessModule!.readinessWarnings("partial", "read-only", "denied"),
      ).toEqual([]);
    });
  });

  it.skipIf(!readinessModule)("parses the longest read-only mount before DAC access", () => {
    const mounts = readinessModule!.parseMountInfo(
      [
        "1 0 0:1 / / rw,relatime - ext4 /dev/root rw",
        "2 1 0:2 / /repo/.agents ro,nosuid - tmpfs tmpfs ro",
      ].join("\n"),
    );
    expect(mounts).toEqual([
      {
        mount_id: 1,
        parent_id: 0,
        mount_point: "/",
        options: ["rw", "relatime"],
      },
      {
        mount_id: 2,
        parent_id: 1,
        mount_point: "/repo/.agents",
        options: ["ro", "nosuid"],
      },
    ]);
  });

  it.skipIf(!readinessModule)("selects the visible mount in same-path stacks independent of record order", () => {
    const fixture = mkdtempSync(join(tmpdir(), "ccsop-skill-mount-stack-"));
    try {
      const legacy = resolve(fixture, LEGACY_CODEX_SKILL_ROOT, "project-sop");
      mkdirSync(legacy, { recursive: true });
      writeFileSync(resolve(legacy, "SKILL.md"), "legacy\n");

      const readOnlyTop = [
        `20 1 0:20 / ${fixture} rw,relatime - tmpfs tmpfs rw`,
        `30 20 0:30 / ${fixture} ro,relatime - tmpfs tmpfs ro`,
      ];
      for (const lines of [readOnlyTop, [...readOnlyTop].reverse()]) {
        const result = readinessModule!.probeCodexSkillReadiness(fixture, undefined, {
          mountInfoText: `${lines.join("\n")}\n`,
        });
        expect(result.filesystem_status).toBe("read-only-root");
        expect(result.facts.mount_access).toBe("read-only");
        expect(result.facts.mount.mount_id).toBe(30);
      }

      const readWriteTop = [
        `40 1 0:40 / ${fixture} ro,relatime - tmpfs tmpfs ro`,
        `50 40 0:50 / ${fixture} rw,relatime - tmpfs tmpfs rw`,
      ];
      for (const lines of [readWriteTop, [...readWriteTop].reverse()]) {
        const result = readinessModule!.probeCodexSkillReadiness(fixture, undefined, {
          mountInfoText: `${lines.join("\n")}\n`,
        });
        expect(result.filesystem_status).toBe("legacy-only");
        expect(result.facts.mount_access).toBe("read-write");
        expect(result.facts.mount.mount_id).toBe(50);
      }
    } finally {
      rmSync(fixture, { recursive: true, force: true });
    }
  });

  it.skipIf(!readinessModule)("runs the readiness CLI read-only with 0/1/2 exit semantics", () => {
    const ready = mkdtempSync(join(tmpdir(), "ccsop-skill-ready-"));
    const missing = mkdtempSync(join(tmpdir(), "ccsop-skill-missing-"));
    try {
      writeReadySkillTree(
        ready,
        HOST_SURFACE_CONTRACT_V1.codex_skills.required_entries,
      );
      const before = snapshotFiles(ready);
      const result = readinessModule!.probeCodexSkillReadiness(ready);
      expect(result.filesystem_status).toBe("ready");
      expect(result.session_discovery).toBe(
        "restart-required-or-unverified",
      );
      expect(snapshotFiles(ready)).toEqual(before);

      const script = resolve(root, "scripts/check-codex-skill-readiness.mjs");
      const readyRun = spawnSync(
        process.execPath,
        [script, "--repo", ready, "--check"],
        { encoding: "utf8" },
      );
      expect(readyRun.status, readyRun.stderr).toBe(0);
      expect(JSON.parse(readyRun.stdout).filesystem_status).toBe("ready");
      expect(snapshotFiles(ready)).toEqual(before);

      const missingRun = spawnSync(
        process.execPath,
        [script, "--repo", missing, "--check"],
        { encoding: "utf8" },
      );
      expect(missingRun.status, missingRun.stderr).toBe(1);
      expect(JSON.parse(missingRun.stdout).filesystem_status).toBe("missing");

      const invalidRun = spawnSync(process.execPath, [script, "--unknown"], {
        encoding: "utf8",
      });
      expect(invalidRun.status).toBe(2);
      expect(JSON.parse(invalidRun.stderr).filesystem_status).toBe("invalid");
    } finally {
      rmSync(ready, { recursive: true, force: true });
      rmSync(missing, { recursive: true, force: true });
    }
  });

  it.skipIf(!readinessModule)("rejects contract skew and escaping skill symlinks without writing", () => {
    const contract = JSON.parse(renderHostSurfaceContractJson()) as Record<string, unknown>;
    expect(() =>
      readinessModule!.validateHostSurfaceContract({ ...contract, schema_version: 99 }),
    ).toThrow("unsupported host-surface schema_version 99");

    const fixture = mkdtempSync(join(tmpdir(), "ccsop-skill-symlink-"));
    const external = mkdtempSync(join(tmpdir(), "ccsop-skill-external-"));
    try {
      mkdirSync(resolve(fixture, CANONICAL_CODEX_SKILL_ROOT), { recursive: true });
      writeReadySkillTree(external, ["project-sop"]);
      symlinkSync(
        resolve(external, CANONICAL_CODEX_SKILL_ROOT, "project-sop"),
        resolve(fixture, CANONICAL_CODEX_SKILL_ROOT, "project-sop"),
      );
      const link = resolve(
        fixture,
        CANONICAL_CODEX_SKILL_ROOT,
        "project-sop",
      );
      expect(lstatSync(link).isSymbolicLink()).toBe(true);
      const result = readinessModule!.probeCodexSkillReadiness(fixture, undefined, {
        mountInfoText: "",
      });
      expect(result.filesystem_status).toBe("missing");
      expect(result.facts.missing_entries).toContain("project-sop");
      expect(lstatSync(link).isSymbolicLink()).toBe(true);
    } finally {
      rmSync(fixture, { recursive: true, force: true });
      rmSync(external, { recursive: true, force: true });
    }

    const readinessSource = read("scripts/check-codex-skill-readiness.mjs");
    expect(importedModuleSpecifiers(readinessSource)).toEqual([
      "node:fs",
      "node:path",
      "node:url",
    ]);
    expect(namedNodeImports(readinessSource)).toEqual({
      "node:fs": [
        "accessSync",
        "constants",
        "existsSync",
        "lstatSync",
        "readFileSync",
        "realpathSync",
      ],
      "node:path": ["dirname", "isAbsolute", "relative", "resolve", "sep"],
      "node:url": ["fileURLToPath"],
    });
  });

  it.skipIf(!readinessModule)("reports legacy plus a read-only canonical ancestor as read-only-root", () => {
    const fixture = mkdtempSync(join(tmpdir(), "ccsop-skill-readonly-"));
    try {
      const legacy = resolve(fixture, LEGACY_CODEX_SKILL_ROOT, "project-sop");
      mkdirSync(legacy, { recursive: true });
      writeFileSync(resolve(legacy, "SKILL.md"), "legacy\n");
      const result = readinessModule!.probeCodexSkillReadiness(fixture, undefined, {
        mountInfoText: `9 1 0:9 / ${fixture} ro,relatime - tmpfs tmpfs ro\n`,
      });
      expect(result.filesystem_status).toBe("read-only-root");
      expect(result.facts.legacy_project_sop_present).toBe(true);
      expect(result.facts.mount_access).toBe("read-only");
    } finally {
      rmSync(fixture, { recursive: true, force: true });
    }
  });

  it.skipIf(!readinessModule)("keeps a complete read-only tree ready but warns that lifecycle writes are unavailable", () => {
    const fixture = mkdtempSync(join(tmpdir(), "ccsop-skill-ready-ro-"));
    try {
      writeReadySkillTree(
        fixture,
        HOST_SURFACE_CONTRACT_V1.codex_skills.required_entries,
      );
      const result = readinessModule!.probeCodexSkillReadiness(fixture, undefined, {
        mountInfoText: `10 1 0:10 / ${fixture} ro,relatime - tmpfs tmpfs ro\n`,
      });
      expect(result.filesystem_status).toBe("ready");
      expect(result.warnings).toContain("lifecycle-write-unavailable");
    } finally {
      rmSync(fixture, { recursive: true, force: true });
    }
  });

  it("pins lifecycle and wrapper invariants in the shipped commands", () => {
    const init = read("commands/sop-init.md");
    const update = read("commands/sop-update.md");
    const lang = read("commands/sop-lang.md");
    const flow = read("commands/sop-flow.md");
    const tier = read("commands/sop-tier.md");
    for (const lifecycle of [init, update, lang]) {
      expect(lifecycle).toContain(
        "templates/control-surface/codex-skill-host-contract.md",
      );
    }
    expect(init).toContain(MIN_CODEX_SKILL_HOST_VERSION);
    expect(update).toContain(MIN_CODEX_SKILL_HOST_VERSION);
    expect(init).toContain("five discoverable entries");
    expect(init).toContain("legacy-skill-unknown-provenance");
    expect(update).toContain("--rollback-codex-skills");
    expect(update).toContain("migrate-schema-v2");
    expect(update).toContain("rollback-schema-v1");
    expect(update).toContain("unfinished (scoped)");
    expect(lang).toContain("Never translate or mutate legacy `.codex/skills/**`");
    for (const wrapper of [flow, tier]) {
      expect(wrapper).toContain("ccsop_configure");
      expect(wrapper).toContain("/mcp");
      expect(wrapper).toMatch(/never edit|never edits/i);
      expect(wrapper).not.toContain("bridge loads config at startup only");
    }
  });

  it("renders host-gate facts into consumed artifacts without legacy pointers", () => {
    const host = read("templates/control-surface/codex-skill-host-contract.md");
    expect(host).toContain(MIN_CODEX_SKILL_HOST_VERSION);
    expect(host).toContain(CANONICAL_CODEX_SKILL_ROOT);
    expect(host).toContain(LEGACY_CODEX_SKILL_ROOT);
    for (const name of CONTROL_SURFACE_CONTRACT_V1.skills.names) {
      expect(host).toContain(`\`${name}\``);
    }

    const legacyPointer = `${LEGACY_CODEX_SKILL_ROOT}/project-sop/SKILL.md`;
    for (const scanRoot of [
      "templates/codex-scaffold",
      ...maintainedLocales.map(
        (locale) => `templates/i18n/${locale}/codex-scaffold`,
      ),
    ]) {
      for (const path of filesBelow(resolve(root, scanRoot))) {
        const relative = path.slice(root.length + 1);
        if (relative.endsWith("project-sop/references/host-contract.md")) continue;
        expect(read(relative), relative).not.toContain(legacyPointer);
      }
    }
  });

  it("binds every lifecycle fixture id/outcome to the shipped command matrix", () => {
    const update = read("commands/sop-update.md");
    for (const [id, outcome] of Object.entries(
      CODEX_SKILL_LIFECYCLE_FIXTURE_BINDINGS,
    )) {
      expect(update).toContain(`| ${id} |`);
      expect(update).toContain(`\`${outcome}\``);
    }
  });

  it("keeps config template and public methodology on the real Phase 2 contract", () => {
    const config = read("templates/config.toml.tpl");
    expect(config).toContain("control_surface_schema = 2");
    expect(config).toContain("scope_drift_lines_threshold = 400");
    expect(config).toContain("[implement.claude]");
    expect(config).toContain("enabled = false");
    expect(config).toContain("validation_commands = []");
    for (const path of [
      "templates/docs-scaffold/methodology/project-delivery-sop.md",
      ...maintainedLocales.map(
        (locale) =>
          `templates/i18n/${locale}/docs-scaffold/methodology/project-delivery-sop.md`,
      ),
    ]) {
      const text = read(path);
      expect(text).toContain("/simplify");
      expect(text).toContain("$simplify");
      expect(text).toContain(
        ".agents/skills/simplify/references/contract.json",
      );
    }
    expect(
      read("templates/docs-scaffold/methodology/project-delivery-sop.md"),
    ).toContain(renderSimplifyReadableCriteria("en"));
    expect(
      read("templates/docs-scaffold/methodology/workflow-overview.md"),
    ).toContain(renderSimplifyReadableCriteria("en"));
    for (const locale of maintainedLocales) {
      expect(
        read(
          `templates/i18n/${locale}/docs-scaffold/methodology/project-delivery-sop.md`,
        ),
      ).toContain(renderSimplifyReadableCriteria(locale));
      expect(
        read(
          `templates/i18n/${locale}/docs-scaffold/methodology/workflow-overview.md`,
        ),
      ).toContain(renderSimplifyReadableCriteria(locale));
    }
  });

  it("has complete, sha-valid maintained-language mappings", () => {
    for (const locale of maintainedLocales) {
      const manifest = JSON.parse(
        read(`templates/i18n/${locale}/i18n-manifest.json`),
      ) as {
        files: Array<{
          source_path: string;
          source_sha: string;
          target_rel: string;
        }>;
      };
      for (const entry of manifest.files) {
        expect(existsSync(resolve(root, entry.source_path))).toBe(true);
        expect(existsSync(resolve(root, entry.target_rel))).toBe(true);
        expect(sha256(read(entry.source_path))).toBe(entry.source_sha);
      }
    }
  });
});
