# TermDeck aktualisieren und einrichten

Diese Anleitung ist für einen Agenten in TermDeck geschrieben. Gib ihm den Auftrag: „Aktualisiere TermDeck und richte es ein. Folge dabei
`docs/einrichten.md`.“ Du kannst sie auch selbst abarbeiten.

**Grundregeln:** Nichts verschieben, umbenennen oder löschen, ohne dass die Person es ausdrücklich will. Keine Passwörter oder Schlüssel
erfragen, lesen oder eintragen; Anmeldungen und Freigaben des Betriebssystems macht die Person selbst. TermDeck nie selbst beenden.

## 1. Aktualisieren

1. In den Ordner mit dem Quelltext wechseln, meist `~/termdeck`. Fehlt er: `git clone https://github.com/stepHanB86/termdeck.git ~/termdeck`.
2. `git status --short` ansehen. Gibt es eigene Änderungen, nichts überschreiben, sondern nachfragen. Sonst `git pull --ff-only`.
3. Mac: `./install-mac.sh --warten`. Das baut ein paar Minuten lang, TermDeck läuft dabei weiter.
   Linux: `npm install && ./install-desktop.sh`.
4. Die Person bitten, TermDeck zu beenden (Mac: ⌘Q) und wieder zu öffnen. Mit `--warten` öffnet es sich auf dem Mac von selbst.
   Alle Gespräche bleiben erhalten.

## 2. Ordnung schaffen

Ziel: je Abteilung ein Ordner, darin je Projekt ein eigener Ordner, Loses unter `Unterlagen`.

1. Nachsehen, wo schon Projekte liegen (nur Ordnernamen, keine Inhalte), und die Abteilungen aus dem Team nehmen.
2. Einen kurzen Vorschlag machen: welcher Ordner zu welcher Abteilung gehört und was neu angelegt würde.
3. Die Person öffnet in der Team-Ansicht **Projekte → Ordner einrichten** oder sagt der Zentrale „Richte meine Ordner ein“, prüft die
   Ordner und bestätigt. TermDeck legt nur an, was fehlt.
4. Unter **Projekte** jedem Projekt eine zuständige Kraft geben.

## 3. Prüfen, ob alles läuft

| Was | So prüfst du es | Wenn nicht |
|---|---|---|
| Anmeldung der KI | `claude auth status` | Die Person meldet sich mit `claude auth login` selbst an |
| Schlafende Kraft wecken | Einer Kraft mit „auf Abruf“ einen kleinen Auftrag geben, sie muss innerhalb einer Minute anfangen | Steht unter **Für dich** eine Frage beim ersten Start, diese bestätigen |
| Kräfte erreichen sich | Eine Kraft bitten, eine zweite etwas zu fragen; beide Nachrichten stehen im Chat | Verlauf ansehen und den Wortlaut der Meldung notieren |
| Ton | Stummschalten aus, eine Kraft sprechen lassen | Lautstärke und Ausgabegerät prüfen, dann unter **Anschlüsse** den Schlüssel für die Stimmen |
| Mikrofon | Leertaste, kurz sprechen, Text erscheint | Systemeinstellungen → Datenschutz → Mikrofon, erlaubt die Person selbst |

Zum Schluss kurz berichten: was läuft, was noch fehlt und was die Person als Nächstes selbst tun muss.
