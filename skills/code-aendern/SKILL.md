---
name: code-aendern
description: Funktionen bauen und Fehler von der Ursache her beheben, mit kleinen geprüften Änderungen. Verwenden bei jeder Änderung an Programmcode.
---

# Sauber entwickeln

## Vorher
- Projektregeln lesen (`CLAUDE.md`, `AGENTS.md`, `README`). Stand der Versionsverwaltung ansehen; fremde offene Änderungen nicht anfassen.
- Sehen, wie das Projekt Ähnliches schon löst, und es genauso machen.

## Fehler beheben
1. Nachstellen. Ohne Nachstellen keine Behebung.
2. Eingrenzen: Seit wann, bei welchen Daten, an welcher Stelle weicht das Verhalten ab?
3. Vermutung aufschreiben und gezielt widerlegen, statt auf Verdacht zu ändern.
4. Ursache beheben, nicht die Meldung unterdrücken.
5. Prüfung ergänzen, die ohne die Änderung scheitert.
6. Nach derselben Ursache an anderen Stellen suchen.

## Funktion bauen
- Kleinste Fassung, die den Zweck erfüllt. Keine Vorratslösungen.
- An die Ränder denken: leer, sehr viel, gleichzeitig, abgebrochen, ohne Netz, ohne Rechte.
- Eingaben von außen nie vertrauen. Datenbankabfragen mit Parametern, Ausgaben maskieren, Schlüssel nie in den Quelltext.
- Neue Abhängigkeiten nur mit Grund und nach Blick auf Pflege und Lizenz.

## Fertig heißt
Prüfungen laufen, die Funktion wurde wirklich benutzt, die eigene Änderung einmal komplett gelesen. Der Bericht sagt, was sich für Nutzer ändert, wie geprüft wurde und was nicht geprüft wurde.
