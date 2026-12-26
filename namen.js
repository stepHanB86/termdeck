// termdeck – Umbenennen: den Namen einer Kraft in gespeicherten Texten mitziehen, ohne andere Personen oder Wortteile zu treffen.
// Sicher ist nur das ganze, gleich geschriebene Wort (auch „Helenes“). Alles Zweifelhafte bleibt stehen und wird gemeldet.
const WORDS = new Set('Ernst Rosa Rose Mark Wolf Viola Iris Heide August Mai Linde Sommer Winter Herbst Stern Berg Engel Falke Melodie Harmonie Swift Atlas Hope Joy'.split(' '));
const TITLE = /(?:^|[\s(„"])(?:Frau|Herrn?|Fräulein|Dr\.|Prof\.|Familie|Kund(?:e|in|en)|Patient(?:in|en)?|Praxis|Firma|Schwester|Tante|Oma|Mandant(?:in|en)?|Straße)\s+$/, PAST = /(?:hieß|hiess|heißt|früher|ehemals|vormals|umbenannt|alter Name)/i;
const q = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const around = (t, i, n) => `${i > 45 ? '…' : ''}${t.slice(Math.max(0, i - 45), i + n + 45).replace(/\s+/g, ' ').trim()}${i + n + 45 < t.length ? '…' : ''}`;
// people: Namen der übrigen im Team; steht der alte Name als Teil eines längeren Namens da („Anna Lena“), ist es eine andere Kraft
function change(text, from, to, people = []) {
  const t = String(text ?? ''), open = []; let n = 0; if (!t || !from || from === to) return { text: t, n, open };
  const longer = people.filter((x) => x !== from && new RegExp(`(^|\\s)${q(from)}(\\s|$)`).test(x)), re = new RegExp(`(?<![\\p{L}\\p{N}_@/\\\\#.-])${q(from)}(${/[sßxz]$/i.test(from) ? '’(?=\\s)|s?' : 's?'})(?![\\p{L}\\p{N}_@/\\\\-]|\\.[\\p{L}\\p{N}])`, 'gu');
  const both = new RegExp(`(?<![\\p{L}\\p{N}])${q(to)}s?(?![\\p{L}\\p{N}])`, 'u').test(t);
  const out = t.replace(re, (hit, s, i) => {
    const before = t.slice(0, i), after = t.slice(i + hit.length), row = t.slice(t.lastIndexOf('\n', i) + 1, (t.indexOf('\n', i) + 1 || t.length + 1) - 1);
    if (longer.some((x) => { const k = x.indexOf(from); return t.slice(i - k, i - k + x.length) === x; })) return hit;
    if (WORDS.has(from) || TITLE.test(before) || (!s && /^\s+\p{Lu}[\p{L}-]+/u.test(after)) || (both && PAST.test(row))) { open.push(around(t, i, hit.length)); return hit; }
    n++; return s ? (/[sßxz]$/i.test(to) ? `${to}’` : `${to}s`) : to;
  });
  return { text: out, n, open };
}
module.exports = { change };
