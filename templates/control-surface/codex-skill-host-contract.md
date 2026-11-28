# ccsop Codex skill / cross-host contract v1

- Minimum Codex CLI: `0.145.0-alpha.2` using standard semver prerelease ordering.
- Canonical / legacy roots: `.agents/skills` / `.codex/skills`.
- Required five discoverable entries: `project-sop`, `handoff`, `simplify`, `sop-flow`, `sop-tier`.
- A below-minimum, missing, or unparseable host preserves existing bytes/pointer and creates no canonical duplicate.
- Legacy migration is pristine-provenance only; rollback entry: `--rollback-codex-skills`.

## Claude / Codex / Antigravity capability map

For explicit ccsop-owned Claude entries, the host may display the plugin-namespaced form `/ccsop:<name>`; it is equivalent to the table's logical `/...` form (including `/handoff` and `/sop-*`). The host-owned built-in `/simplify` is never plugin-namespaced.

Codex lifecycle skills require the installed native plugin and Codex CLI >= 0.157.1 (host may display $ccsop:sop-init, $ccsop:sop-update, $ccsop:sop-lang). Antigravity lifecycle skills require installing the native plugin (`.antigravity-plugin/plugin.json`) via `agy plugin install` and bind project MCP at `.agents/plugins/ccsop-review/`. Both are separate from the five repo-local `.agents/skills/` skills.

| Capability | Claude | Codex | Antigravity | Policy |
|---|---|---|---|---|
| `project-sop` | automatic (`project-sop`) | `$project-sop` | `/project-sop` | `managed-dual` |
| `handoff` | `/handoff` | `$handoff` | `/handoff` | `managed-dual` |
| `simplify` | `/simplify` | `$simplify` | `/simplify` | `host-native-equivalent` |
| `sop-flow` | `/sop-flow` | `$sop-flow` | `/sop-flow` | `managed-dual` |
| `sop-tier` | `/sop-tier` | `$sop-tier` | `/sop-tier` | `managed-dual` |
| `sop-init` | `/sop-init` | `$sop-init` | `/sop-init` | `managed-dual` |
| `sop-update` | `/sop-update` | `$sop-update` | `/sop-update` | `managed-dual` |
| `sop-lang` | `/sop-lang` | `$sop-lang` | `/sop-lang` | `managed-dual` |

- Residual simplify divergence: Claude /simplify is host-implemented; consumer edits to SOP §5.A can change only the Claude-side guidance, while the Codex skill always reads its machine JSON.

- Filesystem readiness does not prove that the current Codex session discovered a skill; verify from a new or reloaded session.
