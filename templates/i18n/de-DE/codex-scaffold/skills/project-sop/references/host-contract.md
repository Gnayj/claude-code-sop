# ccsop Codex-Skill- / Host-übergreifender Vertrag v1

- Minimale Codex CLI: `0.145.0-alpha.2` nach standardmäßiger semver-Prerelease-Sortierung.
- Kanonisches / Legacy-Root: `.agents/skills` / `.codex/skills`.
- Erforderliche fünf auffindbare Einträge: `project-sop`, `handoff`, `simplify`, `sop-flow`, `sop-tier`.
- Ein zu alter, fehlender oder nicht auswertbarer Host bewahrt vorhandene Bytes/Pointer und erzeugt kein kanonisches Duplikat.
- Die Legacy-Migration ist auf pristine Provenance beschränkt; Rollback-Einstieg: `--rollback-codex-skills`.

## Claude-/Codex-/Antigravity-Funktionszuordnung

Bei expliziten ccsop-eigenen Claude-Einstiegen kann der Host die Plugin-Namespace-Form `/ccsop:<name>` anzeigen; sie entspricht der logischen Form `/...` in der Tabelle (einschließlich `/handoff` und `/sop-*`). Das hosteigene Built-in `/simplify` erhält niemals einen Plugin-Namespace.

Codex-Lifecycle-Skills benötigen das installierte native Plugin und Codex CLI >= 0.157.1 (der Host kann $ccsop:sop-init, $ccsop:sop-update, $ccsop:sop-lang anzeigen). Antigravity-Lifecycle-Skills erfordern die Installation des nativen Plugins (`.antigravity-plugin/plugin.json`) per `agy plugin install` und binden Projekt-MCP unter `.agents/plugins/ccsop-review/`. Beide sind von den fünf Repository-Skills unter `.agents/skills/` getrennt.

| Funktion | Claude | Codex | Antigravity | Richtlinie |
|---|---|---|---|---|
| `project-sop` | automatisch (`project-sop`) | `$project-sop` | `/project-sop` | `managed-dual` |
| `handoff` | `/handoff` | `$handoff` | `/handoff` | `managed-dual` |
| `simplify` | `/simplify` | `$simplify` | `/simplify` | `host-native-equivalent` |
| `sop-flow` | `/sop-flow` | `$sop-flow` | `/sop-flow` | `managed-dual` |
| `sop-tier` | `/sop-tier` | `$sop-tier` | `/sop-tier` | `managed-dual` |
| `sop-init` | `/sop-init` | `$sop-init` | `/sop-init` | `managed-dual` |
| `sop-update` | `/sop-update` | `$sop-update` | `/sop-update` | `managed-dual` |
| `sop-lang` | `/sop-lang` | `$sop-lang` | `/sop-lang` | `managed-dual` |

- Verbleibende simplify-Abweichung: Claude `/simplify` wird vom Host implementiert; Consumer-Änderungen an SOP §5.A können nur die Claude-Anleitung ändern, während der Codex-Skill stets das Maschinen-JSON liest.

- Dateisystem-Bereitschaft beweist nicht, dass die aktuelle Codex-Sitzung einen Skill erkannt hat; prüfen Sie dies in einer neuen oder neu geladenen Sitzung.
