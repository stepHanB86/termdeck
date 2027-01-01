// TARVI – Startbefehle für die KI-Programme: Modelle, für die man angemeldet ist, und das Fortsetzen einer Sitzung
const fs = require('fs');
const path = require('./pfad.js');

const q = (x) => (/^[\w@%+=:,./-]+$/.test(x) ? x : `'${String(x).replace(/'/g, `'\\''`)}'`);
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

// Optionen, die beim Fortsetzen erhalten bleiben. Alles andere (vor allem der erste Auftrag) darf nicht noch einmal gesendet werden.
const KEEP = {
  claude: { flags: ['--dangerously-skip-permissions', '--allow-dangerously-skip-permissions', '--verbose', '--chrome', '--no-chrome', '--strict-mcp-config', '--ide'],
    values: ['--model', '--permission-mode', '--add-dir', '--mcp-config', '--settings', '--setting-sources', '--append-system-prompt', '--append-system-prompt-file', '--system-prompt', '--effort', '--agent', '--allowedTools', '--allowed-tools', '--disallowedTools', '--disallowed-tools', '--plugin-dir', '--fallback-model'] },
  codex: { flags: ['--search', '--full-auto', '--dangerously-bypass-approvals-and-sandbox', '--no-alt-screen', '--oss'],
    values: ['--model', '-m', '--config', '-c', '--sandbox', '-s', '--ask-for-approval', '-a', '--profile', '-p', '--add-dir', '--enable', '--disable'] },
};
function keepArgs(args, kind) {
  const k = KEEP[kind], out = [];
  for (let i = 0; i < args.length && args[i] !== '--'; i++) {
    const a = args[i], name = a.split('=')[0];
    if (k.flags.includes(a)) out.push(a);
    else if (k.values.includes(name) && a.includes('=')) out.push(a);
    else if (k.values.includes(a) && args[i + 1] !== undefined) out.push(a, args[++i]);
  }
  return out;
}
// ---------- Codex: weitere Ordner ----------
// Seit Codex 0.180 bricht „codex resume --add-dir“ sofort ab („Cannot confirm --add-dir …“). Beim Fortsetzen kommen die Ordner deshalb als Einstellung mit;
// writable_roots allein bliebe wirkungslos, erst zusammen mit sandbox_mode sind sie beschreibbar.
const ROOTS = 'sandbox_workspace_write.writable_roots=', MODE = 'sandbox_mode=', WS = `${MODE}"workspace-write"`;
const codexDir = () => process.env.TERMDECK_CODEX_DIR || path.join(path.home(), '.codex');
const confOf = () => { try { return fs.readFileSync(path.join(codexDir(), 'config.toml'), 'utf8'); } catch { return ''; } };
const codexSays = () => /^\s*developer_instructions\s*=/m.test(confOf().split(/^\s*\[/m)[0]); // eigene Anweisung in der Codex-Einstellung: nie überschreiben
const listOf = (s) => { try { const l = JSON.parse(s); return Array.isArray(l) ? l.filter((x) => typeof x === 'string') : []; } catch { return []; } };
function codexRoots(args) {
  const out = [];
  for (let i = 0; i < args.length && args[i] !== '--'; i++) { const a = args[i]; if (a.startsWith('--add-dir=')) out.push(a.slice(10)); else if (a === '--add-dir' && args[i + 1]) out.push(args[++i]); else if ((a === '-c' || a === '--config') && args[i + 1]?.startsWith(ROOTS)) out.push(...listOf(args[++i].slice(ROOTS.length))); }
  return [...new Set(out)];
}
// Wer Codex anders eingestellt hat (nur lesen, ganz ohne Schutz, eigenes Rechteprofil, Ordner nicht vertraut), behält das: Weitere Ordner dürfen die Rechte nie verschieben
function rootsFit(args, cwd) {
  if (args.some((a) => a === '--dangerously-bypass-approvals-and-sandbox' || a === '--profile' || a === '-p' || a.startsWith('--profile='))) return false;
  const s = args.map((a, i) => (a === '-s' || a === '--sandbox' ? args[i + 1] : a.startsWith('--sandbox=') ? a.slice(10) : a.startsWith(MODE) ? a.slice(MODE.length).replace(/["']/g, '') : null)).filter(Boolean).at(-1);
  const c = confOf(), top = c.split(/^\s*\[/m)[0], m = s || /^\s*sandbox_mode\s*=\s*["']([\w-]+)/m.exec(top)?.[1]; if (m && m !== 'workspace-write' || !s && /^\s*(default_permissions|profile)\s*=/m.test(top)) return false;
  const at = cwd ? c.indexOf(`[projects."${cwd}"]`) : -1; return !(at >= 0 && /^[^\n]*\n(?:(?!\s*\[)[^\n]*\n)*?\s*trust_level\s*=\s*["']untrusted/.test(c.slice(at)));
}
function withRoots(args, dirs, cwd) {
  const out = [], fit = rootsFit(args, cwd);
  for (let i = 0; i < args.length; i++) { const a = args[i], n = args[i + 1]; if (a.startsWith('--add-dir=')) continue; if (a === '--add-dir' || (a === '-c' || a === '--config') && n?.startsWith(ROOTS) || fit && dirs.length && ((a === '-c' || a === '--config') && n?.startsWith(MODE) || a === '-s' || a === '--sandbox')) { i++; continue; } if (fit && dirs.length && a.startsWith('--sandbox=')) continue; out.push(a); }
  if (!fit || !dirs.length) return out;
  const own = /^\s*writable_roots\s*=\s*(\[[^\]]*\])/m.exec(confOf()); // eigene Freigaben aus der Codex-Einstellung nicht überschreiben
  return ['-c', WS, '-c', ROOTS + JSON.stringify([...new Set([...(own ? listOf(own[1].replace(/'/g, '"').replace(/,\s*\]/, ']')) : []), ...dirs])]), ...out];
}
const split = (cmd) => [...String(cmd).matchAll(/(?:'[^']*'|\\.|[^\s'\\])+/g)].map(([w]) => w.replace(/'([^']*)'|\\(.)/g, (m, x, y) => x ?? y));
const isResume = (cmd) => /^\s*codex resume\b/.test(cmd);
// Ordner in einem fertigen Fortsetzen-Befehl austauschen; alte Befehle mit --add-dir werden dabei gültig gemacht
function codexDirs(cmd, add, drop = [], cwd) {
  if (!isResume(cmd)) return cmd; const l = split(cmd).slice(2), id = l.pop(), dirs = [...new Set([...codexRoots(l).filter((d) => !drop.includes(d)), ...add])];
  return ['codex', 'resume', ...withRoots(l, dirs, cwd).map(q), id].join(' ');
}
// Ohne jede Einstellung verbindet sich Codex mit seinem gemeinsamen Hintergrunddienst: der Weg, wenn dieser die Sitzung noch festhält
function codexPlain(cmd) { if (!isResume(cmd)) return cmd; const l = split(cmd), i = l.findIndex((x) => x === '--model' || x === '-m'); return ['codex', 'resume', ...(i > 0 ? ['--model', q(l[i + 1])] : []), l.at(-1)].join(' '); }
const NO_UPDATE = 'check_for_update_on_startup=false'; // das Update-Menü beim Start würde jeden Auftrag aufhalten
// Befehl, der eine beendete Sitzung mit ihrem ganzen Verlauf wieder öffnet
function resumeCmd({ kind, id, args = [], model, cwd }) {
  let keep = keepArgs(args, kind);
  if (kind === 'codex') keep = withRoots(keep, codexRoots(keep), cwd);
  const at = keep.findIndex((a) => a === '--model' || a === '-m'), given = at >= 0 ? keep[at + 1] : null;
  // Wurde das Modell unterwegs gewechselt, gilt das zuletzt benutzte
  if (model && !/^</.test(model) && (kind === 'codex' || (given && !model.includes(given.replace(/\[.*$/, ''))))) { if (at >= 0) keep.splice(at, 2); keep.push('--model', model); }
  if (kind === 'claude') return ['claude', ...keep.map(q), '--resume', id].join(' ');
  if (!keep.includes(NO_UPDATE)) keep = ['-c', NO_UPDATE, ...keep];
  return ['codex', 'resume', ...keep.map(q), id].join(' ');
}
// Modelle der Codex-Anmeldung: Codex hält die Liste selbst aktuell
function codexModels(dir) {
  try {
    if (!fs.existsSync(path.join(dir, 'auth.json'))) return [];
    const l = JSON.parse(fs.readFileSync(path.join(dir, 'models_cache.json'), 'utf8')).models || [];
    return l.filter((m) => m.visibility === 'list' && /^[\w.-]+$/.test(m.slug || '')).sort((a, b) => (a.priority || 99) - (b.priority || 99)).map((m) => ({ id: m.slug, name: String(m.display_name || m.slug).slice(0, 40) }));
  } catch { return []; }
}
const sessionId = (file) => (UUID.exec(path.basename(file || '', '.jsonl').replace(/^rollout-[\dT-]{19}-/, '')) || [])[0] || null;
module.exports = { codexSays, codexRoots, rootsFit, codexDirs, codexPlain, keepArgs, resumeCmd, codexModels, sessionId, NO_UPDATE, q };
