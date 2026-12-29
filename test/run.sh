#!/bin/sh
# Alle automatischen Prüfungen; die Abläufe sind unabhängig, höchstens sieben laufen gleichzeitig (JOBS=n ändert das)
cd "$(dirname "$0")/.." || exit 1
v=$(mktemp -d); for p in unit raum dienst formate social chronik buero-kern buero-privat buero scan handybereiche runde erfassen live stimmdienst aufgaben; do (node --no-warnings test/$p.js > "$v/$p.log" 2>&1; echo $? > "$v/$p.rc") & done; wait
q=0; for p in unit raum dienst formate social chronik buero-kern buero-privat buero scan handybereiche runde erfassen live stimmdienst aufgaben; do cat "$v/$p.log"; [ "$(cat "$v/$p.rc")" = 0 ] || q=1; done; rm -rf "$v"; [ $q = 0 ] || exit 1
if command -v google-chrome >/dev/null; then node test/raum-web.js || exit 1; node test/raum-teilen.js || exit 1; fi
t=$(mktemp -d); trap 'rm -rf "$t"' EXIT; export t
all="codexwecken livegespraech telefonstimmen buerokraft bueroformate buerodesign1 buerodesign2 buerowege buerohandy handybuero handytun handyscan handysocial aufgaben aufgabenhell aufgabendunkel chronik chronikhell chronikdunkel social socialneu uebergaben socialhell socialdunkel dienst raeume raummeeting raumagenten vorbereiten raumfest raumteilen raumformate uebergreifend lokal telefon whatsapp auftraege fragen umbenennen charakter erreichbar erststart startteam einfuehrung einfuehrungformate verbinden handy handyhell handydunkel handyton vorlagenteam postfach postsperre undeutlich stillstand ueberblick aktuell leiser browserton stumm stummeiner startfragen startkarte antworten zusammenhang schritte sofort dateien abbrechen orte tonweg fuerdich gespraeche nachtrag nachtrag2 nebenbei ball freigaben hoerfehler bereiche rechner bahnen vorlagen freigabe projekte zustaendig mitmensch chat meeting frage reihenfolge ablaeufe anordnen leer menschen austausch gespraechende langfrage protokoll wecken modell aussehen design schlaf selbst abruf lenken codex dialog auftrag uebergabe personal server stimmen wissen programm anschluss name"
printf '%s\n' $all | xargs -P "${JOBS:-7}" -I{} sh -c 'node test/flow.js {} > "$t/{}.log" 2>&1; echo $? > "$t/{}.rc"'
# Unter Last antwortet ein Testfenster manchmal zu spät: Gescheitertes läuft einmal allein nach, höchstens zwei Abläufe, und steht so im Protokoll
bad=$(for p in $all; do [ "$(cat "$t/$p.rc")" = 0 ] || echo $p; done)
if [ -n "$bad" ] && [ "$(echo "$bad" | wc -l)" -le 2 ]; then for p in $bad; do echo "WIEDERHOLT: $p"; grep -h FEHLER "$t/$p.log"; node test/flow.js $p > "$t/$p.log" 2>&1; echo $? > "$t/$p.rc"; done; fi
r=0; for p in $all; do cat "$t/$p.log"; [ "$(cat "$t/$p.rc")" = 0 ] || r=1; done; exit $r
