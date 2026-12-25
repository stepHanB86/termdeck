---
name: bewegung
description: Übergänge und Mikro-Interaktionen so bauen, dass sie ruhig, hochwertig und schnell wirken. Verwenden bei Animationen, Übergängen, Hover- und Klickeffekten.
---

# Animationen

## Erst fragen: Soll sich hier überhaupt etwas bewegen?
- Hundertmal am Tag benutzt (Tastaturbefehle, Suche): keine Animation.
- Häufig (Menüs, Listen): kurz und unauffällig.
- Selten (erster Start, Erfolg): darf mehr sein.
- Kein Zweck wie Rückmeldung, Herkunft oder Zusammenhang: weglassen.

## Werte
- Knopfdruck 100 bis 160 ms, Menüs 150 bis 250 ms, Dialoge 200 bis 300 ms, große Flächen bis 400 ms. Das Verschwinden geht schneller als das Erscheinen.
- Erscheinen mit einer Kurve, die schnell startet und weich ausläuft, zum Beispiel `cubic-bezier(0.22, 1, 0.36, 1)`. Nie `ease-in` für etwas, das auf einen Klick reagiert.
- Nicht aus dem Nichts skalieren: ab 0,95 mit Durchsichtigkeit statt ab 0. Menüs wachsen aus ihrem Knopf.
- Gedrückte Knöpfe: `scale(0.97)`.

## Leistung
- Nur `transform` und `opacity` bewegen, keine Größen, Abstände oder großen Weichzeichner.
- Alles muss sich mitten im Ablauf umkehren lassen, ohne zu springen.
- Endlose Animationen anhalten, wenn sie nicht zu sehen sind.
- `prefers-reduced-motion`: Bewegung weg, sanftes Einblenden darf bleiben.

## Prüfen
In fünffacher Verlängerung ansehen: Stimmen Ursprung, Anfang und Ende? Danach am Handy in echt.
