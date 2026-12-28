// termdeck – Freigaben: Wie selbstständig arbeiten die Claude-Kräfte, und wobei fragen sie trotzdem immer?
// Ohne Wahl bleibt alles, wie es in Claude Code eingestellt ist. „auto“ ist Claude Codes eigener Modus: Riskantes prüft und stoppt er weiterhin selbst.
const fs = require('fs'), path = require('path');
const { q } = require('./agents.js');

// Bereiche, bei denen immer gefragt werden kann. Fragen-Regeln gelten in jedem Modus, auch in verketteten Befehlen
const AREAS = [
  { id: 'delete', name: 'Dateien löschen', cmds: ['rm', 'rmdir', 'unlink', 'shred', 'git clean'] },
  { id: 'publish', name: 'Hochladen und veröffentlichen', cmds: ['git push', 'gh pr create', 'gh pr merge', 'gh release', 'npm publish', 'rsync', 'scp'] },
  { id: 'install', name: 'Programme installieren', cmds: ['sudo', 'apt', 'apt-get', 'brew', 'npm install', 'npm i', 'pip install', 'pip3 install', 'flatpak', 'snap'] },
  { id: 'server', name: 'Auf anderen Rechnern arbeiten', cmds: ['ssh', 'docker', 'kubectl'] },
];
const CMD = /^[\p{L}\d][\p{L}\d ._+@/:=-]{0,59}$/u;
const tidy = (l) => [...new Set((Array.isArray(l) ? l : []).map((x) => String(x).replace(/\s+/g, ' ').trim()).filter(Boolean).map((x) => x.replace(/ \*$/, '')))];
function check({ mode, areas = [], own = [], allow = [] } = {}) {
  if (!['', 'auto', 'ask'].includes(mode)) return { error: 'Bitte wähle, wie selbstständig gearbeitet wird.' };
  const l = tidy(own);
  const bad = l.find((x) => !CMD.test(x)); if (bad) return { error: `„${bad.slice(0, 40)}“ geht hier nicht. Schreib nur den Anfang des Befehls, zum Beispiel: git push` };
  if (l.length > 30) return { error: 'Höchstens 30 eigene Befehle.' };
  return { ok: true, value: { mode, areas: AREAS.map((a) => a.id).filter((id) => Array.isArray(areas) && areas.includes(id)), own: l, ...(tidy(allow).length ? { allow: tidy(allow).filter((x) => CMD.test(x) && !l.includes(x)).slice(0, 60) } : {}) } };
}
const rules = (f) => [...new Set([...AREAS.filter((a) => f?.areas?.includes(a.id)).flatMap((a) => a.cmds), ...(f?.own || [])])].filter((c) => !f?.allow?.includes(c)).map((c) => `Bash(${c} *)`);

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

// Startbefehl anpassen. strict: Kräfte mit Postfach oder Telefon behalten ihre eigene, engere Abschottung
function apply(cmd, f, { dir, strict } = {}) {
  if (!/^\s*claude\b/.test(cmd || '')) return cmd;
  const file = path.join(dir, 'freigaben.json'), ours = q(`--settings=${file}`), at = cmd.search(/ -- /), head0 = at < 0 ? cmd : cmd.slice(0, at), tail = at < 0 ? '' : cmd.slice(at); // hinter -- steht der erste Auftrag
  let head = head0.split(` ${ours}`).join('').split(` --settings=${file}`).join('');
  if (f && (strict || !f.mode)) head = head.replace(/ --permission-mode(=|\s+)(auto|default)(?=\s|$)/g, ''); // zurückgenommen oder nicht erlaubt
  const yes = strict ? [] : (f?.allow || []).map((c) => `Bash(${c} *)`); if ((!f?.mode && !yes.length) || strict || /--(allow-)?dangerously-skip-permissions|bypassPermissions/.test(head)) return head + tail;
  const r = f.mode === 'auto' ? rules(f) : [];
  const own = r.length || yes.length; if (own && /\s--settings[\s=]/.test(head)) return head + tail; // eigene Einstellungsdatei: nichts lockern, wenn die Regeln nicht mitkämen
  if (own) { const t = `${file}.neu`; fs.writeFileSync(t, JSON.stringify({ permissions: { ...(r.length ? { ask: r } : {}), ...(yes.length ? { allow: yes } : {}) } }, null, 1), { mode: 0o600 }); fs.renameSync(t, file); }
  if (!f.mode) return head.replace(/^(\s*claude)\b/, (m) => `${m} ${ours}`) + tail;
  head = head.replace(/ --permission-mode(=|\s+)('[^']*'|\S+)/g, '');
  return head.replace(/^(\s*claude)\b/, (m) => `${m} --permission-mode ${f.mode === 'auto' ? 'auto' : 'default'}${own ? ` ${ours}` : ''}`) + tail;
}
module.exports = { AREAS, check, rules, apply, learn };
