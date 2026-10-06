# ccsop flow contract v2

- Der Claude-Befehl akzeptiert nur `claude+claude` / `claude+codex`.
- Der Codex-Skill akzeptiert nur `codex+codex` / `codex+claude`.
- Leere Argumente und implizite Aufrufe sind schreibgeschützt; explizites Setzen ruft `ccsop_configure` auf.
- Eine fehlende, alte oder nicht neu gestartete Bridge führt zu null Schreibvorgängen und einem Hinweis zum erneuten Verbinden über `/mcp`.
- Der Status einer ungültigen Konfiguration liefert Fehler/Rohwerte der Owner; explizites Setzen repariert Zielschlüssel nur nach erfolgreicher Gesamtvalidierung, andernfalls gibt es null Schreibvorgänge.
- Schema 1 erhält Phase 1: `codex+claude` verwendet `manual relay`; Flow- und Codex-Tiers bleiben nutzbar.
- Mit Schema 2 und `claude_implement` im Bridge-Katalog kann `codex+claude` den Proposal-Adapter verwenden; der Flow aktiviert ihn nie automatisch.
- Ein Wechsel des Implementierungs-Owners erzwingt atomar `[implement.claude].enabled=false`; nur ein Operator außerhalb der Agent-Session darf ihn wieder aktivieren.
- Shell-/manuelle-TOML-Fallbacks für Flow-/Tier-Aktionen sind verboten; Schema-Migration und Rollback verwenden ausschließlich serverseitig festgelegte Aktionen.
- Reviewer: codex|claude|manual|deepseek. manual/deepseek überschreiben alle Phasen. DeepSeek ersetzt auch bestehende Fix-Reviewer; beim Entfernen wird der Code-Reviewer neu abgeleitet. Das Audit bleibt erhalten.
- Der separate Operator-TOML-Zugang unterstützt [review].provider und [review.deepseek], nicht als Fallback für Flow-/Tier-/Schema-Aktionen. Status zeigt review_deepseek; Flow-/Tier-Änderungen erhalten diese Werte.
