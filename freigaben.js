// TARVI – Freigaben: Wie selbstständig arbeiten die Kräfte mit Claude und Codex, und wobei fragen sie trotzdem immer?
// Ohne Wahl bleibt alles, wie es in Claude Code eingestellt ist. „auto“ ist Claude Codes eigener Modus: Riskantes prüft und stoppt er weiterhin selbst.
const fs = require('fs'), path = require('./pfad.js');
const { q } = require('./agents.js');

// Bereiche, bei denen immer gefragt werden kann. Fragen-Regeln gelten in jedem Modus, auch in verketteten Befehlen
const AREAS = [
  { id: 'delete', name: 'Dateien löschen', cmds: ['rm', 'rmdir', 'unlink', 'shred', 'git clean'] },
  { id: 'publish', name: 'Hochladen und veröffentlichen', cmds: ['git push', 'gh pr create', 'gh pr merge', 'gh release', 'npm publish'] },
  { id: 'copy', name: 'Dateien auf andere Rechner kopieren', cmds: ['rsync', 'scp'] },
  { id: 'install', name: 'Programme installieren', cmds: ['sudo', 'apt', 'apt-get', 'brew', 'npm install', 'npm i', 'pip install', 'pip3 install', 'flatpak', 'snap'] },
  { id: 'server', name: 'Auf anderen Rechnern arbeiten', cmds: ['ssh', 'docker', 'kubectl'] },
];
const CMD = /^[\p{L}\d][\p{L}\d ._+@/:=-]{0,59}$/u;
const tidy = (l) => [...new Set((Array.isArray(l) ? l : []).map((x) => String(x).replace(/\s+/g, ' ').trim()).filter(Boolean).map((x) => x.replace(/ \*$/, '')))];
function check({ mode, areas = [], own = [], allow = [], off = [], mates, said = [] } = {}) {
  if (!['', 'auto', 'ask'].includes(mode)) return { error: 'Bitte wähle, wie selbstständig gearbeitet wird.' };
  const l = tidy(own);
  const bad = l.find((x) => !CMD.test(x)); if (bad) return { error: `„${bad.slice(0, 40)}“ geht hier nicht. Schreib nur den Anfang des Befehls, zum Beispiel: git push` };
  if (l.length > 30) return { error: 'Höchstens 30 eigene Befehle.' };
  return { ok: true, value: { mode, areas: AREAS.map((a) => a.id).filter((id) => Array.isArray(areas) && areas.includes(id)), own: l, v: 2, ...(mates ? { mates: true } : {}), ...(sayings(said).length ? { said: sayings(said) } : {}), ...(tidy(off).length ? { off: tidy(off).filter((x) => KNOWN.has(x)) } : {}), ...(tidy(allow).length ? { allow: tidy(allow).filter((x) => CMD.test(x) && !l.includes(x)).slice(0, 60) } : {}) } };
}
const KNOWN = new Set(AREAS.flatMap((a) => a.cmds)), sayings = (l) => [...new Set((Array.isArray(l) ? l : []).map((x) => String(x).replace(/\s+/g, ' ').trim().slice(0, 300)).filter(Boolean))].slice(-40);
// Bis Fassung 1 gehörte das Kopieren zum Veröffentlichen. Wer das gewählt hatte, behält beides, bis er es selbst ändert
const now = (f) => (f && !f.v && f.areas?.includes('publish') ? { ...f, areas: [...new Set([...f.areas, 'copy'])], v: 2 } : f);
const rules = (f0) => { const f = now(f0); return [...new Set([...AREAS.filter((a) => f?.areas?.includes(a.id)).flatMap((a) => a.cmds), ...(f?.own || [])])].filter((c) => !f?.allow?.includes(c) && !f?.off?.includes(c)).map((c) => `Bash(${c} *)`); };
// Welche „immer fragen“-Regel hält diesen Befehl auf? Die lässt sich auf einen Klick abschalten, auch bei langen Befehlen. Danach prüft Claude Code selbst mit; Löschen stellt man bewusst im Fenster um
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function lifts(text, f0) {
  const f = now(f0); if (f?.mode !== 'auto') return []; const del = new Set(AREAS[0].cmds), t = String(text || '');
  return rules(f).map((r) => r.slice(5, -3)).filter((c) => !del.has(c) && !(f.own || []).includes(c) && new RegExp(`(?:^|[\\s;&|('"\`])${esc(c)}(?=\\s|$)`, 'm').test(t)).slice(0, 4);
}

// Welcher Befehlsanfang steckt hinter einer Erlaubnisfrage? Nur Klares wird gemerkt: Löschen, Verwaltungsrechte und Befehle, hinter denen sich beliebiges anderes verbergen kann, nie
const NEVER = new Set(['rm', 'rmdir', 'unlink', 'shred', 'dd', 'mkfs', 'sudo', 'su', 'doas', 'eval', 'exec', 'source', '.', 'xargs', 'env', 'nohup', 'chmod', 'chown', 'kill', 'pkill', 'killall', 'curl', 'wget', 'security', 'crontab', 'find', 'ssh']), RUNS = new Set(['node', 'bash', 'sh', 'zsh', 'python', 'python3', 'deno', 'bun', 'ruby', 'perl', 'php']), PAIR = new Set(['git', 'gh', 'npm', 'npx', 'pnpm', 'yarn', 'docker', 'cargo', 'go', 'pip', 'pip3', 'brew', 'apt', 'flatpak', 'make', 'swift', 'xcodebuild', 'systemctl', 'kubectl']), QUIET = new Set(['cd', 'echo', 'ls', 'pwd', 'cat', 'head', 'tail', 'grep', 'wc', 'sort', 'true', 'test', 'sleep', 'date']);
function learn(text, title, f) {
  if (!/bash|befehl|command/i.test(title || '')) return []; const all = new Set([...AREAS.flatMap((a) => a.cmds), ...(f?.own || [])]), cmd = String(text || '').split('\n').map((x) => x.trim()).filter(Boolean)[0] || ''; if (!cmd || /[`]|\$\(|<\(|<</.test(cmd)) return [];
  const out = []; for (const part of cmd.split(/&&|\|\||;|\|/)) {
    const w = part.trim().replace(/^(?:[A-Z_][A-Z0-9_]*=\S*\s+)+/, '').split(/\s+/), h = w[0]; if (!h || QUIET.has(h)) continue; if (NEVER.has(h) || h.includes('/')) return [];
    const two = `${h} ${w[1] || ''}`.trim(), known = [...all].filter((c) => `${w.join(' ')} `.startsWith(`${c} `)).sort((a, b) => b.length - a.length)[0];
    const c = known || (RUNS.has(h) ? (w[1] && !w[1].startsWith('-') ? two : '') : PAIR.has(h) ? (/^[a-z][\w:-]*$/.test(w[1] || '') ? two : '') : h); if (!c || !CMD.test(c)) return []; out.push(c);
  }
  return [...new Set(out)].slice(0, 6);
}

// Die Regeldatei, auf die alle laufenden Kräfte zeigen. Beim Speichern gleich neu geschrieben
function write(f, dir) {
  const file = path.join(dir, 'freigaben.json'), r = f?.mode === 'auto' ? rules(f) : [], yes = (f?.allow || []).map((c) => `Bash(${c} *)`); if (!r.length && !yes.length && !fs.existsSync(file)) return;
  fs.mkdirSync(dir, { recursive: true }); const t = `${file}.neu`; fs.writeFileSync(t, JSON.stringify({ permissions: { ...(r.length ? { ask: r } : {}), ...(yes.length ? { allow: yes } : {}) } }, null, 1), { mode: 0o600 }); fs.renameSync(t, file);
}
// Codex kennt denselben Weg: Was über den Arbeitsordner hinausgeht, prüft Codex selbst nach, statt jedes Mal zu fragen. Eigene, schärfere oder offenere Einstellungen im Befehl bleiben
const REVIEW = ` -c 'approvals_reviewer="auto_review"'`;
const SAYS = / -c 'developer_instructions=(?:[^']|'\\'')*'/g;
function codex(cmd, f, strict, note) {
  const at = cmd.search(/ -- /), tail = at < 0 ? '' : cmd.slice(at); let head = (at < 0 ? cmd : cmd.slice(0, at)).split(REVIEW).join('').replace(SAYS, '');
  if (note) head = head.replace(/^(\s*codex(?: resume)?)\b/, (m) => `${m} -c ${q(`developer_instructions=${JSON.stringify(note)}`)}`);
  if (f?.mode !== 'auto' || strict || /approvals_reviewer|--dangerously-bypass-approvals|--approve-for-me|(?:-a|--ask-for-approval)[= ]/.test(head)) return head + tail;
  return head.replace(/^(\s*codex(?: resume)?)\b/, (m) => m + REVIEW) + tail;
}
// Was nie dauerhaft erlaubt wird, auch nicht in eigenen Worten. Verneintes („nie löschen“) ist keine Erlaubnis dazu
const NIE = /(?:versend|verschick|abschick|absend|\bsend(?:e|en|et)?\b|\banruf|anzurufen|(?:mails?|whatsapps?|nachrichten?|briefe?|kommentare?)\b.{0,40}(?:schreib|schick|beantwort)|(?:schreib|schick|beantwort)\w*.{0,40}(?:mail|whatsapp|kommentar)|bezahl|\bkauf|bestell|überweis|lösch|veröffentlich|publizier|\bposte)/i;
const nie = (t) => NIE.test(String(t || '').replace(/\b(?:nie|niemals|nicht|nichts|ohne|kein\w*)\b[^.,;:!?]{0,60}/gi, ' ')) ? 'Verschicken, Anrufen, Bezahlen, Löschen und Veröffentlichen gibst du immer einzeln frei. Dauerhaft geht das nicht.' : '';
// Dauerhafte Erlaubnisse und der Umgang mit Fragen: steht in der Rolle jeder Kraft, also auch nach dem Aufwecken
function text(f, own = []) {
  const l = sayings([...(f?.said || []), ...own]), a = f?.mode === 'auto' ? 'Die Leitung ist oft nicht am Rechner. Arbeite deshalb selbstständig und frag nicht wegen normaler Schritte nach: Was du selbst nachsehen, prüfen oder rückgängig machen kannst, entscheidest du und nennst es im Bericht. Brauchst du wirklich eine Entscheidung, arbeite zuerst an allem weiter, was nicht davon abhängt, und stell am Ende alle offenen Fragen zusammen in einer Nachricht.' : '';
  const e = l.length ? `Dauerhaft erlaubt, von der Leitung selbst festgelegt. Frag dafür nicht mehr nach:\n${l.map((x) => `- ${x}`).join('\n')}\nDas gilt nur für genau diese Dinge.` : '';
  return a || e ? `# Selbstständig arbeiten\n\n${[a, e, 'Bist du unsicher, ob etwas davon erlaubt ist, frag nach. Bezahlen, endgültig löschen, im Namen der Leitung nach außen schreiben und veröffentlichen brauchst du weiter jedes Mal freigegeben.'].filter(Boolean).join('\n\n')}` : '';
}
// Startbefehl anpassen. strict: Kräfte mit Postfach oder Telefon behalten ihre eigene, engere Abschottung
function apply(cmd, f, { dir, strict, note } = {}) {
  if (/^\s*codex\b/.test(cmd || '')) return codex(cmd, f, strict, note);
  if (!/^\s*claude\b/.test(cmd || '')) return cmd;
  const file = path.join(dir, 'freigaben.json'), ours = q(`--settings=${file}`), at = cmd.search(/ -- /), head0 = at < 0 ? cmd : cmd.slice(0, at), tail = at < 0 ? '' : cmd.slice(at); // hinter -- steht der erste Auftrag
  let head = head0.split(` ${ours}`).join('').split(` --settings=${file}`).join('');
  if (f && (strict || !f.mode)) head = head.replace(/ --permission-mode(=|\s+)(auto|default)(?=\s|$)/g, ''); // zurückgenommen oder nicht erlaubt
  const yes = strict ? [] : (f?.allow || []).map((c) => `Bash(${c} *)`); if ((!f?.mode && !yes.length) || strict || /--(allow-)?dangerously-skip-permissions|bypassPermissions/.test(head)) return head + tail;
  const r = f.mode === 'auto' ? rules(f) : [];
  const own = r.length || yes.length; if (own && /\s--settings[\s=]/.test(head)) return head + tail; // eigene Einstellungsdatei: nichts lockern, wenn die Regeln nicht mitkämen
  if (own) write(f, dir);
  if (!f.mode) return head.replace(/^(\s*claude)\b/, (m) => `${m} ${ours}`) + tail;
  head = head.replace(/ --permission-mode(=|\s+)('[^']*'|\S+)/g, '');
  return head.replace(/^(\s*claude)\b/, (m) => `${m} --permission-mode ${f.mode === 'auto' ? 'auto' : 'default'}${own ? ` ${ours}` : ''}`) + tail;
}
module.exports = { AREAS, check, rules, apply, learn, lifts, now, text, write, nie };
