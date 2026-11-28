# ccsop flow contract v2

- The Claude command (`/sop-flow`) accepts only `claude+claude` / `claude+codex` / `claude+gemini`.
- The Codex skill (`$sop-flow`) accepts only `codex+codex` / `codex+claude` / `codex+gemini`.
- The Antigravity skill (`/sop-flow`) accepts only `gemini+gemini` / `gemini+codex` / `gemini+claude`; when host identity cannot be determined unambiguously it stays read-only with zero writes.
- Empty arguments and implicit triggers are read-only; explicit sets call `ccsop_configure`.
- A missing, old, or unrestarted bridge causes zero writes and `/mcp` reconnect guidance.
- Invalid-config status returns the error/raw owners; explicit set repairs target keys only when whole-config validation passes, otherwise zero writes.
- Schema 1 preserves Phase 1: `codex+claude` is manual relay and flow/Codex/Gemini tiers remain usable.
- With schema 2 and `claude_implement` in the bridge catalog, `codex+claude` can use the proposal adapter; flow never auto-enables it.
- Changing implement owner atomically forces `[implement.claude].enabled=false`; only an operator outside the agent session may re-enable it.
- Shell/manual-TOML fallbacks for flow/tier actions are forbidden; schema migration and rollback use server-fixed actions only.
- Reviewers: codex|claude|manual|deepseek|gemini. Without an override, a Gemini owner defaults to codex review; manual/deepseek/gemini override every stage (including existing fix reviewers); removing an override re-derives the code reviewer and preserves audit history.
- A separate operator TOML path supports [review].provider and [review.deepseek]; status shows review_deepseek and review_gemini, and flow/tier mutations preserve them.
