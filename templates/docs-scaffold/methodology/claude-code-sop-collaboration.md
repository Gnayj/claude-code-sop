# Collaboration Protocol (driver + reviewer)

> ccsop canonical (English). Pairs with `project-delivery-sop.md` and `workflow-overview.md`.
> The "driver" is the agent that owns the driving session (see §1.D — its CLI is the designer's
> CLI); the default "reviewer" of each stage is the **counterpart model of that stage's owner** (derived —
> see §1.D), delivered via the review bridge or manually per §1. This protocol genericizes a
> battle-tested workflow; it keeps the rules and only swaps project anchors for `${...}`.

## 1. Modes

Three collaboration modes; the first two are **driver-led** (the default shape) and differ only in
how review is delivered, the third is a **reviewer-led** fallback:

1. **`driver-led + reviewer gate` (default).** The driver does clarification, design, task
   cards, implement, fix, closeout. The reviewer does **code review** (and design pre-review
   when §4.5 triggers). When `review.provider = manual`, review communication is forwarded by
   the user (the driver writes a prompt, a human/external reviewer returns a verdict).
2. **`driver-led + auto review`.** When `review.provider ∈ {codex, claude, deepseek}` and the review MCP
   bridge is wired, the driver invokes `codex_design_review` / `codex_code_review` /
   `codex_fix_review` automatically at the §4.5 / implement / fix nodes — no manual forwarding.
   The driver then executes the verdict mechanically (see §3 verdict matrix). The user is only
   interrupted on a circuit-breaker or `No-Go`.
3. **`reviewer-led closed loop` (fallback, dormant by default).** Roles invert: the reviewer owns
   design, task cards, review, acceptance, and may perform closeout; the driver implements code +
   test scripts and returns structured results (§6). Communication is forwarded by the user or a
   project-specific automation (the automation itself is **not** part of ccsop — provide your own
   if you want this fully automated). Use this when you want the stronger/independent model to own
   design and acceptance and the driver to be a pure implementer. See §8.1 for its loop.

All modes obey `project-delivery-sop.md` and must close the full loop
(design → implement → test → review → fix → closeout); doing only a middle segment is not "done".
**Mode — and the §1.D flow — are selected explicitly** — by the user (an explicit switch
instruction) or project config; neither driver nor reviewer switches modes or flows on its own.
Switching to auto review requires the bridge to pass its self-test (`verify-mcp`); on
bridge/provider failure auto review degrades to mode 1 and does not auto-recover.

## 1.A Autonomy dial (orthogonal to the modes)

A third axis on the **driver-led** modes (it does not change roles, so it is not a 4th mode):
- **`gated` (default)** — the user confirms the design (§4 chunked confirmation), gives "test passed"
  (`project-delivery-sop.md §6.2`), and confirms the per-action delivery authorizations in §4.6.
- **`full-auto`** — the driver signs off routine design through the self-checked §4 contract and
  §3 auto-review loop, completes legitimate self-verification and local closeout (§1.C), and
  follows §4.6 for PR delivery. Ends with the §6.A run report; escalates when §1.B applies.

Set it in `.codex-review/config.toml` `[collaboration] autonomy = "gated" | "full-auto"` (operational key; the
review bridge ignores it; a missing/invalid value is **fail-closed to `gated`**). An explicit user instruction
("full-auto" / "一杆推到底" / "gated this one") overrides per session. full-auto **never** relaxes the §1.B never-auto classes.

## 1.B Escalation predicate (full-auto stops and hands to the user iff)

full-auto runs unattended **except** when any of these holds — then it stops, reports, and recommends ≥1 option:
1. **Always-confirm (`project-delivery-sop.md §4.1`)** — destructive / irreversible op, production config or
   service change, irreversible DDL/DML, deploy / restart / wipe. (never auto)
2. **Exfil-class** — sending private content to an external service (e.g. a private→public push). (never auto)
3. **Remote actions (§4.6)** — push, create/merge PR, remote branch deletion and publication require explicit authorization for the corresponding action; previously granted authorization remains valid. Local closeout grants none.
4. **Taste / domain / acceptance judgment only the user can make** — subjective quality (prose / translation /
   UX), real-environment or production acceptance, business-priority calls, "is this acceptable" gates.
5. **Unresolvable ambiguity** — scope/requirement genuinely under-determined and not resolvable from context,
   the codebase, or the reviewer. (A choice resolvable by a sensible default or by the reviewer is **not** an
   escalation — decide, record, proceed.)
6. **Stall (§9.E)** — the fix loop is not converging (same Critical 2 rounds / Critical total flat 2 rounds /
   regression ping-pong) → escalate with ≥2 options.
7. **Review `No-Go` / breaker** — design or code review `No-Go`, or a circuit breaker tripped.
8. **Technical fork → reviewer first** — a *technical* design fork with no clear default goes to
   `codex_design_review` (not the user); only a *preference/business* fork goes to the user.
9. **Execution blocker** — missing credential/key, platform permission denial, sandbox / network / dependency
   constraint, a required tool unavailable, or a **required verification that cannot actually be run**. Escalate
   with the failed command + evidence; **never self-verify a check that did not run.**

## 1.C Self-verification boundary + early sample-checkpoint

- **Self-verify MAY substitute** for the user's "test passed" only when the acceptance is **machine-checkable**:
  build/compile, automated tests, grep/schema/drift-gate invariants, spec-conformance against the design.
- **Self-verify MAY NOT substitute** (→ escalate per §1.B.4/§1.B.9) for subjective quality, real-environment /
  production acceptance, or anything needing external observation or domain/business judgment.
- **Early sample-checkpoint (anti "efficiently wrong"):** for **taste/style-heavy** or **large-batch**
  deliverables, full-auto produces a small **representative sample** and checkpoints it with the user **before**
  mass production — don't generate the whole batch on an unconfirmed style/contract.

## 1.D Flow matrix (who designs × who implements — orthogonal to §1 modes and §1.A)

A fourth axis. The "driver" decomposes into two **stage owners** — `design_owner` and
`implement_owner`, each `claude`, `codex`, or `gemini` — giving **9 switchable flows** (named
`<design_owner>+<implement_owner>`):

| flow | design | design review | implement | code review | driving CLI |
|---|---|---|---|---|---|
| `claude+claude` (default) | claude | codex | claude | codex | Claude Code |
| `claude+codex` | claude | codex | codex | claude | Claude Code |
| `claude+gemini` | claude | codex | gemini | codex | Claude Code |
| `codex+codex` | codex | claude | codex | claude | Codex |
| `codex+claude` | codex | claude | claude | codex | Codex |
| `codex+gemini` | codex | claude | gemini | codex | Codex |
| `gemini+gemini` | gemini | codex | gemini | codex | Antigravity |
| `gemini+codex` | gemini | codex | codex | claude | Antigravity |
| `gemini+claude` | gemini | codex | claude | codex | Antigravity |

Rules:
1. **Default reviewer derivation**: without an explicit `manual` / `deepseek` / `gemini` override,
   the table uses `counterpart(design_owner)` for design and `counterpart(implement_owner)` for
   code (`claude→codex`, `codex→claude`, `gemini→codex`); fix inherits the existing reviewer.
   `review.provider=deepseek` or `review.provider=gemini` overrides every review stage, including
   old fix sessions, without changing owners. Removing that override re-derives a DeepSeek or
   Gemini fix reviewer from the current code-stage rule. Switches keep counters, conclusions and
   `provider_switch` history. DeepSeek and Gemini (`backend="cli"` default subscription via isolated
   ephemeral `HOME`, or explicit `backend="api"`) receive injected documents/diffs with
   `can_read_repo=false`; missing credentials, CLI errors, or quota limits never silently fall back
   to another provider or paid API. The preside rule 3.A below describes the default counterpart
   route; with an explicit override, the independent gate uses that overridden reviewer.
2. **The driving session lives in the design_owner's CLI** ("whichever model designs, you drive from
   its CLI" — Claude Code, Codex CLI, or Antigravity CLI). The designer(-driver) owns clarification,
   design, task cards, acceptance orchestration, and closeout; the implementer owns implement +
   self-test + fix and returns §6 structured results. When the owners coincide, this is exactly the
   single-driver behavior described elsewhere in this protocol.
3. **Split flows** (`design_owner ≠ implement_owner`) are a true relay: an **implement task card is
   mandatory** (§4.1 — a split flow is N≥2 by definition). The implement segment — implement →
   self-test → code review → fix loop → ready-to-test — runs **wholly in the implementer's CLI
   session**; hand-back to the driving CLI is via the §6 structured results + the `current.md`
   breakpoint. Claude `/handoff`, Codex `$handoff`, and Antigravity `/handoff` all re-read that live
   breakpoint. The user carries the CLI switch (no automation harness is part of ccsop) — except
   the two independently gated proposal adapters in rules 3.A and 3.B below.

3.A **Preside mode (`claude+codex` only): "Claude presides + codex writes" — no CLI switch.**
   In this cell the code reviewer = counterpart(codex) = claude = the driving session itself, so
   the whole loop can run inside one Claude session: the driver designs, writes the implement card
   (still mandatory — it is the dispatch contract, §4.1; its ```files block is the machine-parsed
   write allowlist), then dispatches bounded work orders to a codex writer via the bridge tool
   **`codex_implement`** (config `[implement] enabled=true`, set by `/sop-init` only for this
   exact flow; default off). The tool NEVER writes the repository: codex works in an isolated
   scratch; the server validates the result (any out-of-allowlist end-state delta ⇒ rejected, no
   artifact) and returns a **patch artifact** under `.codex-review/dispatches/`. The driver then
   **reviews the patch per §9 directly** (cross-model — the implementer is codex; no bridge review
   call, no self-review) and **applies it itself**: `git apply --check` → `git apply`. Fix rounds
   are new dispatches with the driver's graded findings. Judgment never leaves the driver; nothing
   auto-applies; there is no automated fix loop.
3.B **Optional proposal mode (`codex+claude` only): "Codex presides + Claude writes".**
   Schema 2 exposes `claude_implement` only when the operator has independently enabled the
   complete `[implement.claude]` section. The server verifies the active card path/SHA and exact
   allowlist, then runs the certified Claude CLI inside Linux bubblewrap with Read/Edit/Write only
   (no Bash), replacement env, read-only OAuth credential, process/resource limits, durable
   per-design/daily budgets, and caller/config/credential integrity checks. Capture feeds the same
   provider-neutral patch transaction as `codex_implement`. Server validation runs operator-owned
   argv arrays offline against restored definition preimages. PASS can produce `applicable`;
   unconfigured/failed/definition-affecting validation produces `advisory-only`, which is
   export-only unless the operator separately opted into advisory apply. Nothing auto-applies.
4. **Config**: `.codex-review/config.toml` `[collaboration] design_owner / implement_owner`
   (operational + read by the review bridge for reviewer derivation). **Key presence matters**:
   with **both keys absent** the bridge stays in **legacy mode** — the global `review.provider`
   governs every stage exactly as before this axis existed. With **any key present** derivation is
   active (a missing counterpart key resolves `claude`). Invalid values fail loud (bridge degraded),
   never silently fall back. An explicit user instruction ("this one codex+claude") overrides per
   session, same convention as §1.A. Claude-driven flows use Claude `/sop-flow` (`claude+*`);
   Codex-driven flows use Codex `$sop-flow` (`codex+*`); Antigravity/Gemini-driven flows use
   Antigravity `/sop-flow` (`gemini+*`). All three call the same `ccsop_configure` contract, and
   the next public bridge invocation observes the change without reload. Schema 1 keeps
   `codex+claude` as manual relay;
   schema 2 couples the complete disabled config, real tool, sandbox runner, validation, and
   readiness UX. Flow selection never enables the write-capable adapter.
5. `review.provider = manual` keeps forcing **manual delivery** for every stage — the flows stay
   valid; the user forwards each stage's prompt/verdict to the counterpart model by hand.
6. The **reviewer-led fallback (§1 mode 3)** is, in matrix terms, approximately the `codex+claude`
   flow under manual delivery — it predates this axis and is kept as a documented legacy alias.

## 2. Roles

1. **Driver** — in single-owner flows (`design_owner == implement_owner`), owns clarification + brainstorming (SOP §4 chunked-confirmation cadence); design, task cards, `dev_mode` selection, acceptance criteria; test-first implementation (SOP §4.A), test scripts, verification commands; runs the owner-appropriate `/simplify` or `$simplify` pre-screen (SOP §5.A); runs self-test and reports structured results (§6 fields); applies review fixes; performs closeout after the user's "test passed" (single-subject commit + handoff closeout + task-card archive + `code-home:` line). In split flows (`design_owner ≠ implement_owner`), `design_owner` retains contract, task-card, acceptance, and closeout ownership while `implement_owner` / the implementing CLI writes tests and implementation, runs the local TDD loop and self-test, and reports §6 results. On a blocker (rate limit / permission / environment / unclear contract) pause and report — do not silently widen scope.
2. **Reviewer** — looks at the real repo diff / task card / test suite & test evidence / handoff state and runs §9 (9.A/9.B/9.C/9.D), checking both tests and implementation against the contract; does design pre-review when asked or when §4.5 triggers. Does not clarify requirements, implement, write tests, or close out. In auto mode it runs read-only, approval=never, no network, no web-search, and emits the strict envelope schema + 9 `verdict_factors` + predicate (see the bridge design).
3. **User** — runs verify scripts; gives the "test passed" signal; explicitly confirms all
   destructive / high-impact actions (merge to main, push, branch deletion); in manual mode,
   forwards driver↔reviewer communication.

The roles above describe the driver-led modes (§1 modes 1–2) with coinciding stage owners (§1.D
`claude+claude` / `codex+codex`). In a **split flow** (§1.D rule 3) the Driver role splits along the
stage boundary: the designer-driver keeps clarification / design / cards / acceptance / closeout,
while the implement + self-test + fix duties move to the implementer (counterpart CLI), which
reports back via §6. In the **reviewer-led fallback** (§1 mode 3 / §8.1) the roles invert: the
reviewer owns design / task cards / acceptance / closeout, and the driver is a pure implementer
(code + test scripts only).

Under the **autonomy dial** (§1.A): in `full-auto` the User's "confirm destructive / high-impact actions" duty
(§1.B.1–3) is **unchanged**; what full-auto auto-advances is only the *routine* design sign-off / "test passed"
/ local-closeout gates (per §1.B / §1.C).

## 3. Auto-review verdict matrix

In auto mode the driver executes the envelope verdict mechanically — it does not re-interpret
prose (if prose and verdict disagree, **the verdict wins**):

- `Go` / `Pass` → proceed to the next stage.
- `Go-after-fixes` / `Pass-after-fixes` → apply the mechanical fixes; do **not** re-run
  design/code review; proceed.
- `Rereview-after-fixes` → after fixing, return to the corresponding review stage (run `codex_fix_review`).
- `No-Go` → stop and report to the user.

The driver auto-loops to "ready-to-test"; only a circuit breaker (max rounds / scope drift /
context exhausted / reviewer unavailable / parser unavailable) or `No-Go` calls the user back.
On bridge/provider failure the driver **degrades to manual forwarding** and says so explicitly;
it never auto-recovers — the user must re-enable auto mode.

## 4. Mandatory inputs

Before acting, the driver reads into context:
1. `docs/methodology/project-delivery-sop.md`
2. `docs/records/current.md`
3. the topic doc for this module
4. this round's task card

**At session start / when switching the active task, prefer invoking `/handoff`** instead of
reading all four in full (saves ~70% startup tokens). `/handoff` extracts the minimal quality-gate
sections (goal / non-goals / acceptance / review state / locked decisions / collaboration
boundary / next step) from `current.md` + the active task card. **Before entering implement / fix
you still MUST read the full task card** (handoff is not ground truth); read SOP full text and the
module design doc by-section on demand during implement, not pre-emptively.

## 4.1 Task-card convention (design vs implement cards)

Decide whether this round needs a new implement task card by whether the design's scope splits
into **multiple independent implement phases** (each with its own closeout + `code-home:`):

| Case | Handling |
|---|---|
| **N=1** single-round implement | **No implement card.** Fold the closeout summary into the design's implementation-record section. The design doc is the round contract. |
| **N≥2** multi-phase (each phase independent closeout / different ship cadence) | **One implement card per phase** `<design-id>-<phase>-implement.txt` from `docs/plans/_template-implement.txt`; each archived to `docs/plans/completed/<module>/`. |
| **N=1 but paused / handed off mid-round** | Create the implement card after the first phase closes. |
| **Split flow (§1.D, `design_owner ≠ implement_owner`)** | **Implement card always required** (N≥2 by definition — the card is the cross-CLI relay contract). |

Rationale: in single-round cases an implement card is redundant (everything folds into the design
doc); in multi-round cases the design doc is the persistent cross-round doc and per-phase cards
keep it from bloating and let `code-home:` be maintained per phase.

## 4.2 Phased execution

- **`plan`** — contract confirmation, `dev_mode` (`tdd` | `spec-tdd` | `spike`), behavior scenarios, key invariants, verification method, implementation plan, risk + acceptance only. No code edits, no commit. Declare `scope / nonGoals / filesInScope / nextStep`. The design owner raises "business goal + acceptance signal" first (SOP §4 chunked confirmation), with the same exemptions.
- **`implement`** — implement one acceptable sub-item using the task-local Red → Green → Refactor loop (SOP §4.A); run full self-test (behavioral + required higher-layer verification); update handoff + topic doc at task boundaries (not per local red→green step). No `git add/commit/push` outside closeout. Output `testsRun / validationEvidence` (including key causal Behavioral Red → Green evidence or explicit `tdd-exempt: <reason>`) `/ handoffUpdated`.
- **`fix`** — fix only the reviewer's findings; do not widen scope. The `summary` focuses on "what was fixed".
- **`closeout`** — only after the user replies "test passed"; performed by the driver. Steps (in order):
  1. update `docs/records/current.md` (move task from in-progress to done; add a status card if needed);
  2. update the topic doc (design / runbook / handoff);
  3. append the `code-home:` line to the task card (SOP §3.4 values; `branch=<branch>@<sha>(unmerged)` if not yet merged);
  4. move the card from `docs/plans/active/` to `docs/plans/completed/<module>/`;
  5. single-subject conventional commit (`feat(<module>): …` / `fix(…)` / `docs(…)`), only this round's accepted change.

  `git push` / platform PR merge are **not** done here by default — see §4.6.

  Under **`full-auto` (§1.A)**, local closeout follows §1.C; all PR delivery and cleanup follows §4.6 with the existing action authorizations.

### 4.5 Design pre-review trigger list

The driver does **not** request design pre-review by default; it **must** when any of these hold
(get the verdict back before implement):
1. new/changed external interface (HTTP API / handler signature / public function contract);
2. new/changed datastore schema or cache-key naming/invalidation rules;
3. new/changed permission model (RBAC / auth chain);
4. new/changed deploy path or scheduled job (service unit / cron / background worker / queue);
5. P0/P1 defect fix (affects production availability / main flow);
6. cross-tier change (frontend + backend contract change together);
7. ML / staged-pipeline boundary, training-data contract, or model-signature change;
8. production-visible behavior change (user-perceivable logic);
9. irreversible data operation (DDL / bulk DML / data migration);
10. estimated > half a day, or change clearly spans more than one module.

**When unsure, default to pre-review.** Land the pre-review verdict in the design doc or task
card's "design decisions" section. The `designReview` field (§6) is `done` / `skipped` / `required`.

### 4.6 PR delivery to the declared target

Use project SOP §9.A for the canonical repo, branch roles, route and review baseline. After
accepted closeout, deliver each task through its target PR/MR; do not batch unrelated tasks.
Authorization remains per action. The former four confirmation points map to:

| Action | Required scope of authorization | Without it |
|---|---|---|
| #1 push the topic branch | this branch to the verified canonical remote | keep the local commit |
| #2 create the target PR/MR | the reviewed source and target | prepare the concrete PR draft |
| #3 platform-merge the PR/MR | merge after required checks/review/acceptance | keep the ready PR |
| #4 delete the remote topic | cleanup after ALL merges/backflows are verified | retain the branch |

Explicit authorization naming multiple actions satisfies those gates without asking again.
Generic "continue" or "per the SOP" grants no new remote permission. Deletion, tag, Release and
deployment are separate unless explicitly included. No direct target push or local merge may
replace platform PR delivery, in either gated or full-auto; never bypass protection/failed checks.
full-auto may perform legitimate local closeout, but has no local-main integration shortcut.
Verify the PR is merged into the intended canonical target and record the actual merge SHA;
apply SOP §9.A's merge/squash, backflow and code-home rules before authorized cleanup.

### 4.7 git worktree for parallel sessions

When running multiple driver sessions on one machine in parallel, give each an isolated working
tree sharing one git history. Use only when needed (parallel tasks / a blocked session / branching
without disturbing the main worktree's uncommitted changes); plain sequential work does not need it.

**Recommended layout (sibling container):**
```text
~/projects/
├── <repo>/                    # main worktree (default session cwd)
├── <repo>-worktrees/          # sibling container (create once, reuse)
│   ├── <short-alias-1>/
│   └── <short-alias-2>/
```
- Keep the container **sibling** to the main worktree, not nested inside it (nesting doubles
  test/grep/index collection and needs `.gitignore` upkeep; user-level `~/worktrees` decouples
  from the repo and risks backup gaps; flat `<repo>-<branch>/` bloats the projects dir).
- Create the container once and reuse; `git worktree remove` a single worktree, keep the container.

**Commands:**
```bash
mkdir -p ~/projects/<repo>-worktrees
git worktree add ~/projects/<repo>-worktrees/<short-alias> -b <full-branch-name> <verified-start-ref>
git worktree remove ~/projects/<repo>-worktrees/<short-alias>
git worktree list
```

**Constraints:**
1. Two sessions must not run git index ops (`git add`/`commit`) concurrently against the same `.git`.
2. The review MCP server runs in the **main worktree only** by default; parallel sessions either
   forward to it or use manual mode. The bridge build (`dist/`) is a per-worktree artifact and the
   MCP server has no mid-session reload — a parallel worktree needs its own build + session restart.
3. `<full-branch-name>` aligns with the task card `design_id` for audit; the short path alias is convenience only.

## 5. Task card format

A plain-text file per round (e.g. `docs/plans/active/<design-id>-<phase>-implement.txt`), minimum:
```text
stage: implement
dev_mode: tdd | spec-tdd | spike   # optional for legacy cards; §4.5 triggers always require spec-tdd
module: <module>
goal: <one verifiable point>
scenarios:
- <behavior scenario / edge case>
invariants:
- <key invariant / failure boundary>
verification:
- <unit/behavioral + required integration/perf/real-env checks>
scope:
- only touch <files>
non-goals:
- ...
single-commit integrity: yes   # all changes are one atomic subject, one revertible commit
acceptance:
- <test command + Behavioral Red -> Green evidence>
- scripts/verify_*.sh if needed
docs:
- update current.md + the design/impl doc
forbidden:
- do not commit
- do not touch unrelated files
```

## 6. Output contract

The driver gives structured output at implement / fix / closeout (self-checked even without an
auto-validating wrapper):
1. `docsRead` — docs actually used this round.
2. `sopChecks` — which SOP nodes were completed (contract lock, design sync, build/verify, handoff sync).
3. `filesInScope` / `filesChanged`.
4. `testsRun` — verification commands run.
5. `validationEvidence` — key logs / interface results / script PASS/FAIL excerpts.
6. `handoffUpdated` — whether the breakpoint doc was updated.
7. `commit` — whether a commit happened; non-closeout must be `performed=false`.
8. `mode` — `driver-led-reviewer-gate` | `driver-led-auto-review` | `reviewer-led-closed-loop`.
8.A `flow` — the §1.D flow this round ran under (`claude+claude` | `claude+codex` | `codex+codex` |
   `codex+claude`); omit when the repo has no `[collaboration]` owner keys (legacy).
9. `designReview` — `required` | `skipped` | `done`.
10. `knownRisks` / `nextStep` — for quick reviewer triage.

## 6.A Run report (full-auto)

A **`full-auto` (§1.A)** run ends with a single **run report** (distinct from each segment's closeout),
aggregating the §6 fields over the run:
1. **delivered scope** per segment / slice;
2. each segment's **review chain** — verdicts + Critical/Important counts + `review_id`s;
3. **escalations raised + how each was resolved** (the §1.B stops);
4. **deviations** from the original plan;
5. **verification-evidence** summary (what was self-verified vs user-signed);
6. `code-home:` per segment;
7. **leftovers / backlog**.

It lands as a concise report in the final message + a durable run-summary pointer in `docs/records/current.md`
(no new per-run file by default).

## 8. The closed loop

### 8.0 Driver-led (default), 8 steps

(Under **`full-auto` (§1.A)**: steps 2–8 auto-advance per the §1.B predicate + §1.C self-verify boundary — the
user is called back only on an escalation; otherwise the run ends at a §6.A report.)

1. Clarify / brainstorm with the user (§4.2 cadence; exemptible).
2. Driver produces design + task card (`docs/plans/active/`); judges §4.5 pre-review need.
3. If complex / high-risk → design pre-review; land the verdict and adjust. Else skip.
4. Driver implements + self-tests + updates handoff/topic doc; outputs §6 fields.
5. Reviewer code review → 9.A/9.B/9.C/9.D graded findings.
6. Driver fixes (Critical before Important), looping to step 5 as needed.
7. User runs verify scripts.
8. After the user replies "test passed", driver closes out (§4.2 closeout). Push/merge per §4.6.

Under a **split flow** (§1.D rule 3) the same 8 steps hold with two handoff points: after step 3 the
designer-driver writes the implement card and the user switches to the implementer's CLI; steps 4–6
(implement → code review → fix, reviewer = counterpart(implement_owner)) run wholly in the
implementer's session, which then reports §6 results + updates `current.md`; the user switches back
to the driving CLI for steps 7–8 (acceptance + closeout stay with the designer-driver).

### 8.1 Reviewer-led closed loop (fallback), 7 steps

Used only when mode 3 is explicitly selected (§1):
1. Reviewer produces the design + task card.
2. Driver returns a structured execution plan (`plan` stage).
3. After the plan is confirmed, the driver implements (`implement` stage).
4. Reviewer reviews the driver's commit / diff / test results (9.A–9.D).
5. On findings, the driver fixes (`fix` stage); the reviewer only appends findings — it does not
   write code or test scripts itself.
6. The user tests locally or in the target environment.
7. Only after the user replies "test passed" does closeout run (the reviewer may perform it here).

## 9. Review framework

Roles of the four sections:
- **9.A** spec gate — against the task card: "was it done right".
- **9.B** general code-quality checklist — against project engineering standards.
- **9.C** module-specific checklist — projects attach their own subsections here.
- **9.D** grading + output format — every 9.A/9.B/9.C finding is graded and numbered per 9.D.

Order + failure handling:
1. Review in order 9.A → 9.B → 9.C.
2. Every finding uses the 9.D format `[Critical/Important/Suggestion] (9.x.y) …`.
3. If 9.A has a `Critical`: this round's fix card requires only the 9.A Criticals; non-Critical
   9.B/9.C findings are still listed and marked `deferred-to-next-round` (recorded, not dropped).
4. If 9.A passes: handle 9.B/9.C per the 9.D rules.

### 9.A Spec compliance

Check project SOP §9.A: canonical identity, explicit/legacy route, task branch contract, actual PR target, baseline/history evidence, backflows and action authorization. A branch name alone is not proof.
1. Did the implementing session build the right module per design/contract (not surface-only), and did `dev_mode` respect §4.5 triggers without bypassing required design pre-review?
2. Is test evidence sufficient and honest for "ready to test"?
   - **Anti-shared-misunderstanding**: do tests derive expected values from the business contract, independent examples, or protocol constraints rather than mirroring the implementation's assumptions, and do they cover negative/boundary/invariant counterexamples?
   - **Scoped anti-weakening (`Critical`)**: unjustified deletion/skipping of tests (`.skip`, `xit`, commented assertions), assertion weakening, or copying observed buggy output as expected values that removes required contract/invariant coverage, hides a regression, or evades a finding without equivalent-or-stronger replacement evidence is a **`Critical`** violation (cite the lost requirement). Documented removal of obsolete or duplicate tests with preserved coverage is permitted.
   - **Causal Red → Green & verification completeness**: does evidence separate causal Behavioral Red from Environmental Red (SOP §4.A), and did required integration/concurrency/perf/real-env verification layers run where unit mocks alone are insufficient?
3. Is handoff state consistent with code state?
4. Did closeout happen only after the user's "test passed"?

### 9.B Code quality (general — adapt examples to `${STACK}`)
1. **Logging gated through helpers** — no raw ad-hoc logging for SQL/cache/profile/inflight/etc.
2. **No wall-clock in handlers where a simulation/virtual clock is threaded** — thread the time context.
3. **Cache-layer consistency** — a new cache key invalidates all layers together (e.g. distributed
   cache + in-process LRU); **never a global flush** (`FLUSHALL`-class). (forced — SOP §6.4)
4. **Optional-dependency nil/None checks** at handler entry so a missing service degrades, not panics.
5. **Concurrency hygiene** — new goroutines/tasks have exit paths; context is plumbed; errors not swallowed.
6. **Config over hard-coding** — table/topic/queue names env-overridable, not hard-coded.
7. **Frontend** — reuse shared polling-interval/permission constants; mirror new permission flags across tiers.
8. **Commit** — single-subject, conventional-commits, no mixed unaccepted/unrelated changes. (forced)
9. **Test design hygiene** — assert observable behavior and contracts rather than brittle internal implementation details or over-mocked paths that mask real integration/failure modes.

> §9.B examples above are stack-shaped; keep the *principle* and adapt the concrete check to your
> stack. Stack/env-specific checks (CRLF-on-upload, transfer rate limits, host deploy constraints)
> belong in `docs/runbooks/` as hooks, not here.

### 9.C Module-specific checklist
Empty by default. A project adds a `9.C.<n> <module>` subsection with that module's invariants
(determinism/ordering, dependency minimization, cross-language schema contracts, fail behavior,
time boundaries / no-lookahead, fixture isolation, pipeline boundaries, eval/gate coverage). Mark
each declared eval dimension `COVERED / PARTIAL / MISSING`; `PARTIAL`/`MISSING` must be registered
as deferred with a closing plan, never silently passed.

### 9.D Grading (Critical / Important / Suggestion)
| Level | Meaning | Handling |
|---|---|---|
| `Critical` | Blocks closeout: bug, data loss, security/permission hole, hard-constraint violation (unauthorized commit, global flush, any 9.A miss) | Must fix; no closeout until fixed |
| `Important` | Should fix this round: a 9.B/9.C violation, clear bad smell, latent fault | Fix this round; may `deferred-to-next-round` if out of scope or 9.A Criticals fill the round |
| `Suggestion` | Style, readability, small optimization, preventive rewrite | Note it; non-blocking; the driver may decline + backlog |

`Critical` must cite a concrete trigger or hard-constraint clause — not "feels severe". The fix
card lists findings by level; fix **Critical before Important**, never out of order.

### 9.E Convergence + stop-loss (when does the fix loop stop)
1. **Per-round accounting (forced):** in auto mode read `verdict_factors.critical_count` /
   `important_count` from the envelope; in manual mode record `round N: Critical=a Important=b`.
   Track **carried-over Criticals** (same `conclusion_id`/root cause recurring after being marked resolved).
2. **Normal vs stall:** Critical counts may rise then fall (new sub-issues found — normal for big
   tasks). **Stall (must stop)** if any: ① the same Critical is unresolved 2 rounds running; ② the
   Critical total fails to drop 2 rounds running; ③ fixes ping-pong regressions between the same points.
3. **On stall:** do not auto-continue. Report to the user: the stuck finding (id + one-line root
   cause), why it won't move, and ≥2 options. The user decides.
4. **Round cap + escalation:** auto mode has the `max_review_rounds` breaker; manual mode has a soft
   cap (default ~5) — at the cap with Criticals open, escalate to the user, don't auto-restart.
5. **Single-source first:** repeated drift of a truth table / contract is a common stall root cause;
   check the single source before fixing symptoms round after round.
6. **Multi-phase implement — bucket the counter, don't launder it:** `max_review_rounds` counts per
   `design_id`, and rounds deliberately persist across threads and restarts (a fresh thread must not
   reset the budget). So a task split into phases under **one** `design_id` accumulates every phase's
   rounds and can trip on an accounting artifact rather than a stalled review. When phases are
   weakly coupled, give each its own `design_id` (`<task>-p1`, `-p2`): each phase gets the full cap,
   and the cap is still enforced **within** a phase — this buckets the budget, it does not launder it.
   **Cost:** `design_id` is also the reviewer's thread key, so a new id starts a new thread and the
   later phase inherits neither the earlier phase's review conversation nor the design rounds'. Keep
   one `design_id` when phases are tightly coupled and let the breaker trip into 9.E.3 instead.

### Exemptions
- 9.B/9.C are forced only at implement/fix when the task affects code behavior.
- Single-file copy/comment/pure-doc changes (`docs/**`, `README.md`) are exempt from 9.B/9.C.
- Tasks touching source/build/deploy scripts are **not** exempt.
- 9.D soft exemption: ≤ 2 findings, all `Suggestion` → prose is fine; any ≥ `Important` → full 9.D format.

## 10. Recommended practice

1. Give the driver one acceptable sub-item per round, not a cross-phase mega-task.
2. In `fix`, feed only the review findings, not the whole requirement again.
3. Trust the reviewer's read of the real diff over the driver's self-assessment.
4. If a task depends on a running service, the card states "confirm the process is restarted to the latest build".
5. If a task depends on cache/log verification, the card requires the incremental log window + two-request method.
6. For highest quality, default to the strongest model + max effort; lower only under cost/rate limits (see `model-tier-strategy.md`).
7. If the driver is stuck implementing, the reviewer may analyze/triage but must not take over the implementation.

### 10.A Context engineering / subagent offload (driver side)
Single-thread deep work is the default; offload is **criteria-based, not default**.

**Offload to a sub-agent** (fresh context, returns conclusions not file dumps) when:
1. broad fan-out search across many dirs/conventions where you only need the conclusion;
2. an independent, parallelizable probe weakly coupled to the main line;
3. a one-shot large-token task whose output compresses to a few lines (whole-repo grep summary, external-doc skim).

**Do not offload** when: deep work needing accumulated cross-step context; work that changes main
code or that you'll keep operating on; conclusions that depend on lots of intermediate state.

**Context budget awareness:** on long sessions, watch the context level; near the threshold, land a
`/handoff` breakpoint (and compact if needed) rather than pushing into context rot.
