# DeepSeek reviewer setup

DeepSeek is a reviewer backend for the existing `codex_design_review`, `codex_code_review`
and `codex_fix_review` MCP tools. Their historical names do not select the model. Codex or
Claude remains the design/implementation owner; DeepSeek receives the selected documents,
the authoritative output contract, and committed code/fix diffs. It has no repository tools.

## Configure and launch

Use a bridge build that supports `review.provider="deepseek"`. Configure these operator-owned
fields in `.codex-review/config.toml` (merge existing tables; do not create duplicate tables):

```toml
[review]
provider = "deepseek"

[review.deepseek]
model = "deepseek-flash"
effort = "high"
key_env = "DEEPSEEK_API_KEY"
max_tokens = 32768
timeout_seconds = 600
context_window = 828000
```

Get a key from the [official console](https://platform.deepseek.com/api_keys) and keep it in
the MCP launch environment. For a local env file, exclude it from Git, restrict its permissions
to `0600`, and enter `DEEPSEEK_API_KEY=...` locally. Never paste the key into chat or TOML.
Node supports explicit env-file loading; register the equivalent command and arguments in
your MCP host, using absolute paths:

```sh
node --env-file=/absolute/project/.codex-review/deepseek.env /absolute/bridge/dist/server.js --config /absolute/project/.codex-review/config.toml
```

Restart/reconnect the MCP server after changing its executable or environment. An export in
another terminal does not reach an already-running server. `ccsop_configure action=status`
must show `review_provider=deepseek` and `review_deepseek.context_window=828000`. Status
validates configuration only; a successful real review proves credentials and API availability.

`context_window` is an operator-selected denominator for `prompt_tokens / context_window`,
not an API parameter that changes model capacity. `828K` means 828,000 tokens here. Existing
60%/80% thresholds mean warning at 496,800 and session rebuild at 662,400 input tokens.
Changing the denominator changes those thresholds. Each API request is fresh; its local
`deepseek:<UUID>` audit identity persists across ordinary fix rounds and changes on rebuild.
The current [model metadata](https://api-docs.deepseek.com/api/list-models/) and
[thinking controls](https://api-docs.deepseek.com/guides/thinking_mode/) define available models
and efforts. `low|high|max` is independent of Codex/Claude tiers. Our 32,768 output budget
includes reasoning; it is below the API maximum. The 600-second deadline is local policy.

`sop-flow`/`sop-tier` display and preserve these settings; their existing `review` scope still
controls Codex. There is no `deepseek-review` set-tier scope. The explicit operator path above
does not permit shell/TOML fallbacks for existing flow/tier/schema actions.

The translation provider is independent. DeepSeek review does not migrate it. To avoid Claude
for translation too, use maintained language resources or set `[translation].provider="none"`.
Keep Claude implementation disabled and Codex owners selected if no Claude work is desired.

## Verify

From a source checkout, build and bundle first. With the key loaded in the launch environment:

```sh
npm run smoke:deepseek
```

This opt-in script creates a temporary Git fixture and starts the real MCP bridge. It reviews a
design, detects a deliberately incorrect arithmetic implementation, then verifies its correction
after restarting the server. It leaves sanitized reports and an `evidence.json` in the reported
temporary directory. A missing key prints SKIP, which is not live acceptance. The script makes
paid API requests; routine unit tests use mocks and never make these requests.

## Failures and recovery

Missing keys fail before a request; 401 indicates authentication, 402 balance, 429 rate limiting.
Network errors, local timeouts, responses above 4 MiB, incomplete/empty/tool responses and invalid
usage fail explicitly. The bridge independently validates the reviewer JSON contract. A report
may be rejected even when the transport JSON is valid. Do not treat failure as Pass. The client
does not retry, change model or fall back to Claude; fix the cause before an explicit new call.
Failed requests may still incur usage that is absent from the successful-review ledger.

For code/fix, provide a committed diff range and a matching `changed_files` list; uncommitted
working-tree contents are not silently substituted. Include supporting source files in
`module_doc_paths` within allowed document roots when cross-file review needs them. Existing
diff limits remain in force.

## Switch away or downgrade

With a compatible bridge, change only `review.provider` to restore the desired existing
configuration. Leaving DeepSeek re-derives any active DeepSeek fix reviewer from the current
code-stage owner/legacy rules; switching records `provider_switch` and preserves counters and
conclusions. A missing key does not implicitly switch away.

An older bridge cannot parse the new provider enum. Before downgrading its binary:

1. Stop the bridge and back up the config and sessions directory outside that directory.
2. Read the configured `paths.sessions_dir`. Inspect JSON records without printing contents;
   flag `provider_kind === "deepseek"` or a `thread_history` entry whose `thread_id` starts with
   `deepseek:`. The command below lists only affected basenames and makes no changes.
3. Move the flagged state files to a separate quarantine directory outside `sessions_dir`;
   retain their audit history. Do not delete them or rewrite their enum to a different backend.
4. Restore a verified pre-DeepSeek config (or remove the override and DeepSeek table), then start
   the old bridge. Keep the compatible bundle/config/state backup for restoring those sessions.

```sh
node --input-type=module - /absolute/project/.codex-review/sessions <<'JS'
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
const dir = process.argv[2];
for (const name of readdirSync(dir)) {
  if (!name.endsWith('.json')) continue;
  const state = JSON.parse(readFileSync(join(dir, name), 'utf8'));
  if (state.provider_kind === 'deepseek' ||
      state.thread_history?.some(h => h.thread_id?.startsWith('deepseek:'))) console.log(name);
}
JS
```

Malformed JSON stops the scan; investigate it before downgrading. A new bundle on disk or a
fresh standalone process does not prove that an already-open desktop session reloaded it.
