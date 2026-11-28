# ccsop flow contract v2

- Der Claude-Befehl (`/sop-flow`) akzeptiert nur `claude+claude` / `claude+codex` / `claude+gemini`.
- Der Codex-Skill (`$sop-flow`) akzeptiert nur `codex+codex` / `codex+claude` / `codex+gemini`.
- Der Antigravity-Skill (`/sop-flow`) akzeptiert nur `gemini+gemini` / `gemini+codex` / `gemini+claude`; bei unklarer Host-Identität bleibt er schreibgeschützt mit null Schreibvorgängen.
- Leere Argumente und implizite Aufrufe sind schreibgeschützt; explizites Setzen ruft `ccsop_configure` auf.
- Eine fehlende, alte oder nicht neu gestartete Bridge führt zu null Schreibvorgängen und einem Hinweis zum erneuten Verbinden über `/mcp`.
- Der Status einer ungültigen Konfiguration liefert Fehler/Rohwerte der Owner; explizites Setzen repariert Zielschlüssel nur nach erfolgreicher Gesamtvalidierung, andernfalls gibt es null Schreibvorgänge.
- Schema 1 erhält Phase 1: `codex+claude` verwendet `manual relay`; Flow-, Codex- und Gemini-Tiers bleiben nutzbar.
- Mit Schema 2 und `claude_implement` im Bridge-Katalog kann `codex+claude` den Proposal-Adapter verwenden; der Flow aktiviert ihn nie automatisch.
- Ein Wechsel des Implementierungs-Owners erzwingt atomar `[implement.claude].enabled=false`; nur ein Operator außerhalb der Agent-Session darf ihn wieder aktivieren.
- Shell-/manuelle-TOML-Fallbacks für Flow-/Tier-Aktionen sind verboten; Schema-Migration und Rollback verwenden ausschließlich serverseitig festgelegte Aktionen.
- Reviewer: codex|claude|manual|deepseek|gemini. Ohne Override leitet ein Gemini-Owner standardmäßig codex als Reviewer ab; manual/deepseek/gemini überschreiben alle Phasen (inkl. bestehender Fix-Reviewer); beim Entfernen wird der Code-Reviewer neu abgeleitet und das Audit bleibt erhalten.
- Der separate Operator-TOML-Zugang unterstützt [review].provider und [review.deepseek]; Status zeigt review_deepseek und review_gemini, Flow-/Tier-Änderungen erhalten diese Werte.
