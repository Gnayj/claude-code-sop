---
description: Show or set the real Claude-review and Codex bridge model/effort tiers.
---

# /sop-tier — inspect or set consumed model tiers

Work in `${CLAUDE_PROJECT_DIR}`. This command is a thin UX wrapper over `ccsop_configure`. It
never edits TOML directly and never offers a shell/manual-edit fallback.

## Step 0 — guards

Apply the orphaned-root and missing-config guards from `/sop-flow`. Discover
`ccsop_configure`; if the tool is missing/old/unregistered, make zero writes and direct the user
to `/mcp` plus reconnect/restart.

Call `action=status`. Require `contract_version=2` and `observed_schema=1|2`. Schema absent means
`/sop-update` must run the fixed migration actions; an unknown schema/contract fails loud with zero
writes. Schema 1 preserves the four Phase 1 scopes below.

If status returns `config_valid=false`, show its `validation_error` and raw tier values. An
explicit legal set may repair the selected invalid tier key: the server publishes only when the
resulting **whole config** passes TOML+Zod validation. Unrelated invalid fields (or uninspectable
TOML) reject with zero writes; report the exact field and recover via `/sop-update` where
supported or a verified `.ccsop/backups/config/<sha256>.toml` preimage. Never hand-edit on behalf
of this command.

## Step 1 — scopes and status

Also display status `review_provider`, `review_deepseek`, and `review_gemini` when selected.
DeepSeek model, effort and context are separate operator `[review.deepseek]` settings; this command
has no DeepSeek mutation scope. `review` below still means Codex, even when DeepSeek or Gemini is active.

Expose only scopes with a real runtime consumer:

| Public command scope | Machine scope | Consumer |
|---|---|---|
| `claude` | `claude-review` | `[review.claude]` |
| `review` | `codex-review` | `[review.codex]` |
| `gemini` | `gemini-review` | `[review.gemini]` |
| `implement` | `codex-dispatch` | existing `[implement]` Codex dispatcher |
| `default` | `codex-default` | shared `[codex]` fallback |
| `claude-implement` | `claude-implement` | schema-2 `claude_implement` proposal adapter |

The `claude-implement` row is available only when schema=2 and the live tool catalog contains
`claude_implement`; otherwise fail that scope with `/sop-update` + `/mcp` remediation while keeping
the Phase 1 rows usable. The current host Claude, Codex, or Antigravity session model is selected with the
host's built-in `/model`, not through this command.

Print configured values returned by `status`. Explain the existing fallback resolution:
`codex-review` and `codex-dispatch` each fall back field-by-field to `codex-default`, then the SDK
default; `claude-review` and `gemini-review` use their own `backend`/`model`/`effort`.

## Step 2 — dispatch on `$ARGUMENTS`

- Empty: print status and offer `claude`, `review`, `gemini`, `implement`, `default`, conditionally
  `claude-implement`, and `keep current`.
  If no picker exists, print typed usage and stop read-only.
- Typed form:
  `/sop-tier <review|implement|default|claude|gemini|claude-implement> [key=value ...]`
- Require at least one assignment. Reject duplicate/unknown assignments before calling the tool.
- Codex effort domain: `""|minimal|low|medium|high|xhigh|max|ultra`; `max` and `ultra` are model-dependent and the
  Codex host validates the effective model/effort pair at invocation; `backend` is forbidden.
- Claude effort domain: `""|low|medium|high|xhigh|max`; `backend` is optional (`api|cli`).
- Gemini effort domain: `""|low|medium|high|xhigh|max`; `backend` is optional (`cli|api`, default `cli` subscription;
  `cli_path`/`key_env`/`max_tokens`/`timeout_seconds`/`context_window` are operator-only).
- `claude-implement` accepts `model`, `effort`, `timeout_seconds`, `max_output_bytes`,
  `max_budget_usd`, `max_dispatches_per_design`, `max_cumulative_wall_seconds`,
  `max_cumulative_budget_usd`, and `max_daily_budget_usd`. Numeric fields are shrink-only from
  `min(on-disk current, compiled maximum)`. Reject backend/cli_path/version overrides/validation
  fields/additive globs/advisory apply/enabled as operator-only.

Interactive choices must use the same domains. Empty string means provider/SDK default. Model ids
are opaque non-empty strings; do not invent model validation.

## Step 3 — one CAS mutation

Map the public scope through the table above and call once:

```json
{
  "action": "set-tier",
  "scope": "<machine scope>",
  "expected_config_sha256": "<sha from status>",
  "model": "<only if requested>",
  "effort": "<only if requested>",
  "backend": "<only for claude-review or gemini-review and only if requested>"
}
```

The server validates the provider-specific domain and changes only requested keys. On sha
mismatch, show refreshed read-only status and ask the user to retry; never silently replay.

## Step 4 — report

Print `changed_keys`, before/after sha, and backup path. Empty `changed_keys` means
`already set; nothing changed`. The next public bridge invocation re-reads config, so no reload is
needed after an ordinary tier mutation. Reconnect/restart is only for unavailable/changed bundle
or tool registration.

## Upgrade and downgrade

After updating the plugin, reconnect/reload the bridge before selecting `ultra` on a supported
model. Existing models, effort settings and ownership remain unchanged. Run `/sop-update` to
refresh project-local skills and documentation; the updated bridge already accepts `ultra`, but
an agent following older local instructions may need this refresh. Unsupported model/effort
combinations fail at invocation; never silently substitute a lower effort.

Before reverting to an older bundle, replace **every** persisted `ultra` in `review`, `implement`
and `default` with an older supported effort through this command, then confirm valid status.
If already downgraded, a single invalid tier may be repaired when the whole config validates.
With multiple invalid tiers, restore the compatible bundle temporarily and repair all scopes,
or restore a verified config backup. Zero-write rejection is expected until whole-config
validation succeeds; do not offer manual TOML edits.
