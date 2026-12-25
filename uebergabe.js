// termdeck – Übergabe an Menschen mit eigenem TermDeck: offene Punkte sammeln, gebündelt als E-Mail mit Übergabe-Datei
// verschicken und die Datei der anderen Seite einlesen. Nichts geht ohne ausdrückliches Abschicken hinaus, und
// eingelesene Punkte landen nur auf der Aufgabenliste: Kein Agent beginnt von selbst damit.
const fs = require('fs'), path = require('path'), os = require('os');
const { execFile } = require('child_process');
const FORMAT = 'termdeck-uebergabe', EXT = '.termdeck', MAX = 2e6;
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// Verdacht auf Inhalte, die nicht in eine E-Mail gehören. Nur eine Hilfe, kein Ersatz für das Durchlesen
const RISKS = [
  ['Zugangsdaten', /-----BEGIN [A-Z ]*PRIVATE KEY|\b(?:sk-|ghp_|gho_|glpat-|xox[abp]-|AKIA)[\w-]{12,}|\b(?:passwor[td]|kennwort|passwd|api[-_ ]?key|secret|token)\b["']?\s*(?:[:=]|ist|lautet)\s*["']?[^\s"',;]{4,}/i],
  ['Patientendaten', /\b[A-Z]\d{9}\b|\bgeb(?:oren|\.)?(?:\s+am)?:?\s*\d{1,2}\.\s?\d{1,2}\.\s?\d{2,4}|\bgeburtsdatum\b\W{0,3}\d|\bversichertennummer\b\W{0,3}\w*\d/i],
  ['Bankverbindung', /\b[A-Z]{2}\d{2}(?:\s?[\dA-Z]{4}){3,7}\b/],
];
const risks = (t) => RISKS.filter(([, r]) => r.test(String(t || ''))).map(([n]) => n);

const git = (cwd, ...a) => new Promise((ok) => execFile('git', ['-C', cwd, ...a], { timeout: 4000, maxBuffer: 4e6, env: { ...process.env, GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' } }, (e, out) => ok(e ? null : String(out).trim())));
async function repo(cwd) {
  if (!cwd) return null; const b = await git(cwd, 'rev-parse', '--abbrev-ref', 'HEAD'); if (!b || b === 'HEAD') return null;
  const [up, dirty] = await Promise.all([git(cwd, 'rev-list', '--count', '@{upstream}..HEAD'), git(cwd, 'status', '--porcelain', '--untracked-files=normal')]);
  return { branch: b, ahead: up === null ? -1 : +up, dirty: dirty ? dirty.split('\n').length : 0 };
}
const gitNote = (r) => (!r ? '' : [r.ahead < 0 ? `Der Branch ${r.branch} ist noch nicht hochgeladen.` : r.ahead ? `Im Branch ${r.branch} ${r.ahead === 1 ? 'ist 1 Commit' : `sind ${r.ahead} Commits`} noch nicht hochgeladen.` : '', r.dirty ? `${r.dirty === 1 ? '1 Datei ist' : `${r.dirty} Dateien sind`} geändert, aber nicht eingecheckt.` : ''].filter(Boolean).join(' '));

module.exports = function uebergabe({ S, dir, uid, clip, safeText, agents, byName, work, openItems, humanAnswer, people, meetingTasks, mail, deck, openUrl, reveal, save, publish, log }) {
  const human = (key) => S.people[key]?.human && S.people[key], OUT = path.join(dir, 'uebergaben');
  const clean = (s, n) => safeText(s).replaceAll(os.homedir(), '~').trim().slice(0, n);
  const first = (n) => String(n || '').trim().split(/\s+/)[0].toLowerCase();
  const findPerson = (n) => { const a = byName(n); if (a && human(a.key)) return a.key; const l = Object.entries(S.people).filter(([, p]) => p.human && first(p.name) === first(n)); return l.length === 1 ? l[0][0] : null; };
  const mine = (key) => S.tasks.filter((t) => t.source?.hand === key);

  // Alles, was für diese Person zum Abschicken bereitliegt
  function rows(key) {
    const p = human(key), out = []; if (!p) return out;
    for (const x of openItems(p)) {
      if (!x.sent) out.push({ k: `p:${x.id}`, kind: 'punkt', id: x.id, text: x.text, state: x.material || '', project: x.project || '', branch: x.branch || '', source: x.source || '', cwd: x.cwd });
      else x.thread.forEach((y, i) => { if (!y.me && !y.out) out.push({ k: `r:${x.id}:${i}`, kind: 'auskunft', id: x.id, i, title: x.text, text: y.text }); });
    }
    for (const t of mine(key)) {
      const h = t.hand || {}; (h.thread || []).forEach((y, i) => { if (y.me && !y.out) out.push({ k: `f:${t.id}:${i}`, kind: 'frage', id: t.id, i, title: t.title, text: y.text }); });
      if ((t.status === 'done' || (t.status === 'review' && deck(key))) && !h.back) out.push({ k: `a:${t.id}`, kind: h.no ? 'nein' : 'fertig', id: t.id, title: t.title, text: h.no || t.full || t.result || 'Erledigt.' });
    }
    return out;
  }
  const HEAD = { punkt: 'Offene Punkte', auskunft: 'Antworten auf deine Rückfragen', frage: 'Rückfragen zu deinen Punkten', fertig: 'Erledigt', nein: 'Kann ich nicht übernehmen' };
  function letter(p, l, me, note) {
    const t = [`Hallo ${p.name},`, note || 'hier ist der aktuelle Stand für dich.'], h = t.map((x) => `<p>${esc(x).replace(/\n/g, '<br>')}</p>`);
    for (const [kind, name] of Object.entries(HEAD)) {
      const g = l.filter((x) => x.kind === kind); if (!g.length) continue; t.push(`${name.toUpperCase()}`); h.push(`<h3>${esc(name)}</h3><ol>`);
      g.forEach((x, i) => {
        const where = [x.project && `Projekt: ${x.project}`, x.branch && `Branch: ${x.branch}`, x.source].filter(Boolean).join(' · ');
        t.push([`${i + 1}. ${kind === 'punkt' ? x.text : x.title}`, kind === 'punkt' ? x.state && `Stand: ${x.state}` : x.text, where].filter(Boolean).join('\n'));
        h.push(`<li style="margin-bottom:14px"><b>${esc(kind === 'punkt' ? x.text : x.title).replace(/\n/g, '<br>')}</b>${kind === 'punkt' ? (x.state ? `<br>Stand: ${esc(x.state).replace(/\n/g, '<br>')}` : '') : `<br>${esc(x.text).replace(/\n/g, '<br>')}`}${where ? `<br><span style="color:#667">${esc(where)}</span>` : ''}</li>`);
      }); h.push('</ol>');
    }
    const end = 'Im Anhang liegt dasselbe als Übergabe-Datei. Wenn du TermDeck nutzt, zieh sie einfach hinein. Sonst antworte auf diese E-Mail.';
    t.push(end, `Viele Grüße${me ? `\n${me}` : ''}`); h.push(`<p>${esc(end)}</p><p>Viele Grüße${me ? `<br>${esc(me)}` : ''}</p>`);
    return { text: t.join('\n\n'), html: `<!doctype html><meta charset="utf-8"><div style="font:15px/1.5 sans-serif;color:#222;max-width:680px">${h.join('')}</div>` };
  }

  function read(file) {
    if (file && typeof file === 'object') return check(file);
    const f = String(file || ''); if (!f.toLowerCase().endsWith(EXT)) return { error: 'Das ist keine Übergabe-Datei.' };
    let j; try { if (fs.statSync(f).size > MAX) return { error: 'Diese Übergabe-Datei ist zu groß.' }; j = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return { error: 'Diese Übergabe-Datei lässt sich nicht lesen.' }; }
    return check(j);
  }
  function check(j) {
    if (j?.format !== FORMAT) return { error: 'Das ist keine Übergabe-Datei.' }; if (j.v !== 1) return { error: 'Diese Übergabe-Datei stammt aus einer neueren TermDeck-Fassung.' };
    const id = (x) => (/^[\w-]{4,40}$/.test(x) ? x : null), arr = (x) => (Array.isArray(x) ? x : []).slice(0, 200).filter((y) => y && typeof y === 'object' && id(y.id)), s = (x, n) => safeText(typeof x === 'string' ? x : '').trim().slice(0, n);
    return { ok: true, from: { name: s(j.from?.name, 24) || 'Unbekannt', mail: s(j.from?.mail, 120) }, at: Number.isFinite(j.at) ? j.at : 0,
      points: arr(j.points).map((x) => ({ id: x.id, text: s(x.text, 12000), state: s(x.state, 12000), project: s(x.project, 120), branch: s(x.branch, 200), source: s(x.source, 300) })).filter((x) => x.text),
      answers: arr(j.answers).map((x) => ({ id: x.id, qid: id(x.qid), kind: ['fertig', 'nein', 'frage'].includes(x.kind) ? x.kind : 'fertig', text: s(x.text, 16000) })).filter((x) => x.text && (x.kind !== 'frage' || x.qid)),
      replies: arr(j.replies).map((x) => ({ id: x.id, qid: id(x.qid), text: s(x.text, 8000) })).filter((x) => x.text && x.qid),
      results: arr(j.results).map((x) => ({ id: x.id, title: s(x.title, 300) || 'Ergebnis', text: s(x.text, 20000), by: s(x.by, 40), project: s(x.project, 120), files: (Array.isArray(x.files) ? x.files : []).slice(0, 20).filter((f) => /^[\w-]{12,40}$/.test(f?.id)).map((f) => ({ id: f.id, name: s(f.name, 160) || 'Datei', size: +f.size || 0 })) })).filter((x) => x.text || x.files.length) };
  }
  const known = (key, id) => !!human(key)?.human.seen?.includes(id);

  const ops = {
    // Offenen Punkt merken: selbst geschrieben, aus dem Bericht einer Kraft oder aus einem Meeting-Protokoll
    'point-add': async ({ to, text, state, from, sid }) => {
      const key = human(to) ? to : findPerson(to), p = key && human(key); if (!p) return { error: `${clip(to, 40) || 'Diese Person'} ist noch nicht als Mensch im Team.` };
      const m = sid && ops['point-meeting']({ key }).find((x) => x.sid === sid); if (sid && !m) return { error: 'Diese Aufgabe ist schon übernommen.' };
      text = clean(text || m?.title, 12000); if (!text) return { error: 'Der Punkt ist leer.' };
      const a = from && (agents.get(from) || byName(from)), r = a && a.kind !== 'mensch' ? await repo(a.startCwd || a.cwd) : null;
      const x = { id: uid(), point: true, text, material: clean(state, 12000), by: a?.key || null, at: Date.now(), taskId: null, sent: null, thread: [], ...(a ? { project: a.project || '' } : {}), ...(r ? { branch: r.branch, cwd: a.startCwd || a.cwd } : {}), ...(m ? { sid, source: `Meeting „${m.meeting}“ vom ${m.day.split('-').reverse().join('.')}${m.due ? `, Termin: ${m.due}` : ''}` } : {}) };
      p.human.items.push(x); if (sid) (p.human.sids ||= []).push(sid); people(); log('task', `Offener Punkt für ${p.name}: ${clip(text, 100)}`, key); save(); publish(true); return { ok: true, key, id: x.id, name: p.name };
    },
    // Vorschlag aus dem letzten Bericht einer Kraft
    'point-from': async ({ key }) => { const a = agents.get(key); if (!a) return { error: 'Diese Kraft gibt es nicht mehr.' }; const r = await repo(a.startCwd || a.cwd); return { ok: true, state: clean(work(a, S.people[key]).text, 4000), project: a.project || '', branch: r?.branch || '', warn: gitNote(r) }; },
    'point-set': ({ key, id, text, state }) => { const x = human(key)?.human.items.find((y) => y.id === id && !y.sent && !y.doneAt); if (!x) return { error: 'Dieser Punkt ist schon verschickt.' }; const t = clean(text, 12000); if (!t) return { error: 'Der Punkt ist leer.' }; x.text = t; x.material = clean(state, 12000); people(); save(); publish(true); return { ok: true }; },
    // Aufgaben aus den Protokollen, bei denen diese Person zuständig ist
    'point-meeting': ({ key }) => { const p = human(key); if (!p) return []; const r = new RegExp(`(^|[^\\p{L}])${first(p.name).replace(/[^\p{L}\d]/gu, '.')}(?![\\p{L}])`, 'iu'); return meetingTasks(null, (who) => r.test(who)).filter((x) => !p.human.sids?.includes(x.sid)).map(({ taken, ...x }) => x); },
    'point-hide': ({ key, sid }) => { const p = human(key); if (!p) return { error: 'Diese Person gibt es nicht mehr.' }; (p.human.sids ||= []).push(String(sid)); p.human.sids = p.human.sids.slice(-600); save(); publish(true); return { ok: true }; },
    'hand-list': async ({ key }) => {
      const p = human(key); if (!p) return { error: 'Diese Person gibt es nicht mehr.' }; const l = rows(key), seen = new Map();
      for (const x of l) if (x.cwd && !seen.has(x.cwd)) seen.set(x.cwd, await repo(x.cwd));
      return { ok: true, name: p.name, to: p.human.mail || '', mail: !!mail()?.configured(), me: mail()?.sender().name || '', deck: deck(key), rows: l.map(({ cwd, ...x }) => { const r = cwd && seen.get(cwd); return { ...x, git: r && r.branch === x.branch ? gitNote(r) : '', risk: risks(`${x.text}\n${x.state || ''}`) }; }) };
    },
    // how: mail = über das eingerichtete Konto; file = Datei ablegen und das eigene Mailprogramm mit fertigem Text öffnen
    'hand-send': async ({ key, rows: want, note, me, how, checked }) => {
      const p = human(key); if (!p) return { error: 'Diese Person gibt es nicht mehr.' }; me = clip(safeText(me), 24).trim(); if (!me) return { error: 'Unter welchem Namen soll die Übergabe laufen?' };
      const w = new Map((Array.isArray(want) ? want : []).map((x) => [x.k, x])), l = rows(key).filter((x) => w.has(x.k)).map((x) => ({ ...x, text: clean(w.get(x.k).text ?? x.text, 12000), state: clean(w.get(x.k).state ?? x.state, 12000) }));
      if (!l.length) return { error: 'Es ist nichts zum Abschicken ausgewählt.' }; if (l.some((x) => !x.text)) return { error: 'Ein Punkt hat keinen Text.' };
      note = clean(note, 3000); const bad = [...new Set([note, ...l.flatMap((x) => [x.text, x.state])].flatMap(risks))]; if (bad.length && !checked) return { ok: false, risk: bad };
      if (how === 'deck' && !deck(key)) return { error: `Die Verbindung zu ${p.name} besteht nicht mehr.` }; if (how === 'mail' && !p.human.mail) return { error: `Für ${p.name} ist keine E-Mail-Adresse hinterlegt.` }; if (how === 'mail' && !mail()?.configured()) return { error: 'Der E-Mail-Versand ist noch nicht eingerichtet.' };
      const at = Date.now(), qid = (x) => `${x.id}-${x.i}`, body = { format: FORMAT, v: 1, id: uid(), at, from: { name: me, mail: mail()?.sender().from || '' },
        points: l.filter((x) => x.kind === 'punkt').map(({ id, text, state, project, branch, source }) => ({ id, text, state, project, branch, source })),
        answers: l.filter((x) => ['fertig', 'nein', 'frage'].includes(x.kind)).map((x) => ({ id: S.tasks.find((t) => t.id === x.id).source.rid, kind: x.kind, text: x.text, ...(x.kind === 'frage' ? { qid: qid(x) } : {}) })),
        replies: l.filter((x) => x.kind === 'auskunft').map((x) => ({ id: x.id, text: x.text, qid: qid(x) })) };
      const m = letter(p, l, me, note), d = new Date(at), two = (n) => String(n).padStart(2, '0'), name = `Uebergabe ${me.replace(/[^\p{L}\d-]+/gu, '_')} ${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}${two(d.getMinutes())}${EXT}`, data = JSON.stringify(body, null, 1);
      if (Buffer.byteLength(data) > MAX) return { error: 'Das ist zu viel für eine Übergabe. Bitte auf zwei verteilen.' };
      const subject = `Übergabe von ${me}: ${[body.points.length && `${body.points.length} ${body.points.length === 1 ? 'offener Punkt' : 'offene Punkte'}`, body.answers.length + body.replies.length && `${body.answers.length + body.replies.length} ${body.answers.length + body.replies.length === 1 ? 'Rückmeldung' : 'Rückmeldungen'}`].filter(Boolean).join(', ')}`;
      let file = ''; if (how === 'deck') { const r = await deck.send(key, { ...body, note, from: { name: me } }); if (!r.ok) return { error: r.error }; }
      else if (how === 'mail') { const r = await mail().send({ to: p.human.mail, subject, ...m, fromName: me, attachments: [{ filename: name, content: data, contentType: 'application/octet-stream' }] }); if (!r.ok) return { error: r.error }; }
      else { fs.mkdirSync(OUT, { recursive: true, mode: 0o700 }); file = path.join(OUT, name); fs.writeFileSync(file, data, { mode: 0o600 }); reveal(file); openUrl(`mailto:${encodeURIComponent(p.human.mail || '').replace('%40', '@')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(m.text.slice(0, 6000))}`); }
      const sent = { how: how === 'deck' ? 'TermDeck' : how === 'mail' ? 'E-Mail' : 'Datei', at, ...(how === 'deck' ? { pack: body.id } : {}) };
      for (const x of l) {
        if (x.kind === 'punkt') { const it = p.human.items.find((y) => y.id === x.id); if (it) { Object.assign(it, { text: x.text, material: x.state, sent }); delete it.fail; } }
        else if (x.kind === 'auskunft') { const y = p.human.items.find((z) => z.id === x.id)?.thread[x.i]; if (y) y.out = at; }
        else { const t = S.tasks.find((y) => y.id === x.id); if (t) { t.hand ||= {}; if (x.kind === 'frage') t.hand.thread[x.i].out = at; else { t.hand.back = at; if (t.status === 'review') Object.assign(t, { status: 'done', doneAt: at }); } } }
      }
      people(); log('sent', `Übergabe an ${p.name}: ${l.length} ${l.length === 1 ? 'Punkt' : 'Punkte'}`, key); save(); publish(true); return { ok: true, n: l.length, file, how: sent.how };
    },
    'hand-read': ({ path: f, key }) => {
      const j = read(f); if (j.error) return j; const byMail = j.from.mail && Object.entries(S.people).find(([, p]) => p.human?.mail && p.human.mail.toLowerCase() === j.from.mail.toLowerCase())?.[0], k = byMail || findPerson(j.from.name) || (human(key) ? key : null);
      const title = (id) => clip(S.people[k]?.human.items.find((x) => x.id === id)?.text, 160), open = (id) => !!S.people[k]?.human.items.some((x) => x.id === id && !x.doneAt);
      return { ...j, key: k, points: j.points.map((x) => ({ ...x, known: known(k, x.id) })), answers: j.answers.map((x) => ({ ...x, title: title(x.id), open: open(x.id) })), replies: j.replies.map((x) => ({ ...x, title: clip(mine(k).find((t) => t.source.rid === x.id)?.title, 160) })) };
    },
    'hand-take': ({ path: f, key, ids }) => {
      const j = read(f), p = human(key); if (j.error) return j; if (!p) return { error: 'Zu wem gehört diese Übergabe?' }; const seen = (p.human.seen ||= []), n = { points: 0, answers: 0, replies: 0 };
      for (const x of j.points) if ((!ids || ids.includes(x.id)) && !seen.includes(x.id)) {
        const l = x.text.split('\n')[0], title = clip(l, 300); seen.push(x.id); n.points++;
        S.tasks.push({ id: uid(), title, note: [title === x.text ? '' : x.text, x.state && `Bisheriger Stand: ${x.state}`, x.project && `Projekt: ${x.project}`, x.branch && `Branch: ${x.branch}`, x.source].filter(Boolean).join('\n\n').slice(0, 16000), dept: p.dept, status: 'open', assignee: null, at: Date.now(), due: '', source: { hand: key, rid: x.id, from: p.name }, hand: { thread: [] } });
      }
      for (const x of j.answers) {
        const it = p.human.items.find((y) => y.id === x.id); if (!it || it.doneAt || (x.qid && it.thread.some((y) => y.qid === x.qid))) continue;
        if (humanAnswer(key, { id: x.id, text: x.text, kind: x.kind, via: 'Übergabe' }).error) continue; if (x.kind === 'frage') it.thread.at(-1).qid = x.qid; n.answers++;
      }
      for (const x of j.replies) { const t = mine(key).find((y) => y.source.rid === x.id); if (!t || t.hand?.thread?.some((y) => y.qid === x.qid)) continue; ((t.hand ||= {}).thread ||= []).push({ me: false, t: Date.now(), text: x.text, qid: x.qid }); t.note = `${t.note || ''}\n\nAntwort von ${p.name}: ${x.text}`.trim().slice(-20000); n.replies++; }
      p.human.seen = seen.slice(-2000); people(); log('task', `Übergabe von ${p.name} übernommen: ${n.points} Punkte, ${n.answers + n.replies} Rückmeldungen`, key); save(); publish(true); return { ok: true, ...n };
    },
    // Fertiges Ergebnis einer Kraft (oder eigener Text) samt Dateien an ein verbundenes TermDeck
    'share-send': async ({ key, title, text, by, project, files, me, checked }) => {
      const p = human(key); if (!p || !deck(key)) return { error: 'Diese Person ist nicht über TermDeck verbunden.' }; text = clean(text, 20000); title = clip(clean(title, 300) || text.split('\n')[0], 200); files = (Array.isArray(files) ? files : []).slice(0, 20).map(String);
      if (!text && !files.length) return { error: 'Es fehlt ein Text oder eine Datei.' }; const bad = risks(`${title}\n${text}`); if (bad.length && !checked) return { ok: false, risk: bad };
      const r = await deck.send(key, { format: FORMAT, v: 1, id: uid(), at: Date.now(), from: { name: clip(safeText(me), 24).trim() || 'TermDeck' }, results: [{ id: uid(), title, text, by: clip(safeText(by), 40), project: clip(safeText(project), 120) }] }, files); if (!r.ok) return r;
      log('sent', `Ergebnis an ${p.name}: ${clip(title, 100)}`, key); save(); publish(true); return { ok: true, name: p.name };
    },
    // Rückfrage oder Absage zu einem übernommenen Punkt; geht mit der nächsten Übergabe zurück
    'hand-ask': ({ id, text, no }) => { const t = S.tasks.find((x) => x.id === id && x.source?.hand); text = clean(text, 8000); if (!t || !human(t.source.hand)) return { error: 'Dieser Punkt gehört zu keiner Übergabe.' }; if (!text) return { error: 'Der Text ist leer.' }; t.hand ||= {}; if (no) { t.hand.no = text; Object.assign(t, { status: 'done', doneAt: Date.now() }); } else (t.hand.thread ||= []).push({ me: true, t: Date.now(), text }); save(); publish(true); return { ok: true }; },
  };
  return { ops, rows, waiting: (key) => rows(key).length, inbox: (key) => mine(key).filter((t) => t.status !== 'done').map((t) => ({ id: t.id, title: t.title, status: t.status, who: S.people[t.assignee]?.name || '', thread: t.hand?.thread || [] })) };
};
module.exports.risks = risks; module.exports.gitNote = gitNote;
