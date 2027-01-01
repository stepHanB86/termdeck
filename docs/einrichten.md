# TARVI aktualisieren und einrichten

Diese Anleitung ist für einen Agenten in TARVI geschrieben. Gib ihm den Auftrag: „Aktualisiere TARVI und richte es ein. Folge dabei
`docs/einrichten.md`.“ Du kannst sie auch selbst abarbeiten.

**Grundregeln:** Nichts verschieben, umbenennen oder löschen, ohne dass die Person es ausdrücklich will. Keine Passwörter oder Schlüssel
erfragen, lesen oder eintragen; Anmeldungen und Freigaben des Betriebssystems macht die Person selbst. TARVI nie selbst beenden.

## 1. Aktualisieren

1. In den Ordner mit dem Quelltext wechseln, meist `~/termdeck`. Fehlt er: `git clone https://github.com/stepHanB86/termdeck.git ~/termdeck`.
2. `git status --short` ansehen. Gibt es eigene Änderungen, nichts überschreiben, sondern nachfragen. Sonst `git pull --ff-only`.
3. Mac: `./install-mac.sh --warten`. Das baut ein paar Minuten lang, TARVI läuft dabei weiter.
   Linux: `npm install && ./install-desktop.sh`.
   Windows: die neue Datei `TARVI-…-Windows-Setup.exe` starten, sie ersetzt die alte Fassung. Team und Einstellungen bleiben.
4. Die Person bitten, TARVI zu beenden (Mac: ⌘Q) und wieder zu öffnen. Mit `--warten` öffnet es sich auf dem Mac von selbst.
   Alle Gespräche bleiben erhalten.

## 2. Ordnung schaffen

Ziel: je Abteilung ein Ordner, darin je Projekt ein eigener Ordner, Loses unter `Unterlagen`.

1. Nachsehen, wo schon Projekte liegen (nur Ordnernamen, keine Inhalte), und die Abteilungen aus dem Team nehmen.
2. Einen kurzen Vorschlag machen: welcher Ordner zu welcher Abteilung gehört und was neu angelegt würde.
3. Die Person öffnet in der Team-Ansicht **Projekte → Ordner einrichten** oder sagt der Zentrale „Richte meine Ordner ein“, prüft die
   Ordner und bestätigt. TARVI legt nur an, was fehlt.
4. Unter **Projekte** jedem Projekt eine zuständige Kraft geben.

## 3. Büro einrichten

**Büro** hat zwei Seiten: **Geschäftlich** (Rechnungen, Belege, Bank, Steuer) und **Privat** (Einkauf, Haushaltsbuch, Haushalt, Papiere).
Es funktioniert ohne Zusatzprogramm und ohne Konto, alles bleibt auf diesem Rechner.

1. **Zuerst ansehen:** Im Büro auf „Mit Beispieldaten ansehen“ klicken. Danach die Beispieldaten beenden, echte Daten bleiben getrennt.
2. **Wer arbeitet dort?** Unter **Büro → Einrichten** je Bereich eine zuständige Kraft wählen. Fehlt eine passende, legt „Kräfte anlegen“ sie an.
   Die Kraft bekommt ihr Werkzeug sofort erklärt und darf vorbereiten. Buchen, ausstellen, löschen und senden wartet auf ein Ja der Person.
3. **Privat** kann sofort losgehen: feste Posten eintragen, Einkaufsliste nutzen. Eine Liste lässt sich mit einem verbundenen TARVI teilen.
4. **Geschäftlich** nur, wenn es ein Gewerbe gibt. Die Angaben (Name, Anschrift, Steuernummer, Kleinunternehmer ja oder nein) macht die
   Person selbst. Rate dabei nichts und triff keine Steuerentscheidung.
5. **Abläufe:** Unter **Einrichten → Läuft von selbst** einschalten, was regelmäßig passieren soll, zum Beispiel „Woche und Einkauf planen“.
6. **Sicherung:** Einmal „Wiederherstellung üben“ klicken und wenn möglich einen zweiten Ordner wählen, am besten auf einem anderen Datenträger.
7. **Handy:** Mit der Handy-Verbindung (**Team → Handy**, Code mit der Kamera scannen) sind Büro und Social auch unterwegs da. Ein eigener Server
   ist nicht nötig, wenn dieses TARVI über **Team → Verbinden** mit jemandem verbunden ist, der einen hat. Am Handy gibt es „Scannen“ für
   Belege und Briefe: Fotografieren, Zuschnitt prüfen, ablegen. TARVI liest und ordnet zu.

## 4. Prüfen, ob alles läuft

| Was | So prüfst du es | Wenn nicht |
|---|---|---|
| Anmeldung der KI | `claude auth status` | Die Person meldet sich mit `claude auth login` selbst an |
| Schlafende Kraft wecken | Einer Kraft mit „auf Abruf“ einen kleinen Auftrag geben, sie muss innerhalb einer Minute anfangen | Steht unter **Für dich** eine Frage beim ersten Start, diese bestätigen |
| Kräfte erreichen sich | Eine Kraft bitten, eine zweite etwas zu fragen; beide Nachrichten stehen im Chat | Verlauf ansehen und den Wortlaut der Meldung notieren |
| Ton | Stummschalten aus, eine Kraft sprechen lassen | Lautstärke und Ausgabegerät prüfen, dann unter **Anschlüsse** den Schlüssel für die Stimmen |
| Büro | Die zuständige Kraft bitten: „Setz Milch auf die Einkaufsliste.“ Sie steht danach unter Büro → Privat → Einkauf | Unter **Büro → Einrichten** den Zugriff der Kraft prüfen |
| Beleg lesen | Ein PDF oder Foto ins Büro ziehen; Lieferant, Datum und Betrag erscheinen nach kurzer Zeit | Anmeldung der KI prüfen. Ohne sie bleibt der Beleg zum Ausfüllen liegen |
| Mikrofon | Leertaste, kurz sprechen, Text erscheint | Systemeinstellungen → Datenschutz → Mikrofon, erlaubt die Person selbst |

Zum Schluss kurz berichten: was läuft, was noch fehlt und was die Person als Nächstes selbst tun muss.
