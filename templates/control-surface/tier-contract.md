# ccsop tier contract v2

- DeepSeek uses separate operator `[review.deepseek]` settings; status `review_deepseek` shows model/effort/context_window/max_tokens/timeout_seconds. There is no deepseek-review set-tier scope; the existing `review` scope still controls Codex only.
- `claude-review` → `[review.claude] backend/model/effort`.
- `codex-review` → `[review.codex] model/effort`.
- `gemini-review` → `[review.gemini] backend/model/effort` (defaults to `backend="cli"` using the Antigravity subscription, never silently falls back to paid API; effort values `""|low|medium|high|xhigh|max`; `cli_path`/`key_env`/`max_tokens`/`timeout_seconds`/`context_window` are operator-only).
- `codex-dispatch` → `[implement] model/effort` (`codex_implement` only).
- `codex-default` → `[codex] default_model/default_effort`.
- Codex effort values are `""|minimal|low|medium|high|xhigh|max|ultra`; `max` and `ultra` are model-dependent and the Codex host validates the effective model/effort pair at invocation.
- Update the plugin and reconnect the bridge before selecting `ultra`; existing models, efforts and ownership stay unchanged. `/sop-update` refreshes project-local skills and documentation: the updated bridge already accepts the value, but an agent following old local instructions may need this refresh. Unsupported combinations fail explicitly without silently lowering effort.
- Before reverting to an older bundle, replace every persisted `ultra` in the three Codex scopes through set-tier and confirm valid config. After downgrade, one invalid tier can be repaired only if whole-config validation passes. Multiple invalid tiers reject with zero writes: temporarily restore the compatible bridge and repair all scopes, or restore a verified config backup; never hand-edit TOML.
- Schema 2 adds `claude-implement` → `[implement.claude]` model/effort and shrink-only timeout/output/budget/ledger caps.
- backend/cli_path/version overrides/validation/additive globs/advisory apply/enabled (`claude-implement`) and Gemini operator keys are operator-only and rejected by the tool.
- Use the built-in `/model` for the current Claude, Codex, or Antigravity host session model/effort.
- Empty arguments and implicit triggers are read-only; explicit sets call `ccsop_configure`.
- Invalid-config status returns the error/raw tiers; explicit set repairs target keys only when whole-config validation passes, otherwise zero writes.
- Schema 1 still rejects `claude-implement`; schema 2 also requires a real `claude_implement` tool in the catalog.
