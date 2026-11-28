---
name: project-sop
description: Gemeinsamer Codex-/Antigravity-Workflow-Skill für dieses Repository (ccsop). Wird verwendet, wenn eine Codex-CLI- oder Antigravity-CLI-Sitzung eine Aufgabe steuert (Design-Owner) oder implementiert (Implementierungs-Owner) gemäß der Liefer-SOP des Projekts.
---

# Projekt-SOP-Skill (Codex / Antigravity)

Die gemeinsame `.agents/skills/`-**Ausführungskarte** für Codex CLI und Antigravity CLI in einem ccsop-Repository. Wie das Claude-Gegenstück (`.claude`-Plugin-Skill) verweist sie auf genau einen aufgelösten Regelstamm und bettet **keinen** Regeltext ein.

Lösen Sie `RULE_ROOT` genau einmal auf, bevor Sie fortfahren:

- verwenden Sie `docs/methodology/`, wenn dieses Verzeichnis existiert;
- andernfalls verwenden Sie nur dann `templates/docs-scaffold/methodology/`, wenn dieses Verzeichnis existiert
  (ein ccsop-Producer-Quellcheckout), und nutzen Sie dieses versionierte Vorlagenverzeichnis;
- wenn keines existiert, halten Sie an und melden Sie das fehlende Gerüst. Leiten Sie Regeln niemals aus dem
  Gedächtnis oder dem abgeleiteten `.agents`-Spiegel ab und vermischen Sie die beiden Regelstämme nicht.

Gestaltungsprinzipien:
1. `<RULE_ROOT>/project-delivery-sop.md` ist die **einzige aktive Quelle** der SOP-Regeln.
2. `docs/records/current.md` ist der Live-Status-Haltepunkt – lesen Sie ihn zuerst und aktualisieren Sie ihn bei Übergaben.
3. Priorisieren Sie, dass die Ausführung nicht zurückgeht.

Reviewer-Priorität: Vor Anwendung der unten genannten Standard-Gegenmodelle die Override-Regel der Flow-Matrix lesen. Eine explizite DeepSeek- oder Gemini-Auswahl ist unabhängig von den Ownern und gilt für Design/Code/Fix.

## Welche Rolle spielt diese Sitzung? (Flussmatrix)

Lesen Sie `[collaboration]` aus `.codex-review/config.toml`, wenn die Datei existiert. Fehlt sie, behandeln Sie
beide Owner-Schlüssel als nicht gesetzt und erstellen oder erraten Sie keine Konfiguration. Die Regeln stehen im
Abschnitt **Flussmatrix** in `<RULE_ROOT>/claude-code-sop-collaboration.md`:

- `design_owner = "codex"` (Codex) oder `design_owner = "gemini"` (Antigravity) → **Diese CLI hostet die führende Sitzung.** Sie verantwortet Klärung, Design, Aufgabenkarten, Abnahme und Abschluss. Die Design-Vorprüfung übernimmt das **Gegenmodell** (`claude` für Codex, `codex` für Gemini oder ein expliziter `deepseek`/`gemini`/`manual`-Override).
- `implement_owner = "codex"` (Codex) oder `implement_owner = "gemini"` (Antigravity) → **Diese CLI hostet das Implementierungssegment** (Split-Flow-Regel): Implementierung → Selbsttest → Code-Review → Fix-Schleife → testbereit, danach §6-Ergebnisse melden + `current.md` aktualisieren und an die führende CLI übergeben.
- Beide Schlüssel fehlen → Legacy-Einzeltreibermodus; handeln Sie nur auf ausdrückliche Benutzeranweisung.
- Wechseln Sie niemals den Flow/die Rolle selbst – der Benutzer oder die Konfiguration wählt es aus.

## Ausführungseintrag

1. **Startreihenfolge**: lesen `docs/records/current.md` (Status + aktive Aufgabe + gesperrte Entscheidungen);
   dann das Themendokument für dieses Modul; **Lesen Sie vor der Implementierung/Reparatur die vollständige Aufgabenkarte**
   (`docs/plans/active/…`). Lesen Sie Archive nur, um den Verlauf zu verfolgen. Beim Überprüfen des Codex-Skill-Hosts
   Bereitschaft oder Gerüstherkunft, lesen `references/host-contract.md`; folgern Sie nicht auf sein Minimum
   Version, Roots oder Eintragssatz aus dem Speicher.
2. **Aufgabenkarten**: Split-Flows sind ein echtes Relais – die Implementierungskarte ist der Cross-CLI-Vertrag
   (Abschnitte **Flussmatrix** und **Aufgabenkartenkonvention**). Erweitern Sie den Anwendungsbereich nicht;
   Bei einem Blocker pausieren und melden, anstatt
darum herum improvisieren.
3. **Strukturierte Ausgabe** (§6): Melden Sie bei der Implementierung / Reparatur / Rückgabe „docsRead / sopChecks /“
   filesInScope / filesChanged / testsRun / validationEvidence / handoffUpdated / commit /
   mode/flow/designReview/knownRisks/nextStep`.
4. **Abschlussdisziplin**: Der Abschluss gehört zur **Sitzung des Designeigentümers**. Wenn das diese
   Sitzung ist, befolgen Sie die Abschlussdisziplin im Abschnitt **Phasenweise Ausführung**
   (Dokumentensynchronisierung → Einzelsubjekt-Commit → Kartenarchiv →
   `code-home:` Linie). Wenn dies nicht der Fall ist, stoppen Sie bei „Testbereit“ und geben Sie es zurück.

## Review Bridge (automatische Überprüfung von der Codex-Seite)

Die Überprüfungsbrücke des Repos ist CLI-neutral (stdio MCP). Um die automatische Überprüfung hier zu nutzen, registrieren Sie sich gleich
Server + `--config .codex-review/config.toml` in der MCP-Konfiguration von Codex CLI (`~/.codex/config.toml
[mcp_servers]`). Die Bridge leitet den Prüfer jeder Phase aus `[collaboration]` ab (Abschnitt
**Flussmatrix** – das
Gegenmodell; Die Korrekturüberprüfung erbt den Prüfer der Sitzung. Ohne die Brücke registriert,
Die Abgabe der Bewertung erfolgt manuell: Der Benutzer leitet weiter prompts/verdicts.

## Regelabschnittskarte

Regeln sind in den SOP-Dokumenten enthalten – nach Themen geordnet, hier nicht duplizieren:

| Thema | Quelle |
|---|---|
| Anforderung → Schiffsfluss / Entwicklungsmodi (§4.A) / Checklisten / Test-SOP / Abschluss | `<RULE_ROOT>/project-delivery-sop.md` |
| Modi / Ablaufmatrix / Rollen / Überprüfungsrahmen 9.A–9.E / Ausgabevertrag | `<RULE_ROOT>/claude-code-sop-collaboration.md` |
| End-to-End-Flow + Fehlermodi + Rollback | `<RULE_ROOT>/workflow-overview.md` |
| Modellstufen und Änderungen | `../sop-tier/references/contract.md` |

Vor Aufgabenbeginn oder Review `project-delivery-sop.md §9.A` in der aufgelösten Regelwurzel lesen: Deklaration/bestehende Route, Aufgabenvertrag und tatsächliche PR-Basis prüfen. Bereitschaft/fehlende Fakten melden, kein Profil erfinden. Skills verweisen auf Regeln, statt sie zu duplizieren.
