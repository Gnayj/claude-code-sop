# Review (stage=design)

## Inputs (rendered above as drift preface + injected file blocks)

- design_id: {{design_id}}
- task_card_path: {{task_card_path}}
- handoff_path: {{handoff_path}}
- triggers_hit: {{triggers_hit}}
- previous_round_id (if any): {{previous_round_id}}
- previous_round_resolved (if any):
```
{{previous_round_resolved_json}}
```
- applied_edits (if any):
```
{{applied_edits_json}}
```

## Required output (single JSON object, no prose, no fence)

Match the reviewer payload schema the ccsop review bridge expects. Server-owned final-envelope
fields are appended by the bridge; do not emit them.

Critical rules:
1. `verdict` MUST be one of: **`Go` | `Go-after-fixes` | `Rereview-after-fixes` | `No-Go`** (NOT `Pass` — that is the code stage).
2. `verdict_factors` — all 9 fields required.
3. Every `conclusion.target` is `file_line` or `missing_artifact`.
4. Grade every finding per `claude-code-sop-collaboration.md §9.D`.

The review bridge automatically appends a `[bridge-authoritative] Reviewer payload contract` block at the end of this prompt.
That block shares its source with the parser and is authoritative if anything above conflicts; the schema is not duplicated here.

## Review focus (design pre-review — `claude-code-sop-collaboration.md §4.5`)

Check the design against the triggers that fired ({{triggers_hit}}):
1. Is the scope / non-goals / acceptance crisp and internally consistent?
2. Are external-interface / schema / permission / deploy / data-migration changes safe and reversible?
3. Are the locked decisions (Q1-QN) coherent, and is anything left as an unresolved open question?
4. Net-new abstractions / cross-cutting consistency / rollback plan present?
5. Does `dev_mode` (`tdd` | `spec-tdd` | `spike`, SOP §4.A) match risk — any §4.5 trigger requires `spec-tdd` with full retained artifacts (no bypass), behavior scenarios/invariants/verification method are concrete, and `spike` defines an explicit timebox and consolidation boundary?

## Predicate

- `Go`: no Critical, no unresolved open design decision.
- `Go-after-fixes`: issues exist but all mechanically fixable (affected_major_sections_count ≤ {{design_mechanical_max_sections}}, !new_arch_concept, !interdependent_rc, !open_design_decision).
- `Rereview-after-fixes`: issues exist AND any of those mechanical bounds exceeded.
- `No-Go`: the design is structurally wrong; redesign.

## Your task

Read the design doc + task card, evaluate against §4.5 triggers, populate verdict_factors honestly, produce the reviewer payload JSON now.

For branch-related implementation/review, read project SOP §9.A and the active task branch-contract. Check canonical fetch/push identity, route/PR target, start/base/head SHAs, merge-base/diff_spec/history, required backflows and actual merge evidence. The driver supplies these even when consumer prompt seeds were preserved. Do not infer the target from main or branch naming. Missing/rewritten baseline is a precondition failure, not EXEMPT; legacy fallback retains the same evidence.
