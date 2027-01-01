// Kennt TARVI sich richtig? Jede Beschriftung im Handbuch muss es in der Oberfläche geben, jedes Fenster und jede Einstellung auch im Programm. Ausführen mit: node test/hilfe.js
const fs = require('fs'), path = require('path'), assert = require('assert/strict'), H = require('../hilfe.js'), I = require('../app/intent.js');
const app = path.join(__dirname, '..', 'app'), ui = fs.readdirSync(app).filter((f) => /\.(js|html)$/.test(f)).map((f) => fs.readFileSync(path.join(app, f), 'utf8')).join('\n');
const frei = ['Wie', 'Jeden Morgen um acht soll …', 'tv'], fehlt = [...H.HANDBUCH.matchAll(/„([^“]+)“/g)].map((m) => m[1]).filter((x) => !frei.includes(x) && !ui.includes(x)); assert.deepEqual(fehlt, [], 'Beschriftungen, die es nicht gibt');
for (const [k, a] of Object.entries(H.FENSTER)) { assert.ok(a === 'phone-setup' || ui.includes(`case '${a}':`), a); assert.ok(ui.includes(`${k}: '${a}'`), k); assert.ok(H.HANDBUCH.includes(`[${k}]`), `${k} fehlt im Handbuch`); }
for (const k of Object.keys(H.WERTE)) assert.ok(new RegExp(`['\\s]${k}['\\s:]`).test(ui), k);
// Alle Knöpfe der Leisten sind erklärt
const html = fs.readFileSync(path.join(app, 'index.html'), 'utf8'), leiste = [...html.matchAll(/<span class="vt">([^<]+)</g)].map((m) => m[1]), tools = [...(/<div class="tools"><button data-a="brief">.*?<\/div>/.exec(ui)[0]).matchAll(/<button[^>]*>([A-ZÄÖÜ][a-zäöüß]+)/g)].map((m) => m[1]); assert.ok(leiste.length >= 8 && tools.length >= 9);
for (const x of [...leiste, ...tools]) assert.ok(H.HANDBUCH.includes(`„${x}“`), `${x} ist nicht erklärt`);
const z = fs.readFileSync(path.join(__dirname, '..', 'zentrale.js'), 'utf8'); for (const k of ['HILFE.SCHRITTE', 'HILFE.REGELN', 'HILFE.HANDBUCH']) assert.ok(z.includes('${' + k + '}'), k);
// Umstellen und Zeigen sofort; Erlaubnisse nie ohne Ja
assert.ok(I.harmless({ op: 'setting', name: 'gespraeche', value: 'off' }, 'x', [])); assert.ok(I.harmless({ op: 'setting-show', to: 'freigaben' }, 'x', [])); for (const s of [{ op: 'allow', mode: 'auto' }, { op: 'allow', to: 'Mia', ask: 'Jonas' }, { op: 'setting', name: 'x', guest: true }]) assert.equal(I.harmless(s, 'x', []), false);
for (const [f, k] of [['Zeig mir die Freigaben', 'freigaben'], ['Öffne die Stimmen', 'stimmen'], ['Zeig mir die Einstellungen für die Stimmen', 'stimmen'], ['Öffne das Design', 'design'], ['Zeig mir bitte die Anschlüsse', 'anschluesse']]) assert.deepEqual(I.parse(f, { agents: [], depts: [] }), { kind: 'set', to: k }, f);
assert.notEqual(I.parse('Mach die Vorlagen für den Kunden fertig', { agents: [], depts: [] })?.kind, 'set');
// Ohne verbundene KI: die richtige Stelle im Handbuch
for (const [f, k] of [['Wie verbinde ich meine KI?', 'anschluesse'], ['wo melde ich mich bei Claude an', 'anschluesse'], ['Wie ändere ich die Stimmen?', 'stimmen'], ['Ich werde ständig nach Erlaubnis gefragt', 'freigaben'], ['Wie geht das mit WhatsApp?', 'telefon'], ['Kann ich das auf dem Handy benutzen?', 'handy'], ['Wie richte ich meine E-Mails ein?', 'postfaecher'], ['Wie ändere ich die Farben?', 'design'], ['Wo lege ich Projekte an?', 'projekte']]) assert.equal(H.antwort(f)?.to, k, f);
assert.equal(H.antwort('Guten Abend'), null); assert.ok(!/\[/.test(H.antwort('Handy').text));
console.log(`Selbstwissen: alles in Ordnung (${H.HANDBUCH.length} Zeichen)`);
