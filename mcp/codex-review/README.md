# @gnayj/ccsop-review-mcp

MCP server that gives Claude Code, Codex CLI, and Antigravity CLI automated **design / code / fix
review** through a pluggable `ReviewProvider` abstraction. The provider is chosen by
`review.provider` (and `[collaboration]` owners) in `.codex-review/config.toml`:

- `codex` (default) — review via the Codex SDK (`@openai/codex-sdk`). Cross-model review.
- `claude` — review via Claude CLI (`backend = "cli"`) or Anthropic SDK (`backend = "api"`).
- `gemini` — review via Antigravity CLI (`backend = "cli"`, default subscription path in an
  isolated ephemeral `HOME`; never silently falls back to paid API) or official Gemini REST API
  (`backend = "api"`, explicit opt-in via `GEMINI_API_KEY`). See [GEMINI.md](GEMINI.md).
- `deepseek` — review via the official DeepSeek API (`DEEPSEEK_API_KEY`). See [DEEPSEEK.md](DEEPSEEK.md).
- `manual` — write a prompt for a human / external reviewer, ingest the pasted verdict.

The orchestrator owns parsing, the server-authoritative envelope, usage accounting,
context/thread management, drift detection, and circuit breakers; a provider only produces
one raw review turn (design §4.7).

This package ships inside the **ccsop** plugin as a prebuilt single-file bundle (`dist/server.js`)
and also exposes a bounded `--bind-antigravity-mcp` CLI subcommand used by Antigravity lifecycle
skills for transactional workspace MCP binding.

## Build & Test

```bash
cd mcp/codex-review
npm install
npm run typecheck
npm run build
npm run bundle
npm run audit:bundle
npm test
```

## Tools exposed via MCP

- `codex_design_review` — design pre-review (only when SOP §4.5 triggers are hit)
- `codex_code_review` — run after an implement slice
- `codex_fix_review` — run after applying review fixes
- `codex_implement` — bounded proposal-mode Codex writer (`claude+codex`, default off)
- `claude_implement` — bounded proposal-mode Claude writer (`codex+claude`, schema 2, operator opt-in)
- `ccsop_configure` — deterministic CAS flow/tier/schema configuration writer

## Configuration

See the `[review]` section of `.codex-review/config.toml`: `provider`, the per-stage
`[review.design|code|fix]` templates/verdict enums, and the per-provider
`[review.codex|claude|gemini|deepseek|manual]` subtables.
