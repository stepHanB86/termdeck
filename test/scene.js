// Vorführ-Szene: voll besetztes Team in drei Abteilungen (für Bilder und zum Ausprobieren)
const fs = require('fs'), path = require('path');
module.exports = function scene(dir) {
  const W = path.join(dir, 'werk'), C = path.join(dir, 'claude'), t0 = Date.now(), iso = (m) => new Date(t0 - m * 60000).toISOString();
  const depts = [
    { id: 'linden', name: 'LindenHof', slogan: 'Eigene Produkte', color: '#4fd6be', folders: [`${W}/linden`], keywords: [], projects: [{ name: 'RechnungsBuch', path: `${W}/linden/rechnung` }, { name: 'LernKiste', path: `${W}/linden/loops` }, { name: 'HundeTreff', path: `${W}/linden/budds` }] },
    { id: 'just', name: 'NordWerk', slogan: 'Praxis und Produkte', color: '#7aa2f7', folders: [`${W}/just`], keywords: ['klarsync'], projects: [{ name: 'KlarSync', path: `${W}/just/klarsync` }] },
    { id: 'web', parent: 'just', name: 'Webseiten', slogan: 'Auftritte der Praxen', color: '#7aa2f7', folders: [], keywords: [], projects: [{ name: 'Sites', path: `${W}/just/sites` }] },
    { id: 'video', name: 'Videoproduktion', slogan: 'YouTube und Social Media', color: '#ff8f6b', folders: [`${W}/video`], keywords: ['youtube'], projects: [{ name: 'Bit & Bohne', path: `${W}/video/bohne` }, { name: 'Praxis-Kanal', path: `${W}/video/mfa` }] }];
  const A = [
    ['a1', 'Mia', 'linden/rechnung', 'XRechnung 3.1 prüfen und Regeln ergänzen', 'busy', [['tool', 'Bash', { command: 'npm test', description: 'Führt die 214 Prüfregeln aus' }]], ['Schema laden', 'Regeln ergänzen', 'Tests', 'Übersicht schreiben'], 2],
    ['a2', 'Jonas', 'linden/loops', 'Lernpfad Bruchrechnung für Klasse 6', 'idle', [['say', 'Der Lernpfad steht: 12 Übungen in drei Stufen, dazu ein kurzer Eingangstest. **Offen:** Bei Übung 7 ist die Rückmeldung noch zu knapp.\n\n- Stufe 1: Brüche erkennen\n- Stufe 2: Erweitern und Kürzen\n- Stufe 3: Textaufgaben']], null, 0, true],
    ['a3', 'Clara', 'just/klarsync', 'Rezeptübertragung an die Bridge anbinden', 'waiting', [['tool', 'AskUserQuestion', { questions: [{ question: 'Sollen abgelehnte Rezepte automatisch noch einmal gesendet werden?', options: [{ label: 'Ja, bis zu dreimal', description: 'Fällt kaum auf, kann aber doppelte Anfragen erzeugen' }, { label: 'Nein, melden', description: 'Die Praxis entscheidet jedes Mal selbst' }] }] }]], ['Schnittstelle lesen', 'Übertragung', 'Fehlerfälle'], 1],
    ['a4', 'Felix', 'just/sites', 'Teamseite: Fotos und Sprechzeiten', 'busy', [['tool', 'Edit', { file_path: '/x/team-seite.html' }]], null, 0],
    ['a5', 'Nora', 'video/bohne', 'Bit & Bohne: Leben wir in einer Simulation?', 'busy', [['tool', 'Agent', { description: 'Fakten und Quellen prüfen' }]], ['Skript', 'Stimme', 'Szenen 1–9', 'Szenen 10–18', 'Ton', 'Titelbild'], 3],
    ['a6', 'Emil', 'video/mfa', 'Strategie Praxis-Kanal', 'idle', [['say', 'Die Strategie liegt als Entwurf vor.']], null, 0]];
  const scenes = {}, people = {}, leaves = [];
  A.forEach(([id, name, where, title, st, last, todo, nDone, unseen], i) => {
    const cwd = path.join(W, where); fs.mkdirSync(cwd, { recursive: true });
    const sid = `${id}000000-0000-4000-8000-000000000000`, pd = path.join(C, 'projects', cwd.replace(/[^a-zA-Z0-9]/g, '-')); fs.mkdirSync(pd, { recursive: true });
    const L = [], u = (c, m) => L.push({ type: 'user', message: { role: 'user', content: c }, timestamp: iso(m), cwd }), s = (c, m) => L.push({ type: 'assistant', message: { role: 'assistant', id: 'm' + L.length, model: i === 3 ? 'claude-sonnet-5-6' : 'claude-opus-5-6', content: c, usage: { input_tokens: 900, cache_read_input_tokens: 48000 + i * 21000, output_tokens: 400 } }, timestamp: iso(m), cwd });
    u(`Bitte erledige: ${title}. Achte darauf, dass alles geprüft ist.`, 14 - i);
    (todo || []).forEach((x, n) => { s([{ type: 'tool_use', id: `td${n}`, name: 'TaskCreate', input: { subject: x } }], 13 - i); u([{ type: 'tool_result', tool_use_id: `td${n}`, content: `Task #${n + 1} created` }], 13 - i); if (n <= nDone) s([{ type: 'tool_use', id: `tu${n}`, name: 'TaskUpdate', input: { taskId: String(n + 1), status: n < nDone ? 'completed' : 'in_progress' } }], 9 - i); u([{ type: 'tool_result', tool_use_id: `tu${n}`, content: 'ok' }], 9 - i); });
    s([{ type: 'tool_use', id: 'r1', name: 'Read', input: { file_path: `${cwd}/README.md` } }], 6 - i / 2); u([{ type: 'tool_result', tool_use_id: 'r1', content: 'ok' }], 6 - i / 2);
    for (const x of last) s([x[0] === 'say' ? { type: 'text', text: x[1] } : { type: 'tool_use', id: 'last', name: x[1], input: x[2] }], 1);
    fs.writeFileSync(path.join(pd, `${sid}.jsonl`), L.map((x) => JSON.stringify(x)).join('\n') + '\n');
    if (id === 'a5') [['Fakten und Quellen prüfen', { name: 'WebSearch', input: { query: 'Bostrom simulation argument critique' } }], ['Übergänge zwischen den Szenen bewerten', { name: 'Read', input: { file_path: 'szene-07.png' } }], ['Untertitel abgleichen', null]].forEach(([d, tu], n) => {
      const sd = path.join(pd, sid, 'subagents'); fs.mkdirSync(sd, { recursive: true }); const b = path.join(sd, `agent-as${n}`);
      fs.writeFileSync(b + '.meta.json', JSON.stringify({ agentType: 'general-purpose', description: d, model: 'claude-haiku-5-5', spawnDepth: 1, finished: tu ? undefined : true }));
      fs.writeFileSync(b + '.jsonl', [{ type: 'user', message: { role: 'user', content: d }, timestamp: iso(3) }, tu && { type: 'assistant', message: { role: 'assistant', id: 's', model: 'claude-haiku-5-5', content: [{ type: 'tool_use', id: 'q', ...tu }] }, timestamp: iso(1) }].filter(Boolean).map((x) => JSON.stringify(x)).join('\n') + '\n'); });
    scenes[sid] = { name: title, status: st, why: st === 'waiting' ? 'input needed' : undefined, options: st === 'waiting' ? ['Ja, bis zu dreimal', 'Nein, melden', 'Type something'] : undefined };
    people[sid] = { name, hired: t0, unseen: !!unseen, lastSeen: t0 }; leaves.push({ type: 'leaf', cwd, claude: sid });
  });
  const id = (n) => `a${n}000000-0000-4000-8000-000000000000`;
  const chain = (l) => (l.length === 1 ? l[0] : { type: 'split', dir: l.length % 2 ? 'col' : 'row', ratio: 1 / l.length, a: l[0], b: chain(l.slice(1)) });
  const team = { version: 1, depts, people, settings: { announce: false }, log: [{ t: t0 - 9e5, kind: 'done', text: 'Emil ist fertig: Strategie Praxis-Kanal' }, { t: t0 - 4e5, kind: 'handoff', text: 'Übergabe geplant: Nora → Emil' }],
    reports: [{ id: 'r1', t: t0 - 9e5, key: id(6), name: 'Emil', dept: 'video', title: 'Strategie Praxis-Kanal', project: 'Praxis-Kanal', prompt: '', result: 'Die Strategie liegt als Entwurf vor. **Offen** sind Name, Stimme und Aussehen der Figuren.' }],
    jobs: [{ id: 'j1', from: id(5), to: id(6), text: 'Leite daraus drei Kurzvideos für den Praxis-Kanal ab.', when: 'idle', needFin: 1, status: 'queued', note: '', at: t0 }],
    tasks: [{ id: 't1', title: 'Warntexte in KlarSync überarbeiten', dept: 'just', status: 'open', at: t0, source: { sid: 'x', day: '2026-12-23', meeting: 'nordwerk' } }, { id: 't2', title: 'Titelbild für das Simulations-Video in zwei Varianten', dept: 'video', status: 'open', at: t0 }, { id: 't3', title: 'Lernpfad Bruchrechnung', dept: 'linden', status: 'review', assignee: id(2), at: t0, result: 'Der Lernpfad steht: 12 Übungen in drei Stufen. Bei Übung 7 ist die Rückmeldung noch zu knapp.' }, { id: 't4', title: 'XRechnung 3.1 unterstützen', dept: 'linden', status: 'running', assignee: id(1), at: t0 }] };
  return { scenes, team, session: { fontSize: 13, tree: chain(leaves) }, id };
};
