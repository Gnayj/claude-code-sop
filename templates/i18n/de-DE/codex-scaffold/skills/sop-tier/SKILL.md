---
name: sop-tier
description: Zeigt oder setzt explizit genutzte ccsop-Review-Tiers (Codex/Claude/Gemini) sowie Codex-Dispatch-/Standard-Tiers aus einer Codex- oder Antigravity-Sitzung.
---

# SOP Tier

Lesen Sie zuerst `references/contract.md`.

- Leere Argumente oder implizite Aktivierung sind schreibgeschützt: `ccsop_configure action=status` aufrufen.
- Zulässige Schema-1-Scopes sind `claude-review`, `codex-review`, `gemini-review`, `codex-dispatch` und `codex-default`; Schema 2 ergänzt `claude-implement`.
- Vor expliziten Änderungen `status` lesen (`contract_version=2`, `observed_schema=1|2`), dann `ccsop_configure action=set-tier` mit Status-SHA und nur den dokumentierten Feldern des Scopes aufrufen.
- Bei `config_valid=false` Fehler und Rohwerte anzeigen; Reparatur nur bei gültiger Gesamtkonfiguration, sonst null Schreibvorgänge (Verweis auf `/sop-update` oder `.ccsop/backups/config/<sha256>.toml`, kein manuelles TOML-Editieren).
- Codex-Aufwand: `""|minimal|low|medium|high|xhigh|max|ultra` (`max`/`ultra` sind modellabhängig und werden vom Codex-Host beim Aufruf geprüft); Claude-Review-Aufwand: `""|low|medium|high|xhigh|max` (Backend `api|cli`).
- Gemini-Review-Aufwand: `""|low|medium|high|xhigh|max`; Backend `cli|api` (Standard `cli`-Abo, niemals stilles Fallback auf kostenpflichtige API). `cli_path`, `key_env`, `max_tokens`, `timeout_seconds` und `context_window` sind operator-only und werden abgelehnt.
- `claude-implement` verlangt Schema 2 und ein aktives Tool `claude_implement`; nur model/effort und verkleinerbare Grenzen zulassen, operator-only Felder ablehnen.
- `codex-dispatch` steuert nur `codex_implement`; für das aktuelle Codex- oder Antigravity-Sitzungsmodell das eingebaute `/model` verwenden.
- Alle anderen Scopes ablehnen; bei fehlender/alter Bridge null Schreibvorgänge und `/mcp`-Neuverbindung anweisen.
- `review_deepseek` und `review_gemini` bei Auswahl schreibgeschützt anzeigen; DeepSeek bleibt separate Operator-Konfiguration und `codex-review` steuert weiterhin nur Codex.
