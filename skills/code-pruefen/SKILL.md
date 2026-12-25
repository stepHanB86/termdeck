---
name: code-pruefen
description: Änderungen und Anwendungen auf echte Fehler, Sicherheitslücken und Bedienprobleme prüfen. Verwenden vor Veröffentlichung, bei Durchsicht und Tests.
---

# Änderungen prüfen

## Reihenfolge
1. **Zweck:** Tut die Änderung, was verlangt war? Fehlt etwas, ist etwas zu viel?
2. **Richtigkeit:** Randfälle, Fehlerwege, Gleichzeitigkeit, Zeitzonen, Rundung, leere Werte.
3. **Sicherheit:** Darf jeder nur, was er soll? Zugriff auf fremde Daten durch Ändern einer Nummer in der Adresse, Einschleusen von Code, Geheimnisse in Protokollen.
4. **Bestand:** Was geht kaputt, das vorher ging? Alte Daten, alte Versionen, Schnittstellen.
5. **Bedienung:** Handy, Tastatur, langsames Netz, doppelter Klick, Zurück-Knopf.

## Belegen statt behaupten
- Jeden Fund nachstellen oder den Weg im Code lückenlos zeigen. Vermutungen als solche kennzeichnen.
- Testdaten benutzen, nie echte Kundendaten. Nichts an laufenden Systemen auslösen.

## Fund aufschreiben
Schwere (blockiert, wichtig, klein), Stelle, Schritte zum Nachstellen, was passiert, was richtig wäre, Vorschlag.

## Zurückhaltung
Geschmacksfragen nur nennen, wenn sie gegen Projektregeln verstoßen. Kein Fund ist auch ein Ergebnis: dann sagen, was alles geprüft wurde. Code nur auf Wunsch ändern.
