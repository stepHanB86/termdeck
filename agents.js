// termdeck – Startbefehle für die KI-Programme: Modelle, für die man angemeldet ist, und das Fortsetzen einer Sitzung
const fs = require('fs');
const path = require('path');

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
const NO_UPDATE = 'check_for_update_on_startup=false'; // das Update-Menü beim Start würde jeden Auftrag aufhalten
// Befehl, der eine beendete Sitzung mit ihrem ganzen Verlauf wieder öffnet
function resumeCmd({ kind, id, args = [], model }) {
  let keep = keepArgs(args, kind);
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
module.exports = { keepArgs, resumeCmd, codexModels, sessionId, NO_UPDATE, q };
