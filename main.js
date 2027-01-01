// TARVI – Hauptprozess: Fenster, PTYs, Sitzung speichern
const { app, BrowserWindow, ipcMain, clipboard, Menu, session, safeStorage, dialog, Notification, protocol, WebContentsView, desktopCapturer } = require('electron');
protocol.registerSchemesAsPrivileged([require('./raeume.js').SCHEME, require('./social.js').SCHEME, require('./buero.js').SCHEME]); // Räume laufen unter einer eigenen Herkunft
const { spawn } = require('child_process');
const path = require('./pfad.js');
const fs = require('fs');
const os = require('os');
const pty = require('node-pty');
const proz = require('./proz.js'), MAC = proz.MAC, WIN = proz.WIN, W = WIN ? require('./win.js') : null;

// Nur ein TARVI je Benutzerordner: Zwei gleichzeitig überschreiben sich den Stand, jedes kennt nur seine eigenen Kräfte, und beide sprechen.
// Ein zweiter Start holt das laufende Fenster nach vorn. Beendet sich das laufende gerade, startet es danach neu.
if (MAC) require('./mac.js').paths(); else if (WIN) { W.paths(); app.setAppUserModelId('io.github.termdeck'); } // vor allem anderen: hier hängen alle Programme dran, die TARVI startet
if (!app.requestSingleInstanceLock()) { console.log('TARVI läuft schon'); app.exit(0); return; }
let quitting = false; app.on('before-quit', () => { quitting = true; });
app.on('second-instance', () => { if (quitting) return void app.relaunch(); if (process.env.TERMDECK_HIDDEN || !win || win.isDestroyed()) return; if (win.isMinimized()) win.restore(); win.show(); win.focus(); });

const SESSION_FILE = process.env.TERMDECK_SESSION || path.join(app.getPath('userData'), 'session.json');
const ptys = new Map(); // id -> pty
const owners = new Map(); // id -> webContents (Dashboard oder gelöstes Fenster); null = unterwegs
const inTransit = new Map(); // id -> { data: [], payload } während des Umzugs
let nextId = 1;
let win = null;
let meetings = null; // siehe meeting.js
let team = null; // siehe team.js
const allWins = () => BrowserWindow.getAllWindows().filter((w) => !w.isDestroyed());
// Ein Schleier für alle Kräfte: Die Cloud-KI sieht Platzhalter, die Leitung sieht hier wieder die echten Werte
const Schleier = require('./schwaerzen.js').schleier({ namen: () => buero?.eigene?.() || [], max: 60000, ab: 1000 + Math.floor(Math.random() * 8000) * 10 });
const broadcast = (ch, ...args) => { if (ch === 'meetings:changed') setTimeout(() => raeume?.onMeeting(args[0]), 0); if (ch === 'buero:state' || ch === 'social:state') setTimeout(() => handy?.bereich(ch.split(':')[0]), 0); if (/^team:/.test(ch) && Schleier.n) args = args.map(Schleier.zeig); for (const w of allWins()) w.webContents.send(ch, ...args); };

function cwdOf(id) {
  const p = ptys.get(id);
  if (!p) return null;
  return proz.cwd(p.pid);
}

// Testmodus: Audiodatei statt Mikrofon (TERMDECK_FAKE_AUDIO=/pfad.wav)
if (process.env.TERMDECK_FAKE_AUDIO) {
  app.commandLine.appendSwitch('use-fake-device-for-media-stream');
  app.commandLine.appendSwitch('use-file-for-fake-audio-capture', process.env.TERMDECK_FAKE_AUDIO);
}
// Testmodus: TERMDECK_SHOT=/pfad.png → unsichtbar starten, Screenshot, beenden
const SHOT = process.env.TERMDECK_SHOT;
// Testmodus: TERMDECK_HIDDEN=1 → Fenster bleibt unsichtbar, Bedienung nur über --remote-debugging-port
const HIDDEN = !!process.env.TERMDECK_HIDDEN;

// Fensterzustand (Größe, Position, maximiert/Vollbild) vom letzten Mal wiederherstellen.
// Erster Start: maximiert, kein Vollbild. Vollbild nur, wenn du es zuletzt anhattest (F11).
const WINDOW_FILE = path.join(app.getPath('userData'), 'window.json');
function loadWindowState() {
  try {
    const s = JSON.parse(fs.readFileSync(WINDOW_FILE, 'utf8'));
    const { screen } = require('electron');
    const b = s.bounds;
    // Nur übernehmen, wenn das Fenster noch auf einem vorhandenen Bildschirm liegt
    const onScreen = b && screen.getAllDisplays().some(({ workArea: a }) => b.x < a.x + a.width && b.x + b.width > a.x && b.y < a.y + a.height && b.y + b.height > a.y);
    return { bounds: onScreen ? b : null, maximized: !!s.maximized, fullscreen: !!s.fullscreen };
  } catch { return { bounds: null, maximized: true, fullscreen: false }; }
}
// Letzte „normale“ Größe selbst merken: unter Linux liefert getNormalBounds() im Vollbild die Vollbild-Größe
let normalBounds = null;
function trackNormalBounds(w) {
  const note = () => { if (!w.isDestroyed() && !w.isFullScreen() && !w.isMaximized() && !w.isMinimized()) normalBounds = w.getBounds(); };
  for (const ev of ['resize', 'move', 'leave-full-screen', 'unmaximize']) w.on(ev, note);
}
function saveWindowState(w) {
  try {
    const bounds = normalBounds || (!w.isFullScreen() && !w.isMaximized() ? w.getBounds() : null);
    fs.writeFileSync(WINDOW_FILE, JSON.stringify({ bounds, maximized: w.isMaximized(), fullscreen: w.isFullScreen() }));
  } catch {}
}

// Hinweise auf dem Schreibtisch räumen sich selbst weg. Liegen gebliebene zählt das Dock sonst als rote Zahl am Symbol, das sieht nach mehreren Fenstern aus
const notes = new Set(); function brief(n, ms = 10000) { notes.add(n); const end = () => { if (!notes.delete(n)) return; clearTimeout(t); try { n.close(); } catch {} }, t = setTimeout(end, ms); n.end = end; n.on('click', end); n.show(); }
app.on('browser-window-focus', () => { for (const n of [...notes]) n.end(); });
// Eigene Fenster zeigen nur TARVI: keine fremde Seite, kein weiteres Fenster aus einem angezeigten Text heraus
const fixed = (w) => { w.webContents.on('will-navigate', (e) => e.preventDefault()); w.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); return w; };
function createWindow() {
  const ws = SHOT || HIDDEN ? { bounds: null } : loadWindowState();
  win = new BrowserWindow({
    show: false,
    ...(HIDDEN ? { paintWhenInitiallyHidden: true } : {}),
    width: +process.env.TERMDECK_W || 1600,
    height: +process.env.TERMDECK_H || 900,
    ...(ws.bounds || {}),
    backgroundColor: '#14141c',
    title: 'TARVI',
    icon: path.join(__dirname, 'assets', 'termdeck.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      ...(HIDDEN ? { backgroundThrottling: false } : {}),
    },
  });
  Menu.setApplicationMenu(MAC ? Menu.buildFromTemplate(require('./mac.js').menu()) : null);
  win.loadFile(path.join(__dirname, 'app', 'index.html'), SHOT ? { query: { shot: '1' } } : undefined);
  if (!SHOT) {
    if (ws.bounds) normalBounds = ws.bounds;
    trackNormalBounds(win);
    if (ws.maximized) win.maximize();
    if (ws.fullscreen) win.setFullScreen(true);
    if (!HIDDEN) win.show();
    win.on('close', () => saveWindowState(win));
  }
  fixed(win);
  win.on('closed', () => { win = null; for (const w of allWins()) w.close(); });
  if (SHOT) {
    win.webContents.on('console-message', (_e, _l, msg) => console.log('[renderer]', msg));
    win.webContents.on('did-finish-load', () => {
      const script = process.env.TERMDECK_SCRIPT || '';
      setTimeout(async () => {
        if (script) await win.webContents.executeJavaScript(script).catch((e) => console.log('script error', e));
        setTimeout(async () => {
          const img = await win.webContents.capturePage();
          fs.writeFileSync(SHOT, img.toPNG());
          app.quit();
        }, 2500);
      }, 1500);
    });
  }
}

const STARTS = path.join(app.getPath('userData'), 'starts');
ipcMain.handle('pty:create', (_e, { cols, rows, cwd }) => {
  const id = nextId++;
  const shell = process.env.SHELL || '/bin/bash', ws = WIN && W.shell(STARTS); if (WIN) W.paths();
  let dir = cwd && fs.existsSync(cwd) ? cwd : path.home();
  const p = pty.spawn(ws ? ws.file : shell, ws ? ws.args : MAC && /\/(zsh|bash)$/.test(shell) ? ['-l'] : [], { // auf dem Mac richtet erst die Anmelde-Shell den Suchpfad ein
    name: 'xterm-256color',
    cols: cols || 80,
    rows: rows || 24,
    cwd: WIN ? dir.replace(/\//g, '\\') : dir, ...(WIN ? { useConptyDll: true } : {}),
    env: { ...process.env, TERM: 'xterm-256color', COLORTERM: 'truecolor', TERM_PROGRAM: 'termdeck' },
  });
  ptys.set(id, p);
  owners.set(id, _e.sender);
  p.onData((data) => {
    const t = inTransit.get(id);
    if (t) return void t.data.push(data);
    const o = owners.get(id);
    if (o && !o.isDestroyed()) o.send('pty:data', id, data);
  });
  p.onExit(() => {
    const o = owners.get(id);
    ptys.delete(id); owners.delete(id); inTransit.delete(id);
    if (o && !o.isDestroyed()) o.send('pty:exit', id);
  });
  return id;
});

// ---------- Lösen / Andocken ----------
// Ausgabe anhalten (puffern), bevor der Inhalt für den Umzug serialisiert wird
ipcMain.handle('pty:hold', (_e, id) => { if (!inTransit.has(id)) inTransit.set(id, { data: [] }); return ptys.has(id); });
function openDetached(id, payload, bounds) {
  const tr = inTransit.get(id) || { data: [] };
  tr.payload = payload;
  inTransit.set(id, tr);
  const w = new BrowserWindow({
    width: bounds?.width || 960, height: bounds?.height || 620,
    x: bounds?.x, y: bounds?.y,
    backgroundColor: '#14141c', title: payload.title || 'TARVI',
    icon: path.join(__dirname, 'assets', 'termdeck.png'), autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  fixed(w);
  w.loadFile(path.join(__dirname, 'app', 'index.html'), { query: { single: String(id), ...(SHOT ? { shot: '1' } : {}) } });
  if (SHOT) {
    w.webContents.on('console-message', (_e, _l, msg) => console.log('[single]', msg));
    if (process.env.TERMDECK_SINGLE_SCRIPT) w.webContents.on('did-finish-load', () => setTimeout(() =>
      w.webContents.executeJavaScript(process.env.TERMDECK_SINGLE_SCRIPT).catch((e) => console.log('single script error', e)), 1200));
  }
  // Fenster zu = Terminal beenden (außer es wurde vorher angedockt)
  w.on('closed', () => { if (owners.get(id) === null || owners.get(id)?.isDestroyed?.()) { const p = ptys.get(id); if (p) try { p.kill(); } catch {} } });
  owners.set(id, null);
  return w;
}
ipcMain.on('pty:detach', (e, id, payload) => {
  if (!ptys.has(id)) return;
  const b = BrowserWindow.fromWebContents(e.sender)?.getBounds();
  openDetached(id, payload, b && { x: b.x + 80, y: b.y + 80, width: Math.min(1000, b.width - 160), height: Math.min(650, b.height - 160) });
});
// gelöstes Fenster holt sich Inhalt + zwischengepufferte Ausgabe ab
ipcMain.handle('single:init', (e, id) => {
  const t = inTransit.get(id);
  inTransit.delete(id);
  if (!ptys.has(id)) return null;
  owners.set(id, e.sender);
  return { ...(t?.payload || {}), pending: (t?.data || []).join(''), cwd: cwdOf(id) };
});
ipcMain.on('pty:dock', (e, id, payload) => {
  if (!ptys.has(id) || !win) return;
  const tr = inTransit.get(id) || { data: [] };
  tr.payload = payload;
  inTransit.set(id, tr);
  owners.set(id, win.webContents);
  win.webContents.send('pty:adopt', id, payload);
  win.focus();
  BrowserWindow.fromWebContents(e.sender)?.destroy();
});
ipcMain.handle('adopt:init', (_e, id) => {
  const t = inTransit.get(id);
  inTransit.delete(id);
  return { pending: (t?.data || []).join(''), cwd: cwdOf(id) };
});

ipcMain.on('pty:write', (_e, id, data) => ptys.get(id)?.write(data));
// Startbefehl tippen; Windows bekommt ihn in der Sprache von PowerShell
ipcMain.on('pty:start', (_e, id, cmd) => { const p = ptys.get(id); if (!p) return; try { p.write(`${WIN ? ' ' + W.startdatei(STARTS, W.befehl(cmd)) : cmd}\r`); } catch (e) { console.error('Startbefehl', e.message); } });
ipcMain.on('pty:resize', (_e, id, cols, rows) => {
  try { ptys.get(id)?.resize(Math.max(cols, 2), Math.max(rows, 1)); } catch {}
});
// OpenCode bleibt ohne Terminal manchmal hängen, wenn sein Hintergrunddienst schon weg ist. Der Verlauf liegt im Dienst, das Fenster darf hart enden.
function reap(p, now) {
  let pid; try { pid = findProc(p.pid, procTable(), 'opencode'); } catch {} if (!pid) return;
  const born = () => proz.born(pid), b = born();
  const end = () => { if (b && born() === b) try { process.kill(pid, 'SIGKILL'); } catch {} };
  if (now) end(); else setTimeout(end, 4000);
}
ipcMain.on('pty:kill', (_e, id) => {
  const p = ptys.get(id);
  if (p) { reap(p); try { p.kill(); } catch {} ptys.delete(id); }
});
// Terminals, in denen gerade gar nichts läuft: kein Agent, kein Programm, kein Befehl im Hintergrund
ipcMain.handle('pty:empty', () => { const t = procTable(); return [...ptys].filter(([id, p]) => !t.kids.get(p.pid)?.length && !team?.progOf(id) && !inTransit.has(id)).map(([id]) => id); });
ipcMain.handle('pty:cwd', (_e, id) => cwdOf(id));

let testClip = ''; // Tests fassen die echte Zwischenablage nicht an
ipcMain.handle('clip:write', (_e, text, type) => { try { if (HIDDEN) testClip = text; else clipboard.writeText(text, type || 'clipboard'); return HIDDEN || type === 'selection' || clipboard.readText() === text; } catch { return false; } });
ipcMain.handle('clip:read', (_e, type) => (HIDDEN ? testClip : clipboard.readText(type || 'clipboard')));

// ---------- Dateien/Bilder ins Terminal ziehen ----------
// Dateien ohne eigenen Pfad (Bilder aus dem Browser, Zwischenablage) landen hier und werden als Pfad eingefügt.
const DROP_DIR = path.join(app.getPath('userData'), 'drops');
const MAX_DROP = 30 * 1024 * 1024;
function dropName(name, ext) {
  const base = String(name || 'bild').replace(/[^\w.-]+/g, '_').replace(/^\.+/, '').slice(-80) || 'bild';
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
  return path.join(DROP_DIR, `${stamp}-${Math.random().toString(36).slice(2, 6)}-${ext && !base.includes('.') ? base + '.' + ext : base}`);
}
function writeDrop(name, bytes, ext) {
  fs.mkdirSync(DROP_DIR, { recursive: true });
  const f = dropName(name, ext);
  fs.writeFileSync(f, bytes);
  return f;
}
ipcMain.handle('drop:save', (_e, name, bytes) => {
  if (!bytes || bytes.byteLength > MAX_DROP) return null;
  return writeDrop(name, Buffer.from(bytes));
});
ipcMain.handle('drop:url', async (_e, url) => {
  try {
    if (!/^https?:\/\//i.test(url)) return null;
    const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
    const type = r.headers.get('content-type') || '';
    if (!r.ok || !type.startsWith('image/')) return null;
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > MAX_DROP) return null;
    const ext = type.split('/')[1].split(';')[0].replace('jpeg', 'jpg').replace('svg+xml', 'svg');
    return writeDrop(decodeURIComponent(new URL(url).pathname.split('/').pop() || 'bild'), buf, ext);
  } catch { return null; }
});
// Im Dateimanager kopierte Dateien (Strg+C) als Pfade
ipcMain.handle('clip:files', () => {
  const out = new Set(); if (HIDDEN) return [];
  for (const f of ['x-special/gnome-copied-files', 'text/uri-list']) { try { for (const l of clipboard.readBuffer(f).toString('utf8').split(/\r?\n/)) if (l.startsWith('file://')) out.add(require('url').fileURLToPath(l.trim())); } catch {} }
  return [...out].filter((p) => fs.existsSync(p)).slice(0, 20);
});
ipcMain.handle('clip:image', () => {
  if (HIDDEN) return null;
  const img = clipboard.readImage();
  return img.isEmpty() ? null : writeDrop('zwischenablage', img.toPNG(), 'png');
});
// alte abgelegte Dateien (> 14 Tage) aufräumen
try { for (const f of fs.readdirSync(DROP_DIR)) { const p = path.join(DROP_DIR, f); if (Date.now() - fs.statSync(p).mtimeMs > 14 * 864e5) fs.unlinkSync(p); } } catch {}

ipcMain.on('win:fullscreen', (e) => { const w = BrowserWindow.fromWebContents(e.sender); w?.setFullScreen(!w.isFullScreen()); });
ipcMain.on('win:title', (e, t) => { const w = BrowserWindow.fromWebContents(e.sender); if (w && w !== win) w.setTitle(t || 'TARVI'); });

// Layout: Blätter tragen ptyId; beim Speichern durch aktuelles Verzeichnis ersetzen
function withCwds(node, t = procTable()) {
  if (!node) return null;
  if (node.type === 'leaf') {
    const out = { type: 'leaf', cwd: cwdOf(node.ptyId) || node.cwd || null };
    const p = ptys.get(node.ptyId);
    const cpid = p && findClaude(p.pid, t);
    const sess = cpid && readSess(cpid);
    if (sess && transcriptPath(sess)) { out.claude = sess.sessionId; out.cwd = sess.cwd || out.cwd; }
    const xpid = p && !cpid && findCodex(p.pid, t), xf = xpid && codexFileFor(xpid);
    const op = p && !cpid && !xpid && findProc(p.pid, t, 'opencode'), oid = op && openSession(op), prog = p && team?.progOf(node.ptyId);
    if (oid) out.codex = `${agents.q(oc.bin() || 'opencode')} -s ${oid}`;
    else if (prog && kidsOfPid(p.pid).length) out.prog = { token: prog.token, cmd: prog.cmd };
    if (xf) out.codex = agents.resumeCmd({ kind: 'codex', id: agents.sessionId(xf), args: argsOf(xpid), model: readCodex(xf).model, cwd: out.cwd });
    return out;
  }
  return { ...node, a: withCwds(node.a, t), b: withCwds(node.b, t) };
}
ipcMain.on('session:save', (_e, state) => {
  try {
    fs.mkdirSync(path.dirname(SESSION_FILE), { recursive: true });
    fs.writeFileSync(SESSION_FILE, JSON.stringify({ ...state, tree: withCwds(state.tree) }, null, 2));
  } catch (err) { console.error('session save failed', err); }
});
ipcMain.handle('session:load', () => {
  try {
    const s = JSON.parse(fs.readFileSync(SESSION_FILE, 'utf8')); // Wer E-Mails oder Nachrichten liest, geht gleich abgeschottet wieder auf, sonst bliebe das Postfach gesperrt
    (function walk(n) { if (!n) return; if (n.type !== 'leaf') { walk(n.a); walk(n.b); return; } try { const c = n.claude && team?.restoreCmd(n.claude, n.cwd); if (c) n.start = ' ' + c; else if (n.claude && team) n.start = team.named(n.start || ` claude --resume ${n.claude}`, n.claude); } catch (e) { console.error('restore', e); } })(s.tree);
    // Leere Terminals kommen nicht wieder: Darin lief nichts, und mit jedem Neustart würden es mehr
    const run = (n) => n.claude || n.codex || n.prog, keep = (n) => { if (!n || n.type === 'leaf') return n && run(n) ? n : null; const a = keep(n.a), b = keep(n.b); return a && b ? { ...n, a, b } : a || b; }, first = (n) => (n?.type === 'split' ? first(n.a) : n);
    s.tree = keep(s.tree) || first(s.tree); return s;
  } catch { return null; }
});

const whichBin = WIN ? W.which : (cmd) => { if (HIDDEN && process.env.TERMDECK_NUR_PFAD) { const f = process.env.PATH.split(':').map((d) => path.join(d, cmd)).find((x) => fs.existsSync(x)); return f || null; } for (const d of [...(process.env.PATH || '').split(':'), path.join(path.home(), '.local', 'bin'), path.join(path.home(), '.npm-global', 'bin'), path.join(path.home(), '.opencode', 'bin'), '/opt/homebrew/bin', '/usr/local/bin', '/usr/bin']) { const f = path.join(d, cmd); try { fs.accessSync(f, fs.constants.X_OK); return f; } catch {} } return null; };
const agents = require('./agents.js');
const oc = require('./opencode.js')({ which: whichBin });

// ---------- KI-Status: Claude-Code-Sitzungen in den Terminals erkennen ----------
const CLAUDE_DIR = process.env.TERMDECK_CLAUDE_DIR || path.join(path.home(), '.claude');
const transcripts = new Map(); // Datei -> { offset, rest, model, ctx, out }

function procTable() {
  const kids = new Map(); // ppid -> [pid]
  const comm = new Map();
  for (const p of proz.list()) {
    comm.set(p.pid, p.comm);
    if (!kids.has(p.ppid)) kids.set(p.ppid, []);
    kids.get(p.ppid).push(p.pid);
  }
  return { kids, comm };
}

function findClaude(rootPid, t) {
  const stack = [rootPid];
  while (stack.length) {
    const p = stack.pop();
    if (t.comm.get(p) === 'claude') return p;
    stack.push(...(t.kids.get(p) || []));
  }
  return null;
}

function transcriptPath(sess) {
  const enc = (sess.cwd || '').replace(/[^a-zA-Z0-9]/g, '-');
  const direct = path.join(CLAUDE_DIR, 'projects', enc, `${sess.sessionId}.jsonl`);
  if (fs.existsSync(direct)) return direct;
  try {
    for (const d of fs.readdirSync(path.join(CLAUDE_DIR, 'projects'))) {
      const f = path.join(CLAUDE_DIR, 'projects', d, `${sess.sessionId}.jsonl`);
      if (fs.existsSync(f)) return f;
    }
  } catch {}
  return null;
}

// Nur neue Bytes lesen und Verbrauch fortschreiben
function readUsage(file) {
  let st = transcripts.get(file);
  if (!st) { st = { offset: 0, rest: '', model: null, ctx: 0, out: 0, title: null }; transcripts.set(file, st); }
  let size;
  try { size = fs.statSync(file).size; } catch { return st; }
  if (size < st.offset) Object.assign(st, { offset: 0, rest: '', ctx: 0, out: 0 });
  if (size === st.offset) return st;
  const fd = fs.openSync(file, 'r');
  const buf = Buffer.alloc(size - st.offset);
  fs.readSync(fd, buf, 0, buf.length, st.offset);
  fs.closeSync(fd);
  st.offset = size;
  const lines = (st.rest + buf.toString('utf8')).split('\n');
  st.rest = lines.pop();
  for (const l of lines) {
    if (!l.includes('"usage"') && !l.includes('"ai-title"')) continue;
    try {
      const d = JSON.parse(l);
      if (d.type === 'ai-title') st.title = d.aiTitle;
      const m = d.message;
      if (d.type !== 'assistant' || !m?.usage || d.isSidechain) continue;
      if (m.model && m.model !== '<synthetic>') st.model = m.model;
      const u = m.usage;
      st.ctx = (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0);
      if (m.id && m.id === st.lastId) st.out -= st.lastOut; // gleiche Nachricht, mehrere Zeilen
      st.lastId = m.id; st.lastOut = u.output_tokens || 0;
      st.out += st.lastOut;
    } catch {}
  }
  return st;
}

function pollAi() {
  if (!allWins().length) return;
  let t;
  try { t = procTable(); } catch { return; }
  const result = {};
  const seen = { claude: [], codex: [], cwds: [] }; // für das Meeting-Protokoll
  const crew = []; // für die Team-Ansicht
  for (const [id, p] of ptys) {
    seen.cwds.push(cwdOf(id));
    const cpid = findClaude(p.pid, t);
    if (!cpid) {
      const x = findCodex(p.pid, t);
      if (x) { result[id] = codexInfo(x); seen.codex.push(codexFileFor(x)); crew.push({ ptyId: id, pid: x, agent: 'codex', file: codexFileFor(x), raw: result[id].status }); continue; }
      const o = findProc(p.pid, t, 'opencode'), sid = o && openSession(o);
      if (o) { const s = sid ? oc.tail(sid) : null; result[id] = { pid: o, agent: 'opencode', status: s?.raw === 'idle' || !s ? 'idle' : 'busy', model: s?.model, ctx: s?.ctx || 0, name: s?.title }; if (sid) crew.push({ ptyId: id, pid: o, agent: 'opencode', id: sid }); continue; }
      // Eigenes Programm, das über die Team-Ansicht gestartet wurde
      const prog = team?.progOf(id), kid = prog && kidsOfPid(p.pid)[0];
      if (prog && kid) { const s = team.progState(id); result[id] = { pid: kid, agent: prog.name.toLowerCase(), status: s === 'idle' ? 'idle' : 'busy', model: prog.name, ctx: 0 }; crew.push({ ptyId: id, pid: kid, agent: 'prog', token: prog.token, name: prog.name }); }
      continue;
    }
    const info = { pid: cpid, agent: 'claude' };
    crew.push({ ptyId: id, pid: cpid, agent: 'claude' });
    try {
      const sess = JSON.parse(fs.readFileSync(path.join(CLAUDE_DIR, 'sessions', `${cpid}.json`), 'utf8'));
      info.status = sess.status;
      info.name = sess.nameSource === 'user' ? '' : sess.name; // selbst vergebene Namen sind Personen, kein Gesprächsthema
      const f = transcriptPath(sess);
      seen.claude.push(f);
      if (f) {
        const u = readUsage(f);
        Object.assign(info, { model: u.model, ctx: u.ctx, out: u.out, title: u.title });
      }
    } catch {}
    result[id] = info;
  }
  broadcast('ai:status', result);
  oc.poll([...new Set(crew.filter((c) => c.agent === 'opencode').map((c) => c.id))]);
  meetings?.noteActivity(seen);
  team?.setSources([...crew, ...outsideClaudes(t, crew)]);
}
setInterval(pollAi, 2000);

// ---------- Codex ----------
const CODEX_DIR = process.env.TERMDECK_CODEX_DIR || path.join(path.home(), '.codex');
const codexFiles = new Map(); // codex-pid -> rollout-Datei
const codexState = new Map(); // Datei -> Zustand

// Sitzung eines laufenden OpenCode: aus dem Startbefehl, sonst die zuletzt benutzte im selben Ordner
const openIds = new Map(); // pid -> { id, at }
function openSession(pid) {
  const a = argsOf(pid), i = a.findIndex((x) => x === '-s' || x === '--session'), id = i >= 0 ? a[i + 1] : null;
  if (/^ses_\w+$/.test(id || '')) return id;
  const k = openIds.get(pid) || { id: null, at: 0 }; openIds.set(pid, k);
  if (!k.id && Date.now() - k.at > 4000) { k.at = Date.now(); const st = proz.startMs(pid); oc.newest(procCwd(pid), st).then((x) => { k.id = x; }); }
  return k.id;
}
function findProc(rootPid, t, name) { const s = [rootPid]; while (s.length) { const p = s.pop(); if (t.comm.get(p) === name) return p; s.push(...(t.kids.get(p) || [])); } return null; }

function findCodex(rootPid, t) {
  const stack = [rootPid];
  while (stack.length) {
    const p = stack.pop();
    const c = t.comm.get(p);
    if (c === 'codex') return p;
    if (c === 'node' || c === 'MainThread') {
      if (/[/\\]codex(\.js)?(\0|$)/.test(proz.raw(p))) return p;
    }
    stack.push(...(t.kids.get(p) || []));
  }
  return null;
}

function recentRollouts(days = 2) {
  const out = [];
  for (let i = 0; i < days; i++) {
    const d = new Date(Date.now() - i * 86400000);
    const dir = path.join(CODEX_DIR, 'sessions', String(d.getFullYear()), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0'));
    try { for (const f of fs.readdirSync(dir)) if (f.endsWith('.jsonl')) out.push(path.join(dir, f)); } catch {}
  }
  return out.map((f) => { try { return { f, m: fs.statSync(f).mtimeMs }; } catch { return null; } })
    .filter(Boolean).sort((a, b) => b.m - a.m);
}
// Zuordnung über Ordner + Startzeit (Codex läuft u. U. über einen gemeinsamen Hintergrunddienst)
const kidsOfPid = proz.kids;
function codexFileFor(pid) {
  // Am sichersten: die Datei, die der Prozess selbst offen hat (nach /new ist es eine andere)
  for (const p of [pid, ...kidsOfPid(pid)]) {
    const open = [...new Set(proz.files(p).map(([, f]) => f).filter((f) => f.startsWith(CODEX_DIR) && /rollout-.*\.jsonl$/.test(f)))].filter((f) => !rolloutMeta(f)?.sub);
    if (open.length) { const f = open.sort().at(-1); codexFiles.set(pid, f); return f; }
  }
  const known = codexFiles.get(pid);
  if (known) return known;
  const args = argsOf(pid), id = args.includes('resume') && args.find((a) => /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(a));
  if (id) { const f = findRollout(id); if (f) { codexFiles.set(pid, f); return f; } }
  const taken = new Set([...codexFiles].filter(([p]) => p !== pid && alive(p)).map(([, f]) => f)); // zwei Sitzungen im selben Ordner nicht verwechseln
  const cwd = procCwd(pid);
  const started = Math.max(0, proz.startMs(pid) - 5000);
  const hit = recentRollouts().find((r) => r.m >= started && !taken.has(r.f) && !rolloutMeta(r.f)?.sub && rolloutMeta(r.f)?.cwd === cwd);
  if (hit) codexFiles.set(pid, hit.f);
  return hit?.f || null;
}

// Sitzungen liegen nach Datum sortiert; das Datum steckt vorn in der Kennung (UUIDv7)
function findRollout(id) {
  const ms = parseInt(id.replace(/-/g, '').slice(0, 12), 16);
  for (const o of [0, -1, 1]) { const d = new Date(ms + o * 864e5), dir = path.join(CODEX_DIR, 'sessions', String(d.getFullYear()), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')); try { const f = fs.readdirSync(dir).find((x) => x.endsWith(id + '.jsonl')); if (f) return path.join(dir, f); } catch {} }
  return null;
}
const argsOf = (pid) => { const l = proz.raw(pid).split('\0'); l.pop(); return l.slice(/(^|\/)node$/.test(l[0] || '') ? 2 : 1); };

function readCodex(file) {
  let st = codexState.get(file);
  if (!st) { st = { offset: 0, rest: '', model: null, ctx: 0, ctxMax: 0, out: 0, status: 'idle', account: rolloutMeta(file)?.account }; codexState.set(file, st); }
  let size; try { size = fs.statSync(file).size; } catch { return st; }
  if (size <= st.offset) return st;
  const start = st.offset === 0 && size > 4e6 ? size - 4e6 : st.offset; // sehr große Dateien: nur das Ende
  const fd = fs.openSync(file, 'r'); const buf = Buffer.alloc(size - start); fs.readSync(fd, buf, 0, buf.length, start); fs.closeSync(fd);
  st.offset = size;
  const lines = (st.rest + buf.toString('utf8')).split('\n'); st.rest = lines.pop();
  for (const l of lines) {
    if (!/"(turn_context|token_count|task_started|task_complete|turn_aborted)"/.test(l)) continue;
    try {
      const d = JSON.parse(l), pl = d.payload || {};
      if (d.type === 'turn_context' && pl.model) st.model = pl.model;
      else if (pl.type === 'task_started') st.status = 'busy';
      else if (pl.type === 'task_complete' || pl.type === 'turn_aborted') st.status = 'idle';
      else if (pl.type === 'token_count') {
        const i = pl.info;
        if (i) { st.ctx = i.last_token_usage?.input_tokens || st.ctx; st.ctxMax = i.model_context_window || st.ctxMax; st.out = i.total_token_usage?.output_tokens || st.out; }
        noteCodexLimits(pl.rate_limits, d.timestamp, st.account);
      }
    } catch {}
  }
  return st;
}
const movedSince = (f, pid) => { try { return fs.statSync(f).mtimeMs >= proz.startMs(pid); } catch { return true; } };
function codexInfo(pid) {
  const f = codexFileFor(pid);
  const info = { pid, agent: 'codex', status: 'idle' };
  if (f) {
    const u = readCodex(f);
    const acc = u.account && store.accounts[`codex:${u.account}`];
    Object.assign(info, { model: u.model, ctx: u.ctx, ctxMax: u.ctxMax, out: u.out, status: u.status === 'busy' && !movedSince(f, pid) ? 'idle' : u.status, // beim Beenden mitten in der Arbeit fehlt der Abschluss im Protokoll
      account: acc ? acc.label || acc.email || 'Konto ' + acc.id.slice(0, 8) : null });
  }
  return info;
}

// ---------- Konten & Limits (Session/Woche) ----------
// Jedes Konto, das je angemeldet war, wird gespeichert; Limits je Konto.
const ACCOUNTS_FILE = process.env.TERMDECK_ACCOUNTS || path.join(app.getPath('userData'), 'accounts.json');
let store = { accounts: {}, removed: {} };
try { store = { accounts: {}, removed: {}, ...JSON.parse(fs.readFileSync(ACCOUNTS_FILE, 'utf8')) }; } catch {}
let storeDirty = false;
function saveStore() {
  if (!storeDirty) return;
  try { fs.mkdirSync(path.dirname(ACCOUNTS_FILE), { recursive: true }); fs.writeFileSync(ACCOUNTS_FILE, JSON.stringify(store, null, 2)); storeDirty = false; } catch {}
}
// Konto anlegen/aktualisieren; Aktivität nach dem Entfernen holt es zurück
function upsert(provider, id, fields, activityAt) {
  const key = `${provider}:${id}`;
  const acc = store.accounts[key] || (store.accounts[key] = { key, provider, id, firstSeen: Date.now() });
  for (const [k, v] of Object.entries(fields)) if (v != null && acc[k] !== v) { acc[k] = v; storeDirty = true; }
  if (activityAt && (!acc.lastSeen || activityAt > acc.lastSeen)) { acc.lastSeen = activityAt; storeDirty = true; }
  if (store.removed[key] && activityAt && activityAt > store.removed[key]) { delete store.removed[key]; storeDirty = true; }
  return acc;
}
function jwtClaims(t) {
  try { const p = t.split('.')[1]; return JSON.parse(Buffer.from(p.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')); } catch { return {}; }
}

// --- Codex ---
const rolloutMetaCache = new Map(); // Datei -> payload der ersten Zeile
function rolloutMeta(f) {
  if (rolloutMetaCache.has(f)) return rolloutMetaCache.get(f);
  let m = null;
  try {
    const fd = fs.openSync(f, 'r'); const b = Buffer.alloc(16384); const n = fs.readSync(fd, b, 0, b.length, 0); fs.closeSync(fd);
    const first = b.toString('utf8', 0, n).split('\n')[0];
    const pick = (k) => (first.match(new RegExp(`"${k}":"([^"]*)"`)) || [])[1];
    m = { sub: /"source":\{"subagent"/.test(first), cwd: pick('cwd'), account: pick('creator_account_id'), user: pick('creator_user_id') };
  } catch {}
  rolloutMetaCache.set(f, m);
  return m;
}
function codexActive() {
  try {
    const a = JSON.parse(fs.readFileSync(path.join(CODEX_DIR, 'auth.json'), 'utf8'));
    const c = jwtClaims(a.tokens?.id_token || '');
    const auth = c['https://api.openai.com/auth'] || {};
    const id = a.tokens?.account_id || auth.chatgpt_account_id;
    if (!id) return null;
    return upsert('codex', id, { email: c.email, plan: auth.chatgpt_plan_type, user: auth.chatgpt_user_id }, null);
  } catch { return null; }
}
function noteCodexLimits(rl, ts, accountId) {
  if (!rl?.primary || rl.limit_id !== 'codex' || !accountId) return;
  const at = Date.parse(ts) || Date.now();
  const acc = upsert('codex', accountId, { plan: rl.plan_type }, at);
  if (acc.limitsAt && acc.limitsAt >= at) return;
  acc.limitsAt = at;
  acc.raw = { primary: rl.primary, secondary: rl.secondary };
  storeDirty = true;
}
const scannedSize = new Map(); // Datei -> Größe beim letzten Scan
function scanCodex(maxFiles) {
  const seen = new Set();
  for (const { f, m } of recentRollouts(maxFiles > 10 ? 120 : 8).slice(0, maxFiles)) {
    const meta = rolloutMeta(f);
    if (!meta?.account) continue;
    upsert('codex', meta.account, { user: meta.user }, m);
    if (seen.has(meta.account)) continue; // neuester Stand je Konto genügt
    try {
      const size = fs.statSync(f).size, len = Math.min(size, 1.5e6);
      if (scannedSize.get(f) === size) { seen.add(meta.account); continue; }
      scannedSize.set(f, size);
      const fd = fs.openSync(f, 'r'); const b = Buffer.alloc(len); fs.readSync(fd, b, 0, len, size - len); fs.closeSync(fd);
      for (const l of b.toString('utf8').split('\n').reverse()) {
        if (!l.includes('"primary":{')) continue;
        try { const d = JSON.parse(l); const rl = d.payload?.rate_limits; if (rl?.primary && rl.limit_id === 'codex') { noteCodexLimits(rl, d.timestamp, meta.account); seen.add(meta.account); break; } } catch {}
      }
    } catch {}
  }
}
function codexBars(raw) {
  if (!raw) return [];
  const now = Date.now();
  const bar = (w) => {
    if (!w) return null;
    const wm = w.window_minutes || 0, resets = (w.resets_at || 0) * 1000;
    const label = wm >= 1400 ? 'Woche' : wm >= 200 ? 'Session' : `${Math.round(wm / 60)}h-Fenster`;
    const done = resets && resets < now; // Fenster ist inzwischen zurückgesetzt
    return { label, percent: done ? 0 : w.used_percent, resetsAt: done ? null : resets || null, windowMin: wm };
  };
  return [bar(raw.primary), bar(raw.secondary)].filter(Boolean).sort((x, y) => x.windowMin - y.windowMin);
}
let codexScanned = false;

// --- Claude ---
function claudeActive() {
  try {
    const oa = JSON.parse(fs.readFileSync(path.join(path.dirname(CLAUDE_DIR), '.claude.json'), 'utf8')).oauthAccount;
    if (!oa?.accountUuid) return null;
    let plan = null; try { plan = JSON.parse(fs.readFileSync(path.join(CLAUDE_DIR, '.credentials.json'), 'utf8')).claudeAiOauth?.subscriptionType; } catch {}
    return upsert('claude', oa.accountUuid, { email: oa.emailAddress, org: oa.organizationName, plan }, Date.now());
  } catch { return null; }
}
async function claudeFetch(acc) {
  let cred;
  try { cred = JSON.parse(fs.readFileSync(path.join(CLAUDE_DIR, '.credentials.json'), 'utf8')).claudeAiOauth; } catch { return; }
  if (!cred?.accessToken) return;
  if (cred.expiresAt && cred.expiresAt < Date.now()) { acc.error = 'Login abgelaufen – öffne einmal Claude Code'; return; }
  try {
    const r = await fetch('https://api.anthropic.com/api/oauth/usage', {
      headers: { Authorization: `Bearer ${cred.accessToken}`, 'anthropic-beta': 'oauth-2025-04-20', 'User-Agent': 'termdeck' },
      signal: AbortSignal.timeout(10000),
    });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const d = await r.json();
    const name = (l) => l.kind === 'session' ? 'Session' : l.kind === 'weekly_all' ? 'Woche'
      : 'Woche · ' + (l.scope?.model?.display_name || l.scope?.surface || l.kind);
    let bars = (d.limits || []).map((l) => ({ label: name(l), percent: l.percent ?? 0, resetsAt: Date.parse(l.resets_at) || null, scoped: l.kind === 'weekly_scoped' }));
    if (!bars.length) bars = [
      d.five_hour && { label: 'Session', percent: d.five_hour.utilization, resetsAt: Date.parse(d.five_hour.resets_at) },
      d.seven_day && { label: 'Woche', percent: d.seven_day.utilization, resetsAt: Date.parse(d.seven_day.resets_at) },
    ].filter(Boolean);
    const ex = d.extra_usage;
    acc.bars = bars;
    acc.extra = ex && ex.is_enabled ? { used: ex.used_credits, limit: ex.monthly_limit, currency: ex.currency, percent: ex.utilization } : null;
    acc.limitsAt = Date.now();
    acc.error = null;
    storeDirty = true;
  } catch (err) { acc.error = 'Abfrage fehlgeschlagen (' + err.message + ')'; }
}

// --- zusammenführen ---
let lastLimits = null;
async function pollLimits() {
  const claude = claudeActive();
  if (claude) await claudeFetch(claude);
  const codex = codexActive();
  scanCodex(codexScanned ? 6 : 120);
  codexScanned = true;
  saveStore();
  const now = Date.now();
  const accounts = Object.values(store.accounts)
    .filter((a) => !store.removed[a.key] || a.key === claude?.key || a.key === codex?.key) // angemeldet = immer sichtbar
    .map((a) => {
      const active = (a.provider === 'claude' && a.key === claude?.key) || (a.provider === 'codex' && a.key === codex?.key);
      return {
        key: a.key, provider: a.provider, name: a.provider === 'claude' ? 'Claude' : 'Codex',
        email: a.email || null, label: a.label || null, idShort: a.id.slice(0, 8), plan: a.plan || null, org: a.org || null,
        active, lastSeen: a.lastSeen || null, updatedAt: a.limitsAt || null,
        stale: a.provider === 'codex' || !active,
        bars: a.provider === 'codex' ? codexBars(a.raw) : (a.bars || []),
        extra: active ? a.extra : null, error: active ? a.error : null,
      };
    })
    .sort((x, y) => (x.provider === y.provider ? 0 : x.provider === 'claude' ? -1 : 1) || (y.active - x.active) || ((y.lastSeen || 0) - (x.lastSeen || 0)));
  lastLimits = { accounts, at: now };
  broadcast('limits', lastLimits);
  return lastLimits;
}
setInterval(pollLimits, 60000);
ipcMain.handle('limits:get', async (_e, force) => (force || !lastLimits ? pollLimits() : lastLimits));
ipcMain.handle('accounts:remove', (_e, key) => {
  if (!store.accounts[key]) return pollLimits();
  store.removed[key] = Date.now();
  delete store.accounts[key];     // gespeicherte Daten verwerfen
  for (const f of scannedSize.keys()) scannedSize.delete(f);
  storeDirty = true; saveStore();
  return pollLimits();
});
ipcMain.handle('accounts:rename', (_e, key, label) => {
  const a = store.accounts[key];
  if (a) { a.label = (label || '').trim().slice(0, 40) || null; storeDirty = true; saveStore(); }
  return pollLimits();
});

// ---------- Übernahme: Sitzungen aus anderen Terminal-Fenstern holen ----------
const TERM_APPS = /^(Terminal$|iTerm2|ghostty|gnome-terminal-|ptyxis|kgx|tilix|terminator|konsole|xfce4-terminal|kitty|alacritty|xterm|wezterm|foot)/;
const SHELLS = new Set(['bash', 'zsh', 'fish', 'sh', 'dash', 'powershell', 'cmd', 'pwsh']);
const pending = new Map(); // claude-pid -> { cancelled }

// Claude-Sitzungen, die außerhalb von TARVI laufen (nur zur Ansicht in der Team-Ansicht)
function outsideClaudes(t, crew) {
  const own = new Set(crew.map((c) => c.pid)), out = [];
  let files = []; try { files = fs.readdirSync(path.join(CLAUDE_DIR, 'sessions')); } catch {}
  for (const f of files) {
    const pid = +(/^(\d+)\.json$/.exec(f) || [])[1];
    if (!pid || own.has(pid) || t.comm.get(pid) !== 'claude') continue;
    const s = readSess(pid);
    if (s?.kind === 'interactive' && transcriptPath(s)) out.push({ ptyId: null, pid, agent: 'claude' });
  }
  return out;
}

const alive = proz.alive;
function readSess(pid) { try { const s = JSON.parse(fs.readFileSync(path.join(CLAUDE_DIR, 'sessions', `${pid}.json`), 'utf8')); if (WIN && s.cwd) s.cwd = path.slash(s.cwd); return s; } catch { return null; } }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const procCwd = proz.cwd, ppidOf = proz.ppid;

function ownPids(t) {
  const own = new Set();
  const stack = [...ptys.values()].map((p) => p.pid);
  while (stack.length) { const p = stack.pop(); own.add(p); stack.push(...(t.kids.get(p) || [])); }
  return own;
}
function descendants(pid, t) {
  const out = [], stack = [...(t.kids.get(pid) || [])];
  while (stack.length) { const p = stack.pop(); out.push(p); stack.push(...(t.kids.get(p) || [])); }
  return out;
}
// Gehört die Shell direkt zu einem Terminal-Fenster? Dann schließt SIGHUP den Tab.
const isTabShell = (pid, t) => SHELLS.has(t.comm.get(pid)) && TERM_APPS.test(t.comm.get(ppidOf(pid)) || '');

ipcMain.handle('takeover:list', () => {
  const t = procTable();
  const own = ownPids(t);
  const claudes = [], shells = [];
  let files = [];
  try { files = fs.readdirSync(path.join(CLAUDE_DIR, 'sessions')).filter((f) => /^\d+\.json$/.test(f)); } catch {}
  const claudePids = new Set();
  for (const f of files) {
    const pid = +f.split('.')[0];
    if (own.has(pid) || t.comm.get(pid) !== 'claude') continue;
    const s = readSess(pid);
    if (!s || s.kind !== 'interactive') continue;
    claudePids.add(pid);
    const tr = transcriptPath(s);
    const u = tr ? readUsage(tr) : {};
    claudes.push({ pid, sessionId: s.sessionId, cwd: s.cwd, name: s.name, status: s.status,
      title: u.title, model: u.model, ctx: u.ctx, hasTranscript: !!tr, pending: pending.has(pid),
      inTerminal: TERM_APPS.test(t.comm.get(ppidOf(ppidOf(pid))) || '') || TERM_APPS.test(t.comm.get(ppidOf(pid)) || '') });
  }
  for (const [pid, name] of t.comm) {
    if (own.has(pid) || !isTabShell(pid, t)) continue;
    const kids = descendants(pid, t);
    if (kids.some((k) => claudePids.has(k))) continue; // schon als Claude-Sitzung gelistet
    const running = [...new Set(kids.map((k) => t.comm.get(k)).filter(Boolean))];
    shells.push({ pid, shell: name, cwd: procCwd(pid), running });
  }
  claudes.sort((a, b) => (a.cwd || '').localeCompare(b.cwd || ''));
  return { claudes, shells };
});

// Claude beenden (wartet optional, bis die Sitzung bereit ist), alten Tab schließen, Startbefehl liefern
ipcMain.handle('takeover:claude', (_e, o) => takeover(o));
async function takeover({ pid, wait }) {
  let s = readSess(pid);
  if (!s || !alive(pid)) return { error: 'Sitzung läuft nicht mehr' };
  if (wait && s.status !== 'idle') {
    const job = { cancelled: false };
    pending.set(pid, job);
    while (!job.cancelled && alive(pid) && (readSess(pid)?.status ?? 'idle') !== 'idle') await sleep(1000);
    pending.delete(pid);
    if (job.cancelled) return { cancelled: true };
    if (!alive(pid)) return { error: 'Sitzung wurde inzwischen beendet' };
    s = readSess(pid) || s;
  }
  // ursprüngliche Startoptionen übernehmen (ohne resume/continue)
  const args = proz.raw(pid).split('\0').filter(Boolean).slice(1);
  const keep = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (['-c', '--continue'].includes(a)) continue;
    if (['-r', '--resume', '--session-id'].includes(a)) { if (args[i + 1] && !args[i + 1].startsWith('-')) i++; continue; }
    if (/^--(resume|session-id)=/.test(a)) continue;
    keep.push(a);
  }
  const shellPid = ppidOf(pid);
  const t = procTable();
  const closeTab = isTabShell(shellPid, t);
  try { process.kill(pid, 'SIGTERM'); } catch {}
  for (let i = 0; i < 50 && alive(pid); i++) await sleep(100);
  if (alive(pid)) { try { process.kill(pid, 'SIGKILL'); } catch {} await sleep(200); }
  if (closeTab) { try { process.kill(shellPid, 'SIGHUP'); } catch {} }
  const q = (x) => (/^[\w@%+=:,./-]+$/.test(x) ? x : `'${x.replace(/'/g, `'\\''`)}'`);
  const resume = transcriptPath(s) ? ['--resume', s.sessionId] : []; // leere Sitzung: neu starten
  return { cwd: s.cwd, cmd: ['claude', ...keep.map(q), ...resume].join(' ') };
}
ipcMain.on('takeover:cancel', (_e, pid) => { const j = pending.get(pid); if (j) j.cancelled = true; });

// Shell übernehmen: nur wenn darin nichts läuft → alten Tab schließen
ipcMain.handle('takeover:shell', (_e, { pid, close }) => {
  const cwd = procCwd(pid);
  if (close) {
    const t = procTable();
    if (isTabShell(pid, t) && !(t.kids.get(pid) || []).length) { try { process.kill(pid, 'SIGHUP'); } catch {} }
  }
  return { cwd };
});

// ---------- Spracheingabe (lokales Whisper) ----------
const SETTINGS_FILE = path.join(app.getPath('userData'), 'settings.json');
function settings() { try { return JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8')); } catch { return {}; } }
const VOICE_PY = process.env.TERMDECK_VOICE_PY || (WIN ? path.join(app.getPath('userData'), 'sprache', 'venv', 'Scripts', 'python.exe') : path.join(path.home(), '.local', 'share', 'termdeck', 'voice-venv', 'bin', 'python'));
const NO_VOICE = 'Die Spracheingabe ist noch nicht eingerichtet. Unter „Team“, „Anschlüsse“ geht das mit einem Klick';
let voice = null; // { proc, ready, waiting: Map, readyWaiters: [] }
let voiceSeq = 1;
function startVoice() {
  if (voice) return voice;
  if (!fs.existsSync(VOICE_PY)) return null;
  const cfg = settings().voice || {};
  const proc = spawn(VOICE_PY, ['-I', '-X', 'utf8', path.join(__dirname, 'voice', 'stt_server.py')], {
    env: { ...process.env, TERMDECK_STT_MODEL: cfg.model || 'small', HF_HUB_OFFLINE: '1' },
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  voice = { proc, ready: false, error: null, waiting: new Map(), readyWaiters: [] };
  let buf = ''; proc.stdout.setEncoding('utf8'); // Umlaute können auf zwei Lieferungen verteilt sein
  proc.stdout.on('data', (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i); buf = buf.slice(i + 1);
      let msg; try { msg = JSON.parse(line); } catch { continue; }
      if ('ready' in msg) {
        voice.ready = msg.ready; voice.error = msg.error || null;
        voice.readyWaiters.splice(0).forEach((f) => f());
      } else if (voice.waiting.has(msg.id)) { voice.waiting.get(msg.id)(msg); voice.waiting.delete(msg.id); }
    }
  });
  proc.stderr.on('data', () => {}); // Warnungen der Bibliotheken ignorieren
  proc.stdin.on('error', () => {}); proc.on('error', () => {}); // bricht die Erkennung mitten in der Übergabe ab, meldet „exit“ das; ohne dies hielte ein Fehlerfenster ganz TARVI an
  proc.on('exit', () => {
    const v = voice; voice = null;
    v?.readyWaiters.splice(0).forEach((f) => f());
    for (const f of v?.waiting.values() || []) f({ error: 'Spracherkennung beendet', lost: true });
  });
  return voice;
}
const voiceReady = (v) => (v.ready || v.error ? Promise.resolve() : new Promise((r) => v.readyWaiters.push(r)));
// Beim Start der Aufnahme schon laden, damit das Modell bereit ist, wenn man aufhört zu sprechen
ipcMain.handle('voice:prepare', () => {
  const v = startVoice();
  return v ? { ok: true } : { ok: false, error: NO_VOICE };
});
// Erkennt Float32-Samples (16 kHz, mono). Diktat hat Vorrang: Meeting-Stücke schickt meeting.js einzeln nacheinander.
async function transcribe(samples, words) {
  const r = await transcribeOnce(samples, words); if (!r.lost) return r;
  return transcribeOnce(samples, words); // der Sprachprozess ist mittendrin ausgefallen: neu starten und dieselbe Aufnahme noch einmal
}
async function transcribeOnce(samples, words) {
  const v = startVoice();
  if (!v) return { error: NO_VOICE };
  await voiceReady(v);
  if (!v.ready) return { error: 'Sprachmodell konnte nicht geladen werden: ' + (v.error || 'unbekannt') };
  const id = voiceSeq++;
  const cfg = settings().voice || {};
  const audio = Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength).toString('base64');
  return new Promise((resolve) => {
    v.waiting.set(id, resolve);
    v.proc.stdin.write(JSON.stringify({ id, audio, language: cfg.language === undefined ? 'de' : cfg.language, words }) + '\n');
  });
}
ipcMain.handle('voice:transcribe', (_e, samples, words) => transcribe(samples, typeof words === 'string' ? words.slice(0, 600) : undefined));

// ---------- Meetings aufnehmen & protokollieren ----------
const mail = require('./mail.js')({ ipcMain, baseDir: process.env.TERMDECK_MEETINGS_BASE || app.getPath('userData'), safeStorage });
meetings = require('./meeting.js')({
  ipcMain, baseDir: process.env.TERMDECK_MEETINGS_BASE || app.getPath('userData'), transcribe, broadcast,
  voiceAvailable: () => fs.existsSync(VOICE_PY),
  getLimits: () => lastLimits, mail, renderPdf: require('./pdf.js').protocolPdf,
  pickFolder: async (wc) => {
    const opts = { title: 'Ordner für Protokolle auswählen', buttonLabel: 'Ordner verwenden', properties: ['openDirectory', 'createDirectory'] };
    const w = BrowserWindow.fromWebContents(wc);
    const r = await (w ? dialog.showOpenDialog(w, opts) : dialog.showOpenDialog(opts));
    return r.canceled || !r.filePaths[0] ? null : path.slash(r.filePaths[0]);
  },
});
// Gesprächsmodus: zusätzlich zum Mikrofon das mitschneiden, was aus dem Lautsprecher/Headset kommt
// (Monitor des Standard-Ausgabegeräts über PipeWire) – so wird auch dein Gesprächspartner im Meeting erkannt.
const ton = require('./ton.js');
let loop = null; // { proc, chunks: [Buffer], wc, last, sum, n }
function stopLoop() {
  const l = loop; loop = null;
  if (!l) return null;
  try { l.proc.kill(); } catch {}
  return Buffer.concat(l.chunks);
}
ipcMain.handle('voice:loop-start', (e) => {
  stopLoop();
  let proc;
  try {
    // --raw: ohne AU-Dateikopf (dessen Längenfeld 0xFFFFFFFF wäre als Float NaN und verdirbt die Erkennung)
    proc = ton.record(true, '{ stream.capture.sink=true node.name=termdeck-meeting media.name="TARVI meeting mode" }');
  } catch (err) { return { ok: false, error: String(err.message || err) }; }
  const l = loop = { proc, chunks: [], wc: e.sender, last: 0, peak: 0, rest: Buffer.alloc(0) };
  return new Promise((resolve) => {
    let done = false;
    const finish = (r) => { if (!done) { done = true; resolve(r); } };
    proc.on('error', () => { if (loop === l) loop = null; finish({ ok: false, error: `Gesprächsmodus: ${ton.MISSING}` }); });
    proc.on('exit', () => { if (loop === l) loop = null; finish({ ok: false, error: proc.why.trim() || 'Systemton konnte nicht mitgeschnitten werden' }); });
    proc.stdout.on('data', (d) => {
      finish({ ok: true });
      l.chunks.push(d);
      // Pegel für die Anzeige (gedrosselt)
      const b = Buffer.concat([l.rest, d]); const n = b.length >> 2; l.rest = b.subarray(n << 2);
      for (let i = 0; i < n; i++) l.peak = Math.max(l.peak, Math.abs(b.readFloatLE(i << 2)) || 0);
      const now = Date.now();
      if (now - l.last > 80 && !l.wc.isDestroyed()) { l.wc.send('voice:loop-level', l.peak); l.peak = 0; l.last = now; }
    });
    setTimeout(() => finish({ ok: true }), 1500); // bei völliger Stille kommen evtl. erst später Daten
  });
});
ipcMain.handle('voice:loop-stop', () => stopLoop());

// ---------- Team-Ansicht: Agenten als Mitarbeiter, Zentrale, Sprachausgabe ----------
// Bildschirminhalt eines Terminals beim Fenster erfragen, dem es gehört (Dashboard oder gelöstes Fenster)
let screenSeq = 1;
const screenWait = new Map();
function screenOf(id) {
  const o = owners.get(id);
  if (!o || o.isDestroyed()) return Promise.resolve(null);
  const n = screenSeq++;
  return new Promise((resolve) => {
    const tm = setTimeout(() => { screenWait.delete(n); resolve(null); }, 1500);
    screenWait.set(n, (r) => { clearTimeout(tm); resolve(r); });
    o.send('screen:get', n, id);
  });
}
ipcMain.on('screen:reply', (_e, n, r) => { const f = screenWait.get(n); screenWait.delete(n); f?.(r); });
const TEAM_BASE = process.env.TERMDECK_MEETINGS_BASE || app.getPath('userData');
const fresh = require('./neu.js')(process.env.TERMDECK_CODE || __dirname), IDLE = process.env.TERMDECK_IDLE_FILE;
setInterval(() => { const was = fresh.ready(); if (fresh.check() !== was) team?.touch(); }, HIDDEN ? 1500 : 15000);
// Neu starten, auf Wunsch der Leitung. Sitzungen und Fenster kommen danach von selbst zurück
ipcMain.handle('app:restart', () => { if (HIDDEN || SHOT) { console.log('NEUSTART'); return true; } app.relaunch(); app.quit(); return true; });
const idleSec = () => { try { return IDLE ? +fs.readFileSync(IDLE, 'utf8') || 0 : HIDDEN ? 0 : require('electron').powerMonitor.getSystemIdleTime(); } catch { return 0; } };
const outs = require('./ergebnisse.js')({ dir: path.join(TEAM_BASE, 'team') });
const small = (f) => { const { nativeImage } = require('electron'); let i = nativeImage.createFromPath(f); if (i.isEmpty()) return null; const { width: w, height: h } = i.getSize(), k = Math.min(1, 320 / Math.max(w, h)); if (k < 1) i = i.resize({ width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)), quality: 'good' }); return 'data:image/jpeg;base64,' + i.toJPEG(82).toString('base64'); };
// Kleine Vorschau eines angehängten Bildes; Formate, die Electron nicht verkleinern kann, zeigt das Fenster selbst
const PICS = { png: 'png', jpg: 'jpeg', jpeg: 'jpeg', webp: 'webp', gif: 'gif', avif: 'avif', bmp: 'bmp', svg: 'svg+xml' };
ipcMain.handle('img:thumb', (_e, p) => {
  try {
    const f = String(p), type = PICS[path.extname(f).slice(1).toLowerCase()], st = type && path.isAbsolute(f) && fs.statSync(f); if (!st || !st.isFile() || st.size > 60e6) return null;
    const i = require('electron').nativeImage.createFromPath(f); if (i.isEmpty()) return st.size < 6e6 && !['png', 'jpeg'].includes(type) ? `data:image/${type};base64,${fs.readFileSync(f).toString('base64')}` : null;
    const { width: w, height: h } = i.getSize(), k = Math.min(1, 320 / Math.max(w, h)); return (k < 1 ? i.resize({ width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)), quality: 'good' }) : i).toDataURL();
  } catch { return null; }
});
ipcMain.handle('out:thumb', (_e, id) => outs.thumb(String(id), small));
ipcMain.handle('out:open', async (_e, id, folder) => { const x = outs.get(String(id)); if (!x) return { error: 'Das gibt es nicht mehr.' }; if (HIDDEN || SHOT) { console.log('OPEN', x.path || x.url); if (!folder) outs.seen(x.id); return { ok: true }; } const el = require('electron').shell; if (x.url) await el.openExternal(x.url); else if (folder) el.showItemInFolder(WIN ? x.path.replace(/\//g, '\\') : x.path); else { const e = await el.openPath(x.path); if (e) return { error: 'Die Datei ließ sich nicht öffnen.' }; outs.seen(x.id); } return { ok: true }; });
// Schlüssel für Fish Audio: in der Oberfläche eingetragen und verschlüsselt abgelegt oder aus einer eigenen Datei (speech.keyFile)
let fishKey_ = null; const speechConf = () => { const c = settings().speech || {}; if (!c.sealed) return c; if (fishKey_?.pass !== c.sealed.pass || (!fishKey_.key && Date.now() - fishKey_.at > 30000)) fishKey_ = { pass: c.sealed.pass, key: mail.unseal(c.sealed), at: Date.now() }; return { ...c, key: fishKey_.key }; };
const speech = require('./speech.js')({ tmpDir: path.join(TEAM_BASE, 'team'), config: speechConf });
let zentrale = null;
const share = require('./teilen.js')({ broadcast, ownPids: () => app.getAppMetrics().map((m) => m.pid) });
ipcMain.handle('share:set', (_e, on) => (on ? share.start() : share.stop()));
app.on('will-quit', () => share.stop());
// Spricht ein Agent, wird anderer Ton leiser
const duck = (MAC ? require('./mac.js').leiser : WIN ? W.leiser : require('./leiser.js'))({ file: path.join(TEAM_BASE, 'team', 'leiser.json'), ownPids: () => [process.pid, ...app.getAppMetrics().map((m) => m.pid)], enabled: () => team?.ducking() !== false, soft: () => team?.hushing() });
ipcMain.handle('speech:duck', (_e, ms, hush) => (ms ? duck.on(ms, !!hush) : duck.off())); duck.heal(); app.on('will-quit', () => duck.stop());
team = require('./team.js')({
  schleier: Schleier, lesen: (d) => buero?.lesen?.(d) || Promise.resolve(''),
  takeover, outs, idleSec, updated: () => fresh.ready(),
  hearing: () => fs.existsSync(VOICE_PY), speaking: speech.available, fish: () => speech.status().ready, codeDir: __dirname,
  voices: speech.voices, brief: (r) => zentrale.brief(r), ...(HIDDEN && !process.env.TERMDECK_CHRONIK ? {} : { tell: (r) => zentrale.tell(r) }), backup: { to: HIDDEN ? path.join(TEAM_BASE, 'sicherung') : path.join(process.env.XDG_DATA_HOME || path.join(path.home(), '.local/share'), 'termdeck/sicherung'), vault: HIDDEN ? null : safeStorage },
  phone: () => phone, social: () => social, buero: () => buero, oc, which: whichBin, kidsOf: (ptyId) => { const p = ptys.get(ptyId); return p ? kidsOfPid(p.pid).length : 0; },
  codexModels: () => (whichBin('codex') ? agents.codexModels(CODEX_DIR) : []),
  // Schlafen: womit die Sitzung später weitergeht, ob im Terminal noch etwas anderes läuft, und Terminal schließen
  claudeFile: (cwd, id) => path.join(CLAUDE_DIR, 'projects', cwd.replace(/[^a-zA-Z0-9]/g, '-'), `${id}.jsonl`),
  argsOf, resumeCmd: (a) => a.kind === 'prog' ? null : a.kind === 'opencode' ? `${agents.q(oc.bin() || 'opencode')} -s ${a.key.slice(9)}` : agents.resumeCmd({ kind: a.kind, id: a.kind === 'claude' ? a.key : agents.sessionId(a.file), args: argsOf(a.pid), model: a.model, cwd: a.startCwd || a.cwd }),
  otherWork: (ptyId, pid) => { const p = ptys.get(ptyId); if (!p) return false; const own = new Set([pid]); for (let x = ppidOf(pid); x > 1 && x !== p.pid; x = ppidOf(x)) own.add(x); return kidsOfPid(p.pid).some((k) => !own.has(k)); },
  inMain: (ptyId) => !!win && !win.isDestroyed() && owners.get(ptyId) === win.webContents,
  closePty: (ptyId) => { const p = ptys.get(ptyId); if (p) { reap(p); try { p.kill(); } catch {} } },
  memory: (pid) => { let kb = 0; for (const p of [pid, ...kidsOfPid(pid)]) kb += proz.kb(p); return Math.round(kb / 1024); },
  openUrl: (u) => { if (HIDDEN || SHOT) console.log('OPEN', u); else require('electron').shell.openExternal(u); }, reveal: (f) => { if (HIDDEN || SHOT) console.log('REVEAL', f); else require('electron').shell.showItemInFolder(WIN ? f.replace(/\//g, '\\') : f); }, docker: !HIDDEN, mail: () => mail, seal: (p) => mail.seal(p), unseal: (c) => mail.unseal(c), zdefault: () => settings().team?.model || 'claude-sonnet-5-6',
  ipcMain, baseDir: TEAM_BASE, claudeDir: CLAUDE_DIR, broadcast: (ch, ...a) => { broadcast(ch, ...a); if (ch === 'team:event') { raeume?.onTeam(a[0]); handy?.event(a[0]); } else if (ch === 'team:state') handy?.state(a[0]); }, ptys, owners, screenOf, transcriptPath, readSess, meetingsDir: path.join(TEAM_BASE, 'meetings'),
  // Hinweis auf dem Schreibtisch nur, wenn TARVI gerade nicht im Vordergrund ist
  notify: (title, body, key) => {
    if (SHOT || HIDDEN || allWins().some((w) => w.isFocused())) return;
    try { const n = new Notification({ title, body: String(body || '').slice(0, 180), icon: path.join(__dirname, 'assets', 'termdeck.png'), silent: true }); n.on('click', () => { win?.show(); win?.focus(); win?.webContents.send('team:open', key); }); brief(n); } catch {}
  },
});
// KI verbinden ohne Terminal. Im Prüfstand steht statt des Herunterladens ein eigenes Skript
const ki = require('./anschluss.js')({ ipcMain, broadcast, which: whichBin, pty, claudeDir: CLAUDE_DIR, codexDir: CODEX_DIR, hearing: () => fs.existsSync(VOICE_PY), dataDir: path.slash(app.getPath('userData')), codeDir: path.slash(__dirname), tmp: path.join(TEAM_BASE, 'team', 'ki'),
  vorn: () => { if (HIDDEN || SHOT || !win || win.isDestroyed()) return; if (win.isMinimized()) win.restore(); win.show(); win.focus(); if (!win.isFocused()) win.flashFrame(true); }, // nach der Anmeldung im Browser wieder nach vorn
  openUrl: (u) => { if (HIDDEN || SHOT) console.log('OPEN', u); else require('electron').shell.openExternal(u); }, attrappe: HIDDEN ? (id) => ['/bin/sh', [process.env.TERMDECK_KI_INSTALL || '/bin/false', id]] : null }); app.on('will-quit', () => ki.stop());
zentrale = require('./zentrale.js')({ oc, dir: path.join(TEAM_BASE, 'team'), which: whichBin, briefing: team.briefing, broadcast, model: () => team.zentraleModel(), name: () => team.zentraleName(), lead: () => team.leadName(), tone: () => team.zentraleTone() });
// Vorgelesene Nachrichten stammen von anderen. Stehen sie im Zusammenhang, wartet jeder Schritt auf ein Ja, und danach beginnt ein frisches Gespräch ohne sie
ipcMain.handle('zentrale:ask', async (_e, text, me, files, hint) => {
  const b = await phone.brief(String(text || '')).catch(() => null), q = raeume?.brief(String(text || '')), r = await zentrale.ask(text, me, files, [hint, b?.text, q?.text].filter(Boolean).join('\n')); if (b?.foreign || q?.foreign) { zentrale.stop(); r.foreign = true; } return r;
});
ipcMain.handle('zentrale:hilfe', (_e, frage) => require('./hilfe.js').antwort(frage));
ipcMain.handle('zentrale:history', () => zentrale.history());
ipcMain.on('zentrale:warm', (_e, me) => zentrale.warm(me));
ipcMain.on('zentrale:cancel', () => zentrale.cancel());
ipcMain.on('zentrale:clear', () => zentrale.clear());
ipcMain.handle('speech:say', (_e, text, voice) => speech.say(Schleier.laut(text), voice));
ipcMain.on('themes', (e, id) => { try { e.returnValue = id === '*' ? require('./themen.js').KERNE : id ? require('./themen.js').css(id) : require('./themen.js').list(); } catch (err) { console.error('Design', err.message); e.returnValue = []; } });
ipcMain.handle('speech:sample', (_e, id) => { const h = /^haus:([a-z]{3,12})$/.exec(String(id)); if (h) try { return fs.readFileSync(path.join(__dirname, 'assets', 'haus', h[1] + '.wav')); } catch { return null; } return speech.sample(id); });
ipcMain.handle('speech:status', () => { const own = !!settings().speech?.sealed, s = speech.status(); return { ...s, own, lost: own && !s.key }; });
const live = require('./live.js')({ ipcMain, settings, merken: (o) => { fs.writeFileSync(SETTINGS_FILE + '.neu', JSON.stringify({ ...settings(), ...o }, null, 2), { mode: 0o600 }); fs.renameSync(SETTINGS_FILE + '.neu', SETTINGS_FILE); }, mail: () => mail, phone: () => phone, speech, schleier: Schleier, win: () => win }); app.on('will-quit', () => live.stop());
ipcMain.handle('speech:key', async (_e, k) => {
  k = String(k || '').trim(); if (k && !/^[\w.-]{16,200}$/.test(k)) return { error: 'Das sieht nicht nach einem Schlüssel aus.' };
  if (k) { const e = await speech.check(k); if (e) return { error: e }; }
  let s = {}; try { s = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8')); } catch (e) { if (e.code !== 'ENOENT') return { error: 'settings.json ist nicht lesbar.' }; } // nie eine beschädigte Datei überschreiben
  s.speech = { ...s.speech }; if (k) s.speech.sealed = mail.seal(k); else delete s.speech.sealed;
  try { fs.writeFileSync(SETTINGS_FILE + '.neu', JSON.stringify(s, null, 2), { mode: 0o600 }); fs.renameSync(SETTINGS_FILE + '.neu', SETTINGS_FILE); } catch (e) { return { error: e.message }; } return { ok: true };
});
ipcMain.handle('speech:available', () => speech.available());
ipcMain.on('team:focus-window', (_e, id) => { const o = owners.get(id); const w = o && !o.isDestroyed() && BrowserWindow.fromWebContents(o); if (w) { w.show(); w.focus(); } });
ipcMain.handle('team:pick-folder', async (e) => { const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), { title: 'Projektordner auswählen', properties: ['openDirectory', 'createDirectory'] }); return r.canceled || !r.filePaths[0] ? null : path.slash(r.filePaths[0]); });

ipcMain.on('open:link', (_e, u) => { if (!/^(https?:\/\/|mailto:)[^\s]+$/i.test(String(u))) return; if (HIDDEN) console.log('LINK', u); else require('electron').shell.openExternal(u); });
let wakeId = null; const wakeUp = (on) => { const P = require('electron').powerSaveBlocker; if (on && wakeId === null) wakeId = P.start('prevent-app-suspension'); else if (!on && wakeId !== null) { P.stop(wakeId); wakeId = null; } };
const phone = require('./telefon.js')({ wake: wakeUp, boot: require('./mitstart.js')({ app, ...(HIDDEN ? { test: true, dir: path.join(TEAM_BASE, 'autostart') } : {}) }), ipcMain, session, back: (r) => team.callBack(r), forgot: (id) => team.forgetCall(id), melde: () => team.waMelde(), own: () => ({ phone: team.leadPhone(), name: team.leadName() }), fishKey: () => { try { return speech.fishKey() || ''; } catch { return ''; } }, dir: TEAM_BASE, send: (m) => { for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send('phone:audio', m); }, safeStorage, savePdf: async (md, name, kicker = 'Gesprächsprotokoll') => {
  const buf = await require('./pdf.js').protocolPdf(md, { fallbackTitle: name, kicker }); let f = path.join(app.getPath('downloads'), name + '.pdf');
  if (HIDDEN) f = path.join(TEAM_BASE, name + '.pdf'); else { const r = await dialog.showSaveDialog(BrowserWindow.getFocusedWindow() || undefined, { defaultPath: f, filters: [{ name: 'PDF', extensions: ['pdf'] }] }); if (r.canceled || !r.filePath) return { canceled: true }; f = r.filePath; }
  fs.writeFileSync(f, buf); return { ok: true, file: path.basename(f) };
}, notify: (m) => { if (HIDDEN) return; const x = new Notification({ title: `Anruf von ${m.name}`, body: m.auto ? 'Der Assistent nimmt gleich an. Unter „Telefon“ kannst du selbst annehmen.' : 'Unter „Telefon“ kannst du annehmen.' }); x.on('click', () => { const w = BrowserWindow.getAllWindows()[0]; w?.show(); w?.focus(); w?.webContents.send('phone:audio', { a: 'show' }); }); brief(x, 45000); }, ...(process.env.TERMDECK_WA_LIB ? { lib: process.env.TERMDECK_WA_LIB } : {}) });

app.on('will-quit', () => { phone.stop(); for (const p of ptys.values()) reap(p, true); team?.mem.stop(); team?.shutdown(); zentrale.stop(); speech.stop(); meetings?.shutdown(); try { voice?.proc.kill(); } catch {} stopLoop(); });

app.whenReady().then(() => {
  phone.begin();
  // Mikrofon nur für TARVI selbst freigeben
  const allow = (perm, url) => (perm === 'media' || perm === 'audioCapture' || perm === 'speaker-selection') && String(url || '').startsWith('file://');
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb, details) => cb(allow(perm, details?.requestingUrl || wc.getURL())));
  session.defaultSession.setPermissionCheckHandler((wc, perm, origin) => allow(perm, origin || wc?.getURL()));
});
// Rechtsklick auf markierten Text und in Eingabefeldern (Terminals haben ihre eigene Belegung)
app.on('web-contents-created', (_e, wc) => wc.on('context-menu', (_ev, p) => {
  const t = p.isEditable ? [{ role: 'cut', label: 'Ausschneiden', enabled: !!p.selectionText }, { role: 'copy', label: 'Kopieren', enabled: !!p.selectionText }, { role: 'paste', label: 'Einfügen' }, { type: 'separator' }, { role: 'selectAll', label: 'Alles markieren' }] : p.selectionText.trim() ? [{ role: 'copy', label: 'Kopieren' }] : null;
  if (t && !HIDDEN) Menu.buildFromTemplate(t).popup({ window: BrowserWindow.fromWebContents(wc) });
}));
app.whenReady().then(createWindow);
// Räume mit Kollegen und Kunden
let raeume = null;
app.whenReady().then(() => { raeume = require('./raeume.js')({ ipcMain, session, WebContentsView, desktopCapturer, clipboard, shell: HIDDEN ? { openExternal: (u) => console.log('OPEN', u) } : require('electron').shell, dir: TEAM_BASE, getWin: () => win, broadcast, team: () => team, meetings, transcribe: process.env.TERMDECK_RUNDE ? require(process.env.TERMDECK_RUNDE).transcribe : transcribe, tell: process.env.TERMDECK_RUNDE ? require(process.env.TERMDECK_RUNDE).tell : (r) => zentrale.tell(r), hidden: HIDDEN, notify: (title, body, id) => {
  if (HIDDEN || SHOT || (win && !win.isDestroyed() && win.isFocused())) return; const x = new Notification({ title, body, icon: path.join(__dirname, 'assets', 'termdeck.png'), silent: true }); x.on('click', () => { win?.show(); win?.focus(); win?.webContents.send('raum:event', { kind: 'open', id }); }); brief(x); } }); });
app.on('will-quit', () => raeume?.stop());
// Eigene Kanäle bei YouTube, Instagram und Facebook
let social = null;
app.whenReady().then(() => { social = require('./social.js')({ ipcMain, dir: TEAM_BASE, session, safeStorage, broadcast, team: () => team, ki: HIDDEN ? (process.env.TERMDECK_SOCIAL_KI ? async (r) => { fs.appendFileSync(process.env.TERMDECK_SOCIAL_KI + '.log', JSON.stringify(r) + '\n'); const l = JSON.parse(fs.readFileSync(process.env.TERMDECK_SOCIAL_KI, 'utf8')); return { text: l[Object.keys(l).find((k) => r.sys.includes(k))] || '' }; } : null) : (r) => zentrale.tell(r), ...(HIDDEN ? { urls: { open: 'aus' } } : {}),
  tint: (f) => { try { const im = require('electron').nativeImage.createFromPath(f); if (im.isEmpty()) return null; const b = im.resize({ width: 24, height: 24, quality: 'good' }).toBitmap(); let R = 0, G = 0, B = 0, W = 0; for (let i = 0; i < b.length; i += 4) { const [x, y, z] = [b[i + 2], b[i + 1], b[i]], hi = Math.max(x, y, z), lo = Math.min(x, y, z), w = ((hi - lo) / 255) ** 2 + 0.002; R += x * w; G += y * w; B += z * w; W += w; } return [R / W, G / W, B / W].map(Math.round); } catch { return null; } }, open: (u) => { if (HIDDEN) { console.log('OPEN', u); if (process.env.TERMDECK_SOCIAL_API) fetch(u).catch(() => {}); } else require('electron').shell.openExternal(u); }, pick: async (o) => { if (HIDDEN) return process.env.TERMDECK_SOCIAL_PICK ? fs.readFileSync(process.env.TERMDECK_SOCIAL_PICK, 'utf8').trim() : null; const r = await dialog.showOpenDialog(win, o); return r.canceled || !r.filePaths[0] ? null : path.slash(r.filePaths[0]); },
  ...(HIDDEN && process.env.TERMDECK_SOCIAL_API ? { urls: JSON.parse(process.env.TERMDECK_SOCIAL_API), beat: 700, igWait: 50 } : {}), notify: (title, body) => { if (HIDDEN || SHOT || allWins().some((w) => w.isFocused())) return; const x = new Notification({ title, body, icon: path.join(__dirname, 'assets', 'termdeck.png'), silent: true }); x.on('click', () => { win?.show(); win?.focus(); win?.webContents.executeJavaScript("window.socialUi.show(true, 'videos')"); }); brief(x); } }); });
app.on('will-quit', () => social?.stop());
// Büro: Buchhaltung der Firma und Haushalt, mit Ablage und Werkzeug für die Kräfte
let buero = null;
app.whenReady().then(() => { const attrappe = process.env.TERMDECK_BUERO_KI; buero = require('./buero.js')({ ipcMain, dir: TEAM_BASE, session, broadcast, schleier: Schleier, team: () => team, node: process.execPath, druck: (h, o) => require('./pdf.js').druck(h, o), briefe: () => team?.briefe || null, ki: HIDDEN ? (attrappe ? async () => ({ text: fs.readFileSync(attrappe, 'utf8') }) : null) : (r) => zentrale.tell(r), mail: () => mail,
  save: async (name, inhalt) => { if (HIDDEN) { const f = path.join(TEAM_BASE, name); fs.writeFileSync(f, inhalt); return f; } const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('documents'), name) }); if (r.canceled || !r.filePath) return null; fs.writeFileSync(r.filePath, inhalt, { mode: 0o600 }); return r.filePath; },
  pickDir: async () => { if (HIDDEN) return process.env.TERMDECK_BUERO_ORDNER || null; const r = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'] }); return r.canceled || !r.filePaths[0] ? null : path.slash(r.filePaths[0]); },
  open: (f) => { if (HIDDEN) console.log('OPEN', f); else require('electron').shell.openPath(f); }, reveal: (f) => { if (HIDDEN) console.log('REVEAL', f); else require('electron').shell.openPath(f); },
  klein: (b, w) => { try { const im = require('electron').nativeImage.createFromBuffer(b); return im.isEmpty() || im.getSize().width <= w ? null : im.resize({ width: w, quality: 'best' }).toJPEG(86); } catch { return null; } },
  pixel: (b, l) => { try { const N = require('electron').nativeImage; let im = N.createFromBuffer(b); if (im.isEmpty()) return null; const { width, height } = im.getSize(), p = require('./schwaerzen.js').brennen(Buffer.from(im.toBitmap()), width, height, l); im = N.createFromBitmap(p, { width, height }); if (width > 1700) im = im.resize({ width: 1700, quality: 'best' }); return im.toJPEG(84); } catch { return null; } },
  notify: (title, body) => { if (HIDDEN || SHOT || allWins().some((w) => w.isFocused())) return; const x = new Notification({ title, body, icon: path.join(__dirname, 'assets', 'termdeck.png'), silent: true }); x.on('click', () => { win?.show(); win?.focus(); win?.webContents.executeJavaScript('window.bueroUi.show(true)'); }); brief(x); } }); });
app.on('will-quit', () => buero?.stop());
// TARVI am Handy
let handy = null;
app.whenReady().then(() => { handy = require('./mobil.js')({ ipcMain, dir: TEAM_BASE, broadcast, team: () => team, getWin: () => win, transcribe, prepare: () => startVoice(), say: (t, v) => speech.say(Schleier.laut(t), v), sample: (id) => speech.sample(id), idleSec, ber: require('./handy-bereiche.js')({ buero: () => buero, social: () => social, film: require('./film.js')({ dir: TEAM_BASE }), klein: (b, w) => { const im = require('electron').nativeImage.createFromBuffer(b); return im.isEmpty() || im.getSize().width <= w ? null : im.resize({ width: w, quality: 'best' }).toJPEG(80); } }), drop: writeDrop, outs,
  ...(HIDDEN && process.env.TERMDECK_PUSH_LOG ? { sendPush: async (sub, m) => { fs.appendFileSync(process.env.TERMDECK_PUSH_LOG, JSON.stringify(m) + '\n'); return { ok: true }; } } : {}),
  notify: (title, body) => { if (HIDDEN || SHOT || allWins().some((w) => w.isFocused())) return; const x = new Notification({ title, body, icon: path.join(__dirname, 'assets', 'termdeck.png'), silent: true }); x.on('click', () => { win?.show(); win?.focus(); }); brief(x); } });
  team.do('state').then((s) => handy.state(s), () => {}); });
app.on('will-quit', () => handy?.stop());
// Abmelden/Herunterfahren (SIGTERM) oder Strg+C: regulär beenden, damit Fensterzustand und laufende Meetings gesichert werden
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => app.quit());
app.on('window-all-closed', () => {
  for (const p of ptys.values()) { reap(p, true); try { p.kill(); } catch {} }
  app.quit();
});
