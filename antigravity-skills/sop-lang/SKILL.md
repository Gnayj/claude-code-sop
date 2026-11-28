---
name: sop-lang
description: Switch or check the language of ccsop-managed docs and skills in an adopted repository from Antigravity CLI while preserving operational config and MCP binding.
---

# Switch ccsop language from Antigravity

Read [the Antigravity lifecycle adapter](../references/lifecycle.md), then read the installed
package's `commands/sop-lang.md` in full. Execute that shared workflow with the adapter's host
bindings and the user's supplied arguments. The package root is two directories above this
`SKILL.md`'s directory; the target is the user's current project.

Maintained locales (`zh-CN`, `de-DE`) require no translation model. Preserve all operational config
keys other than `[meta].language`, and never alter workspace MCP registration during language
switches.
