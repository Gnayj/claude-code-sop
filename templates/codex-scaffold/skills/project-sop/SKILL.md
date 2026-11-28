---
name: project-sop
description: Codex/Antigravity workflow skill for this repository (ccsop). Use when a Codex CLI or Antigravity CLI session drives a task (design owner) or implements one (implement owner) under the project's delivery SOP — feature work, bug fixes, reviews, and any task that should follow the handoff process.
---

# Project SOP Skill (Codex / Antigravity)

The `.agents/skills/` **execution map** shared by Codex CLI and Antigravity CLI in a ccsop-adopting
repository. Like its Claude-side sibling (`.claude` plugin skill), it points at one resolved rule
root and does **not** embed rule text.

Resolve `RULE_ROOT` once before continuing:

- use `docs/methodology/` when that directory exists;
- otherwise, only when `templates/docs-scaffold/methodology/` exists (a ccsop producer source
  checkout), use that tracked template directory;
- if neither exists, stop and report the missing scaffold. Never infer rules from memory or from
  the derived `.agents` mirror, and never combine the two roots.

Design principles:
1. `<RULE_ROOT>/project-delivery-sop.md` is the **single active source** of SOP rules.
2. `docs/records/current.md` is the live state breakpoint — read it first, update it at handoffs.
3. Prioritize not regressing execution.

Reviewer precedence: read the Flow matrix before using any counterpart/default reviewer below. An explicit DeepSeek or Gemini override selects the reviewer independently of the owners; follow that rule for design/code/fix.

## Which role is this session? (flow matrix)

Read `.codex-review/config.toml` `[collaboration]` when the file exists; if it is absent, treat both
owner keys as absent and do not create or guess configuration. Rules are in the **Flow matrix**
section of `<RULE_ROOT>/claude-code-sop-collaboration.md`:

- `design_owner = "codex"` (in Codex) or `design_owner = "gemini"` (in Antigravity) → **this CLI
  hosts the driving session.** It owns clarification, design, task cards, acceptance orchestration,
  and closeout. Design pre-review is performed by the **counterpart** (`claude` for Codex, `codex`
  for Gemini, or an explicit `deepseek`/`gemini`/`manual` override) — via the review bridge if
  registered in this host's MCP config, else manually forwarded by the user.
- `implement_owner = "codex"` (in Codex) or `implement_owner = "gemini"` (in Antigravity) → **this
  CLI hosts the implement segment** (the Flow matrix's split-flow rule): implement → self-test →
  code review (counterpart or explicit override) → fix loop → ready-to-test, then report the §6
  structured results + update `current.md` and hand back to the driving CLI.
- Both keys absent → legacy single-driver mode; act only per an explicit user instruction (typically
  as reviewer or reviewer-led fallback; see the **Modes** and **fallback mode** sections).
- Never switch flow / role on your own — the user or config selects it (see **Flow matrix**).

## Execution entry

1. **Startup order**: read `docs/records/current.md` (state + active task + locked decisions);
   then the topic doc for this module; **before implement / fix, read the full task card**
   (`docs/plans/active/…`). Read archives only to trace history. When checking Codex skill-host
   readiness or scaffold provenance, read `references/host-contract.md`; do not infer its minimum
   version, roots, or entry set from memory.
2. **Task cards**: split flows are a true relay — the implement card is the cross-CLI contract
   (the **Flow matrix** and **Task-card convention** sections). Do not widen its scope; on a blocker,
   pause and report rather than
   improvising around it.
3. **Structured output** (§6): at implement / fix / hand-back, report `docsRead / sopChecks /
   filesInScope / filesChanged / testsRun / validationEvidence / handoffUpdated / commit /
   mode / flow / designReview / knownRisks / nextStep`.
4. **Closeout discipline**: closeout belongs to the **design owner's session**. When that is this
   session, follow the **Phased execution** section's closeout discipline (docs sync →
   single-subject commit → card archive →
   `code-home:` line). When it is not, stop at ready-to-test + hand back.

## Review bridge (auto review from the Codex side)

The repo's review bridge is CLI-neutral (stdio MCP). To use auto review here, register the same
server + `--config .codex-review/config.toml` in Codex CLI's MCP config (`~/.codex/config.toml
[mcp_servers]`). The bridge derives each stage's reviewer from `[collaboration]` (the **Flow
matrix** section — the
counterpart model; fix review inherits the session's reviewer). Without the bridge registered,
review delivery is manual: the user forwards prompts/verdicts.

## Rule section map

Rules live in the SOP docs — read by topic, do not duplicate here:

| Topic | Source |
|---|---|
| Requirement → ship flow / dev modes (§4.A) / checklists / test SOP / closeout | `<RULE_ROOT>/project-delivery-sop.md` |
| Modes / flow matrix / roles / review framework 9.A–9.E / output contract | `<RULE_ROOT>/claude-code-sop-collaboration.md` |
| End-to-end flow + failure modes + rollback | `<RULE_ROOT>/workflow-overview.md` |
| Model tiers and mutations | `../sop-tier/references/contract.md` |

Before starting a task or review, read the resolved `project-delivery-sop.md §9.A`: verify the project declaration or existing route, task branch contract and actual PR baseline. Report readiness/missing facts; do not invent a profile. Skills carry entry pointers, not a separate rule copy.
