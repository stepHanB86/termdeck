// TARVI – Nachrichtenbuch: was Kräfte einander sagen, fragen und übergeben, in der Reihenfolge, in der es passiert ist.
// Eintrag: { id, t, kind, from, to, names: [von, an], say, text, thread, run, call }. Bleibt 180 Tage, Gespräche am Telefon 30.
// Je Tag eine Datei, in die nur angehängt wird. Im Arbeitsspeicher liegen nur die letzten Tage; ältere werden erst gelesen, wenn jemand sie öffnet.
const fs = require('fs'), crypto = require('crypto'), path = require('./pfad.js'), geheim = require('./geheim.js');
// Dazu das Protokoll: Jeder Eintrag gehört zu einem Vorgang (run), vom Auftrag über Fragen und Übergaben bis zum Ergebnis. LOG steht nur dort, nicht im Chat.
const LOG = new Set(['start', 'fertig', 'hinweis']), DAYS = 180, CALL_DAYS = 30, SHOWN = 60, HOT = 3, DAY = 864e5;
const dayOf = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const TALK = (x) => x.from && x.to && x.from !== x.to && !LOG.has(x.kind) && x.kind !== 'telefon', pairOf = (x) => [x.from, x.to].sort().join(' '), isCall = (x) => x.kind === 'telefon' || x.call, runId = (x) => x.run || x.thread || x.id;
module.exports = ({ file, nameOf, changed = () => {}, onPut = () => {} }) => {
  const dir = file.replace(/\.json$/, ''), INDEX = path.join(dir, 'verzeichnis.json'), fileOf = (d) => path.join(dir, `${d}.jsonl`); fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const write = (f, t) => { fs.writeFileSync(f + '.neu', t, { mode: 0o600 }); fs.renameSync(f + '.neu', f); };
  let IDX = {}; try { IDX = JSON.parse(fs.readFileSync(INDEX, 'utf8')); } catch {}
  const cache = new Map(); let known = new Set(fs.readdirSync(dir).filter((f) => /^\d{4}-\d\d-\d\d\.jsonl$/.test(f)).map((f) => f.slice(0, 10)));
  const days = () => [...known].sort(), hot = (d) => d >= dayOf(Date.now() - HOT * DAY);
  function load(d) {
    let c = cache.get(d); if (c) { c.used = Date.now(); return c.L; } let raw = ''; try { raw = fs.readFileSync(fileOf(d), 'utf8'); } catch {} const M = new Map();
    for (const l of raw.split('\n')) if (l) try { const x = JSON.parse(l); if (x?.id && x.t) M.set(x.id, x); } catch {} // eine halb geschriebene Zeile kostet nur sich selbst
    c = { L: [...M.values()].sort((a, b) => a.t - b.t), torn: !!raw && !raw.endsWith('\n'), used: Date.now() }; cache.set(d, c);
    const cold = [...cache].filter(([k]) => !hot(k) && k !== d).sort((a, b) => a[1].used - b[1].used); while (cold.length > 5) cache.delete(cold.shift()[0]); return c.L;
  }
  // Verzeichnis je abgeschlossenem Tag: wer kommt vor, welche Gespräche gab es. So bleibt die Übersicht schnell, ohne alles zu lesen
  const digest = (L) => { const o = { n: L.length, who: [...new Set(L.flatMap((x) => [x.from, x.to]).filter(Boolean))], fin: L.some((x) => x.kind === 'fertig'), calls: L.filter(isCall).length, pairs: {} }; for (const x of L) if (TALK(x)) { const p = (o.pairs[pairOf(x)] ||= { n: 0, since: x.t, t: 0, last: null }); if (x.kind !== 'ende') p.n++; p.t = x.t; if (x.kind !== 'ende' || !p.last) p.last = { from: x.from, to: x.to, names: x.names, say: x.say.slice(0, 200) }; } return o; };
  let idxT = 0; const saveIdx = () => { if (!idxT) { idxT = setTimeout(() => { idxT = 0; try { write(INDEX, JSON.stringify(IDX)); } catch (e) { console.error('nachrichten', e.message); } }, 500); idxT.unref?.(); } };
  const idx = (d) => (hot(d) ? digest(load(d)) : IDX[d] || (IDX[d] = digest(load(d)), saveIdx(), IDX[d]));
  function store(d, L) { if (L.length) { write(fileOf(d), L.map((x) => JSON.stringify(x) + '\n').join('')); known.add(d); cache.set(d, { L, torn: false, used: Date.now() }); } else { fs.rmSync(fileOf(d), { force: true }); known.delete(d); cache.delete(d); } delete IDX[d]; saveIdx(); }
  function append(x) { const d = dayOf(x.t), L = load(d), c = cache.get(d); fs.appendFileSync(fileOf(d), (c.torn ? '\n' : '') + JSON.stringify(x) + '\n', { mode: 0o600 }); c.torn = false; known.add(d); let i = L.length; while (i && L[i - 1].t > x.t) i--; L.splice(i, 0, x); if (IDX[d]) { delete IDX[d]; saveIdx(); } }
  // Umzug aus der früheren einen Datei: erst sichern, dann übertragen, dann nachzählen. Fehlt etwas, bleibt alles beim Alten
  if (fs.existsSync(file)) try {
    const l = JSON.parse(fs.readFileSync(file, 'utf8')).filter((x) => x?.id && x.t), M = new Map(); for (const x of l) { const d = dayOf(x.t); if (!M.has(d)) M.set(d, new Map(load(d).map((y) => [y.id, y]))); M.get(d).set(x.id, { ...x, say: geheim(x.say), ...(x.text ? { text: geheim(x.text) } : {}) }); }
    for (const [d, m] of M) store(d, [...m.values()].sort((a, b) => a.t - b.t)); cache.clear(); const ids = new Set([...M.keys()].flatMap((d) => load(d).map((x) => x.id))), miss = l.filter((x) => !ids.has(x.id)).length; if (miss) throw new Error(`${miss} von ${l.length} Einträgen fehlen`);
    fs.renameSync(file, `${file}.sicherung`); fs.chmodSync(`${file}.sicherung`, 0o600); console.log(`Nachrichtenbuch: ${l.length} Einträge auf ${M.size} Tage verteilt`);
  } catch (e) { console.error('Nachrichtenbuch, Umzug:', e.message); }
  const back = function* (before = Infinity) { for (const d of days().reverse()) if (d <= dayOf(Math.min(before, 8.6e15))) yield d; };

  const cur = new Map(), runBy = new Map(), wait = new Map(); // wer gerade an welchem Vorgang sitzt; Gespräch oder Ablauf -> Vorgang; Beginn, der erst zählt, wenn etwas folgt
  const calls = new Map(); // was aus einem Anruf folgt, wird mit ihm gelöscht
  function track(x) { if (!x.run) return; if (x.kind === 'telefon') calls.set(x.run, x.call || x.id); if (x.thread) runBy.set(x.thread, x.run); if (['start', 'telefon', 'übergibt', 'auftrag'].includes(x.kind)) x.to && cur.set(x.to, x.run); else if (x.kind === 'thema' || x.fresh) x.from && cur.set(x.from, x.run); }
  for (const d of days().slice(-5)) load(d).forEach(track);
  const runOf = (x) => (x.thread && runBy.get(x.thread)) || (['start', 'telefon', 'thema'].includes(x.kind) || x.fresh ? null : cur.get(x.from)) || crypto.randomUUID();
  function tidy() { const now = Date.now(), end = dayOf(now - DAYS * DAY), tel = dayOf(now - CALL_DAYS * DAY); for (const d of days()) { if (d < end) { store(d, []); continue; } if (d > tel) break; if (idx(d).calls) store(d, load(d).filter((x) => !isCall(x) || now - x.t < CALL_DAYS * DAY)); } for (const d of Object.keys(IDX)) if (!known.has(d)) { delete IDX[d]; saveIdx(); }
    { const s = `${file}.sicherung`; try { if (now - fs.statSync(s).ctimeMs > 30 * DAY) fs.unlinkSync(s); } catch {} } } // die Sicherung vom Umzug hat ihre eigene Frist
  tidy(); setInterval(tidy, 6 * 36e5).unref?.();
  const has = (id, t) => [dayOf(t), ...days().slice(-HOT)].some((d) => load(d).some((x) => x.id === id));
  function add({ kind, from = null, to = null, say = '', text = '', thread = null, call, id, t, fresh, lazy, by }) {
    if (id && has(id, t || Date.now())) return null; say = geheim(say).trim().slice(0, 600); text = geheim(text).trim().slice(0, 16000); if (!say && !text) return null; if (!say) say = text.replace(/\s+/g, ' ').slice(0, 280);
    const x = { id: id || crypto.randomUUID(), t: t || Date.now(), kind, from, to, names: [nameOf(from), nameOf(to)], say, ...(text && text !== say ? { text } : {}), ...(thread ? { thread } : {}), ...(call ? { call } : {}), ...(fresh ? { fresh: true } : {}), ...(by ? { by } : {}) };
    x.run = runOf(x); track(x); if (LOG.has(kind) && calls.has(x.run)) x.call = calls.get(x.run); if (lazy) { wait.set(x.run, x); if (wait.size > 200) wait.delete(wait.keys().next().value); return x; }
    const first = wait.get(x.run); if (first) { wait.delete(x.run); put(first); }
    put(x); changed(); return x;
  }
  function put(x) { append(x); onPut(x); }
  const text_ = (x) => `${x.names.join(' ')} ${x.say} ${x.text || ''}`.toLowerCase();
  // Neueste zuerst gesucht, ältere auf Wunsch; für eine Kraft nur, was sie gesagt oder bekommen hat
  function list({ key, before, n = SHOWN, q } = {}) { const w = String(q || '').toLowerCase().trim(), o = []; for (const d of back(before)) { if (key && !hot(d) && !idx(d).who.includes(key)) continue; const l = load(d); for (let i = l.length - 1; i >= 0 && o.length <= n; i--) { const x = l[i]; if (!LOG.has(x.kind) && (!key || x.from === key || x.to === key) && (!before || x.t < before) && (!w || text_(x).includes(w))) o.push(x); } if (o.length > n) break; } return { ok: true, list: o.slice(0, n).reverse(), more: o.length > n }; }
  // Vorgänge, neueste zuerst. Passt einer zur Suche oder zur Kraft, kommt er ganz
  function runs({ key, q, n = 30 } = {}) {
    const w = String(q || '').toLowerCase().trim(), M = new Map(), hit = new Set(); let extra = 1;
    for (const d of back()) { if (key && !hot(d) && !idx(d).who.includes(key)) continue; const l = load(d); for (let i = l.length - 1; i >= 0; i--) { const x = l[i], r = runId(x); if (!M.has(r)) M.set(r, []); M.get(r).unshift(x); if ((!key || x.from === key || x.to === key) && (!w || text_(x).includes(w))) hit.add(r); } if (hit.size > n && extra-- <= 0) break; } // ein Tag mehr, damit ein Vorgang über Mitternacht ganz bleibt
    const l = [...M].filter(([r, v]) => hit.has(r) && (!key || v.some((x) => x.from === key || x.to === key))).sort((a, b) => b[1].at(-1).t - a[1].at(-1).t);
    return { ok: true, more: l.length > n, list: l.slice(0, n).map(([id, v]) => ({ id, t: v[0].t, end: v.at(-1).t, n: v.length, items: v.slice(-150).map(({ text, ...x }) => ({ ...x, more: !!text })) })) };
  }
  // Gespräche: alles, was zwei Kräfte einander je geschrieben haben, als ein durchgehender Verlauf
  function pairs({ key, q } = {}) {
    const w = String(q || '').toLowerCase().trim(), M = new Map(); for (const d of back()) { const I = idx(d), ps = Object.entries(I.pairs).filter(([k]) => !key || k.split(' ').includes(key)); if (!ps.length) continue; const L = w ? load(d) : null; for (const [k, p] of ps) { let m = M.get(k); if (!m) M.set(k, m = { n: 0, t: p.t, last: p.last, since: p.since, hit: !w }); m.n += p.n; m.since = p.since; if (w && !m.hit) m.hit = L.some((x) => TALK(x) && pairOf(x) === k && text_(x).includes(w)); } }
    return { ok: true, list: [...M.values()].filter((m) => m.hit && m.n).map((m) => ({ a: m.last.from, b: m.last.to, names: m.last.names, n: m.n, since: m.since, t: m.t, last: m.last.say })).sort((x, y) => y.t - x.t).slice(0, 200) };
  }
  function pair({ a, b, before, n = 60 } = {}) { const k = [a, b].sort().join(' '), o = []; let sum = 0, since = 0; for (const d of back()) { const p = idx(d).pairs[k]; if (!p) continue; sum += p.n; since = p.since; if (o.length <= n) { const l = load(d); for (let i = l.length - 1; i >= 0 && o.length <= n; i--) if (TALK(l[i]) && pairOf(l[i]) === k && (!before || l[i].t < before)) o.push(l[i]); } } return { ok: true, n: sum, since, list: o.slice(0, n).reverse(), more: o.length > n }; }
  const each = (f, days_ = days()) => { let n = 0; for (const d of days_) { const L = load(d), M = f(L); if (M) { store(d, M); n++; } } if (n) changed(); return n; };
  // Bekommt eine Kraft eine neue Sitzung, gehen ihre Gespräche mit
  const move = (old, key) => each((L) => (L.some((x) => x.from === old || x.to === old) ? L.map((x) => (x.from === old || x.to === old ? { ...x, from: x.from === old ? key : x.from, to: x.to === old ? key : x.to } : x)) : null), days().filter((d) => idx(d).who.includes(old)));
  const after = (t) => days().filter((d) => d >= dayOf(t)).flatMap((d) => load(d).filter((x) => x.t > t)); // für die Prüfung, ob eine Frage noch offen ist
  const full = (run) => { let o = [], miss = 0; for (const d of back()) { const l = load(d).filter((x) => runId(x) === run); if (l.length) { o = [...l, ...o]; miss = 0; } else if (o.length && ++miss > 1) break; } return { ok: true, items: o }; };
  const get = (id) => { for (const d of back()) { const x = load(d).find((y) => y.id === id); if (x) return { ok: true, item: x }; } return { ok: true, item: null }; };
  const without = (f, l) => each((L) => (L.some(f) ? L.filter((x) => !f(x)) : null), l), drop = (ids) => { const s = new Set(ids); without((x) => s.has(x.id)); };
  return { drop, cur: (k) => cur.get(k), days, on: (d) => load(d), add, after, list, get, runs, pairs, pair, move, full, logged: () => days().some((d) => idx(d).fin), tail: () => list({ n: SHOWN }).list, forget: (call) => without((x) => x.call === call), flush: () => { if (idxT) { clearTimeout(idxT); idxT = 0; try { write(INDEX, JSON.stringify(IDX)); } catch {} } }, size: () => days().reduce((a, d) => a + idx(d).n, 0) };
};
