# ccsop

[English](README.md) · [简体中文](README.zh-CN.md) · **Deutsch**

> **ccsop-Auslieferungsframework** – ein installierbares Plugin für Claude Code, Codex und Antigravity/Gemini,
> das einen dokumentengesteuerten Auslieferungsworkflow bündelt, damit jedes Repository ihn in einem Schritt übernehmen kann.

ccsop bündelt sieben an einem realen Projekt verfeinerte Bausteine in einem einzigen Plugin:

1. eine **Auslieferungs-SOP** (Vertrag zuerst, kleine Schritte, erst nach Abnahme erledigt, Dokumente als Haltepunkt);
2. ein **Zusammenarbeitsprotokoll** (Treiber + austauschbarer Reviewer; Review-Rahmen 9.A–9.E für design/code/fix);
3. eine **austauschbare Review-MCP-Bridge** – `codex` | `claude` | `manual` | `deepseek` | `gemini`;
4. **abgestufte Subagenten** (`verify-runner` / `doc-sync` / `deploy-runner`; mechanische Aufgaben nutzen ein günstigeres Modell);
5. **Skills** (Claude `/handoff` / Codex `$handoff` / Antigravity `/handoff` als Startzusammenfassung, `project-sop` als Ausführungskarte);
6. **Dokumentgerüste** (`docs/{records,methodology,plans,design,runbooks,references}` + Aufgabenvorlagen);
7. eine explizite **Modell-Tier-Strategie**.

Installiere das Plugin, führe `/ccsop:sop-init` (oder Codex `$ccsop:sop-init` / Antigravity `/sop-init`) aus, wähle einen Review-Provider und liefere unter diesem Workflow aus.

## Schnellstart

Für Antigravity-/Gemini-geführte Projekte siehe [Direkt aus Antigravity CLI installieren](#direkt-aus-antigravity-cli-installieren).
Für Codex-geführte Projekte siehe [Direkt aus Codex installieren](#direkt-aus-codex-installieren).
Die folgende Befehlsfolge ist der Claude-Code-Einstieg.

```text
1. ccsop installieren        → /plugin marketplace add Gnayj/claude-code-sop ; /plugin install ccsop@gnayj
2. neu laden + initialisieren → docs/ + .codex-review/config.toml + .ccsop/manifest.json anlegen
                                (Projektname, Sprache, Review- und Übersetzungsanbieter wählen)
3. Anbieter konfigurieren    → codex: erreichbare Codex CLI (Konfigurationspfad/Paket/PATH) + aktive Anmeldung
                                claude: aktive Claude-CLI-Anmeldung oder ANTHROPIC_API_KEY
                                manual: keine weitere Konfiguration
4. ersten Entwurf schreiben  → docs/design/<module>/<id>-design.md (aus _template-design.txt)
5. Designreview (bei §4.5)   → codex_design_review → Go / Go-after-fixes
6. auf einem Branch umsetzen → ein Teilpunkt; Claude /simplify oder Codex $simplify als Vorprüfung; Selbsttest
7. Codereview                → codex_code_review → Pass / Pass-after-fixes
8. durch Benutzer prüfen     → Prüfbefehl ausführen und „test passed“ antworten
9. abschließen               → thematisch einzelner Commit + Handoff + code-home: ;
                                PR-Auslieferung an das deklarierte Ziel (§9.A / §4.6)
```

Rufen Sie zu Beginn einer Sitzung Claude `/handoff` oder Codex `$handoff` auf. Sie erhalten eine kompakte Statuszusammenfassung,
ohne dafür die gesamte Projektdokumentation neu lesen zu müssen.

## Installation, Upgrade und Erstausführung

### Direkt aus Antigravity CLI installieren

Antigravity CLI (`agy`) kann ccsop nativ über `.antigravity-plugin/plugin.json` installieren und
Lifecycle-Skills (`/sop-init`, `/sop-update`, `/sop-lang`) ohne Claude- oder Codex-Sitzung
ausführen.

```bash
agy plugin install https://github.com/Gnayj/claude-code-sop
# oder aus einem lokalen Klon:
agy plugin install /path/to/ccsop
agy plugin list --json
```

Starten Sie im Ziel-Repository eine neue Antigravity-Sitzung und rufen Sie `/sop-init` auf.
Standardmäßig wählt eine Antigravity-Neuinstallation `gemini+gemini` mit unabhängigem `codex`-Review
(oder explizit `gemini`, `deepseek`, `claude` bzw. `manual`). Die Initialisierung erzeugt `docs/`,
die fünf gemeinsamen `.agents/skills/`-Skills, den `AGENTS.md`-Zeiger und bindet projektbezogenes
MCP atomar unter `.agents/plugins/ccsop-review/` über den gebündelten Einstiegspunkt
`server.js --bind-antigravity-mcp` (ohne jemals globales `~/.gemini/config/mcp_config.json` zu
ändern). Vollständige Anleitung: [Gemini- & Antigravity-Leitfaden](mcp/codex-review/GEMINI.md).

### Direkt aus Codex installieren

Ab v0.4.0 kann Codex CLI >=0.157.1 ccsop installieren und die Lifecycle-Skills ohne eine
Claude-Sitzung ausführen. Dasselbe Release behält den Claude-Code-Plugin-Einstieg.

```bash
codex plugin marketplace add Gnayj/claude-code-sop --ref v0.4.0
codex plugin add ccsop@gnayj
```

Starten Sie im Ziel-Repository eine neue Codex-Sitzung und rufen Sie `$ccsop:sop-init` auf.
Wählen Sie `codex+codex` und `deepseek`: Codex übernimmt Entwurf und Implementierung, DeepSeek
prüft unabhängig. Die Initialisierung erzeugt fünf Projekt-Skills und die projektbezogene
MCP-Registrierung. Speichern Sie den API-Schlüssel in der ignorierten lokalen env-Datei und
starten Sie die MCP-Verbindung nach der Einrichtung neu. Details stehen in der
[Codex-Anleitung für Installation, Upgrade und Prüfung](mcp/codex-review/CODEX.md).

Die installierten Skills `$ccsop:sop-update` und `$ccsop:sop-lang` verwenden die bisherigen
Provenance- und Inhaltsschutzregeln. Sie sind von den fünf Repository-Skills unter
`.agents/skills/` getrennt. Prüfen Sie die Erkennung in einer neuen Sitzung.

### Aus Claude Code installieren

Der Claude-Code-Marktplatz bleibt unterstützt. `/ccsop:sop-init` und `/ccsop:sop-update`
erzeugen dasselbe Projektgerüst und bei Codex-Beteiligung die Projekt-Skills. Wählen Sie den
Installer für Ihren führenden Host; beide verwenden dieselben Vorlagen und dieselbe Bridge.

Veröffentlichte Installationen enthalten die Review-Bridge als **vorgefertigtes, eigenständiges
JavaScript-Bundle**. Es ist kein TypeScript-Build nötig; wenn bereits eine kompatible und
authentifizierte Codex CLI verfügbar ist, entfällt auch `npm install`. Der Einrichtungs- oder
Aktualisierungsbefehl bietet den Paket-Fallback nur an, wenn keine Codex-Binärdatei gefunden wird.
Node.js bleibt zum Ausführen des gebündelten MCP-Servers erforderlich.

### Neuinstallation in Claude Code

Im Claude-Code:

```text
/plugin marketplace add Gnayj/claude-code-sop
/plugin install ccsop@gnayj
/reload-plugins
/ccsop:sop-init
/reload-plugins
```

Das erste Neuladen aktiviert den neu installierten Plugin-Befehl. Danach legt
`/ccsop:sop-init` `docs/`, `.codex-review/config.toml`, `.ccsop/manifest.json` sowie alle vier
Review-Prompt-Seeds an. Repository-lokale Codex-Skills werden nur für einen Ablauf mit Codex oder
auf ausdrückliche Anforderung hinzugefügt, nachdem das Host-/Migrationstor bestanden wurde. Der
Befehl ergänzt fehlende Dateien, überspringt vorhandene Dateien, erzeugt keinen Commit und
überschreibt ohne `--force` nichts. Nach dem abschließenden Neuladen kann der Plugin-MCP-Server die
neue Projektkonfiguration lesen.

Jedes ccsop-Release besitzt eine Plugin-Version und einen unveränderlichen Git-Tag; der Marktplatz
verweist auf den aktuellen Release-Commit.

### Vorhandene Claude-Code-Installation aktualisieren

Führen Sie für eine Installation im Benutzerbereich Folgendes über die Shell aus:

```bash
claude plugin marketplace update gnayj
claude plugin update ccsop@gnayj --scope user
```

Die entsprechenden Befehle in Claude Code sind:

```text
/plugin marketplace update gnayj
/plugin update ccsop@gnayj
/reload-plugins
```

Starten Sie Claude Code neu oder führen Sie `/reload-plugins` aus, **bevor** Sie den aktualisierten
Befehl verwenden. Eine alte Sitzung kann noch auf den verwaisten Cache der vorherigen
Plugin-Version zeigen. Führen Sie anschließend in jedem Repository mit vorhandener
`.ccsop/manifest.json` Folgendes aus:

```text
/ccsop:sop-update
```

`/ccsop:sop-update` aktualisiert ccsop-eigene Dateien und unveränderte generierte Seeds. Dateien
des Verbrauchers und lokal geänderte Inhalte bleiben erhalten; Konflikte werden gemeldet statt
überschrieben. Befolgen Sie alle ausgegebenen Anweisungen zu `/mcp`, Neuverbindung oder Neustart.

Bei einem mit v0.2.13 auf zh-CN initialisierten Repository können
`.codex-review/templates/implement.md.tpl` und dessen Manifesteintrag fehlen. Nach dem Upgrade auf
v0.2.14 ergänzt die übliche Sequenz aus Neuladen/Neustart und `/ccsop:sop-update` beides mit
`new-seed-added`, sofern beides fehlte. Belegt bereits eine nicht verfolgte Datei diesen Pfad,
bewahrt ccsop sie und meldet den Herkunftskonflikt, statt sie zu überschreiben.

Repositorys, die erstmals mit v0.1.0 übernommen wurden, können noch die historischen Manifest-IDs
`review-prompts/<basename>` enthalten. Seit v0.2.15 erkennt `/ccsop:sop-update` ausschließlich das
exakte Paar aus offizieller Legacy-ID und Pfad `.codex-review/templates/<basename>`, normalisiert
es atomar zu `templates/review-prompts/<basename>` und führt danach den üblichen Abgleich der vier
Prompts aus. Unbekannte, unpassende, zurückgezogene, doppelte oder kollidierende Herkunft bleibt
gesperrt. Prüfen und korrigieren Sie in diesem Fall einen offiziellen Eintrag auf die exakte
kanonische ID oder entfernen Sie einen falschen Manifesteintrag und führen Sie den Befehl erneut
aus. Nur `owner` zu ändern oder „keep-local“ zu wählen, beseitigt eine Mehrdeutigkeit im
Namensraum nicht.

### Überprüfen Sie Claude Code und Codex CLI

1. Führen Sie `claude plugin list --json` aus und prüfen Sie, dass `ccsop@gnayj` die erwartete
   veröffentlichte Version meldet.
2. Prüfen Sie im Ziel-Repository `.ccsop/manifest.json` sowie alle vier Dateien
   `.codex-review/templates/{design-review,code-review,fix-review,implement}.md.tpl`.
3. Prüfen Sie den von `/sop-init` oder `/sop-update` gemeldeten Codex-Scaffold-Zweig:
   - Bei `claude+claude` ohne Legacy- oder vorhandenen kanonischen Baum ist das Fehlen von
     `.agents/skills` erwartet. Eine ausdrückliche Scaffold-Anforderung ist eine Funktion des
     ersten `/sop-init`; sobald der kanonische Baum existiert, pflegt `/sop-update` ihn, erzeugt
     einen fehlenden Baum aber nicht neu.
   - Bei einem Ablauf mit Codex, bestandenem Host-Gate und ohne Herkunfts-/Migrationskonflikt
     werden `.agents/skills/{project-sop,handoff,simplify,sop-flow,sop-tier}/SKILL.md` und der
     ccsop-Zeiger in `AGENTS.md` erwartet.
   - Bei fehlgeschlagenem Host-Gate oder ungelöstem Herkunfts-/Migrationskonflikt müssen die
     bisherigen Bytes und der bisherige Zeiger erhalten bleiben. Melden Sie den begrenzten
     Konflikt; behaupten Sie nicht, dass kanonische Skills vorhanden seien.
4. Sind kanonische Skills vorhanden, verwenden Sie Codex CLI `>=0.145.0-alpha.2`, starten Sie in
   diesem Repository eine **neue** Codex-Sitzung und rufen Sie `$handoff` auf.
5. Für automatische Review-/Steuerungswerkzeuge in Codex führen Sie `codex mcp list` aus. Prüfen
   Sie, dass derselbe stdio-Server `ccsop-review` registriert und aktiviert ist und sein
   `--config`-Argument auf `.codex-review/config.toml` dieses Repositorys zeigt. Ohne diese
   projektkorrekte Codex-seitige MCP-Registrierung werden die lokalen Skills weiterhin geladen,
   die modellübergreifende Prüfung muss jedoch manuell weitergereicht werden.

### Von einem Klon laden

So pinnen oder ändern Sie eine Revision, anstatt sie vom Marktplatz zu installieren:

```bash
git clone https://github.com/Gnayj/claude-code-sop /path/to/ccsop
cd /your/repo && claude --plugin-dir /path/to/ccsop
```

**Ein Anbieter wird erst zum Zeitpunkt der Prüfung benötigt.** Das Gerüst (`/sop-init`) benötigt
keinen. Konfigurieren Sie einen, sobald Sie zur Prüfung bereit sind: `codex` (kompatible Codex CLI
mit aktiver Anmeldung), `claude` (aktive Claude-CLI-Anmeldung für das CLI-Backend oder
`ANTHROPIC_API_KEY` für das API-Backend) oder `manual` (keine Abhängigkeit). Plugin-Befehle bleiben
im Namensraum, beispielsweise `/ccsop:sop-init`.

## Auswahl eines Bewertungsanbieters

| Anbieter | Was es ist | Vorteile | Nachteile/Vorbehalt |
|---|---|---|---|
| `codex` (Standard) | Prüfung durch den gebündelten Codex-Anbieter | **modellübergreifende Heterogenität** – ein unabhängiges Modell erkennt blinde Flecken des Fahrermodells; dies ist der verifizierte Pfad | benötigt Node sowie eine kompatible, authentifizierte Codex CLI oder den optionalen Paket-Fallback |
| `claude` | Prüfung über Claude CLI oder Anthropic API | unterstützt ein angemeldetes CLI-Abonnement oder API-basierte Ausführung | **keine modellübergreifende Heterogenität** – eine neue adversarielle Instanz hilft, ist aber nicht gleichwertig; benötigt kompatible authentifizierte CLI oder API-Schlüssel |
| `manual` | erzeugt einen Prompt, in den ein Urteil zurückgegeben wird | keine Abhängigkeiten; menschlicher oder externer Reviewer | zweiphasig (vorbereiten → einreichen); Sie liefern das Urteil |
| `deepseek` | offizielle DeepSeek-API | unabhängiges Review bei Codex-/Gemini-Treiber; keine Claude CLI | API-Schlüssel/Guthaben erforderlich; injizierte Dokumente/Diffs ohne Repository-Werkzeuge |
| `gemini` | Antigravity CLI (`backend="cli"`, Standard) oder offizielle Gemini REST API (`backend="api"`) | **Abo-zuerst-CLI** führt `agy` in einem isolierten temporären `HOME` aus (keine extra API-Kosten, niemals stilles Fallback auf API); explizite API-Option ebenfalls unterstützt | CLI erfordert angemeldete `agy`; API erfordert `GEMINI_API_KEY`; prüft injizierte Dokumente/Diffs (`can_read_repo=false`) |

Gemini wird über `review.provider="gemini"` und `[review.gemini]` (oder `/sop-tier gemini ...` /
`$sop-tier gemini-review ...`) gewählt. `backend` ist standardmäßig **`"cli"`** (Antigravity-Abo in
einem temporären `0700`-`HOME` mit nur einer `0600`-OAuth-Kopie und leerer `mcp_config.json`) und
fällt niemals still auf kostenpflichtige `backend="api"` zurück.
[Gemini- & Antigravity-Leitfaden](mcp/codex-review/GEMINI.md).

DeepSeek wird per Operator-Einstellung `review.provider="deepseek"` und `[review.deepseek]`
gewählt. Standard: `deepseek-flash`, Aufwand `high`, Kontextnenner `828000` Tokens.
`DEEPSEEK_API_KEY` beim MCP-Start laden; niemals in Git oder TOML speichern.
[Einrichtung, Prüfung und Rückkehr](mcp/codex-review/DEEPSEEK.md).
DeepSeek, Gemini und manual überschreiben alle Phasen einschließlich bestehender Fix-Sitzungen. Nach
Entfernen von DeepSeek oder Gemini wird der Fix-Reviewer gemäß Code-Phase neu abgeleitet. Sonst gilt
bei vorhandenen Ownern die Matrix. Anbieterwechsel erhalten das Audit und verwenden keine fremden
Backend-Sitzungen wieder.

## Kollaborationsabläufe (wer entwirft × wer implementiert)

Über die Wahl des Reviewers hinaus können Sie die **Arbeit selbst** zwischen **Claude**, **Codex**
und **Gemini** aufteilen (`claude-code-sop-collaboration.md §1.D`). Es gibt neun umschaltbare
Abläufe, benannt `<design_owner>+<implement_owner>`:

| Ablauf | Design | Designreview | Implementierung | Codereview | gesteuert über |
|---|---|---|---|---|---|
| `claude+claude` (Standard) | Claude | Codex | Claude | Codex | Claude Code |
| `claude+codex` | Claude | Codex | Codex | Claude | Claude Code |
| `claude+gemini` | Claude | Codex | Gemini | Codex | Claude Code |
| `codex+codex` | Codex | Claude | Codex | Claude | Codex CLI |
| `codex+claude` | Codex | Claude | Claude | Codex | Codex CLI |
| `codex+gemini` | Codex | Claude | Gemini | Codex | Codex CLI |
| `gemini+gemini` | Gemini | Codex | Gemini | Codex | Antigravity CLI |
| `gemini+codex` | Gemini | Codex | Codex | Claude | Antigravity CLI |
| `gemini+claude` | Gemini | Codex | Claude | Codex | Antigravity CLI |

- **Die Tabelle zeigt Standard-Reviewer** (`claude→codex`, `codex→claude`, `gemini→codex`). DeepSeek
  oder Gemini ersetzen bei expliziter Auswahl alle Reviewer, ohne die Owner zu ändern; manual
  erzwingt manuelle Zustellung. Beide übernehmen bei Aktivierung auch die unabhängige Prüfschranke
  der Proposal-/Preside-Abläufe.
- **Gesteuert wird über die CLI des Design-Owners.** In geteilten Abläufen (`claude+codex` /
  `codex+claude`) läuft der Abschnitt Implementierung → Codereview → Fix → testbereit in der CLI
  des Implementierers. Grundlage ist eine verpflichtende Implementierungs-Aufgabenkarte;
  `current.md` und die Karte tragen die Übergabe.
- **`claude+codex`-Bonus – Preside-Modus:** Bei diesem Ablauf kann der CLI-Wechsel vollständig
  entfallen. Mit `[implement] enabled = true` übergibt der Treiber begrenzte Arbeitsaufträge über
  `codex_implement` an einen Codex-Writer. Codex arbeitet in einem isolierten Arbeitsbereich; der
  Server prüft das Ergebnis gegen die `files`-Allowlist der Aufgabenkarte. Jede nicht erlaubte
  Endzustandsänderung führt zur Ablehnung, ohne etwas auszugeben. Zurück kommt ein
  **Patch-Artefakt**, das der Treiber selbst prüft und anwendet
  (`git apply --check` → `git apply`). Das Tool schreibt Ihr Repo nie und nichts wird automatisch angewendet.
- **`codex+claude` – optionaler Vorschlagsmodus:** Unter Linux stellt Schema 2 mit
  `bwrap`/`prlimit` und einer zertifizierten, authentifizierten Claude CLI `claude_implement`
  bereit. Der Adapter verwendet dieselbe Snapshot-/Capture-/Allowlist-Transaktion, erlaubt nur
  Read/Edit/Write und kein Bash, bindet einen Aufgabenkarte-SHA ein, führt dauerhafte
  design/daily-Budgets, beendet Prozessgruppen kontrolliert und validiert serverseitig offline.
  Ausgeliefert wird er mit `enabled=false`; die Ablaufwahl aktiviert ihn nie. Ohne konfigurierte
  Validierung entstehen ehrliche `advisory-only / export-only`-Artefakte, keine anwendbaren Patches.
- **Umschalten** erfolgt über die gemeinsame Steuerungsoberfläche: Claude `/sop-flow` (`claude+*`),
  Codex `$sop-flow` (`codex+*`) und Antigravity `/sop-flow` (`gemini+*`). Alle drei verwenden den
  schema-konformen Writer `ccsop_configure`; der nächste Bridge-Aufruf sieht die Änderung ohne
  Neustart. Eine sitzungsspezifische Anweisung wie „diese Sitzung codex+claude“ bleibt
  schreibgeschützt. Schema 1 behandelt `codex+claude` weiterhin als **manuelle Übergabe**; Schema 2
  meldet die tatsächliche Aktivierungs-, Validierungs- und Anwendungsbereitschaft des
  Claude-Vorschlagsadapters. Jede Änderung erhält ein inhaltsadressiertes Abbild unter
  `<meta.repo_root>/.ccsop/backups/config/<sha256>.toml`. Diese Sicherungen sind vom Betreiber
  verwaltete Wiederherstellungsdaten ohne automatischen Ablauf. Halten Sie `.ccsop/backups/`
  uncommitted und entfernen Sie alte Einträge nur nach der Aufbewahrungsrichtlinie des Repositorys.
- Bei einem Ablauf mit Codex oder auf ausdrückliche Anforderung legt `/sop-init` nach bestandenem
  Host-/Migrationstor fünf Repository-lokale Codex-Skills unter dem kanonischen `.agents/skills/` an:
  `$project-sop`, `$handoff`, `$simplify`, `$sop-flow`, und `$sop-tier`. Dies erfordert
  Codex CLI `>=0.145.0-alpha.2`. `/sop-update` migriert nur eine unveränderte Legacy-Kopie
  `.codex/skills/project-sop` mit belegter Herkunft; geänderte, unbekannte oder abweichende Kopien
  bleiben als Konflikte erhalten. Exakt verifizierte Migrationen lassen sich mit
  `/sop-update --rollback-codex-skills` zurückrollen.

## Workflow auf einen Blick

```mermaid
flowchart TD
    A([clarify scope]) --> B[write design doc]
    B -->|"§4.5 trigger"| DR{{design review}}
    B -->|no trigger| I[implement on a branch]
    DR -->|"Go / Go-after-fixes"| I
    I --> S["host-native simplify-Vorprüfung"]
    S --> T[self-test]
    T --> CR{{code review}}
    CR -->|"Pass / Pass-after-fixes"| V[user verify]
    CR -->|"No-Go / circuit breaker"| I
    V -->|"test passed"| C[closeout]
    C --> M([PR to declared target])

    classDef review fill:#fff3cd,stroke:#d39e00,color:#000;
    class DR,CR review;
```

Die beiden gelben Knoten sind Review-Gates: Der Reviewer arbeitet **schreibgeschützt** ohne
Netzwerk oder Schreibzugriff. Der Treiber setzt das Urteil mechanisch um und bezieht Sie nur bei
einem Circuit Breaker oder `No-Go` ein. Die PR-Auslieferung folgt ausdrücklichen Aktionsfreigaben:
Topic pushen → Ziel-PR → geprüfter Plattform-Merge → verifizierte Rückführung/Bereinigung.
Den vollständigen Ablauf, Fehlermodi und das Rollback-Playbook beschreibt
`docs/methodology/workflow-overview.md`.

## Ausführungsframework – warum es funktioniert, Best Practices, Vorsichtsmaßnahmen

**Was Sie erhalten.** Einen geschlossenen Kreislauf – *Vertrag → Entwurf → Review →
Implementierung → Review → Test → Abschluss → Merge*. Jeder Schritt wird dokumentiert, sodass die
Arbeit auch nach längerer Pause fortgesetzt werden kann, ohne Entscheidungen neu herzuleiten:

- **Vertrag zuerst, kleine Schritte & aufgabenbezogenes TDD (`dev_mode`):** Pro Aufgabe `tdd` (begrenzte Regeln/Parser/Bugs), `spec-tdd` (modulübergreifend/API/hohes Risiko, bei jedem §4.5-Auslöser zwingend) oder `spike` (zeitbegrenzte Exploration vor Formalisierung) wählen; schnelle aufgabenlokale Rot → Grün → Refactor-Schleifen (Konvergenz auf Aufgabenebene ohne Handoff-Churn pro Zyklus) mit kausalen Verhaltens-Rot- vs. Umgebungs-Rot-Nachweisen und Anti-Gaming-Review (`Critical` bei unbegründeter Test-Abschwächung/Überspringen mit Verlust der Vertragsabdeckung).
- **Unabhängige, austauschbare Reviews:** Design-, Code- und Fix-Reviews kommen von einem
  unabhängigen Modell. `codex` als Standard schafft modellübergreifende Heterogenität und erkennt
  blinde Flecken des Fahrermodells; `claude`, `gemini`, `manual` und `deepseek` werden ebenfalls unterstützt.
- **Dokumente als Haltepunkt:** `current.md`, Aufgabenkarten und `code-home:` halten eine auch Monate
  später wiederherstellbare Spur.
- **Modellstufen:** Ein starkes Modell übernimmt Beurteilungen, günstigere Stufen erledigen
  mechanische Agentenaufgaben (`model-tier-strategy.md`).
- **Autonomieregler** (`[collaboration] autonomy`): Verwenden Sie **`gated`**, um jedes Gate selbst
  zu bestätigen, oder **`full-auto`**. Dann durchläuft der Treiber den gesamten Zyklus und stoppt
  nur bei Entscheidungen, die tatsächlich Ihnen gehören; am Ende steht ein einziger Laufbericht.
- **Ablaufmatrix** (`[collaboration] design_owner / implement_owner`): Design und Implementierung
  lassen sich in neun Abläufen zwischen `claude`, `codex` und `gemini` aufteilen. Standardmäßig prüft das Gegenmodell (`gemini -> codex`);
  gesteuert wird über die CLI des Design-Owners.
- **Consumer-Erweiterungsblöcke:** Bewahren Sie projekteigene Inhalte in von ccsop verwalteten Markdown-Dokumenten auf
  (`<!-- consumer:begin <slug> anchor="<section>" -->` … `<!-- consumer:end <slug> -->`) — `/sop-update`
  rendert um diese Blöcke herum. Framework-Aktualisierungen und Ihre Erweiterungen können so
  nebeneinander bestehen; reine Übersetzungskorrekturen erreichen ebenfalls bereits übersetzte
  Repositorys (`translation_source_sha`).

**Best Practices.**

- Beginnen Sie mit **`gated`** und wechseln Sie bei klar spezifizierten Aufgaben mit maschinell
  prüfbarer Abnahme zu **`full-auto`**.
- Setzen Sie bei stil- oder geschmacksintensiven Aufgaben und großen Serien früh einen
  **Muster-Kontrollpunkt**, bevor Sie die Massenausgabe starten. Full Auto baut diesen Schutz ein,
  damit Fehler nicht effizient skaliert werden.
- Lassen Sie den **Reviewer** technische Abzweigungen entscheiden und reservieren Sie Ihre
  Aufmerksamkeit für Präferenz-, Geschäfts- und Abnahmeentscheidungen.
- Halten Sie `current.md` als einzige Quelle des aktuellen Zustands und rufen Sie zu
  Sitzungsbeginn Claude `/handoff` oder Codex `$handoff` auf.

**Vorsichtsmaßnahmen.**

- `full-auto` führt **niemals** automatisch destruktive, produktive oder irreversible Aktionen aus,
  überträgt **niemals** privat → öffentlich oder an ein Remote und veröffentlicht oder deployt
  **niemals** automatisch. Solche Schritte werden immer an Sie eskaliert.
- **Selbstverifikation ist nicht Ihre Abnahme** bei subjektiver Qualität oder Verhalten in realer
  Umgebung. Full Auto eskaliert solche Prüfungen und erledigt nur maschinell prüfbare Gates selbst.
- Kann eine erforderliche Prüfung wegen fehlendem Schlüssel, fehlender Berechtigung oder fehlendem
  Tool **nicht ausgeführt werden**, hält Full Auto an, statt einen Erfolg zu behaupten.

Siehe `docs/methodology/claude-code-sop-collaboration.md` §1.A–§1.C für Autonomieregler,
Eskalationsprädikat und Selbstverifikationsgrenze sowie `workflow-overview.md` für den vollständigen
Ablauf.

## Befehle und Fähigkeiten

<!-- ccsop:host-surface:start -->
### Claude-/Codex-/Antigravity-Einstiegszuordnung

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
<!-- ccsop:host-surface:end -->

- Claude `/sop-init` / Codex `$ccsop:sop-init` / Antigravity `/sop-init` – Assistent zum erstmaligen Anlegen des Gerüsts.
- Claude `/sop-flow` / Codex `$sop-flow` / Antigravity `/sop-flow` – den aktuellen Ablauf über `ccsop_configure` anzeigen oder umschalten (jeder Host ändert nur sein eigenes `design_owner`-Präfix).
- Claude `/sop-tier` / Codex `$sop-tier` / Antigravity `/sop-tier` – Reviewer- (`codex`/`claude`/`gemini`) und Codex-Dispatch-Stufen über `ccsop_configure` anzeigen oder setzen.
- Claude `/sop-update` / Codex `$ccsop:sop-update` / Antigravity `/sop-update` – ccsop-eigene Dokumentaktualisierungen konfliktfest übernehmen; Ihre `records/current.md` wird nie verändert.
- Claude `/sop-lang <lang>` / Codex `$ccsop:sop-lang` / Antigravity `/sop-lang` – Dokumente in einer anderen Sprache neu materialisieren; die Übersetzung erfolgt einmal, maschinenstabile Oberflächen bleiben unverändert.
- Claude `/handoff` / Codex `$handoff` / Antigravity `/handoff` – strukturierter Projektstatus zum Sitzungsstart oder Aufgabenwechsel.
- Gemeinsame `.agents/skills/` (`project-sop`, `handoff`, `simplify`, `sop-flow`, `sop-tier`) – kanonische Ausführungs- und Steuerungsoberflächen für Codex CLI und Antigravity CLI.

## Layout

```
ccsop/
├─ .claude-plugin/plugin.json        Claude-Code-Plugin-Manifest (commands/agents/skills/mcpServers)
├─ .codex-plugin/plugin.json         Codex-Plugin-Manifest (./codex-skills/)
├─ .antigravity-plugin/plugin.json   Antigravity-Plugin-Manifest (./antigravity-skills/)
├─ antigravity-skills/               Antigravity-Lifecycle-Skills (sop-init · sop-update · sop-lang)
├─ codex-skills/                     Codex-Lifecycle-Skills (sop-init · sop-update · sop-lang)
├─ commands/                         /sop-init · /sop-flow · /sop-tier · /sop-update · /sop-lang
├─ agents/                           verify-runner · doc-sync · deploy-runner (sonnet tier)
├─ skills/                           handoff · project-sop
├─ mcp/codex-review/                 austauschbare Review-Bridge (codex | claude | manual | deepseek | gemini)
├─ templates/                        docs-scaffold/ (canonical EN) + config.toml.tpl + review-prompts/ + i18n/
└─ docs/design/ccsop-framework/      Design-Dokumente des Frameworks
```

## Branch-Regeln

Jedes nutzende Projekt deklariert `git-flow` (versionierte Releases) oder `github-flow` (kontinuierliche
Auslieferung), canonical Repo und Branch-Rollen in Projekt-SOP §9.A. Aufgaben nutzen eigene Branches
und Ziel-PRs; Release-/Hotfix-Korrekturen fließen in betroffene Entwicklungs-/Release-Linien zurück.
Review verwendet das tatsächliche PR-Ziel. Bestehende Projekte behalten geprüfte Routen während der Migration.

Bei `/sop-init` wählen oder bestehende Projekte mit `/sop-update --branch-profile <git-flow|github-flow>`
und den Rollenparametern dieses Befehls konfigurieren. Normale Updates/Sprachwechsel erhalten die
Deklaration. Hosting-Schutz separat konfigurieren und prüfen.
[Regeln](templates/i18n/de-DE/docs-scaffold/methodology/project-delivery-sop.md#9a-git-branch-regeln).

## Lizenz

[MIT](LICENSE).
