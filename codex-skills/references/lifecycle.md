# Codex host adapter for ccsop lifecycle commands

This adapter supplies host bindings for the shared `commands/sop-{init,update,lang}.md` workflows.
Read the requested command completely. Its rendering, manifest, branch-policy, seed/overlay,
consumer-block, language and conflict rules remain authoritative; apply the following host
differences wherever that command names Claude. Do not duplicate its renderer or skip steps.

## Resolve before writes

- Derive the package root from the invoked skill's absolute path, then verify
  `.codex-plugin/plugin.json`, `.claude-plugin/plugin.json`, the requested command,
  `mcp/codex-review/contracts/host-surface-contract.json` and prebuilt `mcp/codex-review/dist/server.js`.
  Both manifests must name ccsop and have identical versions. An `.orphaned_at` marker aborts.
  Do not search sibling caches for a convenient replacement or build inside the installation.
- Read `codex_plugin` in that machine host contract. Parse `codex --version` with standard
  semver prerelease ordering and require `minimum_codex_cli`. Missing, unparseable or older
  hosts report `native-plugin-host-unsupported` before consumer writes. The separate
  `codex_skills.minimum_codex_cli` gate still applies to the five repo-local skills.
- Bind historical `CLAUDE_PLUGIN_ROOT` placeholders to this verified package and
  `CLAUDE_PROJECT_DIR` to the target repository's absolute path; `$ARGUMENTS` is the user's
  supplied arguments. These are data bindings, not commands or environment-variable changes.
  Quote paths correctly and preserve spaces. Do not repurpose HOME or CODEX_HOME.
- Read-only modes perform no writes. Scratch stays within the target repository under the
  shared command's rules. A host filesystem denial remains a scoped prerequisite.

## Codex ownership and preservation

- Codex runs the workflow directly. Do not start Claude CLI or a Claude model. Reuse choices
  already stated by the user; a requested Codex-driven fresh install means codex+codex. On
  update/lang preserve existing owners and provider unless the user explicitly changes them.
- Use the actual available Codex question tool only for missing decisions. Preserve the shared
  command's real decision boundaries; no repeated confirmation of supplied values.
- Maintained translations need no translation model. For an unmaintained locale that requires
  an unavailable translation provider, report the prerequisite before writes. Do not borrow
  the review model. Language changes preserve every operational config value except language.
- Materialize all five project skills and their references from the canonical/maintained
  sources using the existing host/provenance gates. Keep the original AGENTS managed-block
  rules. These project skills are distinct from the three installed plugin lifecycle skills.
- On fresh Codex initialization, omit the Claude `.claude/settings.json` permission baseline
  and its manifest entry. On update/lang preserve any preexisting Claude settings/entries;
  do not add or repair Claude permissions from Codex. All other original lifecycle work remains.
  Do not copy Claude permission patterns into Codex or grant wildcard tool access.

## Project MCP binding after successful init/update

Only init/update writes this binding; sop-lang never changes it. Register the installed bundle
in the target project's `.codex/config.toml`, under `[mcp_servers.ccsop-review]`, with
`command = "node"` and ordered `args`:

1. For DeepSeek with an existing local env file, `--env-file=<absolute target>/.codex-review/deepseek.env`.
2. `<absolute installed package>/mcp/codex-review/dist/server.js`.
3. `--config`.
4. `<absolute target>/.codex-review/config.toml`.

For DeepSeek, first reject a tracked `.codex-review/deepseek.env`. Ensure that path is ignored:
preserve existing `.gitignore` bytes and append `/.codex-review/deepseek.env` only if needed;
verify using `git check-ignore`. Check credential presence without printing its value. If the
env file exists, require a regular, non-symlink file, set/verify 0600 and use it. Otherwise use
an inherited DEEPSEEK_API_KEY if available; when neither is available, report review pending
and give the local env-file setup step. Never put a key in chat, TOML, manifests or reports.
After the user creates that file, rerun sop-update to add its launch argument. Do not invent
a successful API check. Non-DeepSeek configurations do not add DeepSeek credential wiring.

Validate existing TOML before editing; invalid input reports `codex-mcp-invalid` with no writes
to configuration/provenance. Preserve all other tables, comments, server fields and tool
policies. In particular preserve a user's enabled=false. Never edit global Codex configuration
or change project trust; explain that Codex loads project configuration only for trusted repos.

The exact binding key is the command string plus ordered args. Record ownership in
`.ccsop/codex-mcp.json` (separate from the per-template manifest):

```json
{
  "schema_version": 1,
  "server_key": "ccsop-review",
  "command": "node",
  "args": ["<the exact ordered launch args>"],
  "plugin_root": "<absolute installed package>",
  "plugin_version": "<matching manifest version>",
  "registration_sha256": "<SHA256 of compact UTF8 JSON.stringify({command,args})>"
}
```

Hash keys in order command,args, with no whitespace. Validate record schema/fields/hash when
present; invalid provenance reports `codex-mcp-provenance-invalid` and preserves both files.
A missing entry may be added and recorded. Exact desired binding is a no-op: retain an existing
valid matching record byte-for-byte and do not claim ownership of an unrecorded entry.
A different binding may be updated only when the valid existing record matches its current
command/args, or the user explicitly selects replacing that specific registration. Otherwise
report `codex-mcp-conflict`, preserving bytes. Do not treat a similar filename as provenance.
Stage configuration and provenance together; retain original bytes and restore both on failure.
Only successful writes advance the record. Never insert duplicate server tables.

## Verify and finish

Run the shared workflow's shipped postcondition checks. Report the package version, project
flow/reviewer/context and MCP binding outcome. A blocked binding is `unfinished (scoped)`.
Use the actual discovered ccsop_configure tool after reconnect/new-session initialization;
require config_valid=true and the intended provider/owners. During a new install this tool
may not exist yet; report discovery pending rather than calling a global server for another repo.
In a fresh Codex session invoke `$handoff` from the generated project skills. The host may
display namespaced lifecycle skills such as `$ccsop:sop-init`; use its discovered exact name.
Replace Claude `/reload-plugins` instructions with the appropriate Codex MCP restart or a new
session. Do not report an already-open session reloaded based on filesystem checks alone.
