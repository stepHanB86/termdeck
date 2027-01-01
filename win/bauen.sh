#!/bin/sh
# Baut die Installationsdatei für Windows (64 Bit) nach release/. Unter Linux braucht ein Schritt wine mit 32-Bit-Teil (wine32).
# Unterschrift: Liegt ein Zertifikat vor, WIN_CSC_LINK (Datei .pfx) und WIN_CSC_KEY_PASSWORD setzen, dann wird alles signiert.
# Ohne Zertifikat fragt Windows beim ersten Start einmal nach („Weitere Informationen“, „Trotzdem ausführen“). Auch ein gekauftes
# Zertifikat beendet das erst, wenn genug Leute die Datei geladen haben; ohne jede Nachfrage geht es nur über den Microsoft Store.
set -e
cd "$(dirname "$0")/.."
W="${WERKZEUG:-release/win-werkzeug}"; T=release/win-teile; K=3.6.0
mkdir -p "$W" "$T"
[ -x "$W/node_modules/.bin/electron-builder" ] || (cd "$W" && { [ -f package.json ] || echo '{"private":true}' > package.json; } && npm install --ignore-scripts --no-audit --no-fund electron-builder@26.18.0)
# Schnittstelle zu Windows (koffi): feste Fassung mit Prüfsumme, nur fürs Windows-Paket
hole() { # paket ordner prüfsumme
  [ "$(cat "$T/$2/.fassung" 2>/dev/null)" = "$3" ] && return; rm -rf "$T/$2"; mkdir -p "$T/$2"; f=$(cd "$T" && npm pack --silent "$1@$K")
  node -e 'const h="sha512-"+require("crypto").createHash("sha512").update(require("fs").readFileSync(process.argv[1])).digest("base64");if(h!==process.argv[2]){console.error("Prüfsumme stimmt nicht:",process.argv[1],h);process.exit(1)}' "$T/$f" "$3"
  tar xzf "$T/$f" -C "$T/$2" --strip-components 1; rm "$T/$f"; echo "$3" > "$T/$2/.fassung"
}
hole koffi koffi sha512-/XMdQTtOu0mpgdad0eqonOwQu5kQQHWvI3xJVdZWdFyMyMnW/GbkFNwJvnG+ClIOBeUUTv6kclONv5HmiJbEwg==
hole @koromix/koffi-win32-x64 koffi-win32-x64 sha512-7LKIaW2BZ28Iy/0WbN0jCZrrAfmJgZ60JNVYcmCPx/bChnZ7Md1ZDCgamhP0GvW70tVlU2yBw9LF3AT9Y7kDUw==
rm -rf "$T/koffi/vendor" "$T/koffi/doc" "$T/koffi/lib"; find "$T/koffi/src" -type f ! -name "*.js" ! -name "*.cjs" ! -name "*.json" -delete
"$W/node_modules/.bin/electron-builder" --win ${NUR:-nsis} --x64 --config win/builder.json --publish never ${ELECTRON_ZIP:+-c.electronDist="$ELECTRON_ZIP"}
# Fehlt etwas im Paket, soll es hier auffallen und nicht beim Nutzer
for f in main.js hilfe.js anschluss.js app/index.html win/shell.ps1 win/stimme.ps1 win/sprache.ps1 ton-win.html assets/termdeck.ico node_modules/koffi/package.json node_modules/@koromix/koffi-win32-x64/package.json node_modules/node-pty/prebuilds/win32-x64/conpty.node; do
  [ -e "release/win-unpacked/resources/app/$f" ] || { echo "Error: im Paket fehlt $f"; exit 1; }
done
[ -n "$WIN_CSC_LINK" ] && echo "Signiert mit dem angegebenen Zertifikat" || echo "Nicht signiert: kein Zertifikat angegeben"
[ "$NUR" = dir ] || ls -la release/TARVI-*-Windows-Setup.exe
