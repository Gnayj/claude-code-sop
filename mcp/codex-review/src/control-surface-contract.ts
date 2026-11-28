// Single machine authority for the Phase 1 Codex/Claude flow and tier control surface.
// Checked-in Markdown/JSON artifacts are deterministic renders of this module.

export const CONTROL_SURFACE_SCHEMA_V1 = 1 as const;
export const CONTROL_SURFACE_CONTRACT_VERSION_V1 = 1 as const;
export const CONTROL_SURFACE_SCHEMA_V2 = 2 as const;
export const CONTROL_SURFACE_CONTRACT_VERSION_V2 = 2 as const;
export const MIN_CODEX_SKILL_HOST_VERSION = "0.145.0-alpha.2" as const;
export const CANONICAL_CODEX_SKILL_ROOT = ".agents/skills" as const;
export const LEGACY_CODEX_SKILL_ROOT = ".codex/skills" as const;

export const MAINTAINED_LANGUAGE_ALIASES = {
  "zh-CN": ["zh", "zh-CN", "zh_CN", "zh-Hans", "zh_Hans"],
  "de-DE": ["de", "de-DE", "de_DE"],
} as const;
export type MaintainedLocale = keyof typeof MAINTAINED_LANGUAGE_ALIASES;
export type RenderLocale = "en" | MaintainedLocale;
export type LanguageResolution =
  | { status: "valid"; canonical: string; maintained: boolean }
  | { status: "invalid" };

const LANGUAGE_TAG_PATTERN = /^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/;
const MAINTAINED_LANGUAGE_LOOKUP = new Map<string, MaintainedLocale>(
  Object.entries(MAINTAINED_LANGUAGE_ALIASES).flatMap(
    ([canonical, aliases]) =>
      aliases.map((alias) => [
        alias.replaceAll("_", "-").toLowerCase(),
        canonical as MaintainedLocale,
      ]),
  ),
);

/**
 * Single language-resolution authority for command contracts and lifecycle fixtures.
 * Known aliases canonicalize; valid unmaintained tags preserve the caller's trimmed bytes.
 */
export function resolveLanguage(
  value: string | undefined,
): LanguageResolution {
  const trimmed = value?.trim();
  if (!trimmed) return { status: "invalid" };
  const lookup = trimmed.replaceAll("_", "-").toLowerCase();
  if (lookup === "en") {
    return { status: "valid", canonical: "en", maintained: false };
  }
  const canonical = MAINTAINED_LANGUAGE_LOOKUP.get(lookup);
  if (canonical) {
    return { status: "valid", canonical, maintained: true };
  }
  if (!LANGUAGE_TAG_PATTERN.test(lookup)) return { status: "invalid" };
  return { status: "valid", canonical: trimmed, maintained: false };
}

export const CODEX_EFFORT_VALUES = [
  "",
  "minimal",
  "low",
  "medium",
  "high",
  "xhigh",
  "max",
  "ultra",
] as const;
export const CLAUDE_EFFORT_VALUES = [
  "",
  "low",
  "medium",
  "high",
  "xhigh",
  "max",
] as const;

export const GEMINI_EFFORT_VALUES = [
  "",
  "low",
  "medium",
  "high",
  "xhigh",
  "max",
] as const;

export const FLOW_VALUES = [
  "claude+claude",
  "claude+codex",
  "claude+gemini",
  "codex+codex",
  "codex+claude",
  "codex+gemini",
  "gemini+gemini",
  "gemini+codex",
  "gemini+claude",
] as const;
export type ControlSurfaceFlow = (typeof FLOW_VALUES)[number];

/** Symmetric driving-host flow write authority (design §3.5 D4). */
export const HOST_FLOW_MATRIX = {
  claude: ["claude+claude", "claude+codex", "claude+gemini"],
  codex: ["codex+codex", "codex+claude", "codex+gemini"],
  antigravity: ["gemini+gemini", "gemini+codex", "gemini+claude"],
} as const;

export const PHASE1_TIER_SCOPES = [
  "claude-review",
  "codex-review",
  "gemini-review",
  "codex-dispatch",
  "codex-default",
] as const;
export type Phase1TierScope = (typeof PHASE1_TIER_SCOPES)[number];

export const PHASE2_TIER_SCOPES = [
  ...PHASE1_TIER_SCOPES,
  "claude-implement",
] as const;
export type Phase2TierScope = (typeof PHASE2_TIER_SCOPES)[number];

export const CONTROL_SURFACE_CONTRACT_V1 = {
  schema_version: CONTROL_SURFACE_SCHEMA_V1,
  contract_version: CONTROL_SURFACE_CONTRACT_VERSION_V1,
  actions: ["status", "stamp-schema-v1", "set-flow", "set-tier"] as const,
  mutation_gate: {
    implicit: "read-only",
    explicit: "tool-only",
    shell_fallback: false,
    manual_toml_fallback: false,
  },
  host_flow_matrix: HOST_FLOW_MATRIX,
  flows: {
    "claude+claude": {
      entrypoint: "claude-command",
      design_owner: "claude",
      implement_owner: "claude",
      codex_implement_enabled: false,
    },
    "claude+codex": {
      entrypoint: "claude-command",
      design_owner: "claude",
      implement_owner: "codex",
      codex_implement_enabled: true,
    },
    "claude+gemini": {
      entrypoint: "claude-command",
      design_owner: "claude",
      implement_owner: "gemini",
      codex_implement_enabled: "unchanged",
      delivery: "manual relay",
    },
    "codex+codex": {
      entrypoint: "codex-skill",
      design_owner: "codex",
      implement_owner: "codex",
      codex_implement_enabled: "unchanged",
    },
    "codex+claude": {
      entrypoint: "codex-skill",
      design_owner: "codex",
      implement_owner: "claude",
      codex_implement_enabled: "unchanged",
      delivery: "manual relay",
    },
    "codex+gemini": {
      entrypoint: "codex-skill",
      design_owner: "codex",
      implement_owner: "gemini",
      codex_implement_enabled: "unchanged",
      delivery: "manual relay",
    },
    "gemini+gemini": {
      entrypoint: "antigravity-skill",
      design_owner: "gemini",
      implement_owner: "gemini",
      codex_implement_enabled: "unchanged",
    },
    "gemini+codex": {
      entrypoint: "antigravity-skill",
      design_owner: "gemini",
      implement_owner: "codex",
      codex_implement_enabled: "unchanged",
      delivery: "manual relay",
    },
    "gemini+claude": {
      entrypoint: "antigravity-skill",
      design_owner: "gemini",
      implement_owner: "claude",
      codex_implement_enabled: "unchanged",
      delivery: "manual relay",
    },
  },
  tiers: {
    "claude-review": {
      section: "review.claude",
      keys: ["backend", "model", "effort"],
      effort_values: CLAUDE_EFFORT_VALUES,
    },
    "codex-review": {
      section: "review.codex",
      keys: ["model", "effort"],
      effort_values: CODEX_EFFORT_VALUES,
    },
    "gemini-review": {
      section: "review.gemini",
      keys: ["backend", "model", "effort"],
      effort_values: GEMINI_EFFORT_VALUES,
    },
    "codex-dispatch": {
      section: "implement",
      keys: ["model", "effort"],
      effort_values: CODEX_EFFORT_VALUES,
    },
    "codex-default": {
      section: "codex",
      keys: ["default_model", "default_effort"],
      effort_values: CODEX_EFFORT_VALUES,
    },
  },
  host_model_control: "/model",
  skills: {
    canonical_root: CANONICAL_CODEX_SKILL_ROOT,
    legacy_root: LEGACY_CODEX_SKILL_ROOT,
    minimum_codex_cli: MIN_CODEX_SKILL_HOST_VERSION,
    names: ["project-sop", "handoff", "simplify", "sop-flow", "sop-tier"],
    legacy_migration: "pristine-only",
    rollback_flag: "--rollback-codex-skills",
  },
} as const;

export const CLAUDE_IMPLEMENT_DEFAULTS_V2 = {
  enabled: false,
  backend: "cli",
  model: "opus",
  effort: "max",
  cli_path: "",
  timeout_seconds: 900,
  max_output_bytes: 1_048_576,
  max_budget_usd: 5,
  supported_version_range: ">=2.1.220 <2.2.0",
  allow_uncertified_version: false,
  max_dispatches_per_design: 3,
  max_cumulative_wall_seconds: 3_600,
  max_cumulative_budget_usd: 20,
  max_daily_budget_usd: 50,
  validation_commands: [] as readonly (readonly string[])[],
  validation_definition_paths: [] as readonly string[],
  validation_additive_test_globs: [] as readonly string[],
  allow_advisory_apply: false,
} as const;

export const CLAUDE_IMPLEMENT_AGENT_MUTABLE_KEYS = [
  "model",
  "effort",
  "timeout_seconds",
  "max_output_bytes",
  "max_budget_usd",
  "max_dispatches_per_design",
  "max_cumulative_wall_seconds",
  "max_cumulative_budget_usd",
  "max_daily_budget_usd",
] as const;

export const CLAUDE_IMPLEMENT_SHRINK_ONLY_KEYS = [
  "timeout_seconds",
  "max_output_bytes",
  "max_budget_usd",
  "max_dispatches_per_design",
  "max_cumulative_wall_seconds",
  "max_cumulative_budget_usd",
  "max_daily_budget_usd",
] as const;

export const CONTROL_SURFACE_CONTRACT_V2 = {
  ...CONTROL_SURFACE_CONTRACT_V1,
  schema_version: CONTROL_SURFACE_SCHEMA_V2,
  contract_version: CONTROL_SURFACE_CONTRACT_VERSION_V2,
  actions: [
    ...CONTROL_SURFACE_CONTRACT_V1.actions,
    "migrate-schema-v2",
    "rollback-schema-v1",
    "disable-claude-implement",
  ] as const,
  flows: {
    ...CONTROL_SURFACE_CONTRACT_V1.flows,
    "codex+claude": {
      ...CONTROL_SURFACE_CONTRACT_V1.flows["codex+claude"],
      delivery: "claude_implement proposal",
      claude_implement_enable: "operator-only",
    },
  },
  tiers: {
    ...CONTROL_SURFACE_CONTRACT_V1.tiers,
    "claude-implement": {
      section: "implement.claude",
      keys: CLAUDE_IMPLEMENT_AGENT_MUTABLE_KEYS,
      shrink_only: CLAUDE_IMPLEMENT_SHRINK_ONLY_KEYS,
      effort_values: CLAUDE_EFFORT_VALUES,
    },
  },
  claude_implement: {
    tool: "claude_implement",
    exact_gate: {
      control_surface_schema: 2,
      design_owner: "codex",
      implement_owner: "claude",
      enabled: true,
    },
    enable: "operator-only",
    disable_action: "disable-claude-implement",
    backend: "cli",
    tools: ["Read", "Edit", "Write"],
    defaults: CLAUDE_IMPLEMENT_DEFAULTS_V2,
  },
} as const;

export const HOST_SURFACE_SCHEMA_V1 = 1 as const;
export const HOST_SURFACE_CONTRACT_VERSION_V1 = 1 as const;
export const MIN_CODEX_PLUGIN_HOST_VERSION = "0.157.1" as const;
const HOST_SURFACE_SIMPLIFY_DIVERGENCE =
  "Claude /simplify is host-implemented; consumer edits to SOP §5.A can change only the Claude-side guidance, while the Codex skill always reads its machine JSON." as const;

export type HostSurfacePolicy =
  | "managed-dual"
  | "host-native-equivalent"
  | "host-only";
export type HostSurfaceHost = "claude" | "codex" | "antigravity";
export type HostSurfaceEntryKind = "skill" | "command" | "builtin";
export type HostSurfaceActivation = "automatic" | "explicit";
export type HostSurfaceArtifactOwnership = "ccsop" | "host";

export interface HostSurfaceSpec {
  host: HostSurfaceHost;
  entry_kind: HostSurfaceEntryKind;
  artifact_ownership: HostSurfaceArtifactOwnership;
  activation: HostSurfaceActivation;
  artifact?: string;
  literal_token?: string;
}

export interface HostSurfaceSharedContract {
  kind: "artifacts" | "repository-path" | "machine-contract" | "control-surface";
  artifacts: readonly string[];
  machine_constant?: string;
  tool?: string;
  required_control_surface_contract_version?: number;
}

export interface HostSurfaceCapability {
  id: string;
  policy: HostSurfacePolicy;
  surfaces: Partial<Record<HostSurfaceHost, HostSurfaceSpec>>;
  shared_contract: HostSurfaceSharedContract | null;
  rationale?: string;
  follow_up?: string;
  divergence_residual?: string;
}

/**
 * Independent machine authority for the user-facing Claude/Codex entry map.
 * This version domain intentionally does not change the config mutation handshake above.
 */
export const HOST_SURFACE_CONTRACT_V1 = {
  schema_version: HOST_SURFACE_SCHEMA_V1,
  contract_version: HOST_SURFACE_CONTRACT_VERSION_V1,
  required_control_surface_contract_version:
    CONTROL_SURFACE_CONTRACT_VERSION_V2,
  codex_skills: {
    canonical_root: CANONICAL_CODEX_SKILL_ROOT,
    legacy_root: LEGACY_CODEX_SKILL_ROOT,
    minimum_codex_cli: MIN_CODEX_SKILL_HOST_VERSION,
    required_entries: [...CONTROL_SURFACE_CONTRACT_V1.skills.names],
  },
  codex_plugin: {
    minimum_codex_cli: MIN_CODEX_PLUGIN_HOST_VERSION,
    manifest: ".codex-plugin/plugin.json",
    skills_root: "codex-skills",
    required_entries: ["sop-init", "sop-update", "sop-lang"],
    unsupported_status: "native-plugin-host-unsupported",
  },
  antigravity_plugin: {
    manifest: ".antigravity-plugin/plugin.json",
    skills_root: "antigravity-skills",
    required_entries: ["sop-init", "sop-update", "sop-lang"],
    mcp_plugin_dir: ".agents/plugins/ccsop-review",
    mcp_provenance: ".ccsop/antigravity-mcp.json",
    mcp_bind_command: "--bind-antigravity-mcp",
  },
  host_flow_matrix: HOST_FLOW_MATRIX,
  claude_plugin_namespace: {
    logical_prefix: "/",
    installed_prefix: "/ccsop:",
    relationship: "host-display-equivalent",
  },
  capabilities: [
    {
      id: "project-sop",
      policy: "managed-dual",
      surfaces: {
        claude: {
          host: "claude",
          entry_kind: "skill",
          artifact_ownership: "ccsop",
          activation: "automatic",
          artifact: "skills/project-sop/SKILL.md",
        },
        codex: {
          host: "codex",
          entry_kind: "skill",
          artifact_ownership: "ccsop",
          activation: "explicit",
          artifact: "templates/codex-scaffold/skills/project-sop/SKILL.md",
        },
        antigravity: {
          host: "antigravity",
          entry_kind: "skill",
          artifact_ownership: "ccsop",
          activation: "explicit",
          artifact: "templates/codex-scaffold/skills/project-sop/SKILL.md",
        },
      },
      shared_contract: {
        kind: "artifacts",
        artifacts: [
          "templates/docs-scaffold/methodology/project-delivery-sop.md",
          "templates/docs-scaffold/methodology/claude-code-sop-collaboration.md",
          "templates/docs-scaffold/methodology/workflow-overview.md",
        ],
      },
    },
    {
      id: "handoff",
      policy: "managed-dual",
      surfaces: {
        claude: {
          host: "claude",
          entry_kind: "skill",
          artifact_ownership: "ccsop",
          activation: "explicit",
          artifact: "skills/handoff/SKILL.md",
        },
        codex: {
          host: "codex",
          entry_kind: "skill",
          artifact_ownership: "ccsop",
          activation: "explicit",
          artifact: "templates/codex-scaffold/skills/handoff/SKILL.md",
        },
        antigravity: {
          host: "antigravity",
          entry_kind: "skill",
          artifact_ownership: "ccsop",
          activation: "explicit",
          artifact: "templates/codex-scaffold/skills/handoff/SKILL.md",
        },
      },
      shared_contract: {
        kind: "repository-path",
        artifacts: ["docs/records/current.md"],
      },
    },
    {
      id: "simplify",
      policy: "host-native-equivalent",
      surfaces: {
        claude: {
          host: "claude",
          entry_kind: "builtin",
          artifact_ownership: "host",
          activation: "explicit",
          literal_token: "/simplify",
        },
        codex: {
          host: "codex",
          entry_kind: "skill",
          artifact_ownership: "ccsop",
          activation: "explicit",
          artifact: "templates/codex-scaffold/skills/simplify/SKILL.md",
        },
        antigravity: {
          host: "antigravity",
          entry_kind: "skill",
          artifact_ownership: "ccsop",
          activation: "explicit",
          artifact: "templates/codex-scaffold/skills/simplify/SKILL.md",
        },
      },
      shared_contract: {
        kind: "machine-contract",
        artifacts: [
          "templates/codex-scaffold/skills/simplify/references/contract.json",
          "templates/docs-scaffold/methodology/project-delivery-sop.md",
        ],
        machine_constant: "SIMPLIFY_CONTRACT_V2",
      },
      divergence_residual: HOST_SURFACE_SIMPLIFY_DIVERGENCE,
    },
    {
      id: "sop-flow",
      policy: "managed-dual",
      surfaces: {
        claude: {
          host: "claude",
          entry_kind: "command",
          artifact_ownership: "ccsop",
          activation: "explicit",
          artifact: "commands/sop-flow.md",
        },
        codex: {
          host: "codex",
          entry_kind: "skill",
          artifact_ownership: "ccsop",
          activation: "explicit",
          artifact: "templates/codex-scaffold/skills/sop-flow/SKILL.md",
        },
        antigravity: {
          host: "antigravity",
          entry_kind: "skill",
          artifact_ownership: "ccsop",
          activation: "explicit",
          artifact: "templates/codex-scaffold/skills/sop-flow/SKILL.md",
        },
      },
      shared_contract: {
        kind: "control-surface",
        artifacts: ["templates/control-surface/flow-contract.md"],
        tool: "ccsop_configure",
        required_control_surface_contract_version:
          CONTROL_SURFACE_CONTRACT_VERSION_V2,
      },
    },
    {
      id: "sop-tier",
      policy: "managed-dual",
      surfaces: {
        claude: {
          host: "claude",
          entry_kind: "command",
          artifact_ownership: "ccsop",
          activation: "explicit",
          artifact: "commands/sop-tier.md",
        },
        codex: {
          host: "codex",
          entry_kind: "skill",
          artifact_ownership: "ccsop",
          activation: "explicit",
          artifact: "templates/codex-scaffold/skills/sop-tier/SKILL.md",
        },
        antigravity: {
          host: "antigravity",
          entry_kind: "skill",
          artifact_ownership: "ccsop",
          activation: "explicit",
          artifact: "templates/codex-scaffold/skills/sop-tier/SKILL.md",
        },
      },
      shared_contract: {
        kind: "control-surface",
        artifacts: ["templates/control-surface/tier-contract.md"],
        tool: "ccsop_configure",
        required_control_surface_contract_version:
          CONTROL_SURFACE_CONTRACT_VERSION_V2,
      },
    },
    {
      id: "sop-init",
      policy: "managed-dual",
      surfaces: {
        claude: {
          host: "claude",
          entry_kind: "command",
          artifact_ownership: "ccsop",
          activation: "explicit",
          artifact: "commands/sop-init.md",
        },
        codex: {
          host: "codex",
          entry_kind: "skill",
          artifact_ownership: "ccsop",
          activation: "explicit",
          artifact: "codex-skills/sop-init/SKILL.md",
        },
        antigravity: {
          host: "antigravity",
          entry_kind: "skill",
          artifact_ownership: "ccsop",
          activation: "explicit",
          artifact: "antigravity-skills/sop-init/SKILL.md",
        },
      },
      shared_contract: {
        kind: "artifacts",
        artifacts: [
          "commands/sop-init.md",
          "codex-skills/references/lifecycle.md",
          "antigravity-skills/references/lifecycle.md",
        ],
      },
    },
    {
      id: "sop-update",
      policy: "managed-dual",
      surfaces: {
        claude: {
          host: "claude",
          entry_kind: "command",
          artifact_ownership: "ccsop",
          activation: "explicit",
          artifact: "commands/sop-update.md",
        },
        codex: {
          host: "codex",
          entry_kind: "skill",
          artifact_ownership: "ccsop",
          activation: "explicit",
          artifact: "codex-skills/sop-update/SKILL.md",
        },
        antigravity: {
          host: "antigravity",
          entry_kind: "skill",
          artifact_ownership: "ccsop",
          activation: "explicit",
          artifact: "antigravity-skills/sop-update/SKILL.md",
        },
      },
      shared_contract: {
        kind: "artifacts",
        artifacts: [
          "commands/sop-update.md",
          "codex-skills/references/lifecycle.md",
          "antigravity-skills/references/lifecycle.md",
        ],
      },
    },
    {
      id: "sop-lang",
      policy: "managed-dual",
      surfaces: {
        claude: {
          host: "claude",
          entry_kind: "command",
          artifact_ownership: "ccsop",
          activation: "explicit",
          artifact: "commands/sop-lang.md",
        },
        codex: {
          host: "codex",
          entry_kind: "skill",
          artifact_ownership: "ccsop",
          activation: "explicit",
          artifact: "codex-skills/sop-lang/SKILL.md",
        },
        antigravity: {
          host: "antigravity",
          entry_kind: "skill",
          artifact_ownership: "ccsop",
          activation: "explicit",
          artifact: "antigravity-skills/sop-lang/SKILL.md",
        },
      },
      shared_contract: {
        kind: "artifacts",
        artifacts: [
          "commands/sop-lang.md",
          "codex-skills/references/lifecycle.md",
          "antigravity-skills/references/lifecycle.md",
        ],
      },
    },
  ] satisfies readonly HostSurfaceCapability[],
} as const;

export interface DerivedHostInvocation {
  entry_id: string;
  logical_token: string;
  activation: HostSurfaceActivation;
}

function skillEntryId(artifact: string): string {
  const match = artifact.match(/(?:^|\/)([^/]+)\/SKILL\.md$/);
  if (!match?.[1]) throw new Error(`invalid skill artifact path: ${artifact}`);
  return match[1];
}

function commandEntryId(artifact: string): string {
  const match = artifact.match(/(?:^|\/)([^/]+)\.md$/);
  if (!match?.[1]) throw new Error(`invalid command artifact path: ${artifact}`);
  return match[1];
}

function invocationPrefix(host: HostSurfaceHost): "/" | "$" {
  return host === "codex" ? "$" : "/";
}

/** Derive host-native UX from the artifact identity; only host-owned built-ins may use literals. */
export function deriveHostSurfaceInvocation(
  surface: HostSurfaceSpec,
): DerivedHostInvocation {
  const prefix = invocationPrefix(surface.host);
  if (surface.entry_kind === "builtin") {
    if (surface.artifact_ownership !== "host") {
      throw new Error("host built-ins require host ownership");
    }
    if (surface.artifact !== undefined) {
      throw new Error("host built-ins cannot declare a ccsop artifact");
    }
    if (!surface.literal_token) {
      throw new Error("host built-ins require a literal token");
    }
    if (!surface.literal_token.startsWith(prefix)) {
      throw new Error("host built-ins require a host-prefixed literal token");
    }
    return {
      entry_id: surface.literal_token.replace(/^[/\$]/, ""),
      logical_token: surface.literal_token,
      activation: surface.activation,
    };
  }
  if (surface.artifact_ownership !== "ccsop" || !surface.artifact) {
    throw new Error("managed surfaces require a ccsop artifact");
  }
  if (
    (surface.host === "codex" || surface.host === "antigravity") &&
    surface.entry_kind === "command"
  ) {
    const hostLabel = surface.host === "codex" ? "Codex" : "Antigravity";
    throw new Error(`${hostLabel} managed surfaces must use skill artifacts`);
  }
  const entryId =
    surface.entry_kind === "skill"
      ? skillEntryId(surface.artifact)
      : commandEntryId(surface.artifact);
  return {
    entry_id: entryId,
    logical_token:
      surface.activation === "automatic" ? entryId : `${prefix}${entryId}`,
    activation: surface.activation,
  };
}

export const SIMPLIFY_CONTRACT_V1 = {
  schema_version: 1,
  base_ref: "main",
  line_threshold: 30,
  code_suffixes: [".go", ".vue", ".ts", ".tsx", ".js", ".py", ".sh"],
  diff_segments: ["committed", "staged", "unstaged", "untracked"],
  corners: ["reuse", "quality", "efficiency", "coverage"],
  implicit_mode: "diagnose-only",
  explicit_mode: "diagnose-fix-retest",
} as const;

/** Task-target baseline; V1 remains recognizable for already-installed legacy routes. */
export const SIMPLIFY_CONTRACT_V2 = {
  schema_version: 2,
  base_ref_source: "task.review-base-ref",
  base_sha_source: "task.review-base-sha",
  legacy_target_skip_status:
    "simplify skipped: V1 does not support the existing target",
  line_threshold: SIMPLIFY_CONTRACT_V1.line_threshold,
  code_suffixes: SIMPLIFY_CONTRACT_V1.code_suffixes,
  diff_segments: SIMPLIFY_CONTRACT_V1.diff_segments,
  corners: SIMPLIFY_CONTRACT_V1.corners,
  implicit_mode: SIMPLIFY_CONTRACT_V1.implicit_mode,
  explicit_mode: SIMPLIFY_CONTRACT_V1.explicit_mode,
} as const;

/** Stable row/status tokens binding the model-executed lifecycle matrix to its temp-repo suite. */
export const CODEX_SKILL_LIFECYCLE_FIXTURE_BINDINGS = {
  C1: "skipped (Codex not in use)",
  C2: "host-gate-conflict",
  C3: "legacy-backup+canonical-publish",
  C4: "legacy-skill-unknown-provenance",
  C5: "legacy-skill-migration-conflict",
  C6: "legacy-canonical-divergence",
  C7: "canonical-pristine-update",
  C8: "preserved (consumer-owned)",
  C9: "rolled-back",
  C10: "up-to-date",
  C11: "unfinished (scoped)",
  C12: "canonical-absent",
  C13: "canonical-language-update",
  C14: "canonical-language-preserved",
  C15: "canonical-language-up-to-date",
} as const;

export function renderSimplifyContract(): typeof SIMPLIFY_CONTRACT_V2 {
  return SIMPLIFY_CONTRACT_V2;
}

export function renderSimplifyReadableCriteria(
  locale: RenderLocale,
): string {
  const contract = SIMPLIFY_CONTRACT_V2;
  const suffixes = contract.code_suffixes
    .map((suffix) => `\`${suffix}\``)
    .join(", ");
  const segments = contract.diff_segments.join(" + ");
  switch (locale) {
    case "zh-CN":
      return [
        `- code 路径 allowlist：${suffixes}；`,
        `- 以任务 \`review-base-ref\` / \`review-base-sha\` 对应目标的 merge-base 为基线，${segments} diff 中 allowlist code 的 add+del 合计达到 \`${contract.line_threshold}\` 行时触发；`,
        `- 仅纯文档/SOP/typo、无允许后缀或 allowlist code 未达阈值时为 \`EXEMPT\`；缺失/无效基线、非 git、detached HEAD、未知或混装契约须报告前置条件失败。`,
        `- 旧 V1 的既有非 main 路由使用固定标记 \`${contract.legacy_target_skip_status}\`；按 SOP §9.A 保留完整目标证据，不标 \`EXEMPT\`。`,
      ].join("\n");
    case "de-DE":
      return [
        `- Allowlist für Codepfade: ${suffixes}.`,
        `- Auslösen, sobald die Summe aus hinzugefügten und entfernten Zeilen des erlaubten Codes im Diff aus ${segments} gegen die merge-base des Aufgabenziels \`review-base-ref\` / \`review-base-sha\` insgesamt \`${contract.line_threshold}\` erreicht.`,
        `- \`EXEMPT\` gilt nur für Dokumentations-/SOP-/Tippfehleränderungen, fehlende erlaubte Suffixe oder Code unter dem Schwellenwert; fehlende/ungültige Basis, Nicht-Git, detached HEAD sowie unbekannte oder gemischte Verträge sind fehlgeschlagene Vorbedingungen.`,
        `- Bestehende Nicht-main-Routen mit V1 verwenden exakt \`${contract.legacy_target_skip_status}\`; vollständige Zielnachweise gemäß SOP §9.A bleiben Pflicht, kein \`EXEMPT\`.`,
      ].join("\n");
    case "en":
      return [
        `- Code-path allowlist: ${suffixes}.`,
        `- Trigger when allowlisted code reaches \`${contract.line_threshold}\` total add+del lines across the ${segments} diff against the merge-base of the task target \`review-base-ref\` / \`review-base-sha\`.`,
        `- \`EXEMPT\` applies only to docs/SOP/typo changes, no eligible suffix, or code below the threshold; missing/invalid baselines, non-Git, detached HEAD, and unknown or mixed contracts are failed preconditions.`,
        `- Existing non-main routes on V1 use exactly \`${contract.legacy_target_skip_status}\`; retain full target evidence under SOP §9.A, never report \`EXEMPT\`.`,
      ].join("\n");
    default:
      return assertNeverLocale(locale);
  }
}

interface ParsedSemver {
  major: number;
  minor: number;
  patch: number;
  prerelease: Array<number | string>;
  normalized: string;
}

export type CodexSkillHostVersionResult =
  | { status: "supported"; version: string }
  | { status: "below-minimum"; version: string }
  | { status: "missing" | "unparseable" };

function parseSemverFromText(text: string): ParsedSemver | null {
  const match = text.match(
    /(?:^|[^0-9])v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z.-]+)?(?:$|[^0-9A-Za-z.+-])/,
  );
  if (!match) return null;
  const prerelease = match[4]
    ? match[4].split(".").map((part) => (/^\d+$/.test(part) ? Number(part) : part))
    : [];
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease,
    normalized: `${match[1]}.${match[2]}.${match[3]}${match[4] ? `-${match[4]}` : ""}`,
  };
}

function compareSemver(left: ParsedSemver, right: ParsedSemver): number {
  for (const key of ["major", "minor", "patch"] as const) {
    if (left[key] !== right[key]) return left[key] < right[key] ? -1 : 1;
  }
  if (left.prerelease.length === 0 || right.prerelease.length === 0) {
    if (left.prerelease.length === right.prerelease.length) return 0;
    return left.prerelease.length === 0 ? 1 : -1;
  }
  const length = Math.max(left.prerelease.length, right.prerelease.length);
  for (let i = 0; i < length; i++) {
    const l = left.prerelease[i];
    const r = right.prerelease[i];
    if (l === undefined || r === undefined) {
      if (l === r) return 0;
      return l === undefined ? -1 : 1;
    }
    if (l === r) continue;
    if (typeof l === "number" && typeof r === "string") return -1;
    if (typeof l === "string" && typeof r === "number") return 1;
    return l < r ? -1 : 1;
  }
  return 0;
}

/**
 * Deterministic host gate shared by lifecycle fixtures. Missing/unparseable output is distinct
 * from a known-old CLI so callers can report the right preserve-only conflict.
 */
export function classifyCodexSkillHostVersion(
  versionOutput: string | undefined,
): CodexSkillHostVersionResult {
  if (versionOutput === undefined || versionOutput.trim() === "") {
    return { status: "missing" };
  }
  const observed = parseSemverFromText(versionOutput);
  const minimum = parseSemverFromText(MIN_CODEX_SKILL_HOST_VERSION);
  if (!observed || !minimum) return { status: "unparseable" };
  return compareSemver(observed, minimum) >= 0
    ? { status: "supported", version: observed.normalized }
    : { status: "below-minimum", version: observed.normalized };
}

function renderLines(lines: readonly string[]): string {
  return `${lines.join("\n")}\n`;
}

function assertNeverLocale(locale: never): never {
  throw new Error(`unsupported render locale: ${String(locale)}`);
}

export function renderFlowContract(locale: RenderLocale): string {
  switch (locale) {
    case "zh-CN":
      return renderLines([
        "# ccsop flow contract v2",
        "",
        "- Claude 命令入口（`/sop-flow`）只接受 `claude+claude` / `claude+codex` / `claude+gemini`。",
        "- Codex skill 入口（`$sop-flow`）只接受 `codex+codex` / `codex+claude` / `codex+gemini`。",
        "- Antigravity skill 入口（`/sop-flow`）只接受 `gemini+gemini` / `gemini+codex` / `gemini+claude`；若宿主身份无法唯一判定则只读零写拒绝。",
        "- 空参和隐式触发只读；显式 set 必须调用 `ccsop_configure`。",
        "- tool 缺失、旧 bridge 或未重启：零写并提示 `/mcp` 重连/重启。",
        "- invalid config 的 status 返回 error/raw owners；显式 set 仅在 whole-config 校验通过时修目标键，否则零写。",
        "- schema=1 保持 Phase 1：`codex+claude` delivery 为 `manual relay`，flow/Codex/Gemini tier 仍可用。",
        "- schema=2 且 bridge catalog 含 `claude_implement` 时，`codex+claude` 可使用 proposal adapter；flow 永不自动 enable。",
        "- implement owner 变化会原子强制 `[implement.claude].enabled=false`；重新 enable 只能由 operator 在 agent session 外完成。",
        "- flow/tier action 禁止 shell 或手改 TOML fallback；schema 迁移/回滚只调用 server-fixed action。",
        "- reviewer 可选 codex|claude|manual|deepseek|gemini。未显式覆盖时 gemini owner 默认对侧 reviewer 为 codex；manual/deepseek/gemini 显式覆盖所有阶段（含旧 fix），撤销覆盖后按 code 阶段重新派生，切换保留审计。",
        "- 独立的 operator TOML 入口支持 [review].provider 与 [review.deepseek]；status 展示 review_deepseek 与 review_gemini，flow/tier 写入保留它们。",
      ]);
    case "de-DE":
      return renderLines([
        "# ccsop flow contract v2",
        "",
        "- Der Claude-Befehl (`/sop-flow`) akzeptiert nur `claude+claude` / `claude+codex` / `claude+gemini`.",
        "- Der Codex-Skill (`$sop-flow`) akzeptiert nur `codex+codex` / `codex+claude` / `codex+gemini`.",
        "- Der Antigravity-Skill (`/sop-flow`) akzeptiert nur `gemini+gemini` / `gemini+codex` / `gemini+claude`; bei unklarer Host-Identität bleibt er schreibgeschützt mit null Schreibvorgängen.",
        "- Leere Argumente und implizite Aufrufe sind schreibgeschützt; explizites Setzen ruft `ccsop_configure` auf.",
        "- Eine fehlende, alte oder nicht neu gestartete Bridge führt zu null Schreibvorgängen und einem Hinweis zum erneuten Verbinden über `/mcp`.",
        "- Der Status einer ungültigen Konfiguration liefert Fehler/Rohwerte der Owner; explizites Setzen repariert Zielschlüssel nur nach erfolgreicher Gesamtvalidierung, andernfalls gibt es null Schreibvorgänge.",
        "- Schema 1 erhält Phase 1: `codex+claude` verwendet `manual relay`; Flow-, Codex- und Gemini-Tiers bleiben nutzbar.",
        "- Mit Schema 2 und `claude_implement` im Bridge-Katalog kann `codex+claude` den Proposal-Adapter verwenden; der Flow aktiviert ihn nie automatisch.",
        "- Ein Wechsel des Implementierungs-Owners erzwingt atomar `[implement.claude].enabled=false`; nur ein Operator außerhalb der Agent-Session darf ihn wieder aktivieren.",
        "- Shell-/manuelle-TOML-Fallbacks für Flow-/Tier-Aktionen sind verboten; Schema-Migration und Rollback verwenden ausschließlich serverseitig festgelegte Aktionen.",
        "- Reviewer: codex|claude|manual|deepseek|gemini. Ohne Override leitet ein Gemini-Owner standardmäßig codex als Reviewer ab; manual/deepseek/gemini überschreiben alle Phasen (inkl. bestehender Fix-Reviewer); beim Entfernen wird der Code-Reviewer neu abgeleitet und das Audit bleibt erhalten.",
        "- Der separate Operator-TOML-Zugang unterstützt [review].provider und [review.deepseek]; Status zeigt review_deepseek und review_gemini, Flow-/Tier-Änderungen erhalten diese Werte.",
      ]);
    case "en":
      return renderLines([
        "# ccsop flow contract v2",
        "",
        "- The Claude command (`/sop-flow`) accepts only `claude+claude` / `claude+codex` / `claude+gemini`.",
        "- The Codex skill (`$sop-flow`) accepts only `codex+codex` / `codex+claude` / `codex+gemini`.",
        "- The Antigravity skill (`/sop-flow`) accepts only `gemini+gemini` / `gemini+codex` / `gemini+claude`; when host identity cannot be determined unambiguously it stays read-only with zero writes.",
        "- Empty arguments and implicit triggers are read-only; explicit sets call `ccsop_configure`.",
        "- A missing, old, or unrestarted bridge causes zero writes and `/mcp` reconnect guidance.",
        "- Invalid-config status returns the error/raw owners; explicit set repairs target keys only when whole-config validation passes, otherwise zero writes.",
        "- Schema 1 preserves Phase 1: `codex+claude` is manual relay and flow/Codex/Gemini tiers remain usable.",
        "- With schema 2 and `claude_implement` in the bridge catalog, `codex+claude` can use the proposal adapter; flow never auto-enables it.",
        "- Changing implement owner atomically forces `[implement.claude].enabled=false`; only an operator outside the agent session may re-enable it.",
        "- Shell/manual-TOML fallbacks for flow/tier actions are forbidden; schema migration and rollback use server-fixed actions only.",
        "- Reviewers: codex|claude|manual|deepseek|gemini. Without an override, a Gemini owner defaults to codex review; manual/deepseek/gemini override every stage (including existing fix reviewers); removing an override re-derives the code reviewer and preserves audit history.",
        "- A separate operator TOML path supports [review].provider and [review.deepseek]; status shows review_deepseek and review_gemini, and flow/tier mutations preserve them.",
      ]);
    default:
      return assertNeverLocale(locale);
  }
}

export function renderTierContract(locale: RenderLocale): string {
  switch (locale) {
    case "zh-CN":
      return renderLines([
        "# ccsop tier contract v2",
        "",
        "- DeepSeek 通过独立 operator `[review.deepseek]` 配置；status 的 `review_deepseek` 展示 model/effort/context_window/max_tokens/timeout_seconds。没有 deepseek-review set-tier scope；现有 `review` scope 仍只控制 Codex。",
        "- `claude-review` → `[review.claude] backend/model/effort`。",
        "- `codex-review` → `[review.codex] model/effort`。",
        "- `gemini-review` → `[review.gemini] backend/model/effort`（默认 `backend=\"cli\"` 走 Antigravity 订阅，严禁静默回退付费 API；effort 域为 `\"\"|low|medium|high|xhigh|max`；`cli_path`/`key_env`/`max_tokens`/`timeout_seconds`/`context_window` 为 operator-only）。",
        "- `codex-dispatch` → `[implement] model/effort`（只控制 `codex_implement`）。",
        "- `codex-default` → `[codex] default_model/default_effort`。",
        "- Codex effort 值为 `\"\"|minimal|low|medium|high|xhigh|max|ultra`；`max`、`ultra` 依赖具体模型，由 Codex host 在调用时校验实际 model/effort 组合。",
        "- 升级插件并重连 bridge 后才选择 `ultra`；原有模型、档位和分工保持不变。`/sop-update` 同步项目内技能和说明；新版 bridge 已支持新值，但遵循旧技能的 agent 可能需要先同步。调用不兼容时显式报错，不自动降档。",
        "- 回退旧 bundle 前，通过 set-tier 将上述三个 Codex scope 中所有 `ultra` 改为旧版支持值并确认 config 有效。已回退时，单个无效档位可在全量校验通过后修复；多个无效档位会零写拒绝，应临时恢复兼容 bridge 修复全部 scope，或恢复已验证的配置备份，不手写 TOML。",
        "- schema=2 新增 `claude-implement` → `[implement.claude]` model/effort 与 shrink-only timeout/output/budget/ledger cap。",
        "- backend/cli_path/version override/validation/additive globs/advisory apply/enabled（`claude-implement`）及 Gemini operator 键全部 operator-only，tool 拒绝。",
        "- 当前宿主（Claude / Codex / Antigravity）session 自身模型/effort 用各自内置 `/model`。",
        "- 空参和隐式触发只读；显式 set 必须调用 `ccsop_configure`。",
        "- invalid config 的 status 返回 error/raw tiers；显式 set 仅在 whole-config 校验通过时修目标键，否则零写。",
        "- schema=1 继续拒绝 `claude-implement`；schema=2 还要求 catalog 中真实存在 `claude_implement`。",
      ]);
    case "de-DE":
      return renderLines([
        "# ccsop tier contract v2",
        "",
        "- DeepSeek wird separat durch den Operator in `[review.deepseek]` konfiguriert; `review_deepseek` im Status zeigt model/effort/context_window/max_tokens/timeout_seconds. Kein deepseek-review set-tier-Scope; `review` steuert weiterhin nur Codex.",
        "- `claude-review` → `[review.claude] backend/model/effort`.",
        "- `codex-review` → `[review.codex] model/effort`.",
        "- `gemini-review` → `[review.gemini] backend/model/effort` (Standard `backend=\"cli\"` nutzt das Antigravity-Abo, niemals stilles Zurückfallen auf kostenpflichtige API; Aufwandswerte `\"\"|low|medium|high|xhigh|max`; `cli_path`/`key_env`/`max_tokens`/`timeout_seconds`/`context_window` sind operator-only).",
        "- `codex-dispatch` → `[implement] model/effort` (steuert nur `codex_implement`).",
        "- `codex-default` → `[codex] default_model/default_effort`.",
        "- Codex-Aufwandswerte sind `\"\"|minimal|low|medium|high|xhigh|max|ultra`; `max` und `ultra` sind modellabhängig und der Codex-Host validiert die tatsächliche model/effort-Kombination beim Aufruf.",
        "- Vor der Auswahl von `ultra` das Plugin aktualisieren und die Bridge neu verbinden. Vorhandene Modelle, Aufwandswerte und Zuständigkeiten bleiben erhalten. `/sop-update` aktualisiert lokale Skills und Dokumentation; die neue Bridge akzeptiert den Wert bereits, ein Agent mit alten lokalen Anweisungen benötigt aber möglicherweise diese Aktualisierung. Unverträgliche Kombinationen schlagen ausdrücklich fehl, ohne automatische Herabstufung.",
        "- Vor einem älteren Bundle alle gespeicherten `ultra`-Werte in den drei Codex-Scopes per set-tier ersetzen und die Konfiguration validieren. Nach einem Downgrade ist ein einzelner ungültiger Tier nur bei erfolgreicher Gesamtvalidierung reparierbar. Mehrere ungültige Tiers führen zu null Schreibvorgängen: vorübergehend die kompatible Bridge wiederherstellen und alle Scopes reparieren oder eine geprüfte Konfigurationssicherung wiederherstellen; TOML nicht manuell bearbeiten.",
        "- Schema 2 ergänzt `claude-implement` → model/effort in `[implement.claude]` sowie nur verkleinerbare timeout/output/budget/ledger-Grenzen.",
        "- backend/cli_path/Versions-Overrides/Validierung/additive Globs/advisory apply/enabled (`claude-implement`) sowie Gemini-Operator-Felder sind operator-only und werden vom Tool abgelehnt.",
        "- Für Modell/effort der aktuellen Host-Session (Claude / Codex / Antigravity) ist das integrierte `/model` zu verwenden.",
        "- Leere Argumente und implizite Aufrufe sind schreibgeschützt; explizites Setzen ruft `ccsop_configure` auf.",
        "- Der Status einer ungültigen Konfiguration liefert Fehler/Rohwerte der Tiers; explizites Setzen repariert Zielschlüssel nur nach erfolgreicher Gesamtvalidierung, andernfalls gibt es null Schreibvorgänge.",
        "- Schema 1 lehnt `claude-implement` weiterhin ab; Schema 2 verlangt zusätzlich ein echtes Tool `claude_implement` im Katalog.",
      ]);
    case "en":
      return renderLines([
        "# ccsop tier contract v2",
        "",
        "- DeepSeek uses separate operator `[review.deepseek]` settings; status `review_deepseek` shows model/effort/context_window/max_tokens/timeout_seconds. There is no deepseek-review set-tier scope; the existing `review` scope still controls Codex only.",
        "- `claude-review` → `[review.claude] backend/model/effort`.",
        "- `codex-review` → `[review.codex] model/effort`.",
        "- `gemini-review` → `[review.gemini] backend/model/effort` (defaults to `backend=\"cli\"` using the Antigravity subscription, never silently falls back to paid API; effort values `\"\"|low|medium|high|xhigh|max`; `cli_path`/`key_env`/`max_tokens`/`timeout_seconds`/`context_window` are operator-only).",
        "- `codex-dispatch` → `[implement] model/effort` (`codex_implement` only).",
        "- `codex-default` → `[codex] default_model/default_effort`.",
        "- Codex effort values are `\"\"|minimal|low|medium|high|xhigh|max|ultra`; `max` and `ultra` are model-dependent and the Codex host validates the effective model/effort pair at invocation.",
        "- Update the plugin and reconnect the bridge before selecting `ultra`; existing models, efforts and ownership stay unchanged. `/sop-update` refreshes project-local skills and documentation: the updated bridge already accepts the value, but an agent following old local instructions may need this refresh. Unsupported combinations fail explicitly without silently lowering effort.",
        "- Before reverting to an older bundle, replace every persisted `ultra` in the three Codex scopes through set-tier and confirm valid config. After downgrade, one invalid tier can be repaired only if whole-config validation passes. Multiple invalid tiers reject with zero writes: temporarily restore the compatible bridge and repair all scopes, or restore a verified config backup; never hand-edit TOML.",
        "- Schema 2 adds `claude-implement` → `[implement.claude]` model/effort and shrink-only timeout/output/budget/ledger caps.",
        "- backend/cli_path/version overrides/validation/additive globs/advisory apply/enabled (`claude-implement`) and Gemini operator keys are operator-only and rejected by the tool.",
        "- Use the built-in `/model` for the current Claude, Codex, or Antigravity host session model/effort.",
        "- Empty arguments and implicit triggers are read-only; explicit sets call `ccsop_configure`.",
        "- Invalid-config status returns the error/raw tiers; explicit set repairs target keys only when whole-config validation passes, otherwise zero writes.",
        "- Schema 1 still rejects `claude-implement`; schema 2 also requires a real `claude_implement` tool in the catalog.",
      ]);
    default:
      return assertNeverLocale(locale);
  }
}

interface HostSurfaceLocaleText {
  title: string;
  minimum: string;
  roots: string;
  required: string;
  unsupported: string;
  migration: string;
  mapHeading: string;
  readmeHeading: string;
  capability: string;
  policy: string;
  automatic: string;
  absent: string;
  separator: string;
  sentenceEnd: string;
  minimumSuffix: string;
  namespace: (installedPrefix: string, logicalPrefix: string) => string;
  divergence: string;
  hostOnly: string;
  readiness: string;
}

const HOST_SURFACE_LOCALE_TEXT: Record<RenderLocale, HostSurfaceLocaleText> = {
  en: {
    title: "# ccsop Codex skill / cross-host contract v1",
    minimum: "Minimum Codex CLI",
    roots: "Canonical / legacy roots",
    required: "Required five discoverable entries",
    unsupported:
      "A below-minimum, missing, or unparseable host preserves existing bytes/pointer and creates no canonical duplicate.",
    migration: "Legacy migration is pristine-provenance only; rollback entry",
    mapHeading: "## Claude / Codex / Antigravity capability map",
    readmeHeading: "### Claude / Codex / Antigravity entry map",
    capability: "Capability",
    policy: "Policy",
    automatic: "automatic",
    absent: "not available",
    separator: ": ",
    sentenceEnd: ".",
    minimumSuffix: " using standard semver prerelease ordering",
    namespace: (installedPrefix, logicalPrefix) =>
      `For explicit ccsop-owned Claude entries, the host may display the plugin-namespaced form \`${installedPrefix}<name>\`; it is equivalent to the table's logical \`${logicalPrefix}...\` form (including \`${logicalPrefix}handoff\` and \`${logicalPrefix}sop-*\`). The host-owned built-in \`${logicalPrefix}simplify\` is never plugin-namespaced.`,
    divergence: "Residual simplify divergence",
    hostOnly: "Host-only rationale",
    readiness:
      "Filesystem readiness does not prove that the current Codex session discovered a skill; verify from a new or reloaded session.",
  },
  "zh-CN": {
    title: "# ccsop Codex skill / 跨宿主契约 v1",
    minimum: "最低 Codex CLI",
    roots: "canonical / legacy roots",
    required: "必须存在的五个 discoverable entries",
    unsupported:
      "低于最低版本、缺失或无法解析的 host：保留现有 bytes/pointer，禁止创建 canonical duplicate。",
    migration: "legacy migration 仅限 pristine provenance；回滚入口",
    mapHeading: "## Claude / Codex / Antigravity 能力映射",
    readmeHeading: "### Claude / Codex / Antigravity 入口映射",
    capability: "能力",
    policy: "策略",
    automatic: "自动触发",
    absent: "不可用",
    separator: "：",
    sentenceEnd: "。",
    minimumSuffix: "（按标准 semver prerelease 排序）",
    namespace: (installedPrefix, logicalPrefix) =>
      `对 ccsop-owned Claude 显式入口，宿主做 namespace 或消歧时可能显示 plugin 形式 \`${installedPrefix}<name>\`；它与表中的逻辑 \`${logicalPrefix}...\` 形式等价（包括 \`${logicalPrefix}handoff\` 与 \`${logicalPrefix}sop-*\`）。host-owned built-in \`${logicalPrefix}simplify\` 永不加 plugin namespace。`,
    divergence: "simplify 残余差异",
    hostOnly: "host-only 原因",
    readiness:
      "filesystem ready 不证明当前 Codex session 已发现 skill；必须在新开或 reload 后的 session 验证。",
  },
  "de-DE": {
    title: "# ccsop Codex-Skill- / Host-übergreifender Vertrag v1",
    minimum: "Minimale Codex CLI",
    roots: "Kanonisches / Legacy-Root",
    required: "Erforderliche fünf auffindbare Einträge",
    unsupported:
      "Ein zu alter, fehlender oder nicht auswertbarer Host bewahrt vorhandene Bytes/Pointer und erzeugt kein kanonisches Duplikat.",
    migration: "Die Legacy-Migration ist auf pristine Provenance beschränkt; Rollback-Einstieg",
    mapHeading: "## Claude-/Codex-/Antigravity-Funktionszuordnung",
    readmeHeading: "### Claude-/Codex-/Antigravity-Einstiegszuordnung",
    capability: "Funktion",
    policy: "Richtlinie",
    automatic: "automatisch",
    absent: "nicht verfügbar",
    separator: ": ",
    sentenceEnd: ".",
    minimumSuffix: " nach standardmäßiger semver-Prerelease-Sortierung",
    namespace: (installedPrefix, logicalPrefix) =>
      `Bei expliziten ccsop-eigenen Claude-Einstiegen kann der Host die Plugin-Namespace-Form \`${installedPrefix}<name>\` anzeigen; sie entspricht der logischen Form \`${logicalPrefix}...\` in der Tabelle (einschließlich \`${logicalPrefix}handoff\` und \`${logicalPrefix}sop-*\`). Das hosteigene Built-in \`${logicalPrefix}simplify\` erhält niemals einen Plugin-Namespace.`,
    divergence: "Verbleibende simplify-Abweichung",
    hostOnly: "Begründung für host-only",
    readiness:
      "Dateisystem-Bereitschaft beweist nicht, dass die aktuelle Codex-Sitzung einen Skill erkannt hat; prüfen Sie dies in einer neuen oder neu geladenen Sitzung.",
  },
};

function hostSurfaceLocaleText(locale: RenderLocale): HostSurfaceLocaleText {
  switch (locale) {
    case "en":
    case "zh-CN":
    case "de-DE":
      return HOST_SURFACE_LOCALE_TEXT[locale];
    default:
      return assertNeverLocale(locale);
  }
}

function renderInvocation(
  surface: HostSurfaceSpec | undefined,
  text: HostSurfaceLocaleText,
): string {
  if (!surface) return text.absent;
  const invocation = deriveHostSurfaceInvocation(surface);
  return invocation.activation === "automatic"
    ? `${text.automatic} (\`${invocation.entry_id}\`)`
    : `\`${invocation.logical_token}\``;
}

function localizedDivergence(locale: RenderLocale): string {
  switch (locale) {
    case "en":
      return HOST_SURFACE_SIMPLIFY_DIVERGENCE;
    case "zh-CN":
      return "Claude `/simplify` 由宿主实现；consumer 修改 SOP §5.A 可能只改变 Claude 侧指导，而 Codex skill 始终读取 machine JSON。";
    case "de-DE":
      return "Claude `/simplify` wird vom Host implementiert; Consumer-Änderungen an SOP §5.A können nur die Claude-Anleitung ändern, während der Codex-Skill stets das Maschinen-JSON liest.";
    default:
      return assertNeverLocale(locale);
  }
}

function localizedHostOnlyRationale(
  locale: RenderLocale,
  capability: HostSurfaceCapability,
): string {
  if (locale === "en") return capability.rationale ?? "";
  const translated: Record<MaintainedLocale, Record<string, string>> = {
    "zh-CN": {
      "sop-init": "bootstrap 前 repo-local Codex skills 尚不存在；canonical source 位于 Claude plugin root。",
      "sop-update": "update 依赖 plugin provenance、manifest ownership 与交互式 conflict adjudication。",
      "sop-lang": "语言切换依赖 plugin canonical EN source 与 maintained translation pipeline。",
    },
    "de-DE": {
      "sop-init": "Vor dem Bootstrap existieren keine Repository-lokalen Codex-Skills; die kanonische Quelle liegt im Claude-Plugin-Root.",
      "sop-update": "Updates benötigen Plugin-Provenance, Manifest-Eigentum und interaktive Konfliktentscheidung.",
      "sop-lang": "Sprachwechsel benötigen die kanonische englische Plugin-Quelle und die gepflegte Übersetzungspipeline.",
    },
  };
  const localized = translated[locale][capability.id];
  if (!localized) {
    throw new Error(
      `missing ${locale} host-only rationale for ${capability.id}`,
    );
  }
  return localized;
}

function renderHostSurfaceRows(locale: RenderLocale): string[] {
  const text = hostSurfaceLocaleText(locale);
  return (HOST_SURFACE_CONTRACT_V1.capabilities as readonly HostSurfaceCapability[]).map(
    (capability) =>
      `| \`${capability.id}\` | ${renderInvocation(capability.surfaces.claude, text)} | ${renderInvocation(capability.surfaces.codex, text)} | ${renderInvocation(capability.surfaces.antigravity, text)} | \`${capability.policy}\` |`,
  );
}

function renderHostSurfaceNamespace(text: HostSurfaceLocaleText): string {
  const namespace = HOST_SURFACE_CONTRACT_V1.claude_plugin_namespace;
  return text.namespace(namespace.installed_prefix, namespace.logical_prefix);
}

export function renderHostSurfaceContractJson(): string {
  return `${JSON.stringify(HOST_SURFACE_CONTRACT_V1, null, 2)}\n`;
}

function nativePluginNotice(locale: RenderLocale): string {
  switch (locale) {
    case "en":
      return `Codex lifecycle skills require the installed native plugin and Codex CLI >= ${MIN_CODEX_PLUGIN_HOST_VERSION} (host may display $ccsop:sop-init, $ccsop:sop-update, $ccsop:sop-lang). Antigravity lifecycle skills require installing the native plugin (\`.antigravity-plugin/plugin.json\`) via \`agy plugin install\` and bind project MCP at \`.agents/plugins/ccsop-review/\`. Both are separate from the five repo-local \`.agents/skills/\` skills.`;
    case "zh-CN":
      return `Codex 生命周期技能要求已安装原生插件且 Codex CLI >= ${MIN_CODEX_PLUGIN_HOST_VERSION}（宿主可能显示 $ccsop:sop-init、$ccsop:sop-update、$ccsop:sop-lang）。Antigravity 生命周期技能要求通过 \`agy plugin install\` 安装原生插件（\`.antigravity-plugin/plugin.json\`），并在 \`.agents/plugins/ccsop-review/\` 绑定项目级 MCP。两者均与五个仓库本地 \`.agents/skills/\` 技能独立。`;
    case "de-DE":
      return `Codex-Lifecycle-Skills benötigen das installierte native Plugin und Codex CLI >= ${MIN_CODEX_PLUGIN_HOST_VERSION} (der Host kann $ccsop:sop-init, $ccsop:sop-update, $ccsop:sop-lang anzeigen). Antigravity-Lifecycle-Skills erfordern die Installation des nativen Plugins (\`.antigravity-plugin/plugin.json\`) per \`agy plugin install\` und binden Projekt-MCP unter \`.agents/plugins/ccsop-review/\`. Beide sind von den fünf Repository-Skills unter \`.agents/skills/\` getrennt.`;
    default:
      return assertNeverLocale(locale);
  }
}

export function renderHostSurfaceReadmeBlock(locale: RenderLocale): string {
  const text = hostSurfaceLocaleText(locale);
  return renderLines([
    "<!-- ccsop:host-surface:start -->",
    text.readmeHeading,
    "",
    renderHostSurfaceNamespace(text),
    "",
    nativePluginNotice(locale),
    "",
    `| ${text.capability} | Claude | Codex | Antigravity | ${text.policy} |`,
    "|---|---|---|---|---|",
    ...renderHostSurfaceRows(locale),
    "",
    `- ${text.divergence}: ${localizedDivergence(locale)}`,
    `- ${text.readiness}`,
    "<!-- ccsop:host-surface:end -->",
  ]);
}

export function renderCodexSkillHostContract(
  locale: RenderLocale,
): string {
  const text = hostSurfaceLocaleText(locale);
  const names = HOST_SURFACE_CONTRACT_V1.codex_skills.required_entries
    .map((name) => `\`${name}\``)
    .join(", ");
  const lines = [
    text.title,
    "",
    `- ${text.minimum}${text.separator}\`${MIN_CODEX_SKILL_HOST_VERSION}\`${text.minimumSuffix}${text.sentenceEnd}`,
    `- ${text.roots}${text.separator}\`${CANONICAL_CODEX_SKILL_ROOT}\` / \`${LEGACY_CODEX_SKILL_ROOT}\`${text.sentenceEnd}`,
    `- ${text.required}${text.separator}${names}${text.sentenceEnd}`,
    `- ${text.unsupported}`,
    `- ${text.migration}${text.separator}\`${CONTROL_SURFACE_CONTRACT_V1.skills.rollback_flag}\`${text.sentenceEnd}`,
    "",
    text.mapHeading,
    "",
    renderHostSurfaceNamespace(text),
    "",
    nativePluginNotice(locale),
    "",
    `| ${text.capability} | Claude | Codex | Antigravity | ${text.policy} |`,
    "|---|---|---|---|---|",
    ...renderHostSurfaceRows(locale),
    "",
    `- ${text.divergence}: ${localizedDivergence(locale)}`,
  ];
  for (const capability of HOST_SURFACE_CONTRACT_V1.capabilities as readonly HostSurfaceCapability[]) {
    if (capability.policy !== "host-only") continue;
    lines.push(
      `- ${text.hostOnly} \`${capability.id}\`: ${localizedHostOnlyRationale(locale, capability)} ` +
        `(follow-up: \`${capability.follow_up}\`)`,
    );
  }
  lines.push("", `- ${text.readiness}`);
  return renderLines(lines);
}
