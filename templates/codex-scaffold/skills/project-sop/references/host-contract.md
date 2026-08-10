# ccsop Codex skill / cross-host contract v1

- Minimum Codex CLI: `0.145.0-alpha.2` using standard semver prerelease ordering.
- Canonical / legacy roots: `.agents/skills` / `.codex/skills`.
- Required five discoverable entries: `project-sop`, `handoff`, `simplify`, `sop-flow`, `sop-tier`.
- A below-minimum, missing, or unparseable host preserves existing bytes/pointer and creates no canonical duplicate.
- Legacy migration is pristine-provenance only; rollback entry: `--rollback-codex-skills`.

## Claude / Codex capability map

For explicit ccsop-owned Claude entries, the host may display the plugin-namespaced form `/ccsop:<name>`; it is equivalent to the table's logical `/...` form (including `/handoff` and `/sop-*`). The host-owned built-in `/simplify` is never plugin-namespaced.

| Capability | Claude | Codex | Policy |
|---|---|---|---|
| `project-sop` | automatic (`project-sop`) | `$project-sop` | `managed-dual` |
| `handoff` | `/handoff` | `$handoff` | `managed-dual` |
| `simplify` | `/simplify` | `$simplify` | `host-native-equivalent` |
| `sop-flow` | `/sop-flow` | `$sop-flow` | `managed-dual` |
| `sop-tier` | `/sop-tier` | `$sop-tier` | `managed-dual` |
| `sop-init` | `/sop-init` | not available | `host-only` |
| `sop-update` | `/sop-update` | not available | `host-only` |
| `sop-lang` | `/sop-lang` | not available | `host-only` |

- Residual simplify divergence: Claude /simplify is host-implemented; consumer edits to SOP §5.A can change only the Claude-side guidance, while the Codex skill always reads its machine JSON.
- Host-only rationale `sop-init`: Repo-local Codex skills do not exist before bootstrap; the canonical source is the Claude plugin root. (follow-up: `universal-codex-plugin-design`)
- Host-only rationale `sop-update`: Update requires plugin provenance, manifest ownership, and interactive conflict adjudication. (follow-up: `universal-codex-plugin-design`)
- Host-only rationale `sop-lang`: Language changes require the plugin's canonical English source and maintained translation pipeline. (follow-up: `universal-codex-plugin-design`)

- Filesystem readiness does not prove that the current Codex session discovered a skill; verify from a new or reloaded session.
