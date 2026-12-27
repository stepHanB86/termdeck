#!/bin/bash
# TermDeck auf einem Mac aus dem Quelltext bauen und in „Programme“ legen. Zum Aktualisieren einfach noch einmal starten.
#   git clone https://github.com/stepHanB86/termdeck.git && cd termdeck && ./install-mac.sh
#   ./install-mac.sh --warten   baut, während TermDeck läuft, und tauscht es aus, sobald es beendet ist (⌘Q). So kann auch ein Agent in TermDeck aktualisieren.
# Braucht die Befehlszeilenwerkzeuge von Xcode. Node.js wird bei Bedarf nur für den Bau in den Ordner .node geladen und geprüft.
set -euo pipefail
cd "$(dirname "$0")"
[ "$(uname -s)" = Darwin ] || { echo "Dieses Skript ist für den Mac. Unter Linux: npm install && npm start"; exit 1; }
if ! xcode-select -p >/dev/null 2>&1; then echo "Es fehlen die Befehlszeilenwerkzeuge. Das Fenster von Apple bestätigen und danach dieses Skript noch einmal starten."; xcode-select --install || true; exit 1; fi
[ "$(uname -m)" = arm64 ] && A=arm64 || A=x64
Z="${TERMDECK_ZIEL:-/Applications}"; W=""; [ "${1:-}" = --warten ] && W=1
laeuft() { pgrep -f "$Z/TermDeck.app/Contents/MacOS/TermDeck" >/dev/null; }
if [ -z "$W" ] && laeuft; then echo "TermDeck läuft noch. Bitte zuerst beenden (⌘Q) oder mit --warten aufrufen."; exit 1; fi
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
rm -rf "$Z/TermDeck.neu.app"; ditto "$app" "$Z/TermDeck.neu.app"
if [ -n "$W" ] && laeuft; then
  # Der Helfer löst sich von TermDeck, sonst endet er mit ihm. Er wartet höchstens einen Tag und fasst nur die App selbst an
  h="$HOME/Library/Application Support/TermDeck-Update"; mkdir -p "$h"; [ -f "$h/pid" ] && kill "$(cat "$h/pid")" 2>/dev/null || true
  cat > "$h/tauschen.sh" <<'EOD'
#!/bin/bash
Z="$1"; echo $$ > "$2/pid"; trap 'rm -f "$2/pid"' EXIT
for _ in $(seq 43200); do pgrep -f "$Z/TermDeck.app/Contents/MacOS/TermDeck" >/dev/null || break; sleep 2; done
pgrep -f "$Z/TermDeck.app/Contents/MacOS/TermDeck" >/dev/null && { echo "TermDeck wurde nicht beendet, nichts getauscht."; exit 1; }
[ -d "$Z/TermDeck.neu.app" ] || { echo "Die neue Fassung fehlt."; exit 1; }
rm -rf "$Z/TermDeck.alt.app"; [ ! -d "$Z/TermDeck.app" ] || mv "$Z/TermDeck.app" "$Z/TermDeck.alt.app"
if mv "$Z/TermDeck.neu.app" "$Z/TermDeck.app"; then rm -rf "$Z/TermDeck.alt.app"; echo "Getauscht."; else mv "$Z/TermDeck.alt.app" "$Z/TermDeck.app"; echo "Tausch fehlgeschlagen, die bisherige Fassung bleibt."; fi
[ -n "$3" ] || open -a "$Z/TermDeck.app"
EOD
  perl -e 'use POSIX "setsid"; exit if fork; setsid(); open STDIN, "<", "/dev/null"; open STDOUT, ">", "$ARGV[2]/protokoll.txt"; open STDERR, ">&STDOUT"; exec "/bin/bash", @ARGV' "$h/tauschen.sh" "$Z" "$h" "${TERMDECK_ZIEL:-}"
  echo "Die neue Fassung ist fertig. Beende TermDeck jetzt mit ⌘Q, es öffnet sich gleich danach neu."; exit 0
fi
rm -rf "$Z/TermDeck.app"; mv "$Z/TermDeck.neu.app" "$Z/TermDeck.app"
echo "Fertig: TermDeck liegt in $Z."; [ -n "${TERMDECK_ZIEL:-}" ] || open -a "$Z/TermDeck.app"
echo "Beim ersten Start wählst du dein Team und gibst jeder Abteilung einen Ordner für ihre Projekte. Mehr dazu: README, „Before you start“."
