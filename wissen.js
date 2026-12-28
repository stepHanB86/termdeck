// termdeck – Firmenwissen: kurze Sätze, die für alle oder für eine Abteilung gelten.
// Gespeichert wird in einer Datei je Rechner; für jede Abteilung entsteht daraus eine lesbare Markdown-Datei.
const fs = require('fs');
const path = require('path');
const I = require('./app/intent.js');
const MAX = 800, INLINE = 9000;
const OPEN = '[Firmenwissen]', END = '[Ende Firmenwissen]';
const clean = (s) => String(s ?? '').replace(/[\x00-\x08\x0b-\x1f\x7f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX);
const norm = (s) => clean(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
// Zugangsdaten gehören nicht hierher: Das Wissen geht an jedes angeschlossene Modell
const SECRET = /\b(passwort|kennwort|password|pin|tan|api[- ]?key|api[- ]?schlüssel|token|secret)\b\s*(ist|lautet|heißt|:|=)\s*\S{3,}|\b(sk|ghp|gho|xox[bp]|AKIA)[-_A-Za-z0-9]{16,}/i;

// Muss die Leitung selbst ran, bekommt sie am Ende eine Auflistung, mit der sie sofort etwas anfangen kann
const TODO = `# Wenn die Leitung etwas selbst tun muss

Dann endet deine Antwort mit der Zeile „## Das machst du als Nächstes“ und darunter einer nummerierten Liste in der richtigen Reihenfolge. So kann die Leitung jeden Schritt sofort erledigen, ohne zu suchen oder nachzufragen:
- Jeder Schritt sagt in einem Satz, was wo zu tun ist.
- Gehört eine Seite dazu, steht der vollständige Link (https://…) im selben Schritt und führt direkt an die richtige Stelle. Prüfe vorher, ob er stimmt. Hast du keinen, sag das und beschreib den Weg.
- Ist etwas einzufügen oder zu verschicken, steht der fertige Text vollständig direkt unter dem Schritt in einem eigenen Kasten (\`\`\`text). Darin steht nur dieser Text, damit er sich mit einem Klick kopieren lässt.
- Kündige nie einen Link oder Text an, der nicht dasteht.
- In die Liste kommt nur, was jetzt getan werden kann. Fehlt noch eine Prüfung oder Zusage, nenn das vorher als offen, zeig den Text höchstens als Entwurf und melde dich mit der fertigen Liste, sobald alles geklärt ist. Schreib nie „bitte einfügen“ und danach „warte noch“.

Ist nichts zu tun, lass den Abschnitt weg. Eine Zeile „AUFTRAG AN“ oder „FRAGE AN“ steht erst danach.
`;
module.exports = function wissen({ dir, depts, team = () => '' }) {
  const FILE = path.join(dir, 'wissen.json'), OUT = path.join(dir, 'wissen');
  let W = { items: [], ideas: [] };
  try { W = { ...W, ...JSON.parse(fs.readFileSync(FILE, 'utf8')) }; } catch (e) { if (fs.existsSync(FILE)) { try { fs.copyFileSync(FILE, FILE + '.defekt-' + Date.now()); } catch {} } }
  const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const dept = (d) => depts().find((x) => x.id === d);
  const scopes = (d) => { const x = dept(d); return ['*', ...I.chain(x, depts()).reverse().map((y) => y.id)]; };
  const nameOf = (s) => (s === '*' ? 'Ganze Firma' : I.deptLabel(dept(s), depts()) || 'Ganze Firma');
  const relevant = (d, since = 0) => { const s = scopes(d); return W.items.filter((x) => (d === '*' || s.includes(x.scope)) && (x.changed || x.at) > since); };
  // short: Wer für alle da ist, kennt aus den Abteilungen das Wichtigste in Kurzform und fragt bei Bedarf dort nach
  const brief1 = (x, short) => (short && x.scope !== '*' && x.text.length > 240 ? x.text.slice(0, 239).trimEnd() + '…' : x.text);
  function list(l, limit = Infinity, short = false) { // neueste zuerst auswählen, nach Bereich geordnet ausgeben
    let n = 0; const take = new Set(); for (const x of [...l].sort((a, b) => (b.changed || b.at) - (a.changed || a.at))) { n += brief1(x, short).length + 3; if (n > limit) break; take.add(x); }
    return { left: l.length - take.size, text: [...new Set(l.map((x) => x.scope))].sort((a, b) => (b === '*') - (a === '*')).map((s) => { const q = l.filter((x) => x.scope === s && take.has(x)); return q.length ? `${nameOf(s)}:\n${q.map((x) => `- ${brief1(x, short)}`).join('\n')}` : ''; }).filter(Boolean).join('\n') };
  }
  const fileOf = (d) => path.join(OUT, `${d === '*' ? 'alle' : d}.md`);
  function write() {
    fs.mkdirSync(OUT, { recursive: true });
    const put = (f, t) => { fs.writeFileSync(f + '.neu', t, { mode: 0o600 }); fs.renameSync(f + '.neu', f); };
    put(FILE, JSON.stringify(W, null, 1));
    for (const d of [I.ALL, ...depts()]) { const l = relevant(d.id), all = d === I.ALL; put(fileOf(d.id), `# Firmenwissen ${all ? 'für alle Abteilungen' : `für ${d.name}`}\n\n${all ? 'Du gehörst keiner einzelnen Abteilung an, sondern bist für alle da. Achte darauf, für welche Abteilung ein Auftrag gilt, und trage nichts Vertrauliches von einer in die andere. Aus den Abteilungen steht hier das Wichtigste in Kurzform. ' : ''}Vom Chef gepflegt. Es gilt für diese Arbeit, solange ein Auftrag nichts anderes sagt.\n\n${l.length ? list(l, Infinity, all).text : 'Noch nichts hinterlegt.'}\n${((t) => (t ? `\n# Kolleginnen und Kollegen\n\n${t}\n\nSagt die Leitung, du sollst jemanden davon fragen, dich austauschen, abstimmen oder etwas besprechen, dann führ dieses Gespräch wirklich und berichte erst danach, was dabei herauskam. Die Leitung hört und liest dabei mit; nutze deshalb den Weg über die eigene Zeile und nicht SendMessage, außer du musst nebenher weiterarbeiten. Fehlt dir Wissen, das jemand davon haben könnte, rate nicht: Beende deine Antwort mit einer eigenen Zeile „FRAGE AN Name: deine Frage“ (statt eines Namens geht auch eine Abteilung). Du bekommst die Antwort als nächste Nachricht und arbeitest damit weiter. Stell die Frage in ein bis zwei kurzen Sätzen, die auch jemand versteht, der nur zuhört. Nur für Wesentliches, nicht für Entscheidungen des Chefs.\n\nBittet dich die Leitung, jemandem im Team eine Aufgabe zu geben, beende deine Antwort mit einer eigenen Zeile „AUFTRAG AN Name: die Aufgabe“. TermDeck stellt sie zu und weckt die Person, falls sie schläft. Sollst du einem Menschen aus dem Team in den Chat schreiben, dann so: „NACHRICHT AN Name: der fertige Text“. Die Leitung schickt sie mit einem Klick ab. Sollst du etwas mit jemandem besprechen, nimm „FRAGE AN Name: …“: Auch das weckt, und die Antwort kommt zu dir zurück. Alle in dieser Liste sind immer erreichbar, auch wenn sie gerade schlafen. Sag deshalb nie, jemand sei nicht erreichbar, und verlass dich nicht auf die Liste der laufenden Sitzungen: Wer schläft, steht dort nicht, und die Namen dort sind Gesprächsthemen, keine Personen.\n` : ''))(team(d.id))}\n${TODO}`); }
  }
  const same = (text, not) => W.items.find((x) => x.id !== not && norm(x.text) === norm(text));
  const scopeOk = (s) => (s && s !== '*' && dept(s) ? s : '*');
  // Ohne Angabe: Nennt der Satz eine Abteilung oder eines ihrer Projekte, gehört er dorthin
  function guess(text) {
    const t = ` ${norm(text)} `, all = depts(); let best = [], len = 0;
    for (const d of all) for (const n of [d.name, ...(d.projects || []).map((p) => p.name)]) { const k = norm(n); if (k.length > 2 && k.length >= len && t.includes(` ${k} `)) { if (k.length > len) best = []; if (!best.includes(d)) best.push(d); len = k.length; } }
    best = best.filter((d) => !best.some((x) => x !== d && I.chain(x, all).includes(d))); // der genauere Bereich zählt
    if (best.length > 1) best = best.filter((d) => I.chain(d, all).slice(1).some((x) => t.includes(` ${norm(x.name)} `)));
    return best.length === 1 ? best[0].id : '*';
  }
  return {
    all: () => W, relevant, nameOf, fileOf, write,
    add({ scope, text, by = '' }) {
      text = clean(text); if (text.length < 3) return { error: 'Was soll ich mir merken?' };
      if (SECRET.test(text)) return { error: 'Das sieht nach Zugangsdaten aus. Die gehören nicht ins Wissen, weil jedes angeschlossene Modell es liest.' };
      const old = same(text); if (old) return { ok: true, item: old, known: true, where: nameOf(old.scope) };
      const x = { id: id(), scope: scope === undefined || scope === null || scope === '' ? guess(text) : scopeOk(scope), text, by, at: Date.now() };
      W.items.push(x); write(); return { ok: true, item: x, where: nameOf(x.scope) };
    },
    set({ id: i, text, scope }) {
      const x = W.items.find((y) => y.id === i); if (!x) return { error: 'Eintrag nicht gefunden' };
      if (text !== undefined) { const t = clean(text); if (t.length < 3) return { error: 'Der Eintrag ist leer.' }; if (SECRET.test(t)) return { error: 'Zugangsdaten gehören nicht ins Wissen.' }; x.text = t; }
      if (scope !== undefined) x.scope = scopeOk(scope);
      x.changed = Date.now(); write(); return { ok: true };
    },
    del({ id: i }) { const x = W.items.find((y) => y.id === i); if (!x) return { error: 'Eintrag nicht gefunden' }; W.items = W.items.filter((y) => y !== x); write(); return { ok: true, item: x }; },
    restore({ item }) { if (item?.id && !W.items.some((x) => x.id === item.id)) { W.items.push({ id: String(item.id), scope: scopeOk(item.scope), text: clean(item.text), by: clean(item.by), at: +item.at || Date.now() }); write(); } return { ok: true }; },
    // Vorschläge aus Berichten: gelten erst, wenn der Mensch sie übernimmt
    idea({ scope, text, by }) { text = clean(text); if (text.length < 8 || SECRET.test(text) || same(text) || W.ideas.some((x) => norm(x.text) === norm(text)) || (W.no || []).includes(norm(text))) return; W.ideas.push({ id: id(), scope: scopeOk(scope), text, by, at: Date.now() }); W.ideas = W.ideas.slice(-30); write(); },
    moved: (i) => { W.ideas = W.ideas.filter((y) => y.id !== i); write(); }, // steht jetzt im Teamwissen
    ideaDone({ id: i, take, text, scope }) { const x = W.ideas.find((y) => y.id === i); if (!x) return { error: 'Vorschlag nicht gefunden' }; if (take) { const r = this.add({ scope: scope || x.scope, text: text || x.text, by: x.by }); if (r.error) return r; } else W.no = [...(W.no || []), norm(x.text)].slice(-200); W.ideas = W.ideas.filter((y) => y !== x); write(); return { ok: true }; },
    deptGone(i, to) { for (const x of [...W.items, ...W.ideas]) if (x.scope === i) x.scope = to || '*'; try { fs.unlinkSync(fileOf(i)); } catch {} write(); },
    // Zusatz für einen Auftrag: alles beim ersten Mal, danach nur, was seitdem dazukam
    note(d, since) {
      const l = relevant(d, since); if (!l.length) return '';
      const r = list(l, INLINE, d === '*');
      return `\n\n${OPEN}\n${since ? 'Neu seit deinem letzten Auftrag. ' : ''}Es gilt, solange der Auftrag nichts anderes sagt.\n${r.text}${r.left ? `\nWeitere ${r.left} Einträge stehen in ${fileOf(d)}` : ''}\n${END}`;
    },
    // Übersicht für die Zentrale
    brief() { if (!W.items.length) return ''; let n = 0; const l = [...W.items].reverse().filter((x) => (n += x.text.length + 20) < 14000); return `\n## Firmenwissen (vom Chef gepflegt)\n${l.map((x) => `- [${x.id}] ${nameOf(x.scope)}: ${x.text}`).join('\n')}${l.length < W.items.length ? `\n(${W.items.length - l.length} ältere Einträge nicht gezeigt)` : ''}\n`; },
  };
};
module.exports.strip = (t) => String(t || '').replace(/\n*\[Firmenwissen\]\n[\s\S]*?\[Ende Firmenwissen\]/g, '');
module.exports.SECRET = SECRET;
module.exports.TODO = TODO;
