---
name: sop-lang
description: Change or check an adopted ccsop project's documentation language from Codex using maintained templates and provenance-safe preservation rules.
---

# Change ccsop language from Codex

Read [the Codex lifecycle adapter](../references/lifecycle.md), then the installed package's
`commands/sop-lang.md` in full. Execute that shared workflow with the adapter's host bindings
and the user's supplied language or `--check` argument. The package root is two directories
above this SKILL.md's directory; the target is the user's current project.

Use maintained translations for en/zh-CN/de-DE and supported aliases. Preserve all operational
configuration except the requested documentation language. `--check` performs no writes,
including MCP registration, ignores, credentials and temporary helpers. Do not borrow DeepSeek
review credentials for translation or launch a Claude session.
