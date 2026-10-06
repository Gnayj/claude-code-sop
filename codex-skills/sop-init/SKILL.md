---
name: sop-init
description: Install the ccsop delivery workflow into a repository from Codex, including project skills, provenance, and the project's review bridge configuration.
---

# Initialize ccsop from Codex

Read [the Codex lifecycle adapter](../references/lifecycle.md), then the installed package's
`commands/sop-init.md` in full. Execute that shared workflow with the adapter's host bindings
and the user's supplied arguments. The package root is two directories above this SKILL.md's
directory; the target is the user's current project, never the installed plugin directory.

Use existing project choices and the user's stated flow/provider. For a requested Codex-driven
installation, set both owners to Codex. A DeepSeek reviewer uses the official API and the
configured context window. Report generated artifacts and any remaining credential or reload
step; configuration alone does not prove a successful provider request.
