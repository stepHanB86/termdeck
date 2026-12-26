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
function check({ mode, areas = [], own = [] } = {}) {
  if (!['', 'auto', 'ask'].includes(mode)) return { error: 'Bitte wähle, wie selbstständig gearbeitet wird.' };
  const l = [...new Set((Array.isArray(own) ? own : []).map((x) => String(x).replace(/\s+/g, ' ').trim()).filter(Boolean).map((x) => x.replace(/ \*$/, '')))];
  const bad = l.find((x) => !CMD.test(x)); if (bad) return { error: `„${bad.slice(0, 40)}“ geht hier nicht. Schreib nur den Anfang des Befehls, zum Beispiel: git push` };
  if (l.length > 30) return { error: 'Höchstens 30 eigene Befehle.' };
  return { ok: true, value: { mode, areas: AREAS.map((a) => a.id).filter((id) => Array.isArray(areas) && areas.includes(id)), own: l } };
}
const rules = (f) => [...new Set([...AREAS.filter((a) => f?.areas?.includes(a.id)).flatMap((a) => a.cmds), ...(f?.own || [])])].map((c) => `Bash(${c} *)`);

// Startbefehl anpassen. strict: Kräfte mit Postfach oder Telefon behalten ihre eigene, engere Abschottung
function apply(cmd, f, { dir, strict } = {}) {
  if (!/^\s*claude\b/.test(cmd || '')) return cmd;
  const file = path.join(dir, 'freigaben.json'), ours = q(`--settings=${file}`), at = cmd.search(/ -- /), head0 = at < 0 ? cmd : cmd.slice(0, at), tail = at < 0 ? '' : cmd.slice(at); // hinter -- steht der erste Auftrag
  let head = head0.split(` ${ours}`).join('').split(` --settings=${file}`).join('');
  if (f && (strict || !f.mode)) head = head.replace(/ --permission-mode(=|\s+)(auto|default)(?=\s|$)/g, ''); // zurückgenommen oder nicht erlaubt
  if (!f?.mode || strict || /--(allow-)?dangerously-skip-permissions|bypassPermissions/.test(head)) return head + tail;
  const r = f.mode === 'auto' ? rules(f) : [];
  if (r.length && /\s--settings[\s=]/.test(head)) return head + tail; // eigene Einstellungsdatei: nichts lockern, wenn die Regeln nicht mitkämen
  if (r.length) { const t = `${file}.neu`; fs.writeFileSync(t, JSON.stringify({ permissions: { ask: r } }, null, 1), { mode: 0o600 }); fs.renameSync(t, file); }
  head = head.replace(/ --permission-mode(=|\s+)('[^']*'|\S+)/g, '');
  return head.replace(/^(\s*claude)\b/, (m) => `${m} --permission-mode ${f.mode === 'auto' ? 'auto' : 'default'}${r.length ? ` ${ours}` : ''}`) + tail;
}
module.exports = { AREAS, check, rules, apply };
