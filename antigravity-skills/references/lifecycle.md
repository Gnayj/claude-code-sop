# Antigravity host adapter for ccsop lifecycle commands

This adapter supplies Antigravity CLI (`agy`) host bindings for the shared
`commands/sop-{init,update,lang}.md` workflows. Read the requested command completely via file read.
Its rendering, manifest, branch-policy, seed/overlay, consumer-block, language, and conflict rules
remain authoritative; apply the host bindings below wherever that command names Claude. Do not
duplicate its renderer or skip steps.

## Resolve before writes

- Derive the installed package root two directories above the invoked skill's `SKILL.md`, then
  verify `.antigravity-plugin/plugin.json`, `.claude-plugin/plugin.json`, the requested
  `commands/sop-*.md`, `mcp/codex-review/contracts/host-surface-contract.json`, and prebuilt
  `mcp/codex-review/dist/server.js`.
- Both manifests must name `ccsop` and have identical non-empty `version`. If `.orphaned_at` exists
  at the package root, abort immediately and instruct the user to reinstall/reload. Never search
  sibling caches or run `npm build` inside an installed plugin.
- Bind historical `CLAUDE_PLUGIN_ROOT` placeholders to this verified package root and
  `CLAUDE_PROJECT_DIR` to the target repository's absolute path; `$ARGUMENTS` is the user's
  supplied arguments. Treat these strictly as data bindings (never repurpose `HOME`).
- Read-only modes (`--check`, `--dry-run`) perform zero writes.

## Antigravity / Gemini ownership and preservation

- Antigravity (Gemini) runs the workflow directly. Do not start Claude CLI or a Claude model.
- Reuse choices already stated by the user. For an Antigravity-driven fresh install without explicit
  flow/provider flags, default to `gemini+gemini` (`design_owner = "gemini"`,
  `implement_owner = "gemini"`) and `review.provider = "codex"` (cross-model independent review;
  users may explicitly select `gemini`, `deepseek`, `claude`, or `manual`).
- For `[review.gemini]`, keep `backend = "cli"` as the default (subscription-backed Antigravity CLI;
  never silently falls back to paid Gemini REST API). Use `backend = "api"` only when explicitly
  requested by the user.
- On `sop-update` / `sop-lang`, preserve existing owners, review provider, and provider subtables
  unless the user explicitly changes them.
- Use Antigravity's structured question tool (`ask_question`) only for genuinely unresolved
  preference forks (one decision per call). Do not re-confirm supplied values.
- Maintained translations (`zh-CN`, `de-DE`) need no translation model. For an unmaintained locale
  requiring an unavailable translation provider, report the prerequisite before any writes. Never
  borrow the review model for translation.
- Materialize all five shared workspace skills under `.agents/skills/{project-sop,handoff,simplify,sop-flow,sop-tier}/`
  and the `AGENTS.md` managed pointer block (Antigravity natively discovers both `.agents/skills/`
  and `AGENTS.md`). Note that these five workspace skills are distinct from the three installed
  plugin lifecycle skills under `antigravity-skills/`.
- On fresh Antigravity initialization, omit `.claude/settings.json` and its manifest entry. On
  `sop-update` / `sop-lang`, preserve any preexisting Claude settings/entries without adding or
  repairing Claude permissions.

## Transactional workspace MCP binding after init/update

Only `sop-init` and `sop-update` bind MCP; `sop-lang` never changes MCP registration. Never edit
global `~/.gemini/config/mcp_config.json` (which would leak across repositories and violate
pre-execution reviewer isolation).

Instead, invoke the shipped prebuilt binding entrypoint directly — do **not** hand-write
`.gitignore`, `.agents/plugins/ccsop-review/`, or `.ccsop/antigravity-mcp.json`:

```bash
node "<abs-installed-package>/mcp/codex-review/dist/server.js" \
  --bind-antigravity-mcp \
  --target "<abs-target-repo>" \
  --plugin-root "<abs-installed-package>"
```

Pass `--replace-conflict` **only** after the user explicitly chooses to replace an existing
unowned/conflicting `ccsop-review` binding.

### What the entrypoint enforces atomically (4-file transaction)

1. Runs all preflight checks before any write: validates `.codex-review/config.toml`, plugin
   manifests/bundle, `.gitignore`, existing `.agents/plugins/ccsop-review/{plugin.json,mcp_config.json}`,
   and `.ccsop/antigravity-mcp.json` (`registration_sha256 = SHA256(UTF8 JSON.stringify({command,args}))`,
   key order `command,args`, no whitespace).
2. For `review.provider = "deepseek"` (`.codex-review/deepseek.env`) or `review.provider = "gemini"`
   with `backend = "api"` (`.codex-review/gemini.env`):
   - Rejects a Git-tracked env file (`antigravity-mcp-env-tracked`, zero writes).
   - Rejects symlink, non-regular, or permissions wider than `0600` (`antigravity-mcp-env-invalid`,
     zero writes).
   - Never creates, populates, or prints API keys. When absent and no inherited env var exists,
     reports `env_status = "pending"` and instructs the user to create the `0600` file locally and
     re-run `/sop-update` to wire `--env-file`.
   - For default `[review.gemini] backend = "cli"`, no `.codex-review/gemini.env` file is required
     or wired (`env_status = "not-needed"`).
3. Captures preimages of all four files (`.gitignore`, `.agents/plugins/ccsop-review/plugin.json`,
   `.agents/plugins/ccsop-review/mcp_config.json`, `.ccsop/antigravity-mcp.json`) and rolls back
   every file byte-for-byte if `git check-ignore` or any write step fails.

### Exit codes and error handling

- Exit `0`: stdout JSON `{ ok: true, status: "bound" | "noop", registration_sha256, args, plugin_version, env_status, changed_files }`.
- Non-zero exit: stderr JSON `{ ok: false, code, error }` where `code` is one of
  `antigravity-mcp-invalid`, `antigravity-mcp-provenance-invalid`, `antigravity-mcp-conflict`,
  `antigravity-mcp-env-tracked`, `antigravity-mcp-env-invalid`, or `antigravity-mcp-write-failed`.
  Report the exact code as `unfinished (scoped)` and preserve all bytes.

## Verify and finish

Run the shared workflow's postcondition checks. Report the installed package version, resolved flow,
active reviewer/backend, `env_status`, and MCP binding outcome. Start a new Antigravity session in
the target repository to verify discovery of `/handoff` and the `ccsop-review` MCP server, then run
`ccsop_configure` with `action = "status"` (`config_valid = true`). Configuration alone does not
prove live provider connectivity.
