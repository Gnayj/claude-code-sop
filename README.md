# ccsop

**English** · [简体中文](README.zh-CN.md) · [Deutsch](README.de-DE.md)

> **ccsop delivery framework** — an installable Claude Code, Codex, and Antigravity/Gemini plugin
> that packages a document-driven delivery workflow so any repository can adopt it in one step.

ccsop bundles seven building blocks refined on a real project into a single plugin:

1. a **delivery SOP** (contract-first, small steps, not-done-until-accepted, docs-as-breakpoint);
2. a **collaboration protocol** (driver + pluggable reviewer; design/code/fix review framework 9.A–9.E);
3. a **pluggable review MCP bridge** — `codex` | `claude` | `manual` | `deepseek` | `gemini`;
4. **tiered subagents** (`verify-runner` / `doc-sync` / `deploy-runner`, mechanical = cheaper model);
5. **skills** (Claude `/handoff` / Codex `$handoff` / Antigravity `/handoff` startup summary, `project-sop` execution map);
6. **doc scaffolding** (`docs/{records,methodology,plans,design,runbooks,references}` + task templates);
7. an explicit **model-tier strategy**.

Install the plugin, run `/ccsop:sop-init` (or Codex `$ccsop:sop-init` / Antigravity `/sop-init`), pick a review provider, and start shipping under the workflow.

## Quickstart

For an Antigravity/Gemini-driven setup, use [Install directly from Antigravity CLI](#install-directly-from-antigravity-cli).
For a Codex-driven setup, use [Install directly from Codex](#install-directly-from-codex).
The command sequence below is the Claude Code entry.

```text
1. install ccsop             → /plugin marketplace add Gnayj/claude-code-sop ; /plugin install ccsop@gnayj
2. reload + /ccsop:sop-init  → scaffold docs/ + .codex-review/config.toml + .ccsop/manifest.json
                               (asks: project name, language, review provider, translation provider)
3. configure the provider    → codex: resolvable Codex CLI (config path / package / PATH) + active login
                               claude: active Claude CLI login or ANTHROPIC_API_KEY
                               manual: nothing
4. write your first design   → docs/design/<module>/<id>-design.md (from _template-design.txt)
5. design review (if §4.5)   → codex_design_review → Go / Go-after-fixes
6. implement on a branch     → one sub-item; Claude /simplify or Codex $simplify pre-screen; self-test
7. code review               → codex_code_review → Pass / Pass-after-fixes
8. user verify               → run the verify command, reply "test passed"
9. closeout                  → single-subject commit + handoff + code-home: ; PR delivery to the declared target (§9.A / §4.6)
```

At session start, invoke Claude `/handoff` or Codex `$handoff` for a ~150-line state summary instead of reading everything.

## Installing, upgrading & first run

### Install directly from Antigravity CLI

Antigravity CLI (`agy`) can install ccsop natively via `.antigravity-plugin/plugin.json` and run
lifecycle skills (`/sop-init`, `/sop-update`, `/sop-lang`) without a Claude or Codex session.

```bash
agy plugin install https://github.com/Gnayj/claude-code-sop
# or from a local checkout:
agy plugin install /path/to/ccsop
agy plugin list --json
```

Start a new Antigravity session in your target repository and invoke `/sop-init`. An
Antigravity-driven fresh install defaults to `gemini+gemini` with independent `codex` review (you
may also select `gemini`, `deepseek`, `claude`, or `manual`). Initialization scaffolds `docs/`,
the five shared `.agents/skills/` workflow skills, the `AGENTS.md` pointer, and binds workspace MCP
atomically at `.agents/plugins/ccsop-review/` via the shipped prebuilt `server.js --bind-antigravity-mcp`
entrypoint (never mutating global `~/.gemini/config/mcp_config.json`). See the complete
[Gemini & Antigravity setup, isolation, and downgrade guide](mcp/codex-review/GEMINI.md).

### Install directly from Codex

From v0.4.0, Codex CLI >=0.157.1 can install ccsop and run the lifecycle skills without a
Claude session. The same release retains the Claude Code plugin entry.

```bash
codex plugin marketplace add Gnayj/claude-code-sop --ref v0.4.0
codex plugin add ccsop@gnayj
```

Start a new Codex session in the target repository and invoke `$ccsop:sop-init`. Select
`codex+codex` and `deepseek` for Codex ownership with independent DeepSeek review. Initialization
creates the five project skills and project-local MCP registration. Put the API key in the
ignored local env file; restart the MCP connection after wiring it. See the complete
[Codex installation, upgrade and verification guide](mcp/codex-review/CODEX.md).

The installed lifecycle skills `$ccsop:sop-update` and `$ccsop:sop-lang` reuse the existing
provenance and content-preservation rules. They are separate from the five repo-local skills
under `.agents/skills/`. A new session is required to prove discovery.

### Install from Claude Code

The Claude Code marketplace remains supported. Its `/ccsop:sop-init` and `/ccsop:sop-update`
commands materialize the same project scaffold and, when Codex is involved, its project skills.
Choose the installer for your driving host; each uses the same templates and review bridge.

Released installs ship the review bridge as a **prebuilt, self-contained JavaScript bundle**. There
is no TypeScript build and, when a compatible authenticated Codex CLI is already available, no
`npm install`. The setup/update command offers the package fallback only when it cannot resolve any
Codex binary. Node.js is still required to run the bundled MCP server.

### Fresh install in Claude Code

Inside Claude Code:

```text
/plugin marketplace add Gnayj/claude-code-sop
/plugin install ccsop@gnayj
/reload-plugins
/ccsop:sop-init
/reload-plugins
```

The first reload activates the newly installed plugin command. `/ccsop:sop-init` then scaffolds
`docs/`, `.codex-review/config.toml`, `.ccsop/manifest.json`, and all four review-prompt seeds.
Repo-local Codex skills are added only for a Codex-involving flow or an explicit request, after the
host/migration gate succeeds. The command adds missing files, skips existing files, makes no
commit, and never overwrites without `--force`. The final reload lets the plugin MCP server read
the new project config.

ccsop releases carry a plugin version and immutable Git tag; the marketplace resolves the current
release commit.

### Upgrade an existing Claude Code installation

For a user-scope install, run from the shell:

```bash
claude plugin marketplace update gnayj
claude plugin update ccsop@gnayj --scope user
```

The equivalent commands inside Claude Code are:

```text
/plugin marketplace update gnayj
/plugin update ccsop@gnayj
/reload-plugins
```

Restart Claude Code or run `/reload-plugins` **before** using the updated command; an old session may
still point at the orphaned previous plugin cache. Then, in every repository that already has
`.ccsop/manifest.json`, run:

```text
/ccsop:sop-update
```

`/ccsop:sop-update` updates ccsop-owned files and pristine generated seeds, preserves consumer-owned
or locally modified content, and reports conflicts instead of overwriting them. Follow any scoped
`/mcp` reconnect or restart instruction it prints.

If a repository was initialized in zh-CN with v0.2.13, it may be missing
`.codex-review/templates/implement.md.tpl` and that file's manifest entry. After upgrading to
v0.2.14, the standard reload/restart + `/ccsop:sop-update` sequence adds both with
`new-seed-added` when both were absent. If an untracked file already occupies that path, ccsop
preserves it and reports the provenance conflict instead of overwriting it.

Repositories first adopted with v0.1.0 may use the historical manifest IDs
`review-prompts/<basename>`. In v0.2.15,
`/ccsop:sop-update` recognizes only the exact official legacy ID +
`.codex-review/templates/<basename>` path pair, atomically normalizes it to
`templates/review-prompts/<basename>`, and then completes the normal four-prompt reconciliation.
Unknown, mismatched, retired, duplicate, or colliding provenance still fails closed. To clear that
guard, verify and correct an official entry to the exact canonical ID, or remove a bogus manifest
entry and rerun; changing only `owner` or choosing keep-local does not remove namespace ambiguity.

### Verify Claude Code and Codex CLI

1. Run `claude plugin list --json` and confirm `ccsop@gnayj` reports the expected published version.
2. Confirm the target repository has `.ccsop/manifest.json` and all four
   `.codex-review/templates/{design-review,code-review,fix-review,implement}.md.tpl` files.
3. Check the Codex-scaffold branch reported by `/sop-init` or `/sop-update`:
   - `claude+claude` with neither a legacy nor existing canonical tree: `.agents/skills` being
     absent is expected. An explicit scaffold request is an initial `/sop-init` capability; once
     that canonical tree exists, `/sop-update` maintains it but does not create a missing tree.
   - A Codex-involving flow with a passed host gate and no migration/provenance conflict: expect
     `.agents/skills/{project-sop,handoff,simplify,sop-flow,sop-tier}/SKILL.md` and the ccsop
     `AGENTS.md` pointer.
   - A failed host gate or unresolved migration/provenance conflict: expect the prior bytes and
     pointer to be preserved plus a scoped conflict; do not assert canonical skills exist.
4. When canonical skills are present, use Codex CLI `>=0.145.0-alpha.2`, start a **new** Codex
   session in that repository, and invoke `$handoff`.
5. For automatic review/control tools from Codex, run `codex mcp list` and confirm the same
   `ccsop-review` stdio server is registered and enabled, with its `--config` argument pointing to
   this repository's `.codex-review/config.toml`. Without that project-correct Codex-side MCP
   registration, the repo-local skills still load, but cross-model review must be relayed manually.

### Load from a clone

To pin or modify a revision instead of installing from the marketplace:

```bash
git clone https://github.com/Gnayj/claude-code-sop /path/to/ccsop
cd /your/repo && claude --plugin-dir /path/to/ccsop
```

**Providers are needed only at review time.** Scaffolding (`/sop-init`) needs no provider. Configure
one when you're ready to review: `codex` (compatible Codex CLI + active login), `claude` (an active
Claude CLI login for the CLI backend, or `ANTHROPIC_API_KEY` for the API backend), or `manual`
(nothing). Plugin commands remain namespaced, for example `/ccsop:sop-init`.

## Choosing a review provider

| Provider | What it is | Pros | Cons / caveat |
|---|---|---|---|
| `codex` (default) | review through the bundled Codex provider | **cross-model heterogeneity** — an independent model catches blind spots the driver's own model misses; this is the verified path | needs Node plus a compatible authenticated Codex CLI, or the optional package fallback |
| `claude` | review through Claude CLI or the Anthropic API | supports a logged-in CLI subscription or API-backed execution | **loses cross-model heterogeneity** — a fresh adversarial instance partially compensates but is not equivalent; needs an authenticated compatible CLI or API key |
| `manual` | write a prompt, paste back a verdict | zero dependencies; human / external reviewer | two-phase (prepare → submit); you supply the verdict |
| `deepseek` | official DeepSeek API | independent reviewer for Codex/Gemini-driven work; no Claude CLI | API key/balance required; reviews injected docs and diffs without repo tools |
| `gemini` | Antigravity CLI (`backend="cli"`, default) or official Gemini REST API (`backend="api"`) | **subscription-first CLI** runs `agy` in an isolated ephemeral `HOME` (zero extra API billing, never silently falls back to paid API); explicit API opt-in also supported | CLI needs logged-in `agy`; API needs `GEMINI_API_KEY`; reviews injected docs and diffs (`can_read_repo=false`) |

Choose Gemini with `review.provider="gemini"` and `[review.gemini]` (or `/sop-tier gemini ...` /
`$sop-tier gemini-review ...`). `backend` defaults to **`"cli"`** (Antigravity subscription in an
ephemeral `0700` `HOME` containing only a `0600` OAuth token copy and empty `mcp_config.json`) and
never falls back to paid `backend="api"`. [Gemini & Antigravity guide](mcp/codex-review/GEMINI.md).

Choose DeepSeek with operator `review.provider="deepseek"` and `[review.deepseek]` settings.
The default is `deepseek-flash`, effort `high`, context estimate `828000` tokens.
Load `DEEPSEEK_API_KEY` into the MCP process at launch; keep it out of Git and TOML.
[Setup, verification and rollback](mcp/codex-review/DEEPSEEK.md).
DeepSeek, Gemini, and manual override every stage, including existing fix sessions; removing
DeepSeek or Gemini re-derives that fix reviewer from the current code-stage rule. Other codex/claude
values follow the owner matrix when owners are present. Provider switches preserve the audit trail
and never reuse another backend's session.

## Collaboration flows (who designs × who implements)

Beyond picking a reviewer, you can split the **work itself** across **Claude**, **Codex**, and
**Gemini** (`claude-code-sop-collaboration.md §1.D`). Nine switchable flows, named
`<design_owner>+<implement_owner>`:

| flow | design | design review | implement | code review | you drive from |
|---|---|---|---|---|---|
| `claude+claude` (default) | claude | codex | claude | codex | Claude Code |
| `claude+codex` | claude | codex | codex | claude | Claude Code |
| `claude+gemini` | claude | codex | gemini | codex | Claude Code |
| `codex+codex` | codex | claude | codex | claude | Codex CLI |
| `codex+claude` | codex | claude | claude | codex | Codex CLI |
| `codex+gemini` | codex | claude | gemini | codex | Codex CLI |
| `gemini+gemini` | gemini | codex | gemini | codex | Antigravity CLI |
| `gemini+codex` | gemini | codex | codex | claude | Antigravity CLI |
| `gemini+claude` | gemini | codex | claude | codex | Antigravity CLI |

- **The table shows default reviewers** (`claude→codex`, `codex→claude`, `gemini→codex`). An
  explicit DeepSeek or Gemini override replaces all reviewer columns while preserving owners; manual
  forces manual delivery. DeepSeek or Gemini also supplies the independent review gate for
  proposal/preside work below.
- **You drive from the design owner's CLI.** In split flows (`claude+codex` / `codex+claude`) the
  implement segment (implement → code review → fix → ready-to-test) runs in the implementer's CLI
  against a mandatory implement task card; `current.md` + the card carry the handoff.
- **`claude+codex` bonus — preside mode**: this cell can skip the CLI switch entirely. With
  `[implement] enabled = true` the driver dispatches bounded work orders to a codex writer via
  `codex_implement`: codex works in an isolated scratch, the server validates the result against
  the card's ```files allowlist (any out-of-scope end-state change ⇒ rejected, nothing emitted)
  and returns a **patch artifact** — which the driver reviews and applies itself
  (`git apply --check` → `git apply`). The tool never writes your repo and nothing auto-applies.
- **`codex+claude` optional proposal mode**: on Linux with `bwrap`/`prlimit` and a certified,
  authenticated Claude CLI, schema 2 exposes `claude_implement`. It reuses the same
  snapshot/capture/allowlist transaction, with Read/Edit/Write only, no Bash, a task-card SHA,
  durable design/daily budgets, process-group cancellation, and server-side offline validation.
  It ships `enabled=false`; flow selection never enables it. Unconfigured validation produces
  honest `advisory-only / export-only` artifacts, not apply-ready patches.
- **Switch** through the shared control surface: Claude `/sop-flow` (`claude+*`), Codex `$sop-flow`
  (`codex+*`), and Antigravity `/sop-flow` (`gemini+*`). All three use the schema-valid
  `ccsop_configure` writer; the next bridge call observes the change without restart. A per-session
  instruction ("this one codex+claude") remains read-only. Schema 1 keeps `codex+claude` as **manual
  relay**; schema 2 reports the real Claude proposal adapter's enable/validation/apply readiness.
  Each mutation keeps a content-addressed preimage under
  `<meta.repo_root>/.ccsop/backups/config/<sha256>.toml`. These backups are operator-retained
  recovery data (no automatic expiry); keep `.ccsop/backups/` uncommitted and remove old entries
  only under your repository's retention policy.
- For a Codex-involving flow (or an explicit request), `/sop-init` scaffolds five repo-local Codex
  skills under canonical `.agents/skills/` after the host/migration gate passes:
  `$project-sop`, `$handoff`, `$simplify`, `$sop-flow`, and `$sop-tier`. This requires
  Codex CLI `>=0.145.0-alpha.2`. `/sop-update` migrates only a provenance-proven pristine legacy
  `.codex/skills/project-sop`; modified/unknown/divergent copies are preserved as conflicts.
  Exact verified migrations can be reversed with
  `/sop-update --rollback-codex-skills`.

## Workflow at a glance

```mermaid
flowchart TD
    A([clarify scope]) --> B[write design doc]
    B -->|"§4.5 trigger"| DR{{design review}}
    B -->|no trigger| I[implement on a branch]
    DR -->|"Go / Go-after-fixes"| I
    I --> S["host-native simplify pre-screen"]
    S --> T[self-test]
    T --> CR{{code review}}
    CR -->|"Pass / Pass-after-fixes"| V[user verify]
    CR -->|"No-Go / circuit breaker"| I
    V -->|"test passed"| C[closeout]
    C --> M([PR to declared target])

    classDef review fill:#fff3cd,stroke:#d39e00,color:#000;
    class DR,CR review;
```

The two yellow nodes are reviewer gates: the reviewer runs **read-only** (no network, no write) and
the driver executes the verdict mechanically, only calling you on a circuit breaker or `No-Go`.
PR delivery follows explicit action authorizations: topic push → target PR → checked platform merge
→ verified backflow/cleanup. Full flow, failure modes, and rollback playbook:
`docs/methodology/workflow-overview.md`.

## Execution framework — why it works, best practices, cautions

**What you get.** A single closed loop — *contract → design → review → implement → review → test → closeout →
merge* — where every step lands in docs, so work resumes cold and nothing is re-derived. Concretely:

- **Contract-first, small steps & task-level TDD (`dev_mode`)**: choose `tdd` (bounded rules/parsers/bugs),
  `spec-tdd` (cross-module/API/high-risk, required whenever §4.5 triggers hit), or `spike` (time-boxed
  exploration before formalizing) per task; run fast task-local Red → Green → Refactor loops (task-level
  convergence, no per-cycle handoff churn), with causal Behavioral Red vs Environmental Red evidence and
  anti-gaming review (`Critical` on unjustified test weakening/skipping that loses contract coverage).
- **Independent, pluggable review**: design/code/fix review by an independent model — `codex` (default) gives
  cross-model heterogeneity that catches your own model's blind spots; `claude` / `gemini` / `manual` / `deepseek` also work.
- **Docs as the breakpoint**: `current.md` + task cards + `code-home:` keep a months-later-recoverable trail.
- **Model tiering**: a strong model for judgment, a cheaper tier for mechanical agents (`model-tier-strategy.md`).
- **Autonomy dial** (`[collaboration] autonomy` in config): run **`gated`** (you confirm each gate) or
  **`full-auto`** — the driver runs the whole loop and only stops to escalate when a decision is genuinely
  yours, ending in a single run report.
- **Flow matrix** (`[collaboration] design_owner / implement_owner`): split design and implementation
  across `claude` / `codex` / `gemini` (9 flows, "Collaboration flows" above) — the counterpart reviews by default
  (`gemini -> codex`), and you drive from the design owner's CLI.
- **Consumer extension blocks**: keep project-owned content inside ccsop-managed Markdown docs
  (`<!-- consumer:begin <slug> anchor="<section>" -->` … `<!-- consumer:end <slug> -->`) — `/sop-update`
  re-renders around them, so framework updates and your extensions coexist; translation-only fixes now
  also reach translated repos (`translation_source_sha`).

**Best practices.**

- Start **`gated`**; graduate to **`full-auto`** for well-specified work with machine-checkable acceptance.
- For **taste/style-heavy** or **large-batch** work, take an early **sample checkpoint** before mass output —
  full-auto bakes this in, so it can't be "efficiently wrong" at scale.
- Let the **reviewer** arbitrate technical forks; reserve your attention for preference / business / acceptance calls.
- Keep `current.md` the single source of current state; invoke Claude `/handoff` or Codex `$handoff` at session start.

**Cautions.**

- `full-auto` **never** auto-does destructive / production / irreversible actions, **never** pushes private →
  public or to any remote, and **never** auto-publishes/deploys — those always escalate to you.
- **Self-verification ≠ your acceptance** for subjective quality or real-environment behavior; full-auto
  escalates those (it self-verifies only machine-checkable gates).
- If a required check **can't run** (missing key / permission / tool), full-auto **stops** rather than claim it passed.

See `docs/methodology/claude-code-sop-collaboration.md` §1.A–§1.C (autonomy dial + escalation predicate +
self-verify boundary) and `workflow-overview.md` for the full flow.

## Commands & skills

<!-- ccsop:host-surface:start -->
### Claude / Codex / Antigravity entry map

For explicit ccsop-owned Claude entries, the host may display the plugin-namespaced form `/ccsop:<name>`; it is equivalent to the table's logical `/...` form (including `/handoff` and `/sop-*`). The host-owned built-in `/simplify` is never plugin-namespaced.

Codex lifecycle skills require the installed native plugin and Codex CLI >= 0.157.1 (host may display $ccsop:sop-init, $ccsop:sop-update, $ccsop:sop-lang). Antigravity lifecycle skills require installing the native plugin (`.antigravity-plugin/plugin.json`) via `agy plugin install` and bind project MCP at `.agents/plugins/ccsop-review/`. Both are separate from the five repo-local `.agents/skills/` skills.

| Capability | Claude | Codex | Antigravity | Policy |
|---|---|---|---|---|
| `project-sop` | automatic (`project-sop`) | `$project-sop` | `/project-sop` | `managed-dual` |
| `handoff` | `/handoff` | `$handoff` | `/handoff` | `managed-dual` |
| `simplify` | `/simplify` | `$simplify` | `/simplify` | `host-native-equivalent` |
| `sop-flow` | `/sop-flow` | `$sop-flow` | `/sop-flow` | `managed-dual` |
| `sop-tier` | `/sop-tier` | `$sop-tier` | `/sop-tier` | `managed-dual` |
| `sop-init` | `/sop-init` | `$sop-init` | `/sop-init` | `managed-dual` |
| `sop-update` | `/sop-update` | `$sop-update` | `/sop-update` | `managed-dual` |
| `sop-lang` | `/sop-lang` | `$sop-lang` | `/sop-lang` | `managed-dual` |

- Residual simplify divergence: Claude /simplify is host-implemented; consumer edits to SOP §5.A can change only the Claude-side guidance, while the Codex skill always reads its machine JSON.
- Filesystem readiness does not prove that the current Codex session discovered a skill; verify from a new or reloaded session.
<!-- ccsop:host-surface:end -->

- Claude `/sop-init` / Codex `$ccsop:sop-init` / Antigravity `/sop-init` — first-time scaffold wizard.
- Claude `/sop-flow` / Codex `$sop-flow` / Antigravity `/sop-flow` — show or switch the standing flow (each host mutates its own `design_owner` prefix) through `ccsop_configure`.
- Claude `/sop-tier` / Codex `$sop-tier` / Antigravity `/sop-tier` — show or set consumed reviewer (`codex`/`claude`/`gemini`) and Codex-dispatch tiers through `ccsop_configure`.
- Claude `/sop-update` / Codex `$ccsop:sop-update` / Antigravity `/sop-update` — pull ccsop-owned doc updates (conflict-safe; never touches your `records/current.md`).
- Claude `/sop-lang <lang>` / Codex `$ccsop:sop-lang` / Antigravity `/sop-lang` — re-materialize docs in another language (translate-once, machine-stable surfaces preserved).
- Claude `/handoff` / Codex `$handoff` / Antigravity `/handoff` — structured project state for session start / task switch.
- Shared `.agents/skills/` (`project-sop`, `handoff`, `simplify`, `sop-flow`, `sop-tier`) — canonical workspace execution and control UX for Codex CLI and Antigravity CLI.

## Layout

```
ccsop/
├─ .claude-plugin/plugin.json        Claude Code plugin manifest (commands/agents/skills/mcpServers)
├─ .codex-plugin/plugin.json         Codex native plugin manifest (./codex-skills/)
├─ .antigravity-plugin/plugin.json   Antigravity native plugin manifest (./antigravity-skills/)
├─ antigravity-skills/               Antigravity lifecycle skills (sop-init · sop-update · sop-lang)
├─ codex-skills/                     Codex lifecycle skills (sop-init · sop-update · sop-lang)
├─ commands/                         /sop-init · /sop-flow · /sop-tier · /sop-update · /sop-lang
├─ agents/                           verify-runner · doc-sync · deploy-runner (sonnet tier)
├─ skills/                           handoff · project-sop
├─ mcp/codex-review/                 pluggable review bridge (codex | claude | manual | deepseek | gemini)
├─ templates/                        docs-scaffold/ (canonical EN) + config.toml.tpl + review-prompts/ + i18n/
└─ docs/design/ccsop-framework/      the framework's own design docs
```

## Branch policy

Every adopting project declares `git-flow` (versioned releases) or `github-flow` (continuous delivery)
and its canonical repository/branch roles in project SOP §9.A. Tasks use dedicated branches and
target PRs; release/hotfix fixes return to the affected development/release lines. Review uses the
actual PR target, not a fixed main baseline. Existing projects retain verified routes during migration.

Choose during `/sop-init`, or configure an existing project with
`/sop-update --branch-profile <git-flow|github-flow>` and the role flags described by that command.
Normal updates and language switches preserve the declaration. Hosting branch protection must be
configured and verified separately. [Rules](templates/docs-scaffold/methodology/project-delivery-sop.md#9a-git-branching-policy).

## License

[MIT](LICENSE).
