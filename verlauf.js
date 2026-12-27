// termdeck – Nachrichtenbuch: was Kräfte einander sagen, fragen und übergeben, in der Reihenfolge, in der es passiert ist.
// Eintrag: { id, t, kind, from, to, names: [von, an], say, text, thread, call }. Bleibt über Neustarts und nach dem Ende eines Gesprächs erhalten.
const fs = require('fs'), crypto = require('crypto');
// Dazu das Protokoll: Jeder Eintrag gehört zu einem Vorgang (run), vom Auftrag über Fragen und Übergaben bis zum Ergebnis. LOG steht nur dort, nicht im Chat.
const LOG = new Set(['start', 'fertig', 'hinweis']), MAX = 4000, DAYS = 180, CALL_DAYS = 30, SHOWN = 60;
module.exports = ({ file, nameOf, changed = () => {} }) => {
  let L = [], timer = 0; try { L = JSON.parse(fs.readFileSync(file, 'utf8')).filter((x) => x?.id && x.t); } catch {}
  const flush = () => { clearTimeout(timer); timer = 0; try { fs.writeFileSync(file + '.neu', JSON.stringify(L), { mode: 0o600 }); fs.renameSync(file + '.neu', file); } catch (e) { console.error('nachrichten', e.message); } };
  const save = () => { if (!timer) { timer = setTimeout(flush, 400); timer.unref?.(); } };
  const cur = new Map(), runBy = new Map(), wait = new Map(); // wer gerade an welchem Vorgang sitzt; Gespräch oder Ablauf -> Vorgang; Beginn, der erst zählt, wenn etwas folgt
  const calls = new Map(); // was aus einem Anruf folgt, wird mit ihm gelöscht
  function track(x) { if (!x.run) return; if (x.kind === 'telefon') calls.set(x.run, x.call || x.id); if (x.thread) runBy.set(x.thread, x.run); if (['start', 'telefon', 'übergibt', 'auftrag'].includes(x.kind)) x.to && cur.set(x.to, x.run); else if (x.kind === 'thema' || x.fresh) x.from && cur.set(x.from, x.run); }
  L.forEach(track);
  const runOf = (x) => (x.thread && runBy.get(x.thread)) || (['start', 'telefon', 'thema'].includes(x.kind) || x.fresh ? null : cur.get(x.from)) || crypto.randomUUID();
  // Gesprächsergebnisse vom Telefon werden nach 30 Tagen gelöscht, wie auf dem Server
  function tidy() { const n = L.length, now = Date.now(); L = L.filter((x) => now - x.t < (x.kind === 'telefon' || x.call ? CALL_DAYS : DAYS) * 864e5).slice(-MAX); if (L.length !== n) save(); }
  tidy(); setInterval(tidy, 6 * 36e5).unref?.();
  function add({ kind, from = null, to = null, say = '', text = '', thread = null, call, id, t, fresh, lazy, by }) {
    if (id && L.some((x) => x.id === id)) return null; say = String(say || '').trim().slice(0, 600); text = String(text || '').trim().slice(0, 16000); if (!say && !text) return null; if (!say) say = text.replace(/\s+/g, ' ').slice(0, 280);
    const x = { id: id || crypto.randomUUID(), t: t || Date.now(), kind, from, to, names: [nameOf(from), nameOf(to)], say, ...(text && text !== say ? { text } : {}), ...(thread ? { thread } : {}), ...(call ? { call } : {}), ...(fresh ? { fresh: true } : {}), ...(by ? { by } : {}) };
    x.run = runOf(x); track(x); if (LOG.has(kind) && calls.has(x.run)) x.call = calls.get(x.run); if (lazy) { wait.set(x.run, x); if (wait.size > 200) wait.delete(wait.keys().next().value); return x; }
    const first = wait.get(x.run); if (first) { wait.delete(x.run); put(first); }
    put(x); tidy(); save(); changed(); return x;
  }
  function put(x) {
    let i = L.length; while (i && L[i - 1].t > x.t) i--; L.splice(i, 0, x);
  }
  // Neueste zuerst gesucht, ältere auf Wunsch; für eine Kraft nur, was sie gesagt oder bekommen hat
  function list({ key, before, n = SHOWN, q } = {}) { const w = String(q || '').toLowerCase().trim(), l = L.filter((x) => !LOG.has(x.kind) && (!key || x.from === key || x.to === key) && (!before || x.t < before) && (!w || `${x.names.join(' ')} ${x.say} ${x.text || ''}`.toLowerCase().includes(w))); return { ok: true, list: l.slice(-n), more: l.length > n }; }
  // Vorgänge, neueste zuerst. Passt einer zur Suche oder zur Kraft, kommt er ganz
  function runs({ key, q, n = 30 } = {}) {
    const w = String(q || '').toLowerCase().trim(), M = new Map(); for (const x of L) { const r = x.run || x.thread || x.id; if (!M.has(r)) M.set(r, []); M.get(r).push(x); }
    const l = [...M].filter(([, v]) => (!key || v.some((x) => x.from === key || x.to === key)) && (!w || v.some((x) => `${x.names.join(' ')} ${x.say} ${x.text || ''}`.toLowerCase().includes(w)))).sort((a, b) => b[1].at(-1).t - a[1].at(-1).t);
    return { ok: true, more: l.length > n, list: l.slice(0, n).map(([id, v]) => ({ id, t: v[0].t, end: v.at(-1).t, n: v.length, items: v.slice(-150).map(({ text, ...x }) => ({ ...x, more: !!text })) })) };
  }
  // Gespräche: alles, was zwei Kräfte einander je geschrieben haben, als ein durchgehender Verlauf
  const TALK = (x) => x.from && x.to && x.from !== x.to && !LOG.has(x.kind) && x.kind !== 'telefon', pairOf = (x) => [x.from, x.to].sort().join(' ');
  function pairs({ key, q } = {}) {
    const w = String(q || '').toLowerCase().trim(), M = new Map(); for (const x of L) if (TALK(x) && (!key || x.from === key || x.to === key)) { const p = pairOf(x); if (!M.has(p)) M.set(p, []); M.get(p).push(x); }
    return { ok: true, list: [...M.values()].filter((v) => !w || v.some((x) => `${x.names.join(' ')} ${x.say} ${x.text || ''}`.toLowerCase().includes(w))).map((v) => { const l = v.filter((x) => x.kind !== 'ende').at(-1) || v.at(-1); return { a: l.from, b: l.to, names: l.names, n: v.filter((x) => x.kind !== 'ende').length, since: v[0].t, t: v.at(-1).t, last: l.say.slice(0, 200) }; }).filter((x) => x.n).sort((x, y) => y.t - x.t).slice(0, 200) };
  }
  function pair({ a, b, before, n = 60 } = {}) { const l = L.filter((x) => TALK(x) && ((x.from === a && x.to === b) || (x.from === b && x.to === a))), m = before ? l.filter((x) => x.t < before) : l; return { ok: true, n: l.filter((x) => x.kind !== 'ende').length, since: l[0]?.t || 0, list: m.slice(-n), more: m.length > n }; }
  // Bekommt eine Kraft eine neue Sitzung, gehen ihre Gespräche mit
  const move = (old, key) => { let n = 0; for (const x of L) { if (x.from === old) { x.from = key; n++; } if (x.to === old) { x.to = key; n++; } } if (n) { save(); changed(); } };
  const after = (t) => L.filter((x) => x.t > t); // für die Prüfung, ob eine Frage noch offen ist
  const full = (run) => ({ ok: true, items: L.filter((x) => (x.run || x.thread || x.id) === run) });
  const get = (id) => ({ ok: true, item: L.find((x) => x.id === id) || null });
  return { add, after, list, get, runs, pairs, pair, move, full, logged: () => L.some((x) => x.kind === 'fertig'), tail: () => L.filter((x) => !LOG.has(x.kind)).slice(-SHOWN), forget: (call) => { const n = L.length; L = L.filter((x) => x.call !== call); if (L.length !== n) { save(); changed(); } }, flush: () => timer && flush(), size: () => L.length };
};
