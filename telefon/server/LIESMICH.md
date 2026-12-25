# Telefon und WhatsApp rund um die Uhr

Der Dienst läuft auf einem Rechner im selben Netz wie deine Telefonanlage, zum Beispiel einem kleinen Server mit Docker. TermDeck erreicht ihn über deinen SSH-Zugang; ein offener Anschluss ist nicht nötig.

1. `fish.js` und den Ordner `telefon` in einen neuen Ordner `termdeck-telefon` auf den Server kopieren.
2. Dort in `telefon/server` ausführen: `docker compose up -d --build`
3. In TermDeck unter „Telefon“ den Server als `name@server` eintragen. Danach unter „Einstellungen“ Telefonanschluss und Sprachdienst eintragen und WhatsApp mit dem Handy koppeln.

Kontakte, Verlauf und Zugangsdaten liegen nur im Datenbereich dieses Dienstes, lesbar allein für ihn.
