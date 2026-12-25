#!/bin/sh
# Legt .env mit zufälligen Schlüsseln an; zeigt sie nicht an
cd "$(dirname "$0")" || exit 1
[ -n "$1" ] || { echo "Aufruf: sh einrichten.sh <öffentliche IP-Adresse>"; exit 1; }
[ -e .env ] && { echo ".env gibt es schon, nichts geändert."; exit 0; }
z() { head -c 32 /dev/urandom | base64 | tr -d '+/=\n' | cut -c1-"$1"; }
umask 077
printf 'RAUM_IP=%s\nRAUM_SCHLUESSEL=%s\nLIVEKIT_KEY=raum%s\nLIVEKIT_SECRET=%s\n' "$1" "$(z 40)" "$(z 8)" "$(z 40)" > .env
echo "Fertig. Der Schlüssel zum Anlegen von Räumen steht in .env unter RAUM_SCHLUESSEL."
