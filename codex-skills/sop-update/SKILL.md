---
name: sop-update
description: Update an adopted repository's ccsop scaffold from the installed Codex plugin while preserving project content, configuration, and provenance conflicts.
---

# Update ccsop from Codex

Read [the Codex lifecycle adapter](../references/lifecycle.md), then the installed package's
`commands/sop-update.md` in full. Execute that shared workflow with the adapter's host bindings
and the user's supplied arguments. The package root is two directories above this SKILL.md's
directory; the target is the user's current project.

Preserve the chosen owners, reviewer, model, effort, context and credentials. Reconcile the
project's MCP bundle path only under the adapter's provenance rules. Report per-file outcomes;
a new package on disk does not prove an already-open session reloaded it.
