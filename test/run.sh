#!/bin/sh
# Alle automatischen Prüfungen; die Abläufe sind unabhängig, höchstens sieben laufen gleichzeitig (JOBS=n ändert das)
cd "$(dirname "$0")/.." || exit 1
node test/unit.js || exit 1
node test/raum.js || exit 1
node test/dienst.js || exit 1
node test/formate.js || exit 1
if command -v google-chrome >/dev/null; then node test/raum-web.js || exit 1; node test/raum-teilen.js || exit 1; fi
t=$(mktemp -d); trap 'rm -rf "$t"' EXIT; export t
all="dienst raeume raummeeting raumfest raumteilen raumformate uebergreifend lokal telefon whatsapp auftraege fragen umbenennen charakter erreichbar erststart startteam einfuehrung einfuehrungformate verbinden vorlagenteam postfach postsperre undeutlich stillstand ueberblick aktuell leiser ball freigaben hoerfehler bereiche rechner bahnen vorlagen freigabe projekte zustaendig mitmensch chat meeting frage reihenfolge ablaeufe anordnen menschen austausch gespraechende langfrage protokoll wecken modell aussehen schlaf abruf lenken codex dialog auftrag uebergabe personal server stimmen wissen programm anschluss name"
printf '%s\n' $all | xargs -P "${JOBS:-7}" -I{} sh -c 'node test/flow.js {} > "$t/{}.log" 2>&1; echo $? > "$t/{}.rc"'
r=0; for p in $all; do cat "$t/$p.log"; [ "$(cat "$t/$p.rc")" = 0 ] || r=1; done; exit $r
