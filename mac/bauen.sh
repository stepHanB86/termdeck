#!/bin/sh
# Baut TermDeck.app und die beiden DMG-Dateien (Apple Silicon und Intel) nach release/. Läuft auf einem Mac mit Xcode oder dessen Befehlszeilenwerkzeugen.
# TERMDECK_SIGN: Name eines Zertifikats im Schlüsselbund. Ohne bleibt es bei einer einfachen Signatur, dann fragt macOS nach jeder neuen Fassung erneut nach den Erlaubnissen.
set -e
cd "$(dirname "$0")/.."
[ "$(uname -s)" = Darwin ] || { echo "Das geht nur auf einem Mac."; exit 1; }
[ -d node_modules/electron ] || npm ci --ignore-scripts --no-audit --no-fund
[ -d node_modules/electron-builder ] || npm install --no-save --ignore-scripts --no-audit --no-fund electron-builder@26.18.0
chmod +x node_modules/node-pty/prebuilds/darwin-*/spawn-helper
sh mac/helfer.sh
V=$(node -p "require('./package.json').version")
case "${NUR:-}" in arm64|x64) A="--$NUR";; *) A="--arm64 --x64";; esac # NUR=arm64 baut nur für diesen Prozessor
rm -rf release/mac release/mac-arm64
npx --no-install electron-builder --mac dir $A --config mac/builder.json --publish never
for x in "mac-arm64:AppleSilicon" "mac:Intel"; do
  app="release/${x%%:*}/TermDeck.app"; [ -d "$app" ] || continue
  xattr -cr "$app"; codesign --force --deep -s "${TERMDECK_SIGN:--}" "$app"; codesign --verify --deep "$app"
  t=$(mktemp -d); ditto "$app" "$t/TermDeck.app"; ln -s /Applications "$t/Programme"; d="release/TermDeck-$V-Mac-${x##*:}.dmg"; rm -f "$d"
  hdiutil create -quiet -volname TermDeck -srcfolder "$t" -ov -format UDZO "$d"; rm -rf "$t"; echo "Fertig: $d"
done
cp mac/TermDeck-Installieren.command release/
