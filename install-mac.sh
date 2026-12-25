#!/bin/bash
# TermDeck auf einem Mac aus dem Quelltext bauen und in „Programme“ legen. Zum Aktualisieren einfach noch einmal starten.
#   git clone https://github.com/stepHanB86/termdeck.git && cd termdeck && ./install-mac.sh
# Braucht die Befehlszeilenwerkzeuge von Xcode. Node.js wird bei Bedarf nur für den Bau in den Ordner .node geladen und geprüft.
set -euo pipefail
cd "$(dirname "$0")"
[ "$(uname -s)" = Darwin ] || { echo "Dieses Skript ist für den Mac. Unter Linux: npm install && npm start"; exit 1; }
if ! xcode-select -p >/dev/null 2>&1; then echo "Es fehlen die Befehlszeilenwerkzeuge. Das Fenster von Apple bestätigen und danach dieses Skript noch einmal starten."; xcode-select --install || true; exit 1; fi
[ "$(uname -m)" = arm64 ] && A=arm64 || A=x64
Z="${TERMDECK_ZIEL:-/Applications}"
if pgrep -f "$Z/TermDeck.app/Contents/MacOS/TermDeck" >/dev/null; then echo "TermDeck läuft noch. Bitte zuerst beenden (⌘Q)."; exit 1; fi
[ -x .node/bin/node ] && export PATH="$PWD/.node/bin:$PATH"
if ! command -v node >/dev/null || [ "$(node -p 'parseInt(process.versions.node)')" -lt 22 ]; then
  echo "Node.js wird geladen …"; t=$(mktemp -d); b=https://nodejs.org/dist/latest-v24.x
  curl -fsSL "$b/SHASUMS256.txt" -o "$t/summen"; f=$(awk '{print $2}' "$t/summen" | grep -E "^node-v[0-9.]+-darwin-$A\.tar\.gz$"); curl -fL# "$b/$f" -o "$t/$f"
  (cd "$t" && grep " $f\$" summen | shasum -a 256 -c - >/dev/null) || { echo "Die geladene Datei ist beschädigt."; exit 1; }
  rm -rf .node; mkdir .node; tar -xzf "$t/$f" -C .node --strip-components 1; rm -rf "$t"; export PATH="$PWD/.node/bin:$PATH"
fi
echo "TermDeck wird gebaut. Beim ersten Mal dauert das ein paar Minuten."
[ package-lock.json -nt node_modules/.package-lock.json ] && npm ci --ignore-scripts --no-audit --no-fund
NUR=$A sh mac/bauen.sh
[ $A = arm64 ] && app=release/mac-arm64/TermDeck.app || app=release/mac/TermDeck.app
rm -rf "$Z/TermDeck.neu.app"; ditto "$app" "$Z/TermDeck.neu.app"; rm -rf "$Z/TermDeck.app"; mv "$Z/TermDeck.neu.app" "$Z/TermDeck.app"
echo "Fertig: TermDeck liegt in $Z."; [ -n "${TERMDECK_ZIEL:-}" ] || open -a "$Z/TermDeck.app"
