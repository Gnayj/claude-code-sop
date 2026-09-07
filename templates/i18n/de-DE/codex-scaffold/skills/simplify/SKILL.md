---
name: simplify
description: Ordnet die aktuelle Änderung anhand des ccsop-Schwellenwerts ein und prüft anschließend Wiederverwendung, Qualität, Effizienz und Abdeckung; ein expliziter Aufruf behebt Befunde und führt gezielte Tests erneut aus.
---

# Simplify

Maschinenwerte aus `references/contract.json`, Branch-/Basis-/Migrationsregeln aus der aufgelösten
project-delivery-sop.md §5.A/§9.A lesen. Regelwurzel gemäß `../project-sop/SKILL.md` bestimmen.

1. Exakten `## Branch contract` / `branch-contract`-Block der aktiven Aufgabe lesen. Für Schema 2
   `base_ref_source`/`base_sha_source` als `review-base-ref`/`review-base-sha` auflösen; neun Felder,
   tatsächlichen Worktree/PR-Ziel und canonical Identität prüfen. Zielvorlauf und History nur gemäß
   §9.A aktualisieren. Fehlende/ungültige Refs, detached HEAD, Nicht-Git, unbekanntes Schema oder
   gemischte Verträge sind fehlgeschlagene Vorbedingungen, nie `EXEMPT` oder stiller main-Fallback.
   Schema 1 darf eine legitime bestehende main-Route bedienen; bestehende Nicht-main-Routen folgen
   §9.A mit festem Legacy-Status und vollständigen Nachweisen.
2. Merge-base von geprüfter Base-SHA und HEAD für den committed-Diff bestimmen; staged, unstaged
   und untracked ergänzen, kein Segment doppelt zählen. Nur erlaubte Code-Suffixe zählen.
   Base-/Head-SHA, merge-base, diff_spec und hinzugefügte/entfernte Zeilen pro Segment dokumentieren.
3. Kein erlaubter Code oder Summe unter Vertragsgrenze: `EXEMPT`; andernfalls `TRIGGER`.
4. Änderungen auf reuse, quality, efficiency und coverage prüfen.
5. Bei explizitem `$simplify` oder einem ausdrücklichen Benutzerauftrag zum Vereinfachen und
   Beheben nur In-Scope-Dateien ändern, echte Befunde beheben, gezielt nachtesten und Nachweise
   berichten. Bei impliziter Auslösung nur diagnostizieren und vor Änderungen um Bestätigung bitten.

Unabhängiges Gegenreview bleibt Pflicht. Ein ausgelassener Legacy-Vorcheck ist keine Ausnahme;
festen `legacy_target_skip_status` und tatsächliche Zielnachweise im Handoff dokumentieren.
