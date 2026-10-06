# Install ccsop from Codex

Requires Node.js and Codex CLI **0.157.1 or newer**. The native package exposes installation,
update and language skills; initialization creates the five project workflow skills.

## Install the published package

```bash
codex plugin marketplace add Gnayj/claude-code-sop --ref v0.4.0
codex plugin add ccsop@gnayj
```

Start a new Codex session in the target repository. Invoke the discovered `sop-init` skill
(usually `$ccsop:sop-init`) and supply the project's choices, for example:

```text
Use $ccsop:sop-init to install ccsop in this repository.
Codex owns design and implementation. DeepSeek is the independent reviewer.
Use Simplified Chinese maintained documentation, translation provider none,
and context_window=828000. Preserve existing project content and configuration.
Use the project's already-confirmed branch policy; ask only for genuinely missing choices.
```

For a new project, choose the complete branch policy when prompted. For an existing project,
preserve its declared policy or verified legacy route; installation does not create Git refs.

The skill reads the installed package's shared lifecycle rules. It materializes `docs/`,
`.agents/skills/`, `AGENTS.md`, review prompts/config and `.ccsop/manifest.json`. It also writes
project-local `.codex/config.toml` MCP registration and `.ccsop/codex-mcp.json` provenance.
Existing modified seeds, overlays and conflicting registrations are preserved and reported.
Codex loads project configuration only for a trusted repository.

## DeepSeek credentials and first review

Put `DEEPSEEK_API_KEY=...` in the target's local `.codex-review/deepseek.env`; keep it gitignored
and mode0600. Never send the value in chat or commit it. If the file is added after initialization,
invoke `$ccsop:sop-update` so the MCP launch receives its `--env-file` argument. An inherited
DEEPSEEK_API_KEY is also supported. See [DeepSeek configuration](DEEPSEEK.md).

Restart the MCP connection or start a new Codex session, then invoke `$handoff`. Ask Codex to
call `ccsop_configure` with `action=status`: expect `config_valid=true`, both owners `codex`,
`review_provider=deepseek`, and `context_window=828000`. The historical tool names
`codex_design_review`, `codex_code_review`, `codex_fix_review` select the configured reviewer.

Use a bounded real task for acceptance: design contract, implementation and tests, independent
code review, correction of any findings, then fix review. Record review IDs, provider kind,
verdicts and usage. A status response proves configuration; an actual review proves API use.

## Upgrade and language

For a pinned installation, register the desired published tag with `codex plugin marketplace add
Gnayj/claude-code-sop --ref <version>`, then install/refresh `ccsop@gnayj` and start a new session.
An unpinned marketplace can use `codex plugin marketplace upgrade gnayj` before refreshing the
plugin. Run `$ccsop:sop-update` in each adopted repository; this reconciles provenance and the
recorded MCP bundle path while preserving operational settings. A custom MCP entry needs an
explicit choice before replacement.

Invoke `$ccsop:sop-lang zh` or `$ccsop:sop-lang de` for maintained language changes.
`$ccsop:sop-lang --check zh` is read-only. No Claude session is needed for these maintained
templates. Unsupported on-the-fly translation remains a reported prerequisite.
