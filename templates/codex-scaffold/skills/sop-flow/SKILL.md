---
name: sop-flow
description: "Show or explicitly set the standing ccsop flow for Codex-driven (codex+*) or Antigravity/Gemini-driven (gemini+*) work."
---

# SOP Flow

Read `references/contract.md`.

- Empty arguments or implicit activation are read-only: call `ccsop_configure` with
  `action=status`, then show the current owners/reviewers and the legal flows for the active host.
- **Deterministic host guard (symmetric driving-host write authority)**:
  - In a **Codex CLI** session (`$sop-flow`): only explicit `codex+codex`, `codex+claude`, or
    `codex+gemini` may mutate. Reject `claude+*` (point to Claude `/sop-flow`) and `gemini+*`
    (point to Antigravity `/sop-flow`) with zero writes.
  - In an **Antigravity CLI** session (`/sop-flow`): only explicit `gemini+gemini`, `gemini+codex`,
    or `gemini+claude` may mutate. Reject `claude+*` (point to Claude `/sop-flow`) and `codex+*`
    (point to Codex `$sop-flow`) with zero writes.
  - If the active host identity cannot be determined unambiguously, stay read-only (`action=status`),
    report the ambiguity, and perform zero writes.
- Before mutation, call status and require `contract_version=2` and `observed_schema=1|2`. Then
  call `ccsop_configure` with `action=set-flow`, `expected_config_sha256=<status after_sha256>`,
  and the requested flow.
- If status reports `config_valid=false`, display its validation error and raw owners. A legal
  explicit set may repair the owner keys only when the resulting whole config validates; an
  unrelated error is a zero-write failure. Point to `/sop-update` or a verified
  `.ccsop/backups/config/<sha256>.toml` preimage, never a manual-edit fallback.
- For schema 1, report `codex+claude` as `delivery=manual relay` and offer `/sop-update`.
- For schema 2, require the live tool catalog to contain `claude_implement` for `codex+claude`,
  report readiness/validation/apply policy from status, and explain that flow selection never
  enables the writer. The operator may opt in only outside the agent session by changing the
  generated `enabled=false`; this skill never performs or suggests an agent-side enable.
- If implement ownership changes, display the server's `safety_disable=true` and the forced
  `[implement.claude].enabled=false`.
- If the tool is missing, old, or the bridge was not restarted, make zero writes and tell the user
  to reconnect/restart `/mcp` (or start a new session). Never edit TOML or use a shell fallback.
- Show `review_provider`, `review_deepseek`, and `review_gemini` from status; follow the reference
  contract for DeepSeek/Gemini overrides instead of always displaying the counterpart.
