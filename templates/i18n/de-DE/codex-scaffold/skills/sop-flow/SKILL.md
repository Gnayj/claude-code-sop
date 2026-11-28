---
name: sop-flow
description: "Zeigt den dauerhaften ccsop-Ablauf an oder setzt ihn explizit für Codex-geführte (codex+*) oder Antigravity-/Gemini-geführte (gemini+*) Arbeit."
---

# SOP Flow

Lesen Sie zuerst `references/contract.md`.

- Leere Argumente oder implizite Aktivierung sind schreibgeschützt: `ccsop_configure` mit `action=status` aufrufen und aktuelle Owner/Reviewer sowie zulässige Optionen für den aktiven Host anzeigen.
- **Deterministische Host-Schreibgrenze (symmetrisch nach Design-Owner)**:
  - In einer **Codex-CLI**-Sitzung (`$sop-flow`): Nur explizites `codex+codex`, `codex+claude` oder `codex+gemini` darf schreiben; `claude+*` (Verweis auf Claude `/sop-flow`) und `gemini+*` (Verweis auf Antigravity `/sop-flow`) ohne Schreibvorgang ablehnen.
  - In einer **Antigravity-CLI**-Sitzung (`/sop-flow`): Nur explizites `gemini+gemini`, `gemini+codex` oder `gemini+claude` darf schreiben; `claude+*` und `codex+*` ohne Schreibvorgang ablehnen.
  - Kann die aktive Host-Identität nicht eindeutig bestimmt werden, schreibgeschützt bleiben (`action=status`), Mehrdeutigkeit melden und null Schreibvorgänge ausführen.
- Vor jeder Änderung `status` prüfen (`contract_version=2`, `observed_schema=1|2`), dann `ccsop_configure` mit `action=set-flow`, `expected_config_sha256=<status after_sha256>` und gewünschtem Flow aufrufen.
- Bei `config_valid=false` Validierungsfehler und Rohwerte anzeigen; explizites Setzen repariert Zielschlüssel nur bei gültiger Gesamtkonfiguration, sonst null Schreibvorgänge (Verweis auf `/sop-update` oder `.ccsop/backups/config/<sha256>.toml`, kein manuelles TOML-Editieren).
- Unter Schema 1 `codex+claude` als `delivery=manual relay` melden; unter Schema 2 `claude_implement` im Live-Katalog prüfen und nie automatisch aktivieren.
- Bei Wechsel der Implementierungszuständigkeit das serverseitige `safety_disable=true` und `[implement.claude].enabled=false` anzeigen.
- Bei fehlender/alter Bridge null Schreibvorgänge ausführen und `/mcp`-Neuverbindung oder neue Sitzung anweisen.
- `review_provider`, `review_deepseek` und `review_gemini` aus `status` anzeigen und DeepSeek-/Gemini-Overrides gemäß Vertrag darstellen.
