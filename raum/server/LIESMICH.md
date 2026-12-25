# Raum-Server einrichten

Ein Rechner im Internet mit Docker reicht. Offen sein müssen Port 7881 (TCP) und 7882 (UDP) für Bild und Ton; die Seite selbst läuft hinter einem HTTPS-Eingang (Reverse-Proxy oder Cloudflare Tunnel) auf Port 8090.

1. Ordner `raum` auf den Rechner kopieren und nach `raum/server` wechseln.
2. `sh einrichten.sh <öffentliche IP-Adresse>` legt die Datei `.env` mit zufälligen Schlüsseln an. Eine vorhandene bleibt unberührt.
3. `docker compose up -d --build`
4. HTTPS-Adresse auf `http://127.0.0.1:8090` leiten. WebSockets müssen durchgehen.
5. In TermDeck unter „Räume“, „Name und Server“ die Adresse und den Wert von `RAUM_SCHLUESSEL` eintragen.

Der Server sieht keine Inhalte: Nachrichten, Dateien, Namen, Bild und Ton sind mit dem Geheimnis aus dem Einladungslink verschlüsselt, das der Browser nie an den Server schickt. Räume, die 400 Tage niemand geöffnet hat, werden gelöscht.

## Adresse über einen Cloudflare-Tunnel

Ohne offenen Port für die Webseite: einen Tunnel anlegen (`cloudflared tunnel create`, `cloudflared tunnel route dns`), Zugangsdatei und `config.yml` nach `../tunnel` legen, Ziel `http://raum:8090`. Danach `docker compose -f compose.yaml -f tunnel.yaml up -d`. Bild und Ton laufen weiter direkt über 7881/TCP und 7882/UDP.
