// termdeck – Aufgaben planen: Fälligkeit aus Worten lesen, Absprachen unter Kräften, Zuständige über einen Sitzungswechsel hinweg behalten
const TAGE = ['sonntag', 'montag', 'dienstag', 'mittwoch', 'donnerstag', 'freitag', 'samstag'], MON = ['januar', 'februar', 'märz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember'];
const p2 = (n) => String(n).padStart(2, '0'), iso = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`, mk = (y, m, d) => { const x = new Date(y, m, d, 12); return x.getFullYear() === y && x.getMonth() === m && x.getDate() === d ? x : null; };
const echt = (s) => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s || ''); return m && mk(+m[1], m[2] - 1, +m[3]) ? s : ''; };

// „Freitag“, „24.12.“, „Ende Januar“ → Tag. Was nicht eindeutig ist, bleibt Text und wird nie geraten
function bis(text, von = Date.now()) {
  const s = String(text || '').toLowerCase().replace(/[*_`]/g, '').trim(), h = new Date(von); h.setHours(12, 0, 0, 0); const plus = (n) => { const d = new Date(h); d.setDate(d.getDate() + n); return iso(d); }; let m;
  if (!s) return ''; if ((m = /\b\d{4}-\d\d-\d\d\b/.exec(s))) return echt(m[0]);
  const jahr = (mo, d, y) => { if (y) return mk(y < 100 ? 2000 + y : y, mo, d); const x = mk(h.getFullYear(), mo, d); return x && h - x > 90 * 864e5 ? mk(h.getFullYear() + 1, mo, d) : x; }, aus = (x) => (x ? iso(x) : '');
  if ((m = /(?<![\d.])(\d{1,2})\.\s?(\d{1,2})\.(?:\s?(\d{4}|\d\d))?(?!\d)/.exec(s))) return aus(jahr(m[2] - 1, +m[1], +m[3] || 0));
  if ((m = new RegExp(`(?<!\\d)(\\d{1,2})\\.\\s*(${MON.join('|')})(?:\\s+(\\d{4}))?`).exec(s))) return aus(jahr(MON.indexOf(m[2]), +m[1], +m[3] || 0));
  if ((m = new RegExp(`ende\\s+(${MON.join('|')})(?:\\s+(\\d{4}))?`).exec(s))) { const i = MON.indexOf(m[1]), y = +m[2] || (i < h.getMonth() ? h.getFullYear() + 1 : h.getFullYear()); return iso(new Date(y, i + 1, 0, 12)); }
  if (/übermorgen/.test(s)) return plus(2); if (/\bheute\b/.test(s)) return plus(0); if (/^(bis )?morgen\b/.test(s)) return plus(1);
  if (/(jahresende|ende des jahres)/.test(s)) return `${h.getFullYear()}-12-31`; if (/(monatsende|ende des monats)/.test(s)) return iso(new Date(h.getFullYear(), h.getMonth() + 1, 0, 12));
  const nw = /nächste[rn]?\s/.test(s) ? 7 : 0, fr = ((5 - h.getDay() + 7) % 7); if (/(diese|ende der|bis zum ende der) woche/.test(s)) return plus(fr); if (/nächste[rn]? woche/.test(s) && !TAGE.some((t) => s.includes(t))) return plus((8 - h.getDay()) % 7 + (h.getDay() === 1 ? 7 : 0) + 4);
  const i = TAGE.findIndex((t) => new RegExp(`(?<!\\p{L})${t}(?!\\p{L})`, 'u').test(s)); if (i < 0 || nw) return ''; return plus((i - h.getDay() + 7) % 7 || 7); // „nächsten Freitag“ versteht jeder anders
}
const lang = (s) => s.split('-').reverse().join('.'), und = (l) => l.join(', ').replace(/, ([^,]*)$/, ' und $1');

// Fälligkeit, Absprache und „ich selbst“ aus einer Änderung übernehmen
function setzen(t, x, ok) {
  if ('end' in x) { t.end = echt(x.end); if (t.end || !('due' in x)) t.due = t.end ? lang(t.end) : ''; } else if ('due' in x) t.end = bis(t.due);
  if ('who' in x) { if (x.who === 'ich') { t.own = true; delete t.plan; } else delete t.own; }
  if (Array.isArray(x.mit)) t.mit = [...new Set(x.mit.map(String))].filter(ok).slice(0, 6); if (t.mit && t.plan) t.mit = t.mit.filter((k) => k !== t.plan.key); if (!t.mit?.length || t.own) delete t.mit;
}
// Wer zuständig ist, holt sich die Absprache selbst: eine Frage je Antwort, die Antwort kommt von allein zurück
const absprache = (names) => (names.length ? `\n\nDu bist zuständig. Sprich dich dabei mit ${und(names)} ab, bevor du etwas festlegst, das ${names.length > 1 ? 'sie' : 'diese Person'} betrifft: Beende deine Antwort dafür mit einer eigenen Zeile „FRAGE AN ${names[0]}: …“. Die Antwort kommt zu dir zurück, dann arbeitest du weiter.${names.length > 1 ? ' Frag nacheinander, je Antwort eine Person.' : ''} Schreib am Ende in den Bericht, was ihr vereinbart habt.` : '');
const umziehen = (l, alt, neu) => { for (const t of l) { if (t.assignee === alt) t.assignee = neu; if (t.plan?.key === alt) t.plan.key = neu; if (t.mit?.includes(alt)) t.mit = [...new Set(t.mit.map((k) => (k === alt ? neu : k)))]; } };
module.exports = { bis, setzen, absprache, umziehen, lang, und, iso };
