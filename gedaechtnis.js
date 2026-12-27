// termdeck – Gedächtnis der Firma: verbindet Nachrichtenbuch, Chronik (chronik.js), Teamwissen (notizen.js) und Sperren (sperre.js).
// Alles, was im Team geschieht, läuft hier durch. Eingetragen wird automatisch, niemand muss daran denken.
const fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const HOUR = 36e5, { SONST } = require('./chronik.js');
module.exports = function gedaechtnis({ dir, home, S, agents, book, know, deptChain, outside, expand, nameOf, dirs = () => [], tell = null, backup = null, claudeDir = '', log = () => {}, changed = () => {}, now = () => Date.now(), live = true }) {
  const root = path.join(dir, 'chronik'); fs.mkdirSync(root, { recursive: true, mode: 0o700 });
  const projects = () => S().depts.flatMap((d) => (d.projects || []).map((p) => ({ name: p.name, path: expand(p.path), dept: d.id, depts: deptChain(d.id) }))), deptsOf = (k) => deptChain(S().people[k]?.dept);
  const sp = require('./sperre.js')({ file: path.join(root, 'regeln.json'), projects, outside, deptsOf, home });
  const once = new Map(); // Wortlaut aus dem Rückblick, nur im Arbeitsspeicher und nur bis zur Kurzfassung
  const memory = () => { const o = []; for (const p of projects()) { if (!p.path || sp.level({ p: p.name }) !== 'voll') continue; const f = path.join(claudeDir, 'projects', p.path.replace(/[^A-Za-z0-9]/g, '-'), 'memory'); try { const n = fs.readdirSync(f).filter((x) => x.endsWith('.md') && x !== 'MEMORY.md').length; if (n) o.push({ p: p.name, file: path.join(f, 'MEMORY.md'), n }); } catch {} } return o; };
  const notes = require('./notizen.js')({ dir, heikel: sp.heikel, projects: () => projects().filter((p) => sp.level({ p: p.name }) === 'voll'), memory, me: () => S().settings.me || 'der Leitung', changed, now });
  let rep = null; const chr = require('./chronik.js')({ dir, thema: sp.thema, projects, changed, now, report: (d) => rep?.get(d) || { state: 'keine', sections: [], titles: {}, upto: 0 }, gone: (d, run) => rep?.drop(d, run) });
  rep = require('./bericht.js')({ dir, chr, tell, changed, now, HEIKEL: require('./chronik.js').HEIKEL, people: () => Object.values(S().people).map((p) => p.name).filter(Boolean), boss: () => S().settings.me || 'Leitung', names: () => projects().map((p) => p.name).filter((n) => sp.level({ p: n }) === 'voll'), wording: (id) => { const x = book.get(id).item; return x ? x.text || x.say : once.get(id) || null; }, thema: sp.thema, heikel: sp.heikel, may: (day, p) => { const q = p === SONST ? null : p, used = new Set(); notes.retract(day, q); return (x, from) => { if (from.zu || sp.level({ p: q || '', key: from.who, text: `${x.t} ${x.why}` }) !== 'voll' || notes.all().some((y) => y.gone && y.ev?.auto && y.ev.d === day && y.text === x.t)) return false; const r = notes.learn({ art: 'e', text: x.t, why: x.why, wer: x.wer, p: q, by: from.whoN || '', key: from.who || null, ev: { d: day, id: from.id, run: x.run, auto: true }, soft: true }), y = r.item; if (!r.ok || used.has(y.id) || (r.again && !(y.ev?.auto && y.ev.d === day && (y.p || null) === q))) return false; used.add(y.id); return true; }; }, learned: (x) => { if (!x.from.zu && x.p !== SONST && sp.level({ p: x.p || '', key: x.from.who, text: `${x.text} ${x.why}` }) === 'voll') notes.learn({ art: x.art, text: x.text, why: x.why, p: x.p, by: x.from.whoN || '', key: x.from.who || null, ev: { d: x.day, id: x.from.id, run: x.run }, soft: true }); } });
  const lastP = new Map(), taint = new Set(); // letztes Projekt einer Kraft; wer gerade etwas aus einem gesperrten Bereich bekommen hat

  const reach = (key) => dirs(key).filter(Boolean);
  // Ein Eintrag aus dem Nachrichtenbuch wird zum Ereignis der Chronik
  const KIND = { start: 'auftrag', fertig: 'ergebnis' };
  function enter(x, old) {
    if (x.kind === 'ende' || x.kind === 'thema') return; const kind = KIND[x.kind] || x.kind, key = kind === 'auftrag' ? x.to : x.from || x.to, a = agents.get(key), t = a?.tail, text = `${x.say || ''}\n${x.text || ''}`;
    const F = !old && kind === 'ergebnis' ? t?.files || [] : [], edits = [...new Set(F.filter((f) => f.f && !f.r).map((f) => f.f))], cwd = a?.cwd || a?.startCwd || S().asleep[key]?.cwd || '';
    if (kind === 'auftrag' && !x.by) taint.delete(key);
    let g = chr.guess({ files: edits, text, cwd }); if (!g.p && lastP.has(key)) g = { p: lastP.get(key), pw: 1 }; if (g.p) lastP.set(key, g.p);
    const lv = sp.level({ p: g.p || '', key, keys: [x.from, x.to], files: F.filter((f) => f.f).map((f) => f.f), cmds: F.filter((f) => f.c), reach: reach(key), cwd, text, kind }); if (lv === 'aus') { if (x.run) chr.lock(x.run); if (x.to && x.from) taint.add(x.to); return; }
    const from = lv === 'zeit', run = x.run, shut = from || chr.locked(run), soft = !shut && (taint.has(key) || !g.p); if ((shut || soft && taint.has(key)) && x.from && x.to) taint.add(x.to);
    const who = kind === 'auftrag' ? null : x.from, lead = kind === 'auftrag' && !x.by;
    const e = { id: x.id, t: x.t, kind, who, whoN: who ? x.names?.[0] || nameOf(who) : '', to: x.to || null, toN: x.to ? x.names?.[1] || nameOf(x.to) : '', ...g, say: x.say, run, at: from ? [] : edits, by: x.by, lead, zu: from, soft };
    chr.add(e); const m = lead && !from && !soft && /^\s*([\s\S]{1,300}?)\s*\(Antwort auf deine Frage: [„"]([\s\S]+?)[“"]\)\s*$/.exec(x.text || x.say); // ein Klick der Leitung auf eine Rückfrage ist eine Entscheidung
    if (m) chr.add({ ...e, id: `${x.id}-e`, t: x.t + 1, kind: 'entschieden', who: null, whoN: '', to: null, say: `${m[1].replace(/[.!]$/, '')}: ${m[2]}`, at: [] });
  }
  // Merkzeilen aus der Antwort einer Kraft
  function learn(a) {
    const p = S().people[a.key], l = (a.tail?.notes || []).filter((x) => x.t > (p.noteAt || boot)); if (!l.length) return; p.noteAt = Math.max(...l.map((x) => x.t));
    const run = book.cur(a.key), cwd = a.cwd || a.startCwd || '', edits = (a.tail.files || []).filter((f) => f.f && !f.r).map((f) => f.f); let blocked = 0, n = 0;
    for (const x of l) {
      let g = chr.guess({ text: x.text, cwd: '' }); if (!g.p) g = chr.guess({ files: edits, cwd }); if (!g.p && lastP.has(a.key)) g = { p: lastP.get(a.key), pw: 1 };
      const lv = sp.level({ p: g.p || '', key: a.key, files: (a.tail.files || []).filter((f) => f.f).map((f) => f.f), cmds: (a.tail.files || []).filter((f) => f.c), reach: reach(a.key), cwd, text: `${x.text} ${x.why || ''}` });
      if (outside(a.key)) { if (x.art === 'w' && !run) know.idea({ scope: a.dept, text: x.text, by: a.name }); blocked++; continue; } if (lv !== 'voll' || taint.has(a.key) || run && chr.locked(run)) { blocked++; continue; }
      const t = Date.now(), id = `m-${a.key.slice(0, 8)}-${x.t}-${n++}`, kind = { w: 'wissen', e: 'entschieden', x: 'hinweis', o: 'offen' }[x.art], ev = { d: chr.dayOf(t), id };
      const r = x.art === 'x' ? notes.stale({ id: x.id, text: x.text, by: a.name, key: a.key, ev }) : x.art === 'o' ? { ok: true } : notes.learn({ art: x.art, id: x.id, text: x.text, why: x.why, p: g.p, by: a.name, key: a.key, ev });
      if (r.ok) chr.add({ id, t, kind, who: a.key, whoN: a.name, ...g, say: x.art === 'x' ? `Gilt nicht mehr: ${r.item.text}` : x.text, why: x.art === 'x' ? x.text : x.why, run, ref: r.item?.id });
    }
    if (blocked) log('know', `${a.name}: ${blocked === 1 ? 'Ein Eintrag wurde' : `${blocked} Einträge wurden`} nicht ins Teamwissen übernommen, der Bereich ist gesperrt.`, a.key); changed();
  }
  const boot = now();

  // Einmal: was schon da ist, übernehmen. Zuerst das Nachrichtenbuch, dann ältere Sitzungen von Claude Code
  const FLAG = path.join(root, 'rueckblick.json'); let back = null; try { back = JSON.parse(fs.readFileSync(FLAG, 'utf8')); } catch {}
  let reading = false; const later = []; for (const d of book.days().slice(back ? -2 : -200)) for (const x of book.on(d)) enter(x, true); // doppelte Kennungen fallen von selbst weg
  function lookback() {
    if (back || reading || !live || !claudeDir) return Promise.resolve(); reading = true; const first = book.on(book.days()[0] || '')[0]?.t || now(), G = new Map(); let rest = '', n = 0;
    return new Promise((done) => {
      const p = spawn(process.execPath, [path.join(__dirname, 'rueckblick.js'), path.join(claudeDir, 'projects'), String(now() - 90 * 24 * HOUR)], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, stdio: ['ignore', 'pipe', 'ignore'] }); child = p;
      p.stdout.setEncoding('utf8'); p.stdout.on('data', (d) => { rest += d; const l = rest.split('\n'); rest = l.pop(); for (const x of l) try { const e = JSON.parse(x); if (e.t < first) { if (!G.has(e.run)) G.set(e.run, []); G.get(e.run).push(e); } } catch {} });
      p.on('error', () => { reading = false; done(); }); p.on('exit', (code) => { child = null; if (code) { reading = false; return done(); } const l = [...G.values()].sort((a, b) => a[0].t - b[0].t); let i = 0;
        const step = () => { for (const end = Date.now() + 12; i < l.length && Date.now() < end; i++) { const q = l[i], key = q[0].key, P = S().people[key], text = q.map((x) => x.text).join('\n'), files = q.flatMap((x) => x.files || []), cwd = q[0].cwd || ''; const g = chr.guess({ files, text, cwd }), lv = sp.level({ p: g.p || '', key: P ? key : null, files, cwd, text }); if (lv === 'aus') continue; const zu = lv === 'zeit', whoN = P?.name || 'Frühere Sitzung'; for (const x of q) { const o = x.kind === 'auftrag'; if (!zu && x.t > now() - 4 * 24 * HOUR) once.set(x.id, x.text.slice(0, 1300)); if (chr.add({ id: x.id, t: x.t, kind: x.kind, who: o ? null : key, whoN: o ? '' : whoN, to: o ? key : null, toN: o ? whoN : '', ...g, text: x.text, run: x.run, at: zu ? [] : files.length && !o ? files : [], lead: o, zu, soft: !zu && !g.p })) n++; } }
          if (i < l.length) return void setTimeout(step, 25); back = { at: now(), n }; fs.writeFileSync(FLAG, JSON.stringify(back), { mode: 0o600 }); reading = false; log('know', `Chronik: ${n} frühere Aufträge und Ergebnisse übernommen.`, null); changed(); done(); }; step(); });
    });
  }
  let noteAt = now() - HOUR / 2, evening = ''; const tries = new Map();
  const sich = backup ? require('./sicherung.js')({ dir, ...backup, now }) : null;
  let child = null, off = false, closing = null;
  // Wer hat eingebaut? Die Kraft, die zu der Zeit an diesem Projekt saß
  const whoAt = (t, top) => { const d = chr.dayOf(t), l = chr.group(d).filter((g) => g.l[0].t <= t + 6e4 && g.l.at(-1).t >= t - 6e4 && g.l.some((x) => (x.at || []).some((f) => f.startsWith(top + '/')) || projects().some((p) => p.name === x.p && (p.path === top || p.path.startsWith(top + '/'))))); if (l.length !== 1) return null; const x = l[0].l.find((y) => y.who) || l[0].l.find((y) => y.to); return x ? { key: x.who || x.to, name: x.who ? x.whoN : x.toN, run: l[0].run } : null; };
  async function beat() {
    if (off || closing) return closing; closing = (async () => { if (sich && (sich.due() || now() - (sich.status().at || 0) > 6 * HOUR)) await sich.run(); await lookback(); if (off) return; if (Date.now() - (chr.gitAt() || 0) > 9 * 6e4) await chr.commits(Math.max((chr.gitAt() || now() - 40 * 24 * HOUR) - 2 * HOUR, 0), whoAt, (e) => sp.level(e)); if (tell && live && sp.rules().auto) { const heute = chr.dayOf(now()), h = new Date(now()).getHours(); for (const d of chr.days().filter((x) => x < heute).slice(-2)) if (!off && !rep.get(d).done && (tries.get(d) || 0) < 3) { tries.set(d, (tries.get(d) || 0) + 1); await rep.write(d, { close: true }); } // gestern und vorgestern abschließen; ältere Tage auf Wunsch
      if (!off && now() - noteAt > HOUR) { noteAt = now(); await rep.notes(heute); } if (!off && h >= 19 && evening !== heute) { evening = heute; await rep.write(heute); } } for (const d of chr.days().slice(-2)) chr.write(d); })().catch((e) => console.error('chronik', e)).finally(() => { closing = null; }); return closing;
  }
  // Früher gesammelte Vorschläge: Vom Team selbst Geprüftes gilt jetzt gleich, der Rest wartet weiter auf ein Ja
  { const byN = (n) => Object.entries(S().people).find(([, p]) => p.name === n)?.[0]; for (const x of [...know.all().ideas]) { const k = byN(x.by); if (!k || outside(k)) continue; const g = chr.guess({ text: x.text }); if (sp.level({ p: g.p || '', key: k, text: x.text }) !== 'voll') continue; notes.learn({ text: x.text, p: g.p || null, by: x.by, key: k, soft: true }); know.moved(x.id); } }
  notes.write(); const T = []; if (live) { T.push(setTimeout(beat, 20000), setInterval(beat, 10 * 6e4)); T.forEach((t) => t.unref?.()); }
  // Welche Projekte gehören zu einer Kraft? Danach richtet sich, was sie an Wissen mitbekommt
  const mine = (key, dirs) => [...new Set(dirs.filter(Boolean).flatMap((d) => projects().filter((p) => p.path && (d === p.path || d.startsWith(p.path + '/') || p.path.startsWith(d + '/'))).map((p) => p.name)))].filter((n) => sp.level({ p: n }) === 'voll');
  const guide = (key, dirs) => (outside(key) || sp.level({ key }) !== 'voll' ? '' : `${notes.guide(mine(key, dirs))}${(() => { const z = sp.rules().zeit.filter((x) => !/^[~/]/.test(x)); return z.length ? `\n\nGesperrte Bereiche: ${z.join(', ')}. Dazu keine solchen Zeilen, auch nicht umschrieben.` : ''; })()}`);
  const ops = {
    chronik: () => ({ ok: true, today: chr.dayOf(now()), days: chr.list(), projects: projects().map((p) => ({ name: p.name, dept: p.dept, level: sp.level({ p: p.name }) })).filter((p) => p.level !== 'aus'), rules: sp.rules(), all: [...new Set([...projects().map((p) => p.name), ...S().depts.map((d) => d.name)])], reading, back, open: notes.open().length, file: root }),
    'chronik-day': ({ day }) => chr.day(day), 'chronik-places': (o) => chr.places(o), 'chronik-search': (o) => ({ ...chr.search({ ...o, n: Math.min(100, +o.n || 40) }), notes: o.q ? notes.list().filter((x) => { const h = `${x.text} ${x.why || ''} ${x.p || ''}`.toLowerCase(); return (!o.p || x.p === o.p) && String(o.q).toLowerCase().split(/\s+/).filter(Boolean).every((w) => h.includes(w)); }).slice(0, 40) : [] }),
    'chronik-sum': ({ day }) => (/^\d{4}-\d\d-\d\d$/.test(day || '') ? rep.write(day, { close: day < chr.dayOf(now()) }).then((r) => { if (r.ok) chr.write(day); return r; }) : { error: 'Diesen Tag gibt es nicht.' }), 'chronik-mails': ({ run }) => (chr.locked(run) ? { ok: true, zu: true, items: [] } : { ok: true, items: book.full(run).items.map((x) => ({ id: x.id, t: x.t, kind: x.kind, names: x.names, from: x.from, to: x.to, by: x.by, say: x.say, text: (x.text || '').slice(0, 6000) })) }), 'chronik-file': ({ day }) => { if (!/^\d{4}-\d\d-\d\d$/.test(day || '')) return { error: 'Diesen Tag gibt es nicht.' }; return { ok: true, file: chr.write(day) }; },
    'chronik-drop': ({ day, run }) => { const r = chr.drop({ day, run }); if (r.ok) { book.drop(r.ids); notes.unlink(r.ids); } return r; },
    'chronik-rules': (x) => { const r = sp.set(x); notes.write(); changed(); return r; },
    'chronik-place': ({ day, id, f }) => { const x = chr.places({ day, id }); return x.ok && x.list.some((y) => y.f === f && y.there) ? { ok: true, file: f } : { error: 'Diese Stelle gibt es nicht mehr.' }; },
    backup: () => (sich ? { ok: true, ...sich.status(), list: sich.list() } : { ok: true, days: 0, last: '', list: [] }), 'backup-key': () => (sich ? sich.show() : { error: 'Hier gibt es keine Sicherung.' }), 'backup-key-set': ({ key }) => (sich ? sich.setKey(key) : { error: 'Hier gibt es keine Sicherung.' }), 'backup-run': () => (sich ? sich.run() : { error: 'Hier gibt es keine Sicherung.' }), 'backup-restore': ({ day }) => (sich ? sich.restore({ day }) : { error: 'Hier gibt es keine Sicherung.' }),
    notes: () => ({ ok: true, chef: know.all().items.map((x) => ({ text: x.text, at: x.at, changed: x.changed, where: know.nameOf(x.scope) })), list: notes.list(), file: notes.INDEX }), 'note-do': (o) => notes.act(o), 'note-add': ({ text, why, p, art }) => { if (String(text || '').trim().length < 12) return { error: 'Schreib bitte einen ganzen Satz.' }; const r = notes.learn({ art: art === 'e' ? 'e' : 'w', text, why, p: p || null, by: S().settings.me || 'Leitung', lead: true }); if (r.ok) notes.act({ id: r.item.id, do: 'gilt' }); return r; },
  };
  return { enter, learn, notes, chr, rep, sp, beat, guide, mine, ops, brief: () => chr.brief() + notes.brief(), news: (key, dirs, since) => (outside(key) || sp.level({ key }) !== 'voll' ? '' : notes.news(mine(key, dirs), since, key)), stop: () => { off = true; T.forEach(clearTimeout); try { child?.kill(); } catch {} } };
};
