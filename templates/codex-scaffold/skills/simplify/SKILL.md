---
name: simplify
description: Classify the current change against the ccsop simplify threshold, then review reuse, quality, efficiency, and coverage; explicit invocation fixes findings and reruns focused tests.
---

# Simplify

Read `references/contract.json` for machine values, and the resolved project-delivery-sop.md
§5.A/§9.A for branch/baseline and migration rules. Resolve the rule root through `../project-sop/SKILL.md`.

1. Read the active task's exact `## Branch contract` / `branch-contract` block. For schema 2,
   resolve the contract's `base_ref_source` and `base_sha_source` to `review-base-ref` and
   `review-base-sha`; validate the nine fields, actual worktree/PR target and canonical identity.
   Refresh factual target advances and append history only as §9.A permits. Missing/invalid refs,
   detached HEAD, non-Git, unknown schema or mixed contract versions are failed preconditions,
   never `EXEMPT` or an implicit main fallback. Schema 1 may serve a legitimate existing main
   route; existing non-main routes follow §9.A's fixed legacy status and full-evidence fallback.
2. Compute the merge-base of the verified base SHA and HEAD for the committed diff; add staged,
   unstaged and untracked segments without counting one segment twice. Count only the allowed
   code suffixes. Record base/head SHA, merge-base, diff_spec and per-segment add+delete evidence.
3. No eligible code or a total below the contract threshold: `EXEMPT`. Otherwise: `TRIGGER`.
4. Review changed code for reuse, quality, efficiency and coverage.
5. On explicit `$simplify` or an explicit user request to simplify and fix, edit only in-scope
   files, fix real findings, rerun focused tests, and report evidence. On an implicit trigger,
   diagnose only and ask before editing.

Independent counterpart review remains required. A skipped legacy pre-screen is not an exemption;
its fixed `legacy_target_skip_status` and actual-target evidence must appear in the handoff.
