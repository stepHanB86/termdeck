#!/bin/bash
# Shell für die Tests: ohne persönliche Startdateien, damit sicher der Nachbau aus test/bin läuft
export PATH="$(dirname "$(readlink -f "$0")")/bin:/usr/bin:/bin"
exec /bin/bash --norc --noprofile
