# Project Delivery SOP (reusable template)

> ccsop canonical (English). `/sop-init` materializes this into your repo; `/sop-lang`
> re-materializes it in another language. Machine-stable surfaces (verdict enums, `§`
> anchors, the `code-home:` field name and its values, config keys, command names) are
> preserved verbatim across translation.

## 1. Goal & scope

1. Goal: make requirement → implementation → test/acceptance → documentation a single closed
   loop, so context is never lost and never re-derived.
2. Scope: this project and later projects of the same shape (replace `${STACK}` with yours —
   e.g. backend + frontend + database + cache + ops/deploy).

## 2. Principles

1. Contract first, code second: confirm the behavior contract and acceptance criteria before implementing.
2. Small steps: advance one independently verifiable sub-item at a time.
3. Not done until accepted: "implemented" ≠ "done"; a change is done only after the test gate passes.
4. Docs are the breakpoint: every key change lands in docs so work can resume cold.
5. Analyze on the merits: conclusions and trade-offs are judged only on correctness, performance,
   stability, maintainability, risk, and cost/benefit — never to flatter the user's preference.
6. Be truthful: it is allowed (and expected) to conclude "this approach is not optimal" or
   "this should be redone", but always with concrete reasons and an alternative.

## 3. Standard doc structure (per project)

1. `docs/records/current.md` — current state, done, not-done, key interfaces, next step.
2. `docs/records/archive/<period>.md` — historical increments archived by quarter/phase.
3. `docs/methodology/` — delivery SOP, collaboration protocol, workflow overview, model-tier strategy.
4. `docs/plans/active/` and `docs/plans/completed/` — active and completed task cards.
   - On archival, append a `code-home:` line recording the current factual state. Legal values:
     - `code-home: merged-to-main@<sha>` — merged to main.
     - `code-home: merged-to=<branch>@<sha>` — merged by PR to another target (e.g. develop).
     - `code-home: branch=<branch>@<sha>(unmerged)` — on a task branch, not yet merged to its target.
     - `code-home: deployed@<sha>` — deployed to production, not necessarily on main.
     - `code-home: doc-only` — task card touched docs only; no code home.
     - `code-home: superseded-by@<sha>` — overwritten/replaced by a later commit.
     - `code-home: reverted@<sha>` — explicitly reverted.
   - This field records *current fact*; it does not force merge at closeout. The point is that
     months later you can answer "where does this task's code live now" without drift between
     the task card's archived state and the real deploy state.
5. `docs/design/` — module-level feature designs and architecture.
6. `docs/runbooks/` — environment, deploy, run, and verification steps (stack-specific hooks live here).
7. `docs/references/` — schemas, generated artifacts, static reference material.

## 4. Requirement → ship flow

1. Requirement clarification
   - Output: scope, non-goals, data contract, performance targets, acceptance criteria.
   - Do not enter coding until the contract is clear.
   - **Chunked confirmation (default on, exemptible)**: the round's design owner (the driver
     under `Driver-led + reviewer gate`, the reviewer after falling back to `dual closed-loop`)
     first raises just "business goal + acceptance signal" for the user to confirm, then fills
     in scope/non-goals/contract/risk. Goal: give the user ≥2 independent verification points
     rather than one big block + a single "OK". Exemptions (a draft may be given directly):
     1. the user already gave enough goal + acceptance contract to write scope without asking back;
     2. read-only tasks: review, status queries, log/interface diagnosis, doc surveys, history tracing — no code change;
     3. the "is-it-a-defect" triage phase of a bug — chunked confirmation comes after it's
        confirmed a real defect and a fix approach is needed;
     4. clearly < ~30 min fixes with no data contract, no new interface, no perf target (incl. pure copy/comment/typo).
2. Design
   - Output: API/SQL/cache/schema/permissions/risk/rollback plan.
   - Needs user confirmation that "the plan is executable" before coding.
3. Incremental implementation (TDD loop per §4.A)
   - Implement one scenario / sub-item at a time; avoid large changes that are hard to regress.
   - Under `dev_mode: tdd` or `spec-tdd`, follow the task-local Red → Green → Refactor loop (§4.A) and record key causal Behavioral Red → Green evidence at the task boundary.
   - Must compile and run after implementation.
4. Self-test + evidence
   - Minimum: build passes + behavioral/regression tests (with task-level Red → Green evidence per §4.A, or explicit `tdd-exempt: <reason>`) + required integration/perf/key-path verification + log evidence (MUST use an **incremental log window** — never `tail` the whole log to judge; see §6.4).
5. User test
   - Provide a "copy-paste runnable" test command + pass criteria.
   - The developer runs the same verification script locally first, then hands it to the user.
   - If the change touches a server binary / frontend build / script-dependent runtime AND the
     verification reuses an *already-running process / deployed service*, first confirm that
     process was restarted / redeployed to this round's build — otherwise results from the old
     process are invalid (see §6.4.6).
   - Update the breakpoint doc (`docs/records/current.md` + the relevant topic doc) before handing off.
6. Done decision
   - A sub-item is `done` only after the user explicitly replies "test passed".
   - **Doc / methodology / read-only changes** (no runnable "test"): done signal = code/design
     review Pass (or an explicit exemption) + user confirms closeout; do not wait for the words
     "test passed". See §6.2.
7. Doc closeout
   - Update `current.md` (done / not-done / next step). Large changes also update the feature/archive docs.
8. Commit closeout
   - After the done decision, commit "this round's accepted change" on its own.
   - Finish doc + breakpoint updates first, then `git commit`.
   - Unaccepted/unrelated/temporary-debug content must not be mixed into that commit unless the
     user explicitly asks.
9. Parallel session isolation
   - When multiple sessions advance different tasks, create a git worktree per
     `claude-code-sop-collaboration.md §4.7` (sibling-container path pattern).

### 4.A Development modes & TDD implement loop

Select the development mode per task (`dev_mode: tdd | spec-tdd | spike`) to combine fast test-first feedback with ccsop's specification, decision, and review governance:

| `dev_mode` | Best-fit tasks | Retained upfront artifacts | Implement loop |
|---|---|---|---|
| `tdd` | Reproducible bugs; parsers, calculators, rule engines, protocol codecs; config validation & upgrade/preservation rules; bounded single-module logic with zero §4.5 triggers | Compact contract (goal, non-goals, behavior scenarios, key invariants, verification method) + branch contract; repetitive behavioral prose may be shrunk | Test-first Red → Green → Refactor across scenarios, then §5.A simplify + full self-test + independent review |
| `spec-tdd` | New external APIs/contracts, cross-module/cross-system flows, state machines/retries/idempotency/recovery, security/permissions/persistence, high-risk refactors, any §4.5 trigger | Full design doc (decisions & rejected alternatives, system boundaries, data ownership, compatibility, perf targets, non-goals, risk/rollback) + §4.5 design pre-review | Same test-first Red → Green → Refactor loop per sub-item/invariant, plus required integration/perf/fault verification |
| `spike` | Feasibility probes, algorithm/factor research, UI/visual/interaction exploration where expected output or approach is not yet defined | Exploration goal, timebox, disposable probe placement, and 3-state verdict (`VALIDATED / INVALIDATED / PARTIAL`, §13) | Time-boxed exploration first; any promoted deliverable must then solidify formal contract + tests under `tdd` or `spec-tdd` before shipping |

**Precedence & routing rules:**
1. **§4.5 triggers always win**: labeling a task `dev_mode: tdd` NEVER waives `claude-code-sop-collaboration.md §4.5` design pre-review triggers. Every task hitting any §4.5 trigger MUST use `spec-tdd`, retain its full design artifacts, and pass design pre-review; there is no per-task bypass.
2. **Risk-routed default (backward-compatible)**: legacy task cards without `dev_mode` remain valid. When a new task omits `dev_mode`, route conservatively by risk: clear reproducible bug or bounded single-module rule/parser with zero §4.5 triggers → `tdd`; any §4.5 trigger hit, cross-module change, or high-risk work → `spec-tdd`; unknown feasibility/research/exploration → `spike`. Pure doc/SOP/copy changes follow §6.2 (no runnable code tests required).
3. **Legacy refactoring rule (characterization first)**: before modifying legacy code with undocumented behavior, write **characterization tests** locking current observable behavior first, and explicitly distinguish intended behavior from historical bugs so defects are not silently frozen as requirements.
4. **What tests replace vs what docs keep**: move repetitive input/output examples, validation rejections, and edge-case matrices into executable tests (docs point to the test suite and state the business rule). Always keep decision rationale and cost of rejected alternatives, system boundaries and data ownership, compatibility and performance targets, non-goals, migration/release/rollback plans, and `docs/records/current.md` state in docs.

**Task-level Red → Green → Refactor cadence (anti-overweight):**
- Perform one upfront scenario, invariant, and constraint check at task entry.
- Inside `implement`, run multiple fast local Red → Green → Refactor cycles (one scenario at a time: failing test → confirm Behavioral Red → minimal implementation to green → refactor while green). Do **not** invoke cross-model review or rewrite `current.md` on every local red→green step.
- Converge at the task boundary: owner simplify pre-screen (§5.A) → full verification → one independent code review → user acceptance → closeout.

**Causal Behavioral Red vs Environmental Red (mandatory in evidence):**
- **Behavioral Red (valid TDD red)**: any reproducible failure directly attributable to the missing or incorrect target behavior/contract — including assertion failures, expected exceptions/crashes/exit codes/timeouts, protocol/type errors, or a missing-symbol/type compile failure specifically for a planned not-yet-implemented API.
- **Environmental Red (NOT valid TDD red)**: unrelated dependency, toolchain, path, malformed-test syntax, missing fixture, sandbox, or network failures. Fix the environment first and re-observe a real Behavioral Red before implementing.
- Record the expected Behavioral Red failure signature(s) and matching green verification command/result at the task level (or record `tdd-exempt: <reason>` for pure-doc / spike / untestable-infra changes).

## 4.1 Delegated collaboration rules (reduce repeated confirmation)

1. When the user says "execute per the SOP after the plan is confirmed", the default meaning is:
   - the agent may directly perform non-destructive implementation, build, test, formatting, log
     analysis, targeted cache clears, `git add`, `git commit`;
   - once the user replies "test passed", the agent commits the accepted change per "commit closeout".
2. If the platform still requires authorization, the agent should request the **minimal reusable
   prefix** (persistent) rather than re-asking per command, and not re-ask verbal consent for the
   same class of non-destructive command.
3. "Execute per the SOP" does not bypass the platform permission system — it means the agent acts
   by default and uses minimal/persistent authorization for commands that require it.
4. The following ALWAYS require separate explicit confirmation (never auto-allowed by "per the SOP"):
   - deleting, overwriting, rolling back, or resetting unrecoverable content;
   - destructive ops (`rm`, `git reset --hard`, `git checkout --`, …);
   - changing production config or services;
   - overwriting database data, irreversible DDL/DML;
   - deploy / restart / wipe / bulk-write against a production environment.
5. Proposal writers do not widen this delegation. `codex_implement` / `claude_implement` may only
   return server-validated patch artifacts; they never apply to the caller repository. Claude
   proposals default to `advisory-only / export-only` until operator validation is configured,
   and flow/tier commands never enable the Claude writer.

## 5. Feature checklist (tick at execution)

1. Requirement contract locked (incl. `dev_mode`, behavior scenarios, key invariants, boundary conditions).
2. Design doc / compact contract updated (§4.A; full design + §4.5 pre-review whenever triggered).
3. Implementation complete (task-local Red → Green → Refactor loop per §4.A, with key Behavioral Red → Green evidence or explicit `tdd-exempt: <reason>`).
4. **The owner-appropriate simplify pre-screen ran or was exempted** (Claude: `/simplify`;
   Codex: `$simplify`; see §5.A). If triggered, self-fix all issues before the next step; if
   exempted, record the reason in self-test evidence.
5. Build passes (e.g. `${BUILD_CMD}`).
6. Key-path test script runnable.
7. Logs observable (hit/fallback/latency/error-cause).
8. Cache scenarios provide a **targeted cache-clear** command (`FLUSHALL` is banned).
9. User test command provided (script preferred).
10. User confirms done (regular = "test passed"; doc/methodology/read-only per §6.2 = review Pass + user closeout).
11. Breakpoint doc updated.
12. Accepted change committed on its own, or explicitly recorded why not yet.
13. If the user declared "per the SOP", the authorization-prefix strategy followed the minimal-reusable principle.

### 5.A `/simplify` or `$simplify` pre-test pre-screen (default forced)

Use the skill owned by the implementing CLI: Claude Code `/simplify`, or the repo-local Codex
`$simplify`. Both are a cheap local pre-screen *before* the reviewer gate. The Codex skill checks
all four corners — reuse, quality, efficiency, and coverage — then fixes confirmed findings; it
does not replace the independent reviewer.

**Trigger (machine criteria):**
The readable criteria below are rendered from the same `SIMPLIFY_CONTRACT_V2` truth used for the
Codex JSON. A Codex consumer additionally reads the canonical bytes at
`.agents/skills/simplify/references/contract.json`; Claude-only consumers use these inline values
and do not depend on that Codex scaffold path.

- Code-path allowlist: `.go`, `.vue`, `.ts`, `.tsx`, `.js`, `.py`, `.sh`.
- Trigger when allowlisted code reaches `30` total add+del lines across the committed + staged + unstaged + untracked diff against the merge-base of the task target `review-base-ref` / `review-base-sha`.
- `EXEMPT` applies only to docs/SOP/typo changes, no eligible suffix, or code below the threshold; missing/invalid baselines, non-Git, detached HEAD, and unknown or mixed contracts are failed preconditions.
- Existing non-main routes on V1 use exactly `simplify skipped: V1 does not support the existing target`; retain full target evidence under SOP §9.A, never report `EXEMPT`.

**Flow (when triggered):** invoke the owner-appropriate skill → if "no issues" go to build → if issues, fix
in-place and re-run until no issues (or remaining items confirmed non-issues with an inline note)
→ then self-test → reviewer gate.

**Unavailable fallback:** if the skill can't be invoked for any reason, skip the pre-screen,
record `"simplify skipped: <reason>"` in self-test evidence and proceed to the reviewer gate.
This does not excuse invalid/missing baseline evidence or an unknown/mixed contract: apply §9.A.
The complete-V1 existing non-main case uses the fixed `legacy_target_skip_status` in the generated
§5.A criteria above; §9.A defines the required full target evidence.

**Relationship to the reviewer gate:** simplify does not replace the reviewer. It catches
cheap local reuse/quality/efficiency issues; the reviewer still covers architecture / scope drift
/ cross-cutting consistency. Orthogonal and serial (implement → simplify → self-fix → self-test → review).

## 6. Test SOP (unified decision)

### 6.1 Test layers

1. Build: does it compile/package?
2. Behavioral / unit: contract scenarios, negative/edge cases, invariants, and regression tests (written test-first under `tdd` / `spec-tdd`).
3. Interface / integration: main responses, error branches, permission branches, cross-module/protocol boundaries.
4. Performance / stability: key-path latency, concurrency/fault recovery, cache hit rate, origin-fetch behavior.
5. Regression: are old features broken?

Unit/behavioral tests passing is necessary but **not sufficient** when the task contract also requires integration, concurrency/fault, performance/latency, or real-environment acceptance.

### 6.2 Pass criteria (all required)

1. Behavior matches the plan and contract (behavioral tests + required higher-layer verification).
2. No new blocking errors (P0/P1).
3. Key logs and metrics match expectation.
4. User explicitly replies "test passed".

**Doc / methodology / read-only changes** (no runnable test): 1–4 do not apply; the done signal is
**review Pass (`codex_code_review` / `codex_design_review` Pass / All-fixed, or an explicit
exemption) + user closeout**. Doc-only changes still use a single-subject commit + doc closeout,
but do not require the words "test passed".

Under **`full-auto`** (`claude-code-sop-collaboration.md §1.A`): the driver's self-verification substitutes for
the user's "test passed" **only** for machine-checkable acceptance (build / tests / grep-schema-drift
invariants / spec-conformance). **Subjective quality, real-environment / production acceptance, and the §4.1
always-confirm actions still require the user** (collaboration §1.B / §1.C).

### 6.3 On failure

1. Keep the failing log + repro command.
2. Mark state `testing_failed`.
3. After the fix, re-run the same verification.

### 6.4 Cache & log verification standard (default forced)

1. **Incremental log window**
   - Record the start line before each verification: `N=$(wc -l < ${LOG_PATH})`.
   - After verifying, view only the increment: `tail -n "+$((N+1))" ${LOG_PATH}`.
2. **Cache-hit verification (two-request method)** *(applies when the stack has a cache layer)*
   - First request may fetch from origin; the second same-params request must hit cache.
   - Acceptance must show both: origin-fetch count + cache-hit count.
3. **Fallback-path verification (remove cache interference)**
   - Clear only the *target* cache key/pattern before verifying fallback (never a global flush).
4. **Scripted verification (preferred)**
   - Every high-frequency/complex path should have a `scripts/verify_*.sh` that prints `PASS/FAIL`
     and includes key log excerpts. Developer runs it locally first, then the user re-tests.
5. **Log-judgment constraint**
   - Never judge "pass" from stale historical logs — use this round's incremental log + the current response.
6. **Process-version consistency (default forced)**
   - If verification depends on a running service process, do not start testing while the code is
     changed but the process is not restarted/redeployed; confirm the interface runs this round's
     build first.

> Stack-specific verification hooks (e.g. CRLF-on-upload checks, transfer rate limits, host-specific
> deploy constraints) live in `docs/runbooks/` as configurable hooks — see §2.3 of the design and
> the runbooks index. Keep the *forced* bucket above unconditional; only stack/env items are configurable.

## 7. Backlog management SOP

### 7.1 States
`todo` (not started) · `in_progress` (developing) · `testing` (awaiting user test) · `done`
(user confirmed) · `blocked` (dependency/env) · `cancelled`.

### 7.2 Priorities
`P0` (blocks main flow / production outage) · `P1` (core feature missing or clear perf problem) ·
`P2` (UX / maintainability) · `P3` (long-term improvement).

### 7.3 Record template
```text
[ID] [P1] [in_progress] <module>: <one-line item>
- Context: ...
- Contract: ...
- Acceptance: <log keyword + interface behavior + perf target>
- Evidence: <log keyword + interface result>
```

## 8. Doc update rules (forced)

1. Every completed sub-item updates `current.md`.
2. Every major feature has at least one topic doc (design or validation).
3. Long/stacked historical logs move to `archive`; current docs stay readable.
4. "Not-done" items in docs must match real code state.

## 9. Commit & release rules

1. One commit, one subject — no mixed changes (single-subject commit, forced).
2. Before commit, at least: build passes, key tests pass, docs synced.
3. Before release, add: config check (env, permissions, connection info) + a rollback path.
4. New external dependency legitimacy (GSD slopcheck idea): before installing an AI-recommended or
   newly-introduced third-party dep, verify it — official source / correct spelling (anti
   typo-squat) / active maintenance / the version really exists; confirm non-standard deps with the
   user, never install silently.

### 9.A Git branching policy

The driver reads this section before starting a task and before review/integration. It is the
single rule source for both CLIs; skills and review prompts point here. These are workflow rules,
not a new MCP configuration axis or proof that hosting-platform protection is enabled.

#### 9.A.1 Project declaration

Choose `git-flow` for versioned releases or `github-flow` for continuous delivery. The user selects
the profile explicitly; do not infer it from the stack, tags, or an existing develop branch.
Keep existing branch names through role mapping. One project-owned declaration survives updates:

```text
<!-- consumer:begin branching-policy anchor="9.A" -->
branch-profile: git-flow
canonical-repo: https://github.com/OWNER/REPO
stable-branch: main
integration-branch: develop
topic-namespace: none
merge-method: merge
<!-- consumer:end branching-policy -->
```

This is an example, not an active declaration. `/sop-init` writes confirmed values outside the
fence; `/sop-update --branch-profile <git-flow|github-flow>` sets/migrates them in an existing repo.
The block and each of its six fields must occur once; reject unknown, missing, duplicate or empty
fields. `merge-method` is `merge|squash`: git-flow requires `merge` and distinct stable/integration
branches; github-flow requires the same branch for both roles. `topic-namespace` is `none`, or
nonempty lowercase letter/digit/hyphen path segments ending in `/` (e.g. `codex/`).

Validate short branches with `git check-ref-format --branch` AND their full `refs/heads/…` form;
reject leading `-`, `@{-1}` and other contextual shorthand, whitespace/control characters, `..`,
empty path segments, and topic branches equal to a long-lived role. Require canonical remote
role refs to resolve to commits. Pass Git arguments separately, never interpolate untrusted
values into shell code. Default topic names are `[namespace]<type>/<id>` with `feature|fix|docs|chore|release|hotfix`;
an explicitly established project naming convention may remain, with an explicit `branch-type`.

`canonical-repo` accepts HTTPS, `ssh://user@host/path`, or `git@host:path`; reject passwords,
query strings, fragments and controls. Compare host/path after removing trailing `/` and `.git`;
HTTPS/SSH can name the same repo. Verify BOTH fetch and push URLs, not the remote's name. Resolve
ambiguous identities with the user; do not guess SSH aliases. Report the exact invalid field or
missing ref; never create branches or choose another profile as a silent repair.

#### 9.A.2 Routes and shared rules

One task uses one short-lived branch; concurrent tasks use separate worktrees. Stable and
integration branches receive changes through PR/MR after independent review, required checks and
the applicable acceptance gate. A local merge followed by pushing the target does not deliver a
PR. Local synchronization after a verified platform merge is allowed. See collaboration §4.6
for action authorization; no force-push or branch-protection bypass.

| Profile / type | Start | PR target and required backflow |
|---|---|---|
| git-flow / feature, fix, docs, chore | integration branch | integration branch |
| git-flow / release | selected integration commit | stable branch; release fixes back to integration |
| git-flow / hotfix | actual production stable commit/tag | stable + integration + each affected active release |
| github-flow / feature, fix, docs, chore | stable branch | same stable branch |
| github-flow / hotfix | actual production stable commit/tag | stable branch; explicitly record any affected supported line |

Release branches accept release fixes, metadata and release docs; new features stay on the
integration route. Ordinary bugs use `fix`, not `hotfix`. Explain exclusions for unaffected or
obsolete releases. Historical maintenance lines require an explicit target/production baseline;
do not silently merge a repair for an old version into today's stable line. github-flow introduces
no develop or standing release branch; a separate release branch requires an explicit project rule.

git-flow PRs use merge commits, including backflow; report a conflict if the platform permits only
linear history. github-flow follows its declared `merge` or `squash` method. Resolve conflicts on
task branches; new commits, conflict resolutions or changed targets require refreshed diff and
relevant checks. Keep a PR/SHA record for EVERY backflow target before branch cleanup. If platform
auto-deletion removes a source ref, reconstruct a reviewable branch from the retained SHA/PR.

Record the final target PR merge SHA: `merged-to-main@<sha>` for actual main, otherwise
`merged-to=<branch>@<sha>`. For squash, verify the platform SHA and resulting content; the original
topic tip need not be an ancestor. Tag only accepted release commits; never move a published tag.
PR merge, tag, Release page and deployment are separate states/actions. Not every docs PR needs a tag.

#### 9.A.3 Task contract

Before implement/review, the task card has exactly one unnumbered, untranslated heading
`## Branch contract` and one `branch-contract` fenced block below it. Fill verified values:

```branch-contract
branch-type: feature
branch: feature/<task-id>
start-ref: refs/remotes/<canonical-remote>/<integration-branch>
start-sha: <full-commit-id>
target-branch: <integration-branch>
backflow-targets: none
review-base-ref: refs/remotes/<canonical-remote>/<target-branch>
review-base-sha: <full-target-tip-id>
pr: none
```

Exactly these nine `key: value` lines, each once; no unknown/empty fields, repeated/truncated block,
or inferred prose values. `branch-type` is `feature|fix|docs|chore|release|hotfix`; backflow is `none`
or unique short branch names separated by comma + space; `pr` is `none` or this PR's URL. Refs are
full, validated refs without whitespace; SHAs are full 40/64-character lowercase hexadecimal
commit IDs. `branch` must match the worktree; `target-branch` must match the actual PR and canonical
remote base ref. Start and review target are distinct concepts, especially for release/hotfix.
Each backflow PR has its own target/evidence record; one diff cannot validate all targets.

#### 9.A.4 Review baseline and evidence

Read the actual canonical target tip before each simplify/review. If it differs from the card,
require the old `review-base-sha` to be an ancestor of the new tip before refreshing it. Deleted or
unresolvable refs, wrong identity, no common ancestor, or rewritten target history block dependent
work. History rewrite blocks even when HEAD and the new tip still share a common ancestor;
report both SHAs and request a decision, preserving why old evidence no longer applies.

Compute `git merge-base <review-base-sha> HEAD`; use that commit through HEAD for the committed
diff, plus staged, unstaged and untracked segments under §5.A. Record base/head SHA, merge-base,
diff_spec and per-segment evidence; unrelated changes already on integration are not task changes.
Append prior/new target SHA, HEAD, merge-base, diff_spec, round and evidence links to the separate
`## Review baseline history` section before refreshing the card. The heading is fixed ASCII;
the table is human-readable, not machine-parsed. Templates may preseed an empty table; an old card
may lack it until the driver creates it on first record. Missing history before any refresh is
not a nine-field validation failure; a refresh requires its appended record.

The card must be in the driver's `filesInScope`. Factual SHA refresh/history append is within the
authorized task; it does not change start, target, profile or permissions and needs no repeated
approval. The reviewer is read-only. A card outside scope is reported before writing.

#### 9.A.5 Installation, migration and recovery

`branching-ready` is a computed observation: current §9.A/PR rules, valid declaration and role
refs, updated task/entry surfaces, and consistent simplify V2 JSON/skill/readable criteria must all
be present. Claude-only projects use the inline V2 criteria. A fresh/reloaded session verifies
the actual new instructions. Do not store a success flag or treat a cached session as proof.

| Observed state | Action |
|---|---|
| No block, but a verified pre-existing repo/start/target convention | `legacy-existing-route`: old AND new tasks may use that route; preserve names, report incomplete migration and `/sop-update --branch-profile …`; do not infer a profile |
| Requested git-flow, integration ref absent | Keep original declaration/route; only activation of the new topology waits for authorized branch setup |
| Complete V1, existing main target | Existing tasks can use their old contract; no `branching-ready` claim |
| Complete V1, verified existing non-main target | Use the exact §5.A `legacy_target_skip_status`; skip the inapplicable V1 pre-screen and give the counterpart full actual-target evidence; never `EXEMPT` |
| V1 and a newly requested non-main/git-flow route | Finish consistent V2 before activating that new route; existing routes remain available |
| Missing/invalid ref/SHA, unknown schema, mixed/damaged V2 | Report failed preconditions and complete `/sop-update`; never fall back to main or report `EXEMPT` |
| Non-Git or detached HEAD | Branch readiness fails; read-only handoff may report it |

The legacy non-main path reuses §5.A's unavailable fallback, with the SAME base/head/merge-base,
diff_spec, ancestor checks, history and rewritten-history blocking as V2. Its fixed ASCII status
is distributed by the simplify contract and translation protection. Only the old pre-screen is
skipped; independent review remains required. Unknown routes need the missing facts, not a guessed main.

Normal update/language switch preserves consumer block payload bytes. Explicit profile/role
settings change only selected fields; keep-local, malformed blocks or missing/duplicate §9.A leave
the declaration and that manifest entry unchanged and report `unfinished (scoped)`. Keep modified
consumer seeds; the driver supplies this section and task contract to review even with an old prompt.
Rollback restores a matching set of SOP/skills/JSON/manifests through a PR; retain live task routes,
PR/SHA history and `merged-to=` facts. On a version without §9.A, preserve the block at EOF with its
original anchor and mark it inactive; re-anchor only after the rule returns. Do not delete refs/tags.

#### 9.A.6 Hosting protection and source

On the canonical repository, configure a ruleset/branch rule for stable and integration roles:
require PRs, the project's independent approvals and named required checks; block force-push and
unintended deletion. Verify its branch patterns, enabled/enforcement state and bypass actors before
reporting `protected`. Unchecked protection is `unverified`; missing protection is `not configured`.
Changing hosting settings needs that project's authorization; installing these docs changes no ruleset.

Based on [Driessen's model and 2020 applicability note](https://nvie.com/posts/a-successful-git-branching-model/)
and [GitHub flow](https://docs.github.com/en/get-started/using-github/github-flow). PR delivery,
explicit profiles and three-target hotfix backflow are ccsop adaptations. Hosting enforcement:
[protected branches](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches).


## 10. Breakpoint recovery (on context loss)

1. Read `docs/records/current.md` first (or run `/handoff`).
2. Then the relevant topic doc (design/validation).
3. For history, read the matching `docs/records/archive/<period>.md`.
4. After recovering, state "current state + next step" before changing anything.

## 11. Reusable resume prompt

```text
Continue per the SOP:
1) Module: {...}
2) This sub-item: {one verifiable point}
3) Acceptance: {log keyword + interface behavior + perf target}
4) Rule: mark done only after I reply "test passed"
5) Execute: after plan confirmation, advance per the SOP for non-destructive/low-risk actions,
   requesting minimal persistent authorization
6) Require: keep current.md + the topic doc in sync
```

## 12. Bug SOP (defects)

### 12.1 Flow
1. Triage — priorities `P0`–`P3` per §7.2; `P0` (production block) stop-the-bleed first, `P1` fix first.
2. Repro — steps, expected, actual, blast radius; freeze evidence (log/SQL/response/screenshot, ≥1). Under `dev_mode: tdd` / `spec-tdd`, turn a reproducible bug into a failing Behavioral Red test before fixing whenever feasible (§4.A).
3. Stop-the-bleed (P0/P1) — toggle/degrade/rollback/throttle to restore availability with minimal risk.
4. Root cause — "direct cause + trigger + why not exposed before".
5. Fix — minimal closed change; avoid large refactors inside a defect fix.
6. Verify + regress — defect path re-passes; related paths regress clean.
7. Done — `done` only after the user replies "test passed".
8. Doc closeout — update `current.md`: symptom, root cause, fix, verify command, state.
9. Freeze verification — fold the defect's verify script/command into the SOP or the feature
   validation doc as the default for similar issues.

### 12.2 Defect states
`todo` · `in_progress` · `mitigated` (P0/P1 only) · `testing` · `done` · `reopened`.

### 12.3 Defect card template
```text
[BUG-ID] [P1] [in_progress] {module}
- Symptom / Repro / Expected / Actual / Blast radius / Evidence
- Root cause / Mitigation / Fix / Verify command / Pass criteria / State
```

## 13. Spike SOP (feasibility experiments)

When approach/contract/performance is unknown and you must run an experiment before choosing a
direction, run a spike instead of advancing it as an implement. Goal: separate "trial-and-error"
from "delivery" so probe code does not leak into the main/production path.

### 13.1 When it's a spike
1. Feasibility / perf ceiling / data contract unknown — prove "can it / is it worth it" first.
2. A/B comparison, bisection, profiling — temporary experiments for a conclusion only.
3. Approach already decided, only writing the implementation → **not** a spike; normal flow.

### 13.2 Probe code placement (forced)
1. Prefer **disposable standalone scripts** (`scripts/spike_*`, `scripts/probe_*`); do not mix into main/production code.
2. If main code must be touched: isolate with an explicit toggle (default off) AND register the
   "temporary probe change + cleanup obligation" in the handoff or task card.
3. One-way dependency: main code must not import probe scripts.

### 13.3 Verdict (three states)
End each spike with one line: `VALIDATED / INVALIDATED / PARTIAL` + one-line evidence + data/log
anchor (line number, commit, table, latency number). Never "tried it, felt fine".

### 13.4 Cleanup / consolidation (forced, pick one)
1. **Delete** — remove throwaway code; if main code was touched, clean before closeout (see §14).
2. **Consolidate** — promote durable value to `scripts/verify_*.sh` or a baseline/degraded toggle
   (keep the old path as fallback + A/B, do not overwrite).
The verdict itself (verdict + evidence + trade-off) lands in the design's implementation-record section or records.

## 14. Closeout integrity self-audit (GSD forensics)

§5 checks "did I do this round's work" *before test*; §14 is a forensic re-check *at closeout* —
"did state drift / leftovers creep in". Run it by hand before closeout:

1. `current.md` "not-done / next-step" matches real code state — no mis-set status, no stale done items.
2. `git status` clean — no leftover uncommitted changes, no abandoned diff, no temp debug output (`console.log` / `print` / temp logs).
3. Probe / diagnostic patches cleaned (per §13.2 registration); no bare temp toggles in main code.
4. No half-baked commit or orphan branch from an abort/interrupt.
5. Archived task cards' `code-home:` lines are real and checkable (against the actual commit/branch/deploy).
6. New deps (if any) verified per §9.4.
