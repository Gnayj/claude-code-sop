# ccsop review bridge config. Written into the target repo at .codex-review/config.toml by
# /sop-init. Placeholders <...> are filled by the wizard. The MIN_SAFETY_POLICY
# (sandboxMode=read-only / approvalPolicy=never / network=false / webSearch=false) is enforced by
# the server and cannot be relaxed here.

[meta]
project_id = "<PROJECT_ID>"
project_name = "<PROJECT_NAME>"
language = "<LANGUAGE>"          # the language /sop-init materialized docs in (en | zh | ...)
control_surface_schema = 2       # ccsop_configure contract; unknown future values fail closed
repo_root = ".."                 # relative to this config file (.codex-review/)
allowed_doc_roots = [
  "docs/",
  ".codex-review/templates/",
]

# Operating autonomy (claude-code-sop-collaboration.md §1.A). OPERATIONAL — the driver reads this;
# the review bridge ignores it. A missing/invalid value is fail-closed to "gated".
#
# Flow matrix (collaboration.md §1.D): who designs × who implements. The review bridge READS the
# two owner keys to derive each stage's reviewer (design review ← counterpart(design_owner);
# code review ← counterpart(implement_owner); fix review inherits the session's reviewer).
# PRECEDENCE / presence semantics:
#   - BOTH owner keys absent  -> legacy mode: [review].provider governs every stage (pre-flow-matrix
#     behavior, back-compat). Keep them absent if you only want a single global reviewer.
#   - ANY owner key present   -> derivation active (a missing counterpart key resolves "claude");
#     [review].provider = codex|claude is then ignored for stage selection.
#   - [review].provider = manual always forces manual delivery for every stage (flows stay valid;
#     the user forwards prompts/verdicts by hand).
#   - [review].provider = deepseek overrides design/code/fix to the official DeepSeek API,
#     including existing fix sessions. Removing it re-derives the fix reviewer from current code-stage owner/legacy rules.
#   - [review].provider = gemini overrides design/code/fix to Gemini (default backend="cli" via
#     Antigravity subscription, or explicit backend="api"), including existing fix sessions. Removing
#     it re-derives the fix reviewer from current code-stage owner/legacy rules.
#   - When design_owner or implement_owner is "gemini" (and no manual/deepseek/gemini override is set),
#     the default counterpart reviewer derives as "codex".
#   - Invalid values fail LOUD (bridge starts degraded) — never a silent fallback.
[collaboration]
autonomy = "gated"               # gated (default) | full-auto
# Default flow claude+claude = keys ABSENT (legacy mode, honors [review].provider). /sop-init
# uncomments + fills these only when a non-default flow is chosen:
# design_owner = "claude"        # claude | codex | gemini — who designs; the driving session is this CLI
# implement_owner = "claude"     # claude | codex | gemini — who implements (fix loop runs in its CLI)

[paths]
sop = "docs/methodology/project-delivery-sop.md"
collaboration_sop = "docs/methodology/claude-code-sop-collaboration.md"
handoff = "docs/records/current.md"
plans_active = "docs/plans/active"
plans_completed = "docs/plans/completed"
sessions_dir = ".codex-review/sessions"
backlog_dir = ".codex-review/backlog"
archive_dir = ".codex-review/archive"

# Which review backend to use (design §4.7). Default codex (cross-model heterogeneity).
[review]
provider = "<REVIEW_PROVIDER>"   # codex | claude | manual | deepseek | gemini
# Tool-less reviewer diff injection byte limit; exceeding it fails closed and requires a split review.
max_injected_diff_bytes = 262144

[review.design]
prompt_template = ".codex-review/templates/design-review.md.tpl"
verdict_enum = ["Go", "Go-after-fixes", "Rereview-after-fixes", "No-Go"]
trigger_clauses = "claude-code-sop-collaboration.md#4.5"

[review.code]
prompt_template = ".codex-review/templates/code-review.md.tpl"
verdict_enum = ["Pass", "Pass-after-fixes", "Rereview-after-fixes", "No-Go"]
rule_sections = ["9.A", "9.B", "9.C"]

[review.fix]
prompt_template = ".codex-review/templates/fix-review.md.tpl"
verdict_enum = ["All-fixed", "Partial", "New-issues", "Rereview-after-fixes", "No-Go"]

# Shared codex defaults. Fallbacks:
# review model/effort: review.codex.model/effort -> codex.default_model/default_effort -> SDK default
# implement model/effort: implement.model/effort -> codex.default_model/default_effort -> SDK default
# The implement writer no longer inherits review.codex.model.
[codex]
default_model = ""
default_effort = ""              # "" | minimal | low | medium | high | xhigh | max | ultra (model-dependent)

# codex CLI binary resolution (bridge is a single self-contained bundle; the codex CLI is the one
# runtime input it still needs). Resolution order — first hit wins:
#   1. path  (this key)      — explicit operator override; highest precedence.
#   2. @openai/codex package — if installed in the bridge's node_modules; deterministic, version-pinned.
#   3. codex on PATH         — usually already present: /sop-init requires a Codex login for provider=codex.
#   4. none of the above     — the bridge returns a legible "no codex binary" error naming all three
#                              remedies (it does NOT crash).
# Compatibility: an explicit `path` that fails the liveness smoke-check warns and proceeds (you chose it).
# An implicit PATH hit that fails does NOT silently proceed — since PATH is only reached after the
# package link already missed, it uses a package candidate only if one is actually present, otherwise
# returns the legible "no codex binary" error. Leave "" to use the chain from link 2; set to pin a binary.
path = ""

# Per-provider tuning.
[review.codex]
model = ""                       # "" = SDK default
effort = ""                      # "" | minimal | low | medium | high | xhigh | max | ultra (model-dependent)

# "cli" runs `claude -p` against the logged-in subscription; "api" uses ANTHROPIC_API_KEY credits.
# Claude effort differs from codex effort: "" | low | medium | high | xhigh | max (no minimal).
[review.claude]
backend = "api"                  # api | cli
model = ""                       # "" = a strong default (claude-opus-4-8)
effort = ""                      # "" | low | medium | high | xhigh | max
cli_path = ""                    # CLI binary override; "" = find claude on PATH
max_tokens = 16000               # API-only; CLI has no per-turn output-limit argument
key_env = "ANTHROPIC_API_KEY"    # API-only; CLI subscription does not need an API key
context_window = 200000          # API-only; CLI uses its reported context window

# Operator configuration; sop-flow/tier preserve these fields and display them read-only.
# The key must be in the MCP process environment, never in this TOML or a tracked file.
[review.deepseek]
model = "deepseek-flash"
effort = "high"                  # low | high | max; independent of Codex/Claude tiers
key_env = "DEEPSEEK_API_KEY"
max_tokens = 32768               # includes reasoning; truncated responses fail explicitly
timeout_seconds = 600            # local HTTP deadline; no automatic retry/fallback
context_window = 828000          # 828K estimation denominator, not an API capacity parameter

# "cli" (default) runs `agy` in an isolated ephemeral HOME using your Antigravity subscription and
# NEVER silently falls back to paid "api". "api" calls the official Gemini REST API via GEMINI_API_KEY.
[review.gemini]
backend = "cli"                  # cli (default, subscription) | api (GEMINI_API_KEY)
model = ""                       # "" = CLI host default (cli) or gemini-2.5-pro (api)
effort = ""                      # "" | low | medium | high | xhigh | max
cli_path = ""                    # operator-only; "" = find agy on PATH
key_env = "GEMINI_API_KEY"       # API-only; CLI subscription does not need an API key
max_tokens = 16384               # API-only; generationConfig.maxOutputTokens
timeout_seconds = 600            # local deadline for both CLI spawn and API HTTP request
context_window = 1000000         # estimation denominator, not an API capacity parameter

[review.manual]
sessions_dir = ""                # "" = reuse paths.sessions_dir

# codex_implement — "Claude presides + codex writes" dispatch tool (collaboration.md §1.D,
# claude+codex flow only; design ccsop-codex-implement, proposal mode). The tool NEVER writes
# your repository: it returns a validated patch under .codex-review/dispatches/ which the DRIVER
# reviews and applies (`git apply --check` then `git apply`). Ships DISABLED; /sop-init enables it
# only when design_owner=claude AND implement_owner=codex. Thresholds are shrink-only.
[implement]
enabled = false
model = ""                       # see codex fallback chains above
effort = ""                      # "" | minimal | low | medium | high | xhigh | max | ultra (model-dependent); see chains above
max_implement_rounds = 3         # dispatch budget per design_id (shrink-only, server max 3)
max_file_bytes = 2097152         # v1 text-only patch contract: per-file cap, BOTH delta sides (shrink-only)

# claude_implement — optional "Codex presides + Claude writes" proposal adapter. Linux+bwrap
# only. It shares the same server-side snapshot/capture/allowlist transaction as codex_implement,
# never writes the caller repository, and ships DISABLED. /sop-init and $sop-flow never enable it:
# after checking readiness, the operator must opt in outside the agent session.
[implement.claude]
enabled = false
backend = "cli"                  # operator-only; Phase 2 v1 supports cli only
model = "opus"
effort = "max"                   # "" | low | medium | high | xhigh | max
cli_path = ""                    # operator-only; absolute pin recommended
timeout_seconds = 900            # shrink-only; compiled maximum 900
max_output_bytes = 1048576       # shrink-only; compiled maximum 1 MiB
max_budget_usd = 5.0             # shrink-only CLI limit and durable reserve
supported_version_range = ">=2.1.220 <2.2.0" # operator-only certified range
allow_uncertified_version = false            # operator-only escape hatch; probe still mandatory
max_dispatches_per_design = 3                # shrink-only durable ledger cap
max_cumulative_wall_seconds = 3600           # shrink-only per-design cap
max_cumulative_budget_usd = 20.0              # shrink-only per-design cap
max_daily_budget_usd = 50.0                   # shrink-only UTC-day cap
validation_commands = []                      # operator-only argv arrays, e.g. [["npm","test"]]
validation_definition_paths = []              # operator-only exact preimage roots
validation_additive_test_globs = []            # operator-only baseline-only test globs
allow_advisory_apply = false                  # operator-only; default advisory is export-only

# Doc translation provider (design §4.3 / Q8) — INDEPENDENT of review.provider. When
# review.provider=manual, translation defaults to unsupported (bring your own translated
# templates or set translation.provider explicitly); never silently borrow the review model.
[translation]
provider = "<TRANSLATION_PROVIDER>"   # claude | none ; "none" = BYO translated docs

[state]
lock_timeout_seconds = 30
session_retention_days = 90
backlog_retention_days = 180

[circuit_breakers]
max_design_review_rounds = 3
max_code_review_rounds = 3
max_fix_review_rounds = 3
scope_drift_lines_threshold = 400
context_warn_pct = 0.60
context_force_new_thread_pct = 0.80
codex_failure_streak_threshold = 3
parser_failure_streak_threshold = 3
design_mechanical_max_sections = 8
code_mechanical_max_fix_lines = 100
code_mechanical_max_modules = 1

[safety]
extra_danger_verbs_regex = ""    # may ADD danger patterns; cannot relax MIN_SAFETY_POLICY
