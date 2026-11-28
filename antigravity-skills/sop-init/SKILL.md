---
name: sop-init
description: Install and scaffold the ccsop delivery workflow into a repository from Antigravity CLI, including workspace skills, provenance, and transactional workspace MCP binding.
---

# Initialize ccsop from Antigravity

Read [the Antigravity lifecycle adapter](../references/lifecycle.md), then read the installed
package's `commands/sop-init.md` in full. Execute that shared workflow with the adapter's host
bindings and the user's supplied arguments. The package root is two directories above this
`SKILL.md`'s directory; the target is the user's current project, never the installed plugin
directory.

Reuse explicit user choices. For an Antigravity-driven fresh install without explicit flow/provider
flags, default to `gemini+gemini` with independent `codex` review (or the user's chosen reviewer;
`[review.gemini]` defaults to subscription `backend = "cli"`). After scaffolding, bind project MCP
exclusively via the shipped `server.js --bind-antigravity-mcp` entrypoint and report any remaining
reload or credential step.
