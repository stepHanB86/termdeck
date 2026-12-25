#!/bin/bash
# TermDeck auf dem Mac installieren oder erneuern. Im Programm „Terminal“: bash eintippen, Leerzeichen, diese Datei ins Fenster ziehen, Enter.
# Nimmt die passende .dmg aus demselben Ordner (sonst aus „Downloads“), legt TermDeck in „Programme“ und hebt die Startsperre für Programme aus dem Internet auf.
# Einstellungen, Team und Anmeldungen bleiben erhalten.
set -uo pipefail
cd "$(dirname "$0")" || exit 1
[ "$(uname -s)" = Darwin ] || { echo "Dieses Skript ist für den Mac."; exit 1; }
[ "$(uname -m)" = arm64 ] && m="TermDeck-*-Mac-AppleSilicon.dmg" || m="TermDeck-*-Mac-Intel.dmg"
Z="${TERMDECK_ZIEL:-/Applications}"; dmg=$(ls -t $m "$HOME"/Downloads/$m 2>/dev/null | head -1)
[ -n "$dmg" ] || { echo "Die Datei $m fehlt. Lade sie in denselben Ordner wie dieses Skript."; exit 1; }
if pgrep -f "$Z/TermDeck.app/Contents/MacOS/TermDeck" >/dev/null; then echo "TermDeck läuft noch. Bitte zuerst beenden (⌘Q), dann dieses Skript noch einmal starten."; exit 1; fi
v=$(mktemp -d); hdiutil attach "$dmg" -nobrowse -readonly -quiet -mountpoint "$v" || { echo "Die Datei ließ sich nicht öffnen: $dmg"; exit 1; }
rm -rf "$Z/TermDeck.neu.app"; ditto "$v/TermDeck.app" "$Z/TermDeck.neu.app"; ok=$?; hdiutil detach "$v" -quiet; rmdir "$v" 2>/dev/null
[ $ok = 0 ] || { rm -rf "$Z/TermDeck.neu.app"; echo "Das Kopieren hat nicht geklappt. Eine vorhandene Fassung ist unverändert."; exit 1; }
rm -rf "$Z/TermDeck.app" && mv "$Z/TermDeck.neu.app" "$Z/TermDeck.app" && xattr -cr "$Z/TermDeck.app" || { echo "Das Austauschen hat nicht geklappt."; exit 1; }
echo "TermDeck ist installiert."; [ -n "${TERMDECK_ZIEL:-}" ] || open -a "$Z/TermDeck.app"
