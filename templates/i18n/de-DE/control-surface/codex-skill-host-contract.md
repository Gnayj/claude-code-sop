# ccsop Codex-Skill- / Host-übergreifender Vertrag v1

- Minimale Codex CLI: `0.145.0-alpha.2` nach standardmäßiger semver-Prerelease-Sortierung.
- Kanonisches / Legacy-Root: `.agents/skills` / `.codex/skills`.
- Erforderliche fünf auffindbare Einträge: `project-sop`, `handoff`, `simplify`, `sop-flow`, `sop-tier`.
- Ein zu alter, fehlender oder nicht auswertbarer Host bewahrt vorhandene Bytes/Pointer und erzeugt kein kanonisches Duplikat.
- Die Legacy-Migration ist auf pristine Provenance beschränkt; Rollback-Einstieg: `--rollback-codex-skills`.

## Claude-/Codex-Funktionszuordnung

Bei expliziten ccsop-eigenen Claude-Einstiegen kann der Host die Plugin-Namespace-Form `/ccsop:<name>` anzeigen; sie entspricht der logischen Form `/...` in der Tabelle (einschließlich `/handoff` und `/sop-*`). Das hosteigene Built-in `/simplify` erhält niemals einen Plugin-Namespace.

| Funktion | Claude | Codex | Richtlinie |
|---|---|---|---|
| `project-sop` | automatisch (`project-sop`) | `$project-sop` | `managed-dual` |
| `handoff` | `/handoff` | `$handoff` | `managed-dual` |
| `simplify` | `/simplify` | `$simplify` | `host-native-equivalent` |
| `sop-flow` | `/sop-flow` | `$sop-flow` | `managed-dual` |
| `sop-tier` | `/sop-tier` | `$sop-tier` | `managed-dual` |
| `sop-init` | `/sop-init` | nicht verfügbar | `host-only` |
| `sop-update` | `/sop-update` | nicht verfügbar | `host-only` |
| `sop-lang` | `/sop-lang` | nicht verfügbar | `host-only` |

- Verbleibende simplify-Abweichung: Claude `/simplify` wird vom Host implementiert; Consumer-Änderungen an SOP §5.A können nur die Claude-Anleitung ändern, während der Codex-Skill stets das Maschinen-JSON liest.
- Begründung für host-only `sop-init`: Vor dem Bootstrap existieren keine Repository-lokalen Codex-Skills; die kanonische Quelle liegt im Claude-Plugin-Root. (follow-up: `universal-codex-plugin-design`)
- Begründung für host-only `sop-update`: Updates benötigen Plugin-Provenance, Manifest-Eigentum und interaktive Konfliktentscheidung. (follow-up: `universal-codex-plugin-design`)
- Begründung für host-only `sop-lang`: Sprachwechsel benötigen die kanonische englische Plugin-Quelle und die gepflegte Übersetzungspipeline. (follow-up: `universal-codex-plugin-design`)

- Dateisystem-Bereitschaft beweist nicht, dass die aktuelle Codex-Sitzung einen Skill erkannt hat; prüfen Sie dies in einer neuen oder neu geladenen Sitzung.
