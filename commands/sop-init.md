---
description: Scaffold the ccsop delivery workflow into the current repo — interactive first-time setup. Materializes docs/ scaffolding + task templates + review config + permission baseline, and writes the .ccsop/manifest.json provenance file. Idempotent (skips existing; --force to overwrite).
---

# /sop-init — first-time scaffold wizard

You are scaffolding the **ccsop** delivery workflow into the user's repository. The plugin root is
`${CLAUDE_PLUGIN_ROOT}`; the target repo is `${CLAUDE_PROJECT_DIR}` (cwd). Work only in the target repo.

Argument `$ARGUMENTS` may contain flags: `--project-name <name>`, `--lang <en|zh|de|...>`,
`--provider <codex|claude|manual|deepseek|gemini>`, `--force`, and the branch-policy flags:
`--branch-profile <git-flow|github-flow>`, `--stable-branch <name>`, `--integration-branch <name>`,
`--canonical-repo <url>`, `--topic-namespace <none|prefix/>`, `--merge-method <merge|squash>`. Resolve absent values in Step 2.

**Host task-tool guard (whole command):** the numbered steps below are the complete execution plan.
Do not call any host task/todo-tracking tool, including but not limited to `TaskCreate`,
`TaskUpdate`, `TaskList`, `TaskGet`, and `TodoWrite`, and do not discover such a tool just to mirror
this plan. These tools are not required for scaffolding and may be absent from the live
discovered-tool set. This does not restrict a live-schema user-question tool, including the
structured-question tool used for genuine Step 2 decisions; that tool must still satisfy its live
schema and the one-decision-per-call rule below.

## Step 0 — Orphaned-root guard

If `${CLAUDE_PLUGIN_ROOT}/.orphaned_at` exists, **abort**: the plugin root is an orphaned cache
snapshot (plugin updated mid-session). Materializing from it scaffolds a stale version. Tell the
user to restart the session / reload plugins, then re-run. Never auto-resolve to a sibling dir.

## Step 0.A — Branch argument preflight

After the orphan guard and before writes, reject duplicate/unknown flags, missing values and
invalid enum values. Validate branch fields using the current plugin's project-delivery-sop.md
§9.A, including complete ref checks (no contextual shorthand), canonical fetch/push identity and
profile/role/merge-method constraints. Explicit invalid values are errors, not invitations to
silently substitute defaults. Defer facts depending on the selected profile to Step 2; retain
their explicit values. This command does not create refs or change hosting protection.

## Step 1 — Detect environment

- Read `${CLAUDE_PLUGIN_ROOT}/templates/control-surface/codex-skill-host-contract.md` before any
  Codex host/materialization decision. Its minimum CLI, canonical/legacy roots, five-entry set,
  preserve-only gate behavior, and rollback flag are the machine-derived authority; do not
  reconstruct those facts from this prose.
- Is this a git repo? If not, tell the user to `git init` first and stop (or proceed if they confirm).
- Does `docs/` already exist with ccsop scaffolding (`.ccsop/manifest.json` present)? If yes, this is
  not first-time — tell the user to use `/sop-update` instead, and stop unless `--force`.
- Provider dependency probe (report, don't auto-install):
  - `codex`: node present + a resolvable Codex CLI binary (the package fallback already present in
    the bridge dir, or `codex` on `PATH`) + a Codex credential/login. A first init has no project
    config path yet; on `--force` in an adopted repo, also accept an explicit `[codex] path`.
    The full runtime resolution chain is `[codex] path` → package fallback → `PATH` (Step 6 and
    `/sop-update` Step 5). The shipped review bridge is a self-contained bundle: do **not** require
    `@openai/codex-sdk` to be installable and do not run `npm install` during this probe. Step 6
    handles the optional package fallback only when no binary resolves.
  - `claude`: either a `claude` executable on `PATH` with an active login, or
    `ANTHROPIC_API_KEY` set. The CLI backend uses the login subscription and needs no API key;
    the API backend uses API credits and requires the key.
  - `manual`: none.
  - `deepseek`: Node with native fetch and `DEEPSEEK_API_KEY` available to the MCP server
    process. Check presence only; never print the value or put it in TOML. No Claude/Codex
    reviewer login or extra CLI is needed. Document env-file loading at MCP launch and API
    balance readiness; an unavailable key leaves review pending, not a fake connectivity pass.
  - `gemini`: default `backend = "cli"` requires a resolvable `agy` CLI (`[review.gemini] cli_path`
    or `agy` on `PATH`) and a regular non-symlink `~/.gemini/antigravity-cli/antigravity-oauth-token`
    from an active Antigravity login (no API key required; never falls back to paid API). Explicit
    `backend = "api"` requires Node native fetch and `GEMINI_API_KEY` available to the MCP process
    (check presence only; never print or store in TOML).
- Codex scaffold host gate (only when the selected flow/config actually uses Codex, or when a
  legacy `.codex/skills/project-sop/SKILL.md` exists): parse `codex --version` with standard semver
  prerelease ordering. Canonical skill materialization requires the host-contract minimum
  (`codex-cli >= 0.145.0-alpha.2` in contract v1). `alpha.1`, missing, or unparseable versions
  preserve any legacy
  bytes and the current pointer, create no canonical duplicate, and report a scoped conflict. If
  a prior verified migration already left canonical-only state, preserve that state and point the
  user to `/sop-update --rollback-codex-skills`; never synthesize legacy bytes. A Claude-only
  consumer with no legacy skill skips this probe with a note.

## Step 2 — Ask (skip any already given as a flag)

Resolve or ask **one decision per tool call** (chunked confirmation, SOP §4). Never batch multiple
unresolved decisions into one structured-question call. A structured choice is only for a real
preference fork, must satisfy the live host tool schema, and must contain at least two mutually
exclusive genuine options. If only one value is possible, state and adopt it without calling a
choice tool. If candidates exceed the host maximum, stage the choice or use free text. Skip every
decision already supplied by a flag.

1. **project name** (for `[meta]` + the handoff title):
   - With `--project-name`, use that value after the validation below; do not ask.
   - Otherwise derive the default from `${CLAUDE_PROJECT_DIR}`'s basename, state
     `Using project name "<basename>" (override with --project-name <name>)`, and adopt it without
     a structured question. Only an empty / `.` / `/` / otherwise invalid derived basename falls
     back to an ordinary free-text question; project name is never a one-option choice.
   - Trim surrounding whitespace; require 1–128 Unicode scalars; reject NUL, CR/LF, and every C0
     control. An invalid explicit flag aborts the whole command before any target write with the
     exact reason and a corrected rerun example; never truncate or silently fall back to a prompt.
     Validate a free-text fallback answer by the same rule.
   - Keep the validated Unicode display name for the handoff. Derive `<PROJECT_ID>`
     deterministically: lowercase; collapse runs outside `[a-z0-9._-]` to `-`; trim leading/trailing
     punctuation; cap at 64 chars; if empty, use
     `project-<first-8-hex-of-sha256(abs-target-path)>`.
2. **language** for materialized docs (`en` canonical; maintained `zh` and `de` aliases; or another
   valid locale translated once via the §4.3 pipeline; see `/sop-lang`).
3. **review.provider** (`codex` default | `claude` | `manual` | `deepseek` | `gemini`) — note the codex heterogeneity
   advantage. For Claude, `backend="cli"` uses the logged-in subscription without an API key;
   `backend="api"` uses API credits and requires `ANTHROPIC_API_KEY`. For Gemini, default
   `backend="cli"` uses the logged-in Antigravity subscription in an isolated ephemeral HOME and
   never falls back to paid API; explicit `backend="api"` uses `GEMINI_API_KEY`.
4. **translation.provider** (only if language ≠ en): `claude` | `none` (BYO translated docs). If review.provider=manual, translation defaults to `none` (do NOT borrow the review model).
5. **collaboration flow** (`claude+claude` default | `claude+codex` | `claude+gemini` | `codex+codex` | `codex+claude` | `codex+gemini` | `gemini+gemini` | `gemini+codex` | `gemini+claude`) —
   who designs × who implements (collaboration.md §1.D); each stage's default reviewer is the counterpart
   model (`claude→codex`, `codex→claude`, `gemini→codex`), and the driving session lives in the design owner's CLI.
   The standing default can be changed later from the driving CLI (`claude+*` via Claude `/sop-flow`,
   `codex+*` via Codex `$sop-flow`, `gemini+*` via Antigravity `/sop-flow`).
   - `claude+claude` → leave the `[collaboration]` owner keys **absent** (legacy mode: `review.provider`
     governs — this also keeps a `review.provider=claude` choice meaningful).
   - Any other flow → uncomment + fill `design_owner` / `implement_owner` in the config (Step 5) and
     materialize the **shared `.agents/skills/` scaffold** (Step 3.A). Non-default flows pair naturally with
     `review.provider=codex|claude` (auto delivery); `manual` still forces manual delivery per stage.
     An explicit `deepseek` or `gemini` choice survives flow selection and overrides all review stages.
   - **Exactly `claude+codex`** (and ONLY that conjunction — not `codex+codex`, not partial-owner
     configs): additionally set `[implement] enabled = true` (Step 5) to activate the
     `codex_implement` preside-mode dispatch tool (collaboration.md §1.D rule 3.A — the tool never
     writes the repo; it returns patch artifacts the driver reviews + applies). All other flows
     keep `enabled = false`.
   - **Exactly `codex+claude`**: materialize the schema-2 `[implement.claude]` section but keep
     `enabled=false`. Probe Linux/bwrap/prlimit/Claude CLI readiness and display validation/apply
     readiness. Never enable it from this command; the operator may opt in only outside the agent
     session after reviewing the generated config.

6. **branch policy** — read `templates/docs-scaffold/methodology/project-delivery-sop.md §9.A`.
   Use already-explicit project decisions/flags; otherwise ask the user to choose `git-flow` or
   `github-flow`, with the applicability explanation from that section. Collect missing factual
   role/canonical/namespace/merge values as one coherent route question, not one repeated approval
   per field. Do not infer the profile from branch presence or guess main for a master/trunk repo.
   Only one possible github-flow integration role is a derived equality, not another preference.
   Validate the complete declaration and resolve existing role refs. If a required role does not
   exist, report the setup prerequisite; ordinary scaffold installation may continue, but do not
   write an active-looking declaration or report `branching-ready` until it is satisfied.

## Step 3 — Materialize the docs scaffold

**Step 3.0 — maintained-language preflight (BEFORE any target write, when language ≠ en and a
maintained manifest exists)**: normalize the language alias to its canonical i18n dir first, then
resolve **every** in-scope target through
`${CLAUDE_PLUGIN_ROOT}/templates/i18n/<canonical-lang>/i18n-manifest.json`: each `template_id` must
match **exactly one** manifest entry (`source_path` equality) AND that entry's `target_rel` artifact
must exist on disk. The in-scope review-prompt seed set is always every current
`templates/review-prompts/*.tpl`; current flow,
owner, or enablement state may not prune it. `claude+claude` changes only the optional Step 3.A
Codex scaffold. The sole exception is the language-neutral
`codex-scaffold/skills/simplify/references/contract.json`: require its EN canonical to exist and
copy those exact bytes, but do not look for an i18n mapping. Collect ALL failures (missing,
ambiguous, artifact-absent); if any → **abort the
whole command with the failure list** — copy nothing, create nothing, back up nothing, update
nothing. Only a fully-resolved preflight may proceed to materialization.

Copy `${CLAUDE_PLUGIN_ROOT}/templates/docs-scaffold/` into the target `docs/`:
- `methodology/{project-delivery-sop,claude-code-sop-collaboration,workflow-overview,model-tier-strategy,index}.md`
- `plans/_template-{design,implement}.txt`; create empty `plans/active/` + `plans/completed/`
- `{design,runbooks,references}/index.md`; `docs/README.md`
- `records/current.md` — **only if absent**; fill `<PROJECT_NAME>` / `<YYYY-MM-DD>`; mark `owner=overlay`.

If language ≠ en, resolve the translation **source** (see `docs/design/ccsop-framework/i18n-docs-design.md`).
The exported `MAINTAINED_LANGUAGE_ALIASES` table and `resolveLanguage` function in
`${CLAUDE_PLUGIN_ROOT}/mcp/codex-review/src/control-surface-contract.ts` are the machine authority.
Trim surrounding whitespace, use case-insensitive lookup with `_` converted to `-` for lookup only,
and preserve the trimmed spelling of valid unmaintained locales. The exact maintained aliases are
`zh` / `zh-CN` / `zh_CN` / `zh-Hans` / `zh_Hans` → **`zh-CN`** and
`de` / `de-DE` / `de_DE` → **`de-DE`**. Values such as `de-AT`, `de-CH`, `zh-Hant`, `zh-TW`,
`dee`, and `de-Latn` remain valid unmaintained locales; missing, empty, or grammar-invalid values
are invalid. Use a maintained canonical form for the manifest lookup, copied artifacts, and
recorded `language` / `translation_source`:
- **Maintained language** — `${CLAUDE_PLUGIN_ROOT}/templates/i18n/<canonical-lang>/i18n-manifest.json` exists:
  **copy the vetted translated artifacts** for every translatable in-scope target (provenance
  `translation_source=maintained`), plus the exact language-neutral simplify JSON described above.
  **All-or-nothing = the Step 3.0 preflight** (exactly-one mapping + artifact existence for every
  in-scope target, verified **before any write**; never silently mix with on-the-fly).
- **Unmaintained language** — no such manifest: run each file through the placeholder-protection translation
  pipeline (see `/sop-lang` Step "Pipeline") before writing — never translate machine-stable surfaces
  (`translation_source=on-the-fly`).
- Verify: `/sop-init --lang zh` resolves to `templates/i18n/zh-CN/`, and
  `/sop-init --lang de` resolves to `templates/i18n/de-DE/`; both are maintained and record
  `translation_source=maintained`, not fallback.

**Idempotency & write policy by file class** (classify each target before writing):
- **overlay** (`records/current.md`): create only if absent; never overwrite, even with `--force`.
- **seed** (ccsop-seeded but consumer-owned — see the seed set below): create if absent; if it already
  exists, **preserve + warn** by default (record `preserved (consumer-owned)`) — do NOT overwrite, even
  with `--force`, **unless** there is proof the on-disk file is the pristine rendered stub (its **LF-normalized**
  `sha256` — see Step 4 — equals the `rendered_sha` an existing manifest recorded for that path). On a first-time `/sop-init`
  there is no manifest baseline, so an already-existing seed file is treated as consumer content → preserve + warn.
- **ccsop** (everything else): if it already exists, **skip** (record `skipped`) unless `--force` (then
  back up `<file>.ccsop-bak` and overwrite).

For eligible existing Markdown, extract and validate consumer blocks from the original preimage
BEFORE any forced overwrite. Use `/sop-update` Step 2.A to strip/render/reinsert; stage the SOP and
its Step 3.B declaration decision together, and publish only after the complete postimage validates.
Malformed blocks, an unresolved declaration conflict, or a missing/duplicate §9.A preserve the
original SOP and its manifest entry. The generic `--force` overwrite rule never discards a block
before Step 3.B can preserve it; a backup alone does not satisfy consumer-content preservation.

Record `created` / `skipped` / `preserved (consumer-owned)` per file.

**Seed set (path-based — authoritative; overrides any manifest `owner` on these paths). Match on the
normalized target-repo path:** the nav/index stubs `docs/{methodology,design,runbooks,references}/index.md`
+ the review-prompt templates `.codex-review/templates/*.tpl` (the latter materialized in Step 5 — the same
seed policy applies there) + every materialized `.agents/skills/**` file.

## Step 3.A — Shared `.agents/skills/` scaffold (when the chosen flow involves `codex` or `gemini`, or on request)

After the Step 1 version gate passes, materialize
`${CLAUDE_PLUGIN_ROOT}/templates/codex-scaffold/skills/**` to canonical
`.agents/skills/**`. The five discoverable entries are `project-sop`, `handoff`, `simplify`,
`sop-flow`, and `sop-tier`; include their reference files. Every materialized skill/reference is
**`owner=seed`**: create if absent, re-render only when manifest provenance proves it pristine,
otherwise preserve+warn. The simplify machine contract is copied once from the EN canonical
`simplify/references/contract.json` for every language; it is never translated.

If legacy `.codex/skills/project-sop/SKILL.md` exists, make the skill tree, manifest entry, and
AGENTS pointer one transaction:

1. Trust pristine only when its `owner=seed` manifest entry and `rendered_sha` match, or its bytes
   exactly match the built-in historical-release hash table. Missing/corrupt manifest, foreign
   owner, or unknown bytes is `legacy-skill-unknown-provenance`; preserve it and create no duplicate.
2. If pristine and canonical destination is absent, write a hash-named exact backup under
   `.ccsop/backups/`, stage the canonical file + manifest update, then atomically rename and remove
   the legacy source. Record `migrated_from`, source sha, backup path/hash, and the legacy rendered
   sha as the rollback tombstone.
3. A modified legacy skill is `legacy-skill-migration-conflict`; require the user to choose
   `move-preserving-content` or `keep-legacy`. Never copy it silently. An existing canonical path
   is never overwritten; if both sides are pristine but differ, report
   `legacy-canonical-divergence` and leave both/pointer unchanged pending a choice.
4. Preflight the full skill tree, manifest delta, backup, and pointer before publishing. Stage
   same-parent temp files and record the preimage; publish the canonical files, manifest, and
   pointer, then remove the verified legacy source last. Any failure restores the exact legacy
   file, manifest, and pointer and removes staged canonical outputs, so no mixed final state is
   reported as success.
5. Only after all five canonical skills are successfully materialized/migrated and pristine may
   the ccsop AGENTS block point to `.agents/skills/project-sop/SKILL.md`. Gate failure or any
   unresolved conflict leaves the current pointer byte-identical.

- New installs never create `.codex/skills/**`.
- `AGENTS-snippet.md` is NOT copied as a file — **append its ccsop-managed block once** to the
  repo-root `AGENTS.md` (create the file if missing; idempotent — don't duplicate, don't touch the
  consumer's other content; same pattern as the Step 5 `.gitattributes` block). Codex CLI auto-reads
  `AGENTS.md`; the block points at the codex skill + `docs/methodology/`. The block is `owner=ccsop`.
- If language ≠ en, both go through the same Step 3 translation-source resolution
  (maintained mirror: `templates/i18n/<canonical-lang>/codex-scaffold/**`; else the placeholder
  pipeline). The maintained language manifest covers prose files/references; the simplify JSON
  deliberately has no translated mirror entry.
- Remind the user: to run **auto review from the Codex side**, register the same review-bridge
  stdio server in Codex CLI's MCP config (`~/.codex/config.toml [mcp_servers]`, same `--config`
  argument); this wiring is user-verified — the bridge itself is CLI-neutral.

## Step 3.B — Publish the confirmed branch declaration

After maintained-language preflight and successful SOP materialization, insert exactly one
`consumer:begin branching-policy anchor="9.A"` block at the end of the real, unique §9.A section,
outside fenced examples. Use the six confirmed fields from Step 2. Existing consumer blocks
follow `/sop-update` Step 2.A preservation/validation even under `--force`; never replace a
different existing declaration silently. If the SOP was skipped, kept local, conflicted, has
malformed blocks or lacks the unique anchor, preserve its declaration and manifest entry and
report `unfinished (scoped)` with `/sop-update --branch-profile …`. No active block appended to EOF.
Construct and validate the whole postimage before an atomic write; keep other block payloads
byte-for-byte. Only a successful SOP/declaration write permits its provenance baseline to advance.

## Step 4 — Write `.ccsop/manifest.json` (provenance, per-file owner + double sha)

**Shared `rendered_sha` definition:** SHA-256 of LF-normalized pure rendered content, with valid
consumer blocks stripped for eligible Markdown; LF-normalized raw content for all other files.
Eligibility and compatibility for old raw-hash entries are defined in `/sop-update` Step 2/2.A.

For every materialized file, append an entry:
```json
{ "template_id": "<relative template path>", "version": "<plugin version>",
  "language": "<canonical lang>", "source_sha": "<sha256 of the canonical template>",
  "rendered_sha": "<sha256 of the pure render; eligible consumer blocks stripped>", "path": "<target path>",
  "owner": "ccsop" | "overlay" | "seed",
  "translation_source": "none(en)" | "maintained" | "on-the-fly",
  "translation_source_sha": "<sha256 of the maintained i18n artifact — maintained entries ONLY>" }
```
- `translation_source_sha` (maintained entries only): LF-normalized sha of the maintained artifact
  (resolved via the language's `i18n-manifest.json` — the entry whose `source_path` equals this
  `template_id`) at render time. It lets `/sop-update` detect **translation-only revisions**
  (changed zh artifact, unchanged EN source). Omit for `none(en)` / `on-the-fly`.
- `translation_source`: `none(en)` for an EN materialization; `maintained` if copied from
  `templates/i18n/<canonical-lang>/` (Step 3); `on-the-fly` if produced by the §4.3 pipeline.
- Language-neutral simplify JSON special case: always record `language="en"` and
  `translation_source="none(en)"`, with no `translation_source_sha`, even when the surrounding
  consumer scaffold is another language. Its `source_sha` and `rendered_sha` are the same
  LF-normalized canonical bytes.
- `owner=ccsop` (updatable by `/sop-update`, resettable by `--force`): all `methodology/*.md` **except
  `methodology/index.md`**, `plans/_template-*.txt`, `docs/README.md`, the review **config** (`config.toml`),
  the `settings.json` permission baseline.
- `owner=seed` (ccsop-seeded, consumer-owned — **path-based, overrides any prior `owner`**): the nav/index
  stubs `docs/{methodology,design,runbooks,references}/index.md` + the review-**prompt** templates
  `.codex-review/templates/*.tpl` + all canonical `.agents/skills/**` files (Step 3.A).
  Written per the Step 3 seed policy (preserve+warn once consumer-populated);
  `/sop-update` & `/sop-lang` may re-render only a **pristine** entry (on-disk sha == `rendered_sha`), else preserve+warn.
- `owner=overlay` (bootstrap-once; `/sop-update` and `/sop-lang` NEVER touch): `records/current.md`.
- **Consumer extension blocks**: consumers may keep project-owned content inside ccsop-managed
  **Markdown** docs via `<!-- consumer:begin <slug> anchor="<token>" -->` … `<!-- consumer:end
  <slug> -->` blocks — `/sop-update`/`/sop-lang` preserve them across re-renders (grammar +
  algorithm: `commands/sop-update.md` Step 2.A). This is the sanctioned way to extend an
  owner=ccsop file without forking it.
- For eligible Markdown, parse/validate and strip consumer blocks before calculating
  `rendered_sha`; hash the pure render, not the inserted project declaration. Malformed blocks
  preserve the file/entry rather than creating a guessed hash. Other files keep their raw-content rule.
- Compute sha with `sha256sum` over **LF-normalized** content (convert CRLF → LF before hashing) so
  `rendered_sha` is line-ending-insensitive — otherwise an `autocrlf` checkout re-introduces CRLF and
  `/sop-update` false-flags every file as locally-edited (F3). `rendered_sha` lets `/sop-update` detect
  local edits; `source_sha` detects upstream template changes.

## Step 5 — Review config + permission baseline

- Render `${CLAUDE_PLUGIN_ROOT}/templates/config.toml.tpl` → `.codex-review/config.toml`, filling
  `<PROJECT_ID>/<PROJECT_NAME>/<LANGUAGE>/<REVIEW_PROVIDER>/<TRANSLATION_PROVIDER>`. For a
  non-default collaboration flow (Step 2.5) also uncomment + fill the `[collaboration]`
  `design_owner` / `implement_owner` keys; for `claude+claude` leave them commented (absent =
  legacy semantics — see the tpl's precedence comment).
  The template contains `[meta].control_surface_schema = 2` and the complete disabled
  `[implement.claude]` section. Preserve it for every flow so flow switching is a coupled,
  server-consumed operation; never set its `enabled` key true.
  Escape the validated project display name as a TOML basic-string value before replacing
  `<PROJECT_NAME>` (at minimum `\` and `"`; controls were already rejected); never do a raw,
  injection-prone placeholder substitution. `<PROJECT_ID>` uses the Step 2 slug.
- Copy every stable seed matching
  `${CLAUDE_PLUGIN_ROOT}/templates/review-prompts/*.tpl`
  → `.codex-review/templates/` **per the Step 3 seed policy**. These are `owner=seed`: copy only if
  absent or a pristine prior render; preserve+warn if the consumer customized them. This set is
  flow-independent and must exactly match the Step 3.0 preflight.
- Create `.codex-review/{sessions,archive,backlog}/` (with `.gitkeep`).
- **Write/merge the `.claude/settings.json` permission baseline from
  `${CLAUDE_PLUGIN_ROOT}/templates/permission-baseline.json`** (do NOT hand-author it — that ad-hoc
  path is what produced the orphan/stale manifest entries this scaffold now fixes):
  - The template is **provider-independent** — the bridge exposes the same three read-only review
    tools (`mcp__plugin_ccsop_ccsop-review__codex_{design,code,fix}_review`) for every provider, so
    one template serves `codex`/`claude`/`manual`/`deepseek`. It is enumerated, **not** a `…__*` wildcard (a
    wildcard would also grant `codex_implement` and `claude_implement`, write-capable proposal
    tools that stay separate opt-ins). Never add destructive prefixes.
    `ccsop_configure` is also intentionally absent from this permission baseline: a host approval
    prompt is visible UX friction, not server-verifiable authorization.
  - **Fresh repo (no `.claude/settings.json`)**: copy the template verbatim.
  - **Existing `.claude/settings.json`**: MERGE into `permissions.allow` only — add the three
    review-tool entries if absent, **preserve every other entry** (consumer additions); de-dupe.
    Leave all other JSON keys untouched. Fail closed on invalid JSON (report, don't rewrite).
  - Record the manifest entry `template_id: "permission-baseline:<provider>"` (provider suffix for
    provenance; all resolve to the single template), `owner=ccsop`, `path: ".claude/settings.json"`,
    `source_sha` = the template's LF-normalized sha, `rendered_sha` = the written/merged file's
    LF-normalized sha.
- **Write/merge `.gitattributes` (F3 — line-ending stability)**: append an idempotent ccsop-managed block
  pinning `eol=lf` for the managed surface — `docs/** text=auto eol=lf`, `.codex-review/templates/** text=auto eol=lf`,
  `.ccsop/** text=auto eol=lf`. Copy the exact block from
  `${CLAUDE_PLUGIN_ROOT}/templates/gitattributes-block.txt`; do not hand-author its source or ID.
  Preserve every existing byte outside the block; append a needed newline before the new block
  without recoding the existing file. An existing unique block identical to the template may be
  reused; a different/malformed/duplicate block follows `/sop-update` Step 2.0 conflict handling,
  including under `--force`. Never silently overwrite consumer rules or guess a baseline.
  Record `template_id="templates/gitattributes-block.txt"`, `path=".gitattributes"`,
  `owner="ccsop"`, current plugin `version`, `language="en"`, `translation_source="none(en)"`,
  and no `translation_source_sha`. `source_sha` hashes the LF-normalized template block;
  **`rendered_sha` hashes the COMPLETE LF-normalized written .gitattributes file, including
  consumer rules before and after the block. It is never the block-only hash.**
  Stage/validate the complete file and its entry together; publish baselines only on success.
  This file is language-neutral and needs no i18n mapping. For an **already-checked-out** repo, advise the user to run
  `git add --renormalize .` so existing CRLF files normalize to LF and stop false-conflicting in `/sop-update`.
- `config.toml`, the `settings.json` permission baseline, and the `.gitattributes` ccsop block are `owner=ccsop`;
  the `.codex-review/templates/*.tpl` review prompts are `owner=seed` (Step 4).

## Step 6 — codex-binary readiness + finish

- Before claiming scaffold/provenance success, run the shipped read-only postcondition:
  `node "${CLAUDE_PLUGIN_ROOT}/commands/lib/check-gitattributes.mjs" "${CLAUDE_PROJECT_DIR}"`.
  Require exit 0; a nonzero result means `unfinished (scoped)` with the reported fields, not
  `up-to-date`. Correct the generated output according to Step 5; never change the checker or
  substitute a block-only comparison. It needs only Node's built-ins and writes nothing.
- The review bridge ships as a **prebuilt single-file bundle** (`${CLAUDE_PLUGIN_ROOT}/mcp/codex-review/dist/server.js`):
  it is self-contained (no runtime `node_modules` for its JS deps), so the `ccsop-review` MCP server
  **starts on a fresh install with no `npm install` and no build** — this is the fix for the old
  "deps missing after a version bump → bare `-32000`" outage (design ccsop-bridge-deps-lifecycle §4.1).
- The one runtime input the bridge still needs is a **codex CLI binary**, resolved on first review
  in this order (first hit wins): **`[codex] path` in `.codex-review/config.toml` → the
  `@openai/codex` package in the bridge dir → a `codex` executable on `PATH`**. If none resolve, the
  bridge returns a **legible tool error naming all three remedies** — it does not crash.
  - For `provider=codex`, Step 1 already probed for a Codex login, so a `codex` binary is usually
    already present on `PATH` → **zero extra install**. Nothing to do here in the common case.
  - **Narrow plugin-root exception (only if no codex binary is resolvable)**: with the user's
    go-ahead (it runs `npm`), you MAY run `cd "${CLAUDE_PLUGIN_ROOT}/mcp/codex-review" && npm install`
    to provide the `@openai/codex` package (resolution link 2). If node/npm is missing, offline, or
    the user declines, **print the remedy for them** (install the package, or put `codex` on `PATH`,
    or set `[codex] path`) and continue — do not fail `/sop-init` over it.
  - After scaffolding (+ any codex-binary step), run **`/reload-plugins`** (or restart) so the server
    loads with the new config.
- Compute branch readiness per SOP §9.A from installed rules, actual refs, declaration and the
  selected CLI's consistent simplify V2 surfaces (Claude-only: inline criteria). Report profile,
  stable/integration roles, protection status (`unverified` until checked), and unresolved setup.
  Verify in a fresh/reloaded session before claiming the new entry points are active.
- Print a per-file created/skipped summary + the manifest path + whether a codex binary was resolvable
  (and, if the package was installed, that it was).
- Report the Codex scaffold branch explicitly: for `claude+claude` with no legacy skill and no
  explicit scaffold request, `.agents/skills` absence is expected; for a Codex-involving flow,
  canonical skills are expected only after the host gate passes and no provenance/migration
  conflict remains. Gate/conflict states preserve the preimage and are not reported as successful
  canonical materialization.
- Final line: **"Next: `/reload-plugins` (to load the review bridge), then invoke `/handoff` or read `docs/records/current.md` and write your first design."**

## Boundaries
- Work in the **target repo**, with ONE narrow exception, **stated identically in `/sop-update`**:
  the Step 6 codex-binary readiness step may run `npm install` inside
  `${CLAUDE_PLUGIN_ROOT}/mcp/codex-review` **solely to provide the `@openai/codex` package**
  (resolution link 2) when no codex binary is otherwise resolvable. The bundled `dist/` already ships
  prebuilt and is never rebuilt here. Never **edit** the plugin's own templates/source; this single
  optional `npm install` is the only permitted action outside the target repo.
- Never overwrite an existing file without `--force` (and a backup).
- Never write secrets into tracked files.
