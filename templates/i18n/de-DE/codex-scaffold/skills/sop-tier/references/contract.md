# ccsop tier contract v2

- DeepSeek wird separat durch den Operator in `[review.deepseek]` konfiguriert; `review_deepseek` im Status zeigt model/effort/context_window/max_tokens/timeout_seconds. Kein deepseek-review set-tier-Scope; `review` steuert weiterhin nur Codex.
- `claude-review` → `[review.claude] backend/model/effort`.
- `codex-review` → `[review.codex] model/effort`.
- `gemini-review` → `[review.gemini] backend/model/effort` (Standard `backend="cli"` nutzt das Antigravity-Abo, niemals stilles Zurückfallen auf kostenpflichtige API; Aufwandswerte `""|low|medium|high|xhigh|max`; `cli_path`/`key_env`/`max_tokens`/`timeout_seconds`/`context_window` sind operator-only).
- `codex-dispatch` → `[implement] model/effort` (steuert nur `codex_implement`).
- `codex-default` → `[codex] default_model/default_effort`.
- Codex-Aufwandswerte sind `""|minimal|low|medium|high|xhigh|max|ultra`; `max` und `ultra` sind modellabhängig und der Codex-Host validiert die tatsächliche model/effort-Kombination beim Aufruf.
- Vor der Auswahl von `ultra` das Plugin aktualisieren und die Bridge neu verbinden. Vorhandene Modelle, Aufwandswerte und Zuständigkeiten bleiben erhalten. `/sop-update` aktualisiert lokale Skills und Dokumentation; die neue Bridge akzeptiert den Wert bereits, ein Agent mit alten lokalen Anweisungen benötigt aber möglicherweise diese Aktualisierung. Unverträgliche Kombinationen schlagen ausdrücklich fehl, ohne automatische Herabstufung.
- Vor einem älteren Bundle alle gespeicherten `ultra`-Werte in den drei Codex-Scopes per set-tier ersetzen und die Konfiguration validieren. Nach einem Downgrade ist ein einzelner ungültiger Tier nur bei erfolgreicher Gesamtvalidierung reparierbar. Mehrere ungültige Tiers führen zu null Schreibvorgängen: vorübergehend die kompatible Bridge wiederherstellen und alle Scopes reparieren oder eine geprüfte Konfigurationssicherung wiederherstellen; TOML nicht manuell bearbeiten.
- Schema 2 ergänzt `claude-implement` → model/effort in `[implement.claude]` sowie nur verkleinerbare timeout/output/budget/ledger-Grenzen.
- backend/cli_path/Versions-Overrides/Validierung/additive Globs/advisory apply/enabled (`claude-implement`) sowie Gemini-Operator-Felder sind operator-only und werden vom Tool abgelehnt.
- Für Modell/effort der aktuellen Host-Session (Claude / Codex / Antigravity) ist das integrierte `/model` zu verwenden.
- Leere Argumente und implizite Aufrufe sind schreibgeschützt; explizites Setzen ruft `ccsop_configure` auf.
- Der Status einer ungültigen Konfiguration liefert Fehler/Rohwerte der Tiers; explizites Setzen repariert Zielschlüssel nur nach erfolgreicher Gesamtvalidierung, andernfalls gibt es null Schreibvorgänge.
- Schema 1 lehnt `claude-implement` weiterhin ab; Schema 2 verlangt zusätzlich ein echtes Tool `claude_implement` im Katalog.
