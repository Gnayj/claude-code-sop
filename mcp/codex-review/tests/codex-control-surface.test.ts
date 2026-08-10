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
    .map((file) => [relative(path, file), sha256(readFileSync(file, "utf8"))] as [string, string])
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
      [...HOST_SURFACE_CONTRACT_V1.codex_skills.required_entries].sort(),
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
