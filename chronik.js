// TARVI – Chronik: was wann an welchem Projekt passiert ist. Je Tag eine Datei, in die nur angehängt wird; nichts wird überschrieben oder weggekürzt.
// Ereignis: { id, t, kind, who, whoN, to, toN, p, pw, say, run, at: [Stellen], by, lead, ext }. pw = wie sicher das Projekt ist: 3 Dateien, 2 genannt, 1 Arbeitsordner.
// Gespeichert wird je Ereignis ein Satz (say) mit Uhrzeit, wer und Stelle, nie der ganze Wortlaut. Den Tagesbericht schreibt bericht.js.
// zu = gesperrter Bereich: nur Zeit, Beteiligte und Art, nie Inhalt (sperre.js).
// Eine Tagesdatei liegt daneben als lesbares Markdown.
const fs = require('fs'), path = require('./pfad.js'), crypto = require('crypto'), { execFile } = require('child_process');
const geheim = require('./geheim.js');
const dayOf = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const isDay = (d) => /^\d{4}-\d\d-\d\d$/.test(String(d || ''));
const hm = (t) => new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
const flat = (s, n = 280) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t; };
// Personendaten Außenstehender in einem fertigen Satz: Der Satz entfällt ganz
const HEIKEL = /[\w.+-]+@[\w-]+\.[a-z]{2,}|(?<![\w.])(?:\+49|0049|0[1-9]\d{1,4})[ /()-]?\d[\d /-]{5,}|\b(?:Rechnung|Rechnungsnummer|Kundennummer|RE|KD)[- ]?(?:Nr\.?|nummer)?[ :#-]*[A-Z]{0,4}-?\d{4,}|\b\d{5} [A-ZÄÖÜ][a-zäöüß]{2,}|\b(?:Patient(?:in)?|Kund(?:e|in)|Mandant(?:in)?)\s+(?:(?:Herr|Frau|Dr\.)\s+)?[A-ZÄÖÜ][a-zäöüß]+|\b(?:geb\.|geboren am)\s*\d/;
const TALK = new Set(['schreibt', 'fragt', 'antwortet', 'sagt', 'thema', 'übergibt', 'auftrag']);
const SONST = 'Ohne Projekt';
const ART = { auftrag: 'Auftrag erteilt', ergebnis: 'Auftrag erledigt', fragt: 'Frage im Team', antwortet: 'Antwort im Team', übergibt: 'Arbeit übergeben', hinweis: 'Hinweis', telefon: 'Telefongespräch', entschieden: 'Entscheidung getroffen', offen: 'Etwas ist offen' }, artOf = (k) => ART[k] || 'Nachricht im Team';

module.exports = function chronik({ dir, thema = (t) => t, projects = () => [], changed = () => {}, report = () => ({ state: 'keine', sections: [], titles: {} }), gone = () => {}, now = () => Date.now() }) {
  const ROOT = path.join(dir, 'chronik'); fs.mkdirSync(ROOT, { recursive: true, mode: 0o700 });
  const file = (d) => path.join(ROOT, `${d}.jsonl`), cache = new Map();
  const days = () => fs.readdirSync(ROOT).filter((f) => /^\d{4}-\d\d-\d\d\.jsonl$/.test(f)).map((f) => f.slice(0, 10)).sort();
  function load(d) {
    let c = cache.get(d); if (c) { c.used = Date.now(); return c; }
    const L = []; let raw = ''; try { raw = fs.readFileSync(file(d), 'utf8'); } catch {}
    for (const l of raw.split('\n')) if (l) try { const x = JSON.parse(l); if (x.id && x.t) L.push(x); } catch {} // eine halb geschriebene Zeile kostet nur sich selbst
    L.sort((a, b) => a.t - b.t); c = { L, ids: new Set(L.map((x) => x.id)), torn: !!raw && !raw.endsWith('\n'), used: Date.now() }; cache.set(d, c);
    if (cache.size > 12) { const old = [...cache].sort((a, b) => a[1].used - b[1].used)[0]; if (old[0] !== d) cache.delete(old[0]); } return c;
  }
  function add(e) {
    const t = +e.t || now(), d = dayOf(t), c = load(d), id = e.id ? String(e.id) : crypto.randomUUID(); if (c.ids.has(id) || dead.has(id)) return null;
    const run = e.run || id; if (shut.has(run)) e = { ...e, zu: true }; else if (e.zu) lock(run); else if (e.soft) e = { ...e, zu: true }; // soft: nur dieser Eintrag, nicht der ganze Vorgang
    const say = e.zu ? (e.kind === 'commit' ? flat(geheim(e.say), 300) : artOf(e.kind)) : flat(geheim(thema(e.say || e.text, 'Eine Steuerfrage.')), e.kind === 'entschieden' ? 400 : 280); if (!say) return null;
    const x = { id, t, kind: e.kind, who: e.who || null, whoN: e.whoN || '', ...(e.to ? { to: e.to, toN: e.toN || '' } : {}), ...(e.p ? { p: e.p, pw: e.pw || 1 } : {}), say, run, ...(e.at?.length ? { at: e.at.slice(0, 60) } : {}), ...(e.by && !e.zu ? { by: e.by } : {}), ...(e.lead ? { lead: true } : {}), ...(e.zu ? { zu: true, ...(e.soft && !shut.has(run) ? { sz: true } : {}) } : {}), ...(e.why && !e.zu ? { why: geheim(thema(e.why)) } : {}), ...(e.ref ? { ref: e.ref } : {}) };
    fs.appendFileSync(file(d), (c.torn ? '\n' : '') + JSON.stringify(x) + '\n', { mode: 0o600 }); c.torn = false; c.ids.add(id); let i = c.L.length; while (i && c.L[i - 1].t > t) i--; c.L.splice(i, 0, x); changed(); return x;
  }

  // Gesperrte Vorgänge. Stellt sich erst später heraus, dass etwas gesperrt ist, verschwindet auch der frühere Inhalt
  const shut = new Set(); function rewrite(d, f) { const c = load(d), L = c.L.map(f).filter(Boolean); if (L.length === c.L.length && L.every((x, i) => x === c.L[i])) return false; const p = file(d); fs.writeFileSync(p + '.neu', L.map((x) => JSON.stringify(x) + '\n').join(''), { mode: 0o600 }); fs.renameSync(p + '.neu', p); c.L = L; c.ids = new Set(L.map((x) => x.id)); c.torn = false; return true; }
  function lock(run) { if (shut.has(run)) return; shut.add(run); for (const d of days().slice(-8)) if (load(d).L.some((x) => x.run === run && !x.zu)) { rewrite(d, (x) => { if (x.run !== run || x.zu) return x; const { why, by, ...y } = x; return { ...y, say: x.kind === 'commit' ? x.say : artOf(x.kind), zu: true }; }); gone(d, run); } }
  for (const d of days().slice(-8)) for (const x of load(d).L) if (x.zu && x.run !== x.id && !x.sz) shut.add(x.run);
  // Löschen auf Wunsch der Leitung: ein Vorgang oder ein ganzer Tag, auch aus Kurzfassung und Tagesdatei
  function drop({ day: d, run }) {
    if (!isDay(d)) return { error: 'Diesen Tag gibt es nicht.' }; const weg = run ? load(d).L.filter((x) => x.run === run) : [...load(d).L]; if (!weg.length) return { error: 'Diesen Eintrag gibt es nicht mehr.' }; const ids = new Set(weg.map((x) => x.id)); if (run) { rewrite(d, (x) => (ids.has(x.id) ? null : x)); gone(d, run); write(d); } else { for (const f of [file(d), path.join(ROOT, `${d}.md`)]) fs.rmSync(f, { force: true }); gone(d); cache.delete(d); }
    let G = []; try { G = JSON.parse(fs.readFileSync(path.join(ROOT, 'geloescht.json'), 'utf8')); } catch {} fs.writeFileSync(path.join(ROOT, 'geloescht.json'), JSON.stringify([...new Set([...G, ...ids])].slice(-20000)), { mode: 0o600 }); for (const i of ids) dead.add(i); changed(); return { ok: true, ids: [...ids] };
  }
  const dead = new Set(); try { for (const i of JSON.parse(fs.readFileSync(path.join(ROOT, 'geloescht.json'), 'utf8'))) dead.add(i); } catch {} // damit Gelöschtes beim Einlesen nicht wiederkommt

  // Zu welchem Projekt gehört etwas? Bearbeitete Dateien zählen mehr als genannte Namen, die mehr als der Arbeitsordner
  const norm = (s) => ` ${String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
  function guess({ files = [], text = '', cwd = '' }) {
    const P = projects().filter((p) => p.name); const inP = (f) => P.filter((p) => p.path && (f === p.path || f.startsWith(p.path + '/'))).sort((a, b) => b.path.length - a.path.length)[0];
    const n = new Map(); for (const f of files) { const p = inP(f); if (p) n.set(p.name, (n.get(p.name) || 0) + 1); } if (n.size) return { p: [...n].sort((a, b) => b[1] - a[1])[0][0], pw: 3 };
    const t = norm(text), hit = P.map((p) => ({ p, k: norm(p.name) })).filter((x) => x.k.trim().length > 2 && t.includes(x.k)).filter((x, _, l) => !l.some((y) => y !== x && y.k.length > x.k.length && y.k.includes(x.k))).map((x) => ({ ...x, n: t.split(x.k).length - 1 })).sort((a, b) => b.n - a.n || b.k.length - a.k.length)[0]; if (hit) return { p: hit.p.name, pw: 2 };
    const c = cwd && inP(cwd); return c ? { p: c.name, pw: 1 } : {};
  }

  // Ein Vorgang ist ein Auftrag mit allem, was daraus folgt. Er steht im Tagesprotokoll in einer Zeile
  // Worum es wirklich ging, steht im Text: Der Bericht ordnet einen Vorgang danach ein. Das zählt mehr als Datei oder Ordner
  function place(d, run, p) { if (rewrite(d, (x) => (x.run === run && !x.zu && (x.p !== p || x.pw !== 5) ? { ...x, p, pw: 5 } : x))) changed(); }
  // Entscheidungen des Tages für ein Projekt, wie der Bericht sie zuletzt festhält. Kennung „n:“; was eine Kraft im selben Vorgang selbst gemeldet hat, geht vor
  function decide(d, p, l, may = () => true) { const own = (x) => x.id.startsWith('n:'), runs = new Set(l.map((y) => y.run)); if (load(d).L.some((x) => own(x) && (x.p === p || runs.has(x.run)))) rewrite(d, (x) => (own(x) && (x.p === p || runs.has(x.run)) ? null : x)); l.forEach((y) => { const G = load(d).L.filter((x) => x.run === y.run); if (!G.length || shut.has(y.run) || G.some((x) => x.kind === 'entschieden' && !own(x) && !x.lead)) return; const z = G.findLast((x) => x.kind === 'ergebnis' && x.whoN) || G.findLast((x) => x.whoN && !x.lead) || G.at(-1); if (!y.pin && !may(y, z)) return; add({ id: `n:${y.run}:${G.filter(own).length}`, t: z.t, kind: 'entschieden', who: z.who, whoN: z.whoN, p, pw: 5, say: y.t, why: y.why, by: y.wer, run: y.run }); }); changed(); }
  // Berichtigt die Leitung eine Entscheidung am selben Tag, steht auch im Protokoll der neue Wortlaut; ohne Text fällt sie dort weg
  const reword = (d, alt, neu, why) => rewrite(d, (x) => { if (x.kind !== 'entschieden' || x.lead || x.zu || x.say !== alt) return x; if (!neu) return null; const { why: _, ...y } = x; return { ...y, say: neu, ...(why ? { why } : {}) }; });
  // Gibt es einen Bericht, zählen seine Entscheidungen und die von Kräften gemeldeten; ein bloßes Ja auf eine Rückfrage steht dann im Text
  const entschieden = (x, B) => x.kind === 'entschieden' && (!B.over || x.id.startsWith('n:') || !x.lead);
  const decisions = (d, p) => group(load(d).L).filter((g) => g.p === p).flatMap((g) => g.l).filter((x) => x.kind === 'entschieden' && !x.lead && !x.zu).sort((a, b) => a.t - b.t);
  function group(L) {
    const M = new Map(); for (const x of L) { if (!M.has(x.run)) M.set(x.run, []); M.get(x.run).push(x); }
    return [...M].map(([run, l]) => { const best = l.filter((x) => x.p).sort((a, b) => b.pw - a.pw || b.t - a.t)[0]; return { run, l, p: best?.p || SONST }; });
  }
  const names = (l) => [...new Map(l.flatMap((x) => [[x.who, x.whoN], [x.to, x.toN]]).filter(([k, n]) => k && n)).entries()].map(([key, name]) => ({ key, name }));
  const slim = (x) => ({ id: x.id, t: x.t, kind: x.kind, say: x.say, who: x.who, whoN: x.whoN, by: x.by, lead: x.lead, why: x.why, ref: x.ref, run: x.run, at: x.at?.slice(0, 3), nat: x.at?.length || 0, ...(x.zu ? { zu: true } : {}) });
  function day(d) {
    if (!isDay(d)) return { error: 'Diesen Tag gibt es nicht.' }; const L = load(d).L, B = report(d), gilt = (x) => entschieden(x, B), title = new Map(Object.entries(B.titles)), P = new Map(), of = (n) => { if (!P.has(n)) P.set(n, { name: n, decided: [], done: [], open: [], other: [], n: 0, band: {}, zu: { n: 0, done: 0 } }); return P.get(n); };
    for (const g of group(L)) {
      const p = of(g.p); p.n += g.l.length; if (g.l.every((x) => x.zu && x.kind !== 'commit')) { if (g.l.some((x) => x.kind === 'ergebnis')) p.zu.done++; p.zu.n++; } for (const x of g.l) { const s = new Date(x.t), k = s.getHours() * 4 + Math.floor(s.getMinutes() / 15), b = (p.band[k] ||= { n: 0, e: 0 }); b.n++; if (gilt(x)) b.e++; }
      for (const x of g.l) if (gilt(x)) p.decided.push(slim(x)); else if (x.kind === 'offen') p.open.push(slim(x));
      const fin = g.l.filter((x) => x.kind === 'ergebnis' || x.kind === 'commit'), res = g.l.findLast((x) => x.kind === 'ergebnis' && !x.zu) || g.l.findLast((x) => x.kind === 'commit') || fin.at(-1), shut_ = g.l.every((x) => x.zu && x.kind !== 'commit'), rest = shut_ ? [] : g.l.filter((x) => !['entschieden', 'offen', 'wissen'].includes(x.kind));
      const at = [...new Set(g.l.flatMap((x) => x.at || []))]; if (fin.length && !shut_) p.done.push({ ...slim(res), say: title.get(g.run) || res.say, t: g.l[0].t, end: g.l.at(-1).t, n: g.l.length, who: names(g.l.filter((x) => x.kind !== 'auftrag' || !x.who)), at: at.slice(0, 3), nat: at.length, commits: g.l.filter((x) => x.kind === 'commit').length });
      else if (rest.length) p.other.push({ ...slim(rest[0]), say: title.get(g.run) || rest[0].say, end: g.l.at(-1).t, n: g.l.length, who: names(g.l) });
    }
    const list = [...P.values()].sort((a, b) => (a.name === SONST) - (b.name === SONST) || !!b.open.length - !!a.open.length || !!b.decided.length - !!a.decided.length || b.n - a.n), dept = new Map(projects().map((p) => [p.name, p.dept]));
    for (const p of list) { p.dept = dept.get(p.name) || null; p.line = B.sections.find((x) => x.name === p.name)?.line || ''; p.done.sort((a, b) => b.commits - a.commits || b.n - a.n); }
    const cited = new Set([...B.sections.flatMap((s) => [...s.paras, ...s.open].flatMap((x) => x.runs))]), runs = {}; for (const g of group(L)) if (cited.has(g.run)) { const at = [...new Set(g.l.flatMap((x) => x.at || []))]; runs[g.run] = { id: g.l[0].id, t: g.l[0].t, end: g.l.at(-1).t, who: names(g.l.filter((x) => x.kind !== 'auftrag' || !x.who)).filter((x) => x.key).map((x) => x.name), at: at.slice(0, 12), nat: at.length, lead: g.l.some((x) => x.lead) }; }
    return { ok: true, runs, day: d, today: d === dayOf(now()), now: now(), n: L.length, projects: list, people: names(L), counts: { decided: list.reduce((a, p) => a + p.decided.length, 0), done: list.reduce((a, p) => a + p.done.length + p.zu.done, 0), open: B.over ? B.sections.reduce((a, s) => a + s.open.length, 0) : list.reduce((a, p) => a + p.open.length, 0) }, report: { ...B, titles: undefined, fresh: !B.stale && (B.upto >= (L.at(-1)?.t || 0) )} };
  }
  const find = (d, id) => load(d).L.find((x) => x.id === id);
  // Stellen eines Vorgangs: Dateien und Commits, mit dem Hinweis, ob es sie noch gibt
  function places({ day: d, id }) { if (!isDay(d)) return { error: 'Diesen Tag gibt es nicht.' }; const x = find(d, id); if (!x) return { error: 'Diesen Eintrag gibt es nicht mehr.' }; const l = load(d).L.filter((e) => e.run === x.run); return { ok: true, list: [...new Set([...(x.at || []), ...l.flatMap((e) => e.at || [])])].slice(0, 80).map((f) => (/^\//.test(f) ? { f, there: fs.existsSync(f) } : { f, commit: true })) }; }
  // Suche über alle Tage, neueste zuerst; hört auf, sobald genug gefunden ist
  function search({ q = '', p = '', who = '', kind = '', n = 40, before = 0 } = {}) {
    const w = norm(q).trim().split(' ').filter(Boolean), out = []; if (!w.length && !p && !who && !kind) return { ok: true, list: [] };
    for (const d of days().reverse()) {
      if (before && d > dayOf(before)) continue; const G = p ? new Map(group(load(d).L).map((g) => [g.run, g.p])) : null;
      for (const x of [...load(d).L].reverse()) { if (before && x.t >= before) continue; if (kind && x.kind !== kind || who && x.who !== who && x.to !== who || G && G.get(x.run) !== p) continue; if (w.length) { const h = norm(`${x.say} ${x.why || ''} ${x.whoN} ${x.toN || ''} ${x.p || ''} ${(x.at || []).join(' ')}`); if (!w.every((y) => h.includes(y))) continue; } out.push({ ...slim(x), day: d, p: x.p }); if (out.length > n) return { ok: true, list: out.slice(0, n), more: true }; }
    }
    return { ok: true, list: out };
  }

  // ---------- Git: was wirklich eingebaut wurde. Nur lesen ----------
  const git = (cwd, ...a) => new Promise((ok) => execFile('git', ['--no-optional-locks', '-C', cwd, ...a], { timeout: 15000, maxBuffer: 8e6, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }, (e, out) => ok(e ? '' : String(out))));
  let gitAt = 0, gitRun = null;
  function commits(since, whoAt = () => null, level = () => 'voll') {
    return gitRun ||= (async () => {
      const tops = new Map(); for (const p of projects()) if (p.path && fs.existsSync(p.path)) { const top = (await git(p.path, 'rev-parse', '--show-toplevel')).trim(); if (top && top !== process.env.HOME) tops.set(top, [...(tops.get(top) || []), p]); }
      let n = 0; for (const [top] of tops) {
        const me = (await git(top, 'config', 'user.email')).trim(); if (!me) continue; const out = await git(top, 'log', '--branches', '--no-merges', `--since=${new Date(since).toISOString()}`, `--author=${me.replace(/[[\]\\.*^$]/g, '\\$&')}`, '--name-only', '--format=%x01%H%x02%ct%x02%s%x02%b%x03');
        for (const c of out.split('\x01').slice(1)) { const [h, files = ''] = c.split('\x03'), [sha, ct, s, b = ''] = h.split('\x02'), t = +ct * 1000; if (!t || t < since) continue; const f = files.trim().split('\n').filter(Boolean).map((x) => path.join(top, x)), g = guess({ files: f, text: s, cwd: top }), w = whoAt(t, top) || {}, lv = level({ p: g.p || '', files: f, cwd: top }); if (lv === 'aus') continue; if (add({ soft: lv === 'zeit', id: `git-${sha.slice(0, 16)}`, t, kind: 'commit', who: w.key, whoN: w.name || '', run: w.run, say: s, text: `${s}\n\n${b.replace(/^Co-Authored-By:.*$/gim, '').trim()}`.trim(), at: [`${sha.slice(0, 10)} in ${path.basename(top)}`, ...f], ...g })) n++; }
      } gitAt = Date.now(); return n;
    })().catch((e) => { console.error('chronik git', e.message); return 0; }).finally(() => { gitRun = null; });
  }

  // Das lesbare Tagesprotokoll als Datei
  function text(d) {
    const x = day(d); if (!x.ok) return ''; const who = (l) => (Array.isArray(l) ? l.map((w) => w.name).join(', ') : ''), row = (y) => `- ${hm(y.t)} ${y.say}${y.why ? ` Grund: ${y.why}` : ''} (${[Array.isArray(y.who) ? who(y.who) : y.lead ? 'Leitung' : y.whoN, ...(y.at || []).map((a) => `\`${a}\``)].filter(Boolean).join(', ')}) [${y.id.slice(0, 12)}]`, sec = (t, l) => (l.length ? `\n### ${t}\n\n${l.map(row).join('\n')}\n` : '');
    return `# Tagesprotokoll ${new Date(d + 'T12:00').toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}\n\n${x.counts.decided} entschieden, ${x.counts.done} umgesetzt, ${x.counts.open} offen, ${x.people.length} Beteiligte\n\n${x.report.over ? `${x.report.over.t}\n${x.report.sections.map((s) => `\n## ${s.name}\n\n${s.paras.map((y) => (y.e ? `> ${y.t}` : `${y.t}${y.fix ? ' (von der Leitung berichtigt)' : ''}`)).join('\n\n')}\n${s.open.length ? `\nOffen:\n${s.open.map((y) => `- ${y.t}`).join('\n')}\n` : ''}`).join('')}\n# Einzelne Vorgänge\n` : ''}${x.projects.map((p) => `\n## ${p.name}\n${p.line ? `\n${p.line}\n` : ''}${sec('Offen', p.open)}${sec('Entschieden', p.decided)}${sec('Umgesetzt', p.done)}${sec('Sonstiges', p.other)}${p.zu.n ? `\n${p.zu.done} erledigt. Hier steht nur das Ergebnis.\n` : ''}`).join('')}\nKennungen in eckigen Klammern verweisen auf den Eintrag in ${d}.jsonl.\n`;
  }
  const write = (d) => { const f = path.join(ROOT, `${d}.md`); fs.writeFileSync(f + '.neu', text(d), { mode: 0o600 }); fs.renameSync(f + '.neu', f); return f; };
  const list = () => days().map((d) => { const L = load(d).L; return { day: d, n: L.length, e: L.filter((x) => entschieden(x, report(d))).length, sum: report(d).state === 'fertig' }; });
  const brief = () => { const l = days().slice(-4).map((d) => [d, report(d)]).filter(([, s]) => s.over); return l.length ? `\n## Chronik der letzten Tage\n${l.map(([d, s]) => `- ${d}: ${s.over.t}`).join('\n')}\n` : ''; };
  return { ROOT, drop, place, decide, decisions, reword, lock, locked: (run) => shut.has(run), add, day, days, list, places, search, guess, commits, text, write, brief, find, gitAt: () => gitAt, dayOf, group: (d) => group(load(d).L) };
};
Object.assign(module.exports, { dayOf, HEIKEL, TALK, SONST });
