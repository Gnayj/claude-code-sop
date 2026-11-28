# Gemini reviewer & Antigravity CLI setup

ccsop supports **Gemini** as both a driving owner (`design_owner` / `implement_owner` in the 9-flow
matrix) and an independent reviewer (`review.provider = "gemini"`), plus native installation from
**Antigravity CLI (`agy`)**.

## Install directly from Antigravity CLI

Install the plugin from the repository (or a local checkout):

```bash
agy plugin install https://github.com/Gnayj/claude-code-sop
# or from a local clone:
agy plugin install /path/to/ccsop
agy plugin list --json
```

Start a new Antigravity session in your target repository and invoke `/sop-init` (or the
discovered namespaced skill). For an Antigravity-driven fresh install without explicit flow flags,
ccsop defaults to `gemini+gemini` with independent `codex` review (`counterpartOf("gemini") = "codex"`).

Initialization materializes `docs/`, `.agents/skills/{project-sop,handoff,simplify,sop-flow,sop-tier}/`,
the `AGENTS.md` managed pointer, `.codex-review/config.toml`, `.ccsop/manifest.json`, and binds
project-scoped MCP using the shipped prebuilt entrypoint:

```bash
node "<abs-installed-plugin>/mcp/codex-review/dist/server.js" \
  --bind-antigravity-mcp \
  --target "<abs-target-repo>" \
  --plugin-root "<abs-installed-plugin>"
```

This creates `.agents/plugins/ccsop-review/{plugin.json,mcp_config.json}` and provenance at
`.ccsop/antigravity-mcp.json` inside a 4-file atomic transaction (including `.gitignore` when an
API env file is required) with full preimage rollback on failure. It **never** modifies global
`~/.gemini/config/mcp_config.json`.

Start a new Antigravity session in the target repository to verify discovery of `/handoff` and
`ccsop-review`, then run `ccsop_configure` with `action="status"` (`config_valid=true`).

## Configure Gemini as reviewer (`[review.gemini]`)

`[review.gemini]` defaults to **`backend = "cli"`** (Antigravity subscription login, zero extra API
charges) and **never silently falls back to the paid Gemini REST API**, even if `GEMINI_API_KEY` is
set in your environment.

```toml
[review]
provider = "gemini"

[review.gemini]
backend = "cli"                  # cli (default, Antigravity subscription) | api (GEMINI_API_KEY)
model = ""                       # "" = CLI host default (cli) or gemini-2.5-pro (api)
effort = ""                      # "" | low | medium | high | xhigh | max
cli_path = ""                    # operator-only; "" = resolve agy on PATH
key_env = "GEMINI_API_KEY"       # API-only; ignored with warning under backend="cli"
max_tokens = 16384               # API-only; ignored with warning under backend="cli"
timeout_seconds = 600            # local deadline for both CLI spawn and API HTTP request
context_window = 1000000         # estimation denominator, not an API capacity parameter
```

Use `/sop-tier gemini model=... effort=... backend=cli|api` (or Codex `$sop-tier gemini-review ...`)
to adjust `backend`, `model`, and `effort` via `ccsop_configure`. `cli_path`, `key_env`,
`max_tokens`, `timeout_seconds`, and `context_window` remain operator-only.

### Subscription CLI backend (`backend = "cli"`, default)

- Requires a working `agy` binary (`[review.gemini].cli_path` or `agy` on `PATH`) and an active
  Antigravity login (`~/.gemini/antigravity-cli/antigravity-oauth-token`, regular non-symlink file).
- **Pre-execution isolation**: every review turn runs `agy` in headless `stream-json` mode with
  `--sandbox --disable-slash-commands`, a fresh empty `0700` `cwd`, a stripped allowlist `env`
  (no API keys or `XDG_*`), and an ephemeral `0700` `HOME` containing **only** a `0600` copy of
  `antigravity-oauth-token` and an empty `mcp_config.json` (`{"mcpServers":{}}`). User-level
  plugins, hooks, skills, and MCP servers are never mounted into the reviewer process.
- Stream `init` / `step_update` auditing and post-run empty-`cwd` checks fail closed with
  `GeminiCliIsolationError` if any tool invocation or file write occurs.
- **Cleanup boundary**: `finally` removes the ephemeral turn directory on normal completion and
  catchable errors (explicitly failing if cleanup fails). Because `finally` cannot run on `SIGKILL`
  or host power loss, stale `turn-<pid>-<nonce>` directories owned by the current UID under
  `<tmpdir>/ccsop-gemini-review-<uid>` are automatically reclaimed on startup and before each new
  turn once their PID is dead.
- Missing CLI, missing OAuth token, timeouts, isolation errors, and subscription quota limits all
  fail explicitly and **never** fall back to `backend = "api"`.

### Official Gemini REST API backend (`backend = "api"`, explicit opt-in)

- Uses Node native `fetch` (zero extra npm dependencies) against
  `https://generativelanguage.googleapis.com/v1beta/models/<model>:generateContent` with the API
  key passed in `x-goog-api-key` (never in URLs, TOML, manifests, or logs).
- Store `GEMINI_API_KEY=...` in a local Git-ignored `.codex-review/gemini.env` file (`mode 0600`,
  regular non-symlink) and re-run `/sop-update` so `--bind-antigravity-mcp` adds `--env-file=...`
  to `.agents/plugins/ccsop-review/mcp_config.json` and updates `.ccsop/antigravity-mcp.json`.
- **Verified model × effort capability table (fail-fast before HTTP)**:
  - `effort = ""`: omits `thinkingConfig` for any syntactically valid model ID.
  - Gemini 2.5 (`gemini-2.5-pro`, `gemini-2.5-flash`, `gemini-2.5-flash-lite`): maps `low|medium|high|xhigh|max`
    to `thinkingConfig.thinkingBudget` (`1024|4096|8192|16384|24576`), failing fast if
    `thinkingBudget >= max_tokens`.
  - Gemini 3 (`gemini-3.8-flash`, `gemini-3.6-flash`, `gemini-3.5-flash-lite`,
    `gemini-3.1-pro-preview`, `gemini-3-flash-preview`, `gemini-3-pro-preview`): maps
    `low|medium|high` to `thinkingConfig.thinkingLevel`; rejects `xhigh|max` before sending HTTP.
  - Gemini 4 (`gemini-4-neon`, `gemini-4-carbon`, `gemini-4-argon`, `gemini-4-hydrogen`): maps
    `low|medium|high|xhigh` to `thinkingConfig.thinkingLevel`; rejects `max` before sending HTTP.
  - Any unlisted or future model ID with non-empty `effort` fails fast before sending HTTP.
- **Verification honesty**: live paid Gemini REST API calls are marked **`NOT_VERIFIED`** unless an
  operator explicitly runs live verification with their own paid `GEMINI_API_KEY`; CLI dogfood and
  mocked unit tests never substitute for live API acceptance.

## Flow matrix & host entry rules

`design_owner` and `implement_owner` each accept `claude | codex | gemini` (9 flows). Without an
explicit `manual | deepseek | gemini` override, `gemini` defaults to `codex` as its independent
counterpart reviewer. Each driving host may mutate only its own `design_owner` prefix:

- Claude `/sop-flow`: `claude+claude`, `claude+codex`, `claude+gemini`
- Codex `$sop-flow`: `codex+codex`, `codex+claude`, `codex+gemini`
- Antigravity `/sop-flow`: `gemini+gemini`, `gemini+codex`, `gemini+claude`

Setting `review.provider = "gemini"` overrides design/code/fix (including existing fix sessions).
Removing that override re-derives active `gemini` fix sessions from the current code-stage rule and
records `provider_switch`.

## Verify

From a source checkout, build and bundle first, then run the opt-in CLI smoke + sentinel isolation
script:

```bash
cd mcp/codex-review
npm run build && npm run bundle && npm run audit:bundle
npm run smoke:gemini
```

## Switch away or downgrade to `0.4.0`

With a compatible (`>=0.5.0`) bridge, change `review.provider` or owners through `ccsop_configure`
(`/sop-flow`). Older `0.4.0` binaries do not recognize `gemini` in `ProviderKindSchema` or
`OwnerSchema`. Before downgrading to `0.4.0`:

1. Stop the MCP bridge and back up `.codex-review/config.toml` and `paths.sessions_dir`.
2. Scan `paths.sessions_dir` for any session with `provider_kind === "gemini"` or `thread_history`
   containing a `gemini:` thread ID:
   ```sh
   node --input-type=module - /absolute/project/.codex-review/sessions <<'JS'
   import { readdirSync, readFileSync } from 'node:fs';
   import { join } from 'node:path';
   const dir = process.argv[2];
   for (const name of readdirSync(dir)) {
     if (!name.endsWith('.json')) continue;
     const state = JSON.parse(readFileSync(join(dir, name), 'utf8'));
     if (state.provider_kind === 'gemini' ||
         state.thread_history?.some(h => h.thread_id?.startsWith('gemini:'))) console.log(name);
   }
   JS
   ```
3. Move flagged session files to a quarantine directory outside `sessions_dir` (retain audit
   history; do not rewrite their provider enum).
4. Replace `gemini` owners and `review.provider = "gemini"` with `0.4.0`-supported values (or
   restore a verified pre-`0.5.0` config backup), then start the older bridge.
