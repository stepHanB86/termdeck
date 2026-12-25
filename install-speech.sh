#!/usr/bin/env bash
# Richtet die lokale Sprachausgabe (Piper, Stimme „Thorsten“) für die Team-Ansicht ein.
set -euo pipefail
DEST="${XDG_DATA_HOME:-$HOME/.local/share}/termdeck/piper"
REL="https://github.com/rhasspy/piper/releases/download/2023.11.14-2"
VOICE="de_DE-thorsten-high"
VURL="https://huggingface.co/rhasspy/piper-voices/resolve/main/de/de_DE/thorsten/high"
OLD="${XDG_CONFIG_HOME:-$HOME/.config}/tarvi-mini/modelle/piper" # schon vorhandene Dateien mitnutzen
case "$(uname -m)" in x86_64) ARCH=x86_64 ;; aarch64) ARCH=aarch64 ;; *) echo "Nicht unterstützt: $(uname -m)" >&2; exit 1 ;; esac
mkdir -p "$DEST"
if [ ! -x "$DEST/piper/piper" ]; then
  if [ -x "$OLD/piper/piper" ]; then cp -r "$OLD/piper" "$DEST/"
  else curl -fL "$REL/piper_linux_$ARCH.tar.gz" | tar xz -C "$DEST"; fi
fi
# Verknüpfungen immer relativ setzen, damit der Ordner verschoben werden darf
cd "$DEST/piper"
for f in lib*.so.*.*.*; do
  base="${f%%.so.*}.so"; major="$(echo "${f#*.so.}" | cut -d. -f1)"
  ln -sfn "$f" "$base.$major"; ln -sfn "$f" "$base"
done
for f in "$VOICE.onnx" "$VOICE.onnx.json"; do
  [ -s "$DEST/$f" ] && continue
  if [ -s "$OLD/$f" ]; then cp "$OLD/$f" "$DEST/$f"; else curl -fL -o "$DEST/$f.teil" "$VURL/$f" && mv "$DEST/$f.teil" "$DEST/$f"; fi
done
echo "Test: Die Sprachausgabe ist bereit." | LD_LIBRARY_PATH="$DEST/piper" ./piper -q -m "$DEST/$VOICE.onnx" -f "$DEST/test.wav"
rm -f "$DEST/test.wav"
echo "Sprachausgabe ist eingerichtet: $DEST"
