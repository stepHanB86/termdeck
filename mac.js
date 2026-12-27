// termdeck – was auf dem Mac anders ist: Suchpfade beim Start aus dem Finder, Menüleiste, Musik und Lautstärke
const { execFile, execFileSync, spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
// Aus dem Finder gestartet kennt ein Programm weder Homebrew noch ~/.local/bin noch die Sprache. Die Anmelde-Shell weiß es.
function paths(env = process.env) {
  const have = (env.PATH || '').split(':').filter(Boolean); let more = [];
  if (!env.TERM_PROGRAM && !env.TERMDECK_HIDDEN) try { const o = execFileSync(env.SHELL || '/bin/zsh', ['-ilc', 'printf "\\n<%s>\\n" "$PATH"'], { encoding: 'utf8', timeout: 4000, stdio: ['ignore', 'pipe', 'ignore'] }); more = (/<([^<>\n]*)>\s*$/.exec(o)?.[1] || '').split(':').filter(Boolean); } catch {}
  env.PATH = [...new Set([...more, ...have, path.join(os.homedir(), '.local', 'bin'), '/opt/homebrew/bin', '/usr/local/bin', '/usr/bin', '/bin', '/usr/sbin', '/sbin'])].join(':');
  if (!/UTF-?8/i.test(env.LC_ALL || env.LC_CTYPE || env.LANG || '')) env.LANG = 'de_DE.UTF-8';
}
// Ohne Menü gibt es auf dem Mac kein ⌘C, ⌘V und ⌘Q
const menu = () => [
  { role: 'appMenu', label: 'TermDeck', submenu: [{ role: 'about', label: 'Über TermDeck' }, { type: 'separator' }, { role: 'hide', label: 'TermDeck ausblenden' }, { role: 'hideOthers', label: 'Andere ausblenden' }, { role: 'unhide', label: 'Alle einblenden' }, { type: 'separator' }, { role: 'quit', label: 'TermDeck beenden' }] },
  { label: 'Bearbeiten', submenu: [{ role: 'undo', label: 'Widerrufen' }, { role: 'redo', label: 'Wiederholen' }, { type: 'separator' }, { role: 'cut', label: 'Ausschneiden' }, { role: 'copy', label: 'Kopieren' }, { role: 'paste', label: 'Einfügen' }, { role: 'selectAll', label: 'Alles auswählen' }] },
  { role: 'windowMenu', label: 'Fenster', submenu: [{ role: 'minimize', label: 'Im Dock ablegen' }, { role: 'zoom', label: 'Zoomen' }, { role: 'togglefullscreen', label: 'Vollbild' }] },
];
const script = (s, ms = 6000) => new Promise((ok) => execFile('/usr/bin/osascript', ['-e', s], { timeout: ms }, (e, o) => ok(e ? null : String(o).trim())));
const PLAYERS = ['Spotify', 'Music'];
const installed = (n) => ['/Applications', '/System/Applications', path.join(os.homedir(), 'Applications')].some((d) => fs.existsSync(path.join(d, `${n}.app`)));
const running = async (n, run = script) => (await run(`application "${n}" is running`)) === 'true';

// Spricht ein Agent, werden Spotify und Musik über ihren eigenen Regler leiser, alles andere (Browser, Filme) über den Tonhelfer, ab macOS 14.4.
// Der Helfer dämpft nur, solange er läuft: Endet er, auch durch einen Absturz, ist der Ton sofort wieder wie vorher
function others({ help = path.join(__dirname, 'mac', 'bin', 'termdeck-ton'), start = spawn } = {}) {
  let p = null, bad = 0;
  const say = (t) => { try { p?.stdin.write(t + '\n'); } catch {} };
  return {
    set(g, hush) { if (Date.now() < bad) return; if (p) return say(`${g} ${hush ? 1 : 0}`); if (start === spawn && !fs.existsSync(help)) return; const q = p = start(help, ['leiser', String(g), hush ? '1' : '0'], { stdio: ['pipe', 'ignore', 'pipe'] }); let err = ''; q.stdin.on('error', () => {}); q.stderr?.on('data', (d) => { err = (err + d).slice(-300); }); q.on('error', () => { if (p === q) p = null; bad = Date.now() + 60000; }); q.on('exit', (c) => { if (p === q) p = null; if (c) { bad = Date.now() + 60000; console.warn('Leiser stellen:', err.trim()); } }); },
    off() { if (!p) return; say('aus'); p = null; }, stop() { try { p?.kill('SIGTERM'); } catch {} p = null; },
  };
}
const LOW = 0.3, HUSH = { stumm: 0, kaum: 0.05, leicht: 0.1, deutlich: 0.2 };
function leiser({ file, enabled = () => true, soft = () => 'leicht', run = script, has = installed, rest = run === script ? others() : null }) {
  let was = new Map(), lease = 0, chain = Promise.resolve(), goal = 1;
  const next = (f) => (chain = chain.then(f, f)), note = () => { try { if (was.size) fs.writeFileSync(file, JSON.stringify([...was])); else fs.rmSync(file, { force: true }); } catch {} };
  const vol = async (n) => { const v = await run(`tell application "${n}" to get sound volume`); return /^\d+$/.test(v || '') ? +v : null; }, put = (n, v) => run(`tell application "${n}" to set sound volume to ${Math.round(v)}`);
  const low = (g) => next(async () => { if (goal !== g) return; for (const n of PLAYERS) { if (!was.has(n)) { if (!has(n) || !(await running(n, run))) continue; const v = await vol(n); if (v === null || v < 1) continue; was.set(n, v); note(); } if (goal === g) await put(n, was.get(n) * g); } });
  const back = () => next(async () => { if (goal !== 1) return; for (const [n, v] of was) { if (await running(n, run)) await put(n, v); was.delete(n); } note(); });
  const off = () => { clearTimeout(lease); if (goal === 1) return Promise.resolve(); goal = 1; rest?.off(); return back(); };
  return {
    on(ms = 8000, hush = false) { if (!enabled()) return Promise.resolve(false); clearTimeout(lease); lease = setTimeout(off, Math.min(180000, Math.max(1000, +ms || 8000))); const g = hush ? HUSH[soft()] ?? HUSH.leicht : LOW; if (goal === g) return Promise.resolve(true); goal = g; rest?.set(g, hush); return low(g).then(() => true); },
    off, level: () => goal,
    stop() { clearTimeout(lease); goal = 1; rest?.stop(); for (const [n, v] of was) try { execFileSync('/usr/bin/osascript', ['-e', `if application "${n}" is running then tell application "${n}" to set sound volume to ${Math.round(v)}`], { timeout: 1500, stdio: 'ignore' }); } catch {} was.clear(); note(); },
    async heal() { let old; try { old = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return; } was = new Map(old.filter((x) => PLAYERS.includes(x?.[0]) && Number.isFinite(x[1]))); goal = 1; await back(); },
  };
}

// ---------- Rechner auf Zuruf ----------
const nice = (s) => String(s).replace(/[\\"]/g, ' ');
async function control(what, run = script) {
  if (what === 'louder' || what === 'quieter') { await run(`set volume output volume ((output volume of (get volume settings)) ${what === 'louder' ? '+' : '-'} 10)`); return { ok: true, text: what === 'louder' ? 'Lauter.' : 'Leiser.' }; }
  const c = { pause: 'pause', play: 'play', next: 'next track', previous: 'previous track' }[what]; if (!c) return { error: 'Das kann ich nicht steuern.' };
  const on = []; for (const n of PLAYERS) if (await running(n, run)) on.push([n, await run(`tell application "${n}" to get player state as string`)]);
  const at = (on.find((x) => x[1] === 'playing') || on.find((x) => x[1] === 'paused') || on[0])?.[0]; if (!at) return { error: 'Weder Spotify noch Musik ist offen. Videos im Browser kann ich auf dem Mac nicht steuern.' };
  if ((await run(`tell application "${at}" to ${c}`)) === null) return { error: `macOS lässt TermDeck ${at === 'Music' ? 'Musik' : at} noch nicht steuern. Erlaube es unter Systemeinstellungen, Datenschutz und Sicherheit, Automation.` };
  return { ok: true, text: { pause: 'Pausiert.', play: 'Läuft weiter.', next: 'Nächster Titel.', previous: 'Voriger Titel.' }[what] };
}
async function spotify(uri, run = script) { // true = spielt
  if ((await run(`tell application "Spotify" to play track "${nice(uri)}"`, 25000)) === null) return false;
  for (let i = 0; i < 12; i++) { if ((await run('tell application "Spotify" to get player state as string')) === 'playing') return true; await new Promise((r) => setTimeout(r, 400)); } return false;
}
// Programme mit ihrem deutschen Namen, wie der Finder sie zeigt
const DE = { Calendar: 'Kalender', Contacts: 'Kontakte', Notes: 'Notizen', Reminders: 'Erinnerungen', Photos: 'Fotos', Music: 'Musik', Messages: 'Nachrichten', Maps: 'Karten', Calculator: 'Rechner', 'System Settings': 'Systemeinstellungen', Preview: 'Vorschau', TextEdit: 'Textedit', Books: 'Bücher', 'App Store': 'App Store', Weather: 'Wetter', Clock: 'Uhr', Dictionary: 'Lexikon', 'Voice Memos': 'Sprachmemos' };
function apps(norm) {
  const o = new Map(); for (const d of ['/Applications', '/System/Applications', '/Applications/Utilities', '/System/Applications/Utilities', path.join(os.homedir(), 'Applications')]) { let l = []; try { l = fs.readdirSync(d); } catch {} for (const f of l) if (f.endsWith('.app') && !o.has(f)) { const n = f.slice(0, -4); o.set(f, { id: path.join(d, f), name: DE[n] || n, names: [n, DE[n]].filter(Boolean).map(norm) }); } }
  return [...o.values()];
}
module.exports = { paths, menu, leiser, others, control, spotify, apps, installed, script };
