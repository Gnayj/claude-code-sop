---
name: sop-update
description: Update ccsop-owned workflow docs, skills, and workspace MCP binding in an adopted repository from Antigravity CLI without overwriting consumer-owned content.
---

# Update ccsop from Antigravity

Read [the Antigravity lifecycle adapter](../references/lifecycle.md), then read the installed
package's `commands/sop-update.md` in full. Execute that shared workflow with the adapter's host
bindings and the user's supplied arguments. The package root is two directories above this
`SKILL.md`'s directory; the target is the user's current project.

Preserve existing collaboration owners, review provider, and provider subtables unless explicitly
changed by the user. Reconcile workspace MCP binding via the shipped `server.js --bind-antigravity-mcp`
entrypoint (passing `--replace-conflict` only after explicit user selection), and report conflicts
without overwriting consumer content.
