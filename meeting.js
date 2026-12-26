// termdeck – Meetings aufnehmen, live mitschreiben und als Protokoll zusammenfassen.
// Zwei Spuren getrennt (Mikrofon = „Ich“, Headset/Lautsprecher = „Gegenüber“), Erkennung lokal mit Whisper,
// Zusammenfassung durch den angemeldeten Agenten (Claude oder Codex) mit dem meisten freien Limit.
// Gespeichert wird nur Text, keine Audiodaten: ~/.config/termdeck/meetings/<id>/
const { spawn, execFileSync } = require('child_process'), ton = require('./ton.js');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { mdToHtml } = require('./app/markdown.js');

const RATE = 16000;
const FRAME = 480;              // 30 ms
const PRE_FRAMES = 10;          // 300 ms vor Sprechbeginn mitnehmen
const END_SILENCE = 27;         // 0,8 s Stille beendet ein Stück
const MAX_SEG = 25 * RATE;      // spätestens nach 25 s schneiden
const MIN_VOICED = 8;           // mind. ~0,25 s Sprache
const SPEAKERS = { me: 'Ich', other: 'Gegenüber' };
// Namen je Spur (im Meeting hinterlegt), sonst „Ich“ / „Gegenüber“
const label = (m, sp) => String(m?.names?.[sp] || '').trim() || SPEAKERS[sp] || sp;
const cleanNames = (n) => ({ me: String(n?.me || '').trim().slice(0, 80), other: String(n?.other || '').trim().slice(0, 160) });
// Formate, in denen das Protokoll verschickt bzw. in Ordnern abgelegt wird. Ohne Angabe (ältere Meetings): alle.
const FORMATS = ['pdf', 'md', 'txt'];
const cleanFormats = (f) => (Array.isArray(f) ? FORMATS.filter((x) => f.includes(x)) : [...FORMATS]);
// Getrennt für E-Mail-Anhänge und Ordner; „formats“ galt früher für beides
const formatsOf = (o) => ({ mailFormats: cleanFormats(o?.mailFormats || o?.formats), folderFormats: cleanFormats(o?.folderFormats || o?.formats) });
// Ordner-Pfade: „~“ auflösen, vereinheitlichen, Doppelte entfernen
const expandDir = (p) => { const t = String(p || '').trim(); return t === '~' || t.startsWith('~/') ? path.join(os.homedir(), t.slice(1)) : t; };
const cleanFolders = (l) => [...new Set((Array.isArray(l) ? l : []).map(expandDir).filter(Boolean).map((p) => (path.isAbsolute(p) ? path.resolve(p) : p)))].slice(0, 20);
function folderError(p) {
  const d = expandDir(p);
  if (!path.isAbsolute(d)) return `Bitte den vollständigen Pfad angeben (mit / oder ~ am Anfang): ${d}`;
  try { if (!fs.statSync(d).isDirectory()) return `Kein Ordner: ${d}`; } catch { return `Ordner nicht gefunden: ${d}`; }
  try { fs.accessSync(d, fs.constants.W_OK | fs.constants.X_OK); } catch { return `Keine Schreibrechte im Ordner: ${d}`; }
  return null;
}
const HALLUCINATION = /untertitel|amara\.org|zdf|swr|copyright|vielen dank für(s| das) zuschauen|abonnier/i;

module.exports = function setupMeetings(ctx) {
  const { ipcMain, baseDir, transcribe, voiceAvailable, broadcast, getLimits, mail, renderPdf, pickFolder } = ctx;
  const DIR = path.join(baseDir, 'meetings');
  fs.mkdirSync(DIR, { recursive: true, mode: 0o700 }); try { fs.chmodSync(DIR, 0o700); } catch {} // Protokolle liest nur, wer an diesem Konto angemeldet ist

  const validId = (id) => typeof id === 'string' && /^\d{4}-\d{2}-\d{2}_\d{6}(-\d+)?$/.test(id);
  const mdir = (id) => path.join(DIR, id);
  const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
  const readText = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } };
  const writeMeta = (m) => { fs.writeFileSync(path.join(mdir(m.id), 'meta.json'), JSON.stringify(m, null, 1)); broadcast('meetings:changed', m.id); };

  // Nach einem Absturz: halbfertige Meetings als unterbrochen markieren (Transkript bleibt nutzbar)
  for (const id of safeList()) {
    const m = readJson(path.join(mdir(id), 'meta.json'), null);
    if (m && ['recording', 'transcribing', 'summarizing'].includes(m.status)) {
      m.status = 'interrupted'; m.endedAt = m.endedAt || fs.statSync(mdir(id)).mtimeMs;
      for (const p of m.pauses || []) if (!p.to) p.to = Math.max(p.from, m.endedAt);
      try { writeMeta(m); } catch {}
    }
  }
  function safeList() { try { return fs.readdirSync(DIR).filter(validId); } catch { return []; } }

  // ---------- Aufnahme ----------
  let rec = null;

  class Segmenter {
    constructor(speaker, floor, base = 0) { // base: Beginn dieser Teilaufnahme in ms seit Meetingbeginn
      Object.assign(this, { speaker, floor, base, rest: Buffer.alloc(0), pos: 0, noise: floor / 2, pre: [], cur: null, silent: 0, voiced: 0, start: 0, peak: 0 });
    }
    push(chunk) {
      const b = this.rest.length ? Buffer.concat([this.rest, chunk]) : chunk;
      const bytes = FRAME * 4; let o = 0;
      for (; o + bytes <= b.length; o += bytes) {
        const f = new Float32Array(FRAME);
        let sum = 0;
        for (let i = 0; i < FRAME; i++) { let v = b.readFloatLE(o + i * 4); if (!Number.isFinite(v)) v = 0; f[i] = v; sum += v * v; }
        this.frame(f, Math.sqrt(sum / FRAME));
      }
      this.rest = Buffer.from(b.subarray(o));
    }
    frame(f, rms) {
      this.peak = Math.max(this.peak, rms);
      // Grundrauschen: fällt schnell, steigt langsam (Minimum-Verfolgung)
      this.noise = rms < this.noise ? this.noise * 0.95 + rms * 0.05 : this.noise * 1.001;
      const speech = rms > Math.max(this.floor, this.noise * 3);
      if (this.cur) {
        this.cur.push(f);
        if (speech) { this.silent = 0; this.voiced++; } else this.silent++;
        if (this.silent >= END_SILENCE || this.cur.length * FRAME >= MAX_SEG) this.flush();
      } else if (speech) {
        this.start = this.pos - this.pre.length * FRAME;
        this.cur = [...this.pre, f]; this.pre = []; this.silent = 0; this.voiced = 1;
      } else {
        this.pre.push(f); if (this.pre.length > PRE_FRAMES) this.pre.shift();
      }
      this.pos += FRAME;
    }
    flush() {
      const frames = this.cur; this.cur = null;
      if (!frames || this.voiced < MIN_VOICED) return;
      const keep = frames.slice(0, Math.max(1, frames.length - Math.max(0, this.silent - 8)));
      const audio = new Float32Array(keep.length * FRAME);
      keep.forEach((x, i) => audio.set(x, i * FRAME));
      enqueue({ speaker: this.speaker, t: this.base + Math.round((this.start / RATE) * 1000), audio });
    }
  }

  function capture(speaker, base = 0) {
    const props = speaker === 'other'
      ? '{ stream.capture.sink=true node.name=termdeck-meeting-other media.name="termdeck meeting" }'
      : '{ node.name=termdeck-meeting-me media.name="termdeck meeting" }';
    const seg = new Segmenter(speaker, speaker === 'other' ? 0.003 : 0.005, base);
    // Testmodus: TERMDECK_FAKE_MEETING_ME / _OTHER = Audiodatei statt Mikrofon/Systemton
    // pw-record mit --raw: ohne AU-Dateikopf (dessen Längenfeld wäre als Float NaN)
    const fake = process.env[speaker === 'other' ? 'TERMDECK_FAKE_MEETING_OTHER' : 'TERMDECK_FAKE_MEETING_ME'];
    const proc = fake
      ? spawn('ffmpeg', ['-loglevel', 'error', '-re', '-i', fake, '-f', 'f32le', '-ar', String(RATE), '-ac', '1', '-'], { stdio: ['ignore', 'pipe', 'ignore'] })
      : ton.record(speaker === 'other', props);
    proc.stdout.on('data', (d) => seg.push(d));
    proc.on('error', () => {});
    // macOS liefert ohne Erlaubnis lauter Nullen statt eines Fehlers
    if (process.platform === 'darwin' && speaker === 'other' && !fake) { let loud = false; const look = (d) => { if (d.some((x) => x)) { loud = true; proc.stdout.off('data', look); } }; proc.stdout.on('data', look); setTimeout(() => { if (!loud && rec?.chans.other?.proc === proc) { rec.warn = 'Von den anderen kam bisher kein Ton. Sprechen sie schon? Dann erlaube TermDeck unter Systemeinstellungen, Datenschutz und Sicherheit die Aufnahme von Systemaudio.'; pushState(true); } }, 45000).unref?.(); }
    proc.on('exit', () => { if (rec && rec.chans[speaker]?.proc === proc && !rec.stopping) { rec.warn = proc.why?.trim() || 'Aufnahme einer Spur ist abgebrochen'; pushState(); } });
    return { proc, seg };
  }
  // Beide Spuren beenden (gibt das Mikrofon frei) und angefangene Sätze noch erkennen lassen
  async function stopCapture(r) {
    const chans = Object.values(r.chans);
    r.chans = {};
    for (const c of chans) { try { c.proc.kill(); } catch {} }
    await new Promise((res) => setTimeout(res, 300)); // letzte Daten aus der Leitung
    for (const c of chans) c.seg.flush();
  }

  // Pausen: meta.pauses = [{ from, to }], to fehlt, solange pausiert ist
  const openPause = (m) => (m.pauses || []).find((p) => !p.to);
  const pausedMs = (m) => (m.pauses || []).reduce((n, p) => n + (p.to ? p.to - p.from : 0), 0);
  const inPause = (m, t) => (m.pauses || []).some((p) => t >= p.from && t < (p.to || Infinity));
  const closePause = (m, t) => { const p = openPause(m); if (p) p.to = t; };

  function enqueue(item) {
    if (!rec) return;
    rec.queue.push(item);
    pump();
  }
  async function pump() {
    const r = rec;
    if (!r || r.busy) return;
    const item = r.queue.shift();
    if (!item) { if (r.drained) r.drained(); return; }
    r.busy = true;
    try {
      const res = await transcribe(normalize(item.audio));
      const text = (res.text || '').trim();
      if (text && !(HALLUCINATION.test(text) && text.length < 80)) addLine(r, { t: item.t, speaker: item.speaker, text });
      if (res.error) r.warn = res.error;
    } catch (err) { r.warn = String(err.message || err); }
    r.busy = false;
    pushState();
    pump();
  }
  // Leise Stücke anheben (Whisper erkennt sehr leise Sprache schlechter)
  function normalize(a) {
    let peak = 0; for (let i = 0; i < a.length; i++) peak = Math.max(peak, Math.abs(a[i]));
    const g = peak > 0 ? Math.min(20, 0.9 / peak) : 1;
    if (g > 1.05) for (let i = 0; i < a.length; i++) a[i] *= g;
    return a;
  }
  // Mit Lautsprechern statt Headset hört das Mikrofon den Gegenüber mit: doppelte Zeilen verwerfen
  const words = (s) => new Set(s.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter((w) => w.length > 2));
  function similar(a, b) {
    const A = words(a), B = words(b);
    if (!A.size || !B.size) return false;
    let n = 0; for (const w of A) if (B.has(w)) n++;
    return n / Math.min(A.size, B.size) >= 0.6;
  }
  function addLine(r, line) {
    const near = (l) => l.speaker !== line.speaker && Math.abs(l.t - line.t) < 10000 && similar(l.text, line.text);
    if (line.speaker === 'me' && r.lines.some(near)) return;
    if (line.speaker === 'other') r.lines = r.lines.filter((l) => !(l.speaker === 'me' && near(l)));
    r.lines.push(line);
    r.lines.sort((a, b) => a.t - b.t);
    fs.writeFileSync(path.join(mdir(r.meta.id), 'transcript.json'), JSON.stringify(r.lines));
  }

  let lastPush = 0;
  function state() {
    if (!rec) return { recording: false, processing: [...processing] };
    const lv = (s) => { const c = rec.chans[s]; if (!c) return 0; const p = c.seg.peak; c.seg.peak = 0; return Math.min(1, p * 8); };
    return { recording: !rec.stopping, stopping: !!rec.stopping, id: rec.meta.id, title: rec.meta.title, startedAt: rec.meta.startedAt,
      pausedAt: openPause(rec.meta)?.from || null, pausedMs: pausedMs(rec.meta),
      level: { me: lv('me'), other: lv('other') }, pending: rec.queue.length + (rec.busy ? 1 : 0), lines: rec.lines.length, warn: rec.warn || null,
      processing: [...processing] };
  }
  function pushState(force) {
    const now = Date.now();
    if (!force && now - lastPush < 150) return;
    lastPush = now;
    broadcast('meeting:state', state());
  }
  let levelTimer = null;

  function newId() {
    const d = new Date(), p = (n) => String(n).padStart(2, '0');
    const base = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
    let id = base, i = 1; while (fs.existsSync(mdir(id))) id = `${base}-${i++}`;
    return id;
  }

  ipcMain.handle('meeting:start', (_e, opts = {}) => {
    if (rec) return { ok: false, error: 'Es läuft schon eine Aufnahme' };
    if (!voiceAvailable()) return { ok: false, error: 'Die Spracherkennung ist noch nicht eingerichtet. Unter „Team“, „Anschlüsse“ geht das mit einem Klick' };
    if (!ton.ready(which) && !process.env.TERMDECK_FAKE_MEETING_ME) return { ok: false, error: `Meeting-Aufnahme: ${ton.MISSING}` };
    let mailTo = null;
    if (String(opts.mailTo || '').trim()) {
      if (!mail?.configured()) return { ok: false, error: 'Zum automatischen Versenden zuerst den E-Mail-Versand einrichten' };
      const r = mail.parseRecipients(opts.mailTo);
      if (r.error) return { ok: false, error: r.error };
      mailTo = r.list.join(', ');
    }
    const folders = cleanFolders(opts.folders), formats = formatsOf(opts);
    const bad = folders.map(folderError).find(Boolean);
    if (bad) return { ok: false, error: bad };
    if (folders.length && !formats.folderFormats.length) return { ok: false, error: 'Zum Speichern im Ordner mindestens ein Dateiformat auswählen' };
    const id = newId();
    fs.mkdirSync(mdir(id), { recursive: true });
    const meta = { id, title: String(opts.title || '').trim().slice(0, 120), titleAuto: !String(opts.title || '').trim(), startedAt: Date.now(), endedAt: null, status: 'recording', mailTo, folders, ...formats, names: cleanNames(opts.names), sources: { claude: [], codex: [], cwds: [] } };
    rec = { meta, lines: [], queue: [], busy: false, chans: {}, sources: { claude: new Set(), codex: new Set(), cwds: new Set() } };
    rec.chans.me = capture('me');
    rec.chans.other = capture('other');
    writeMeta(meta);
    fs.writeFileSync(path.join(mdir(id), 'transcript.json'), '[]');
    levelTimer = setInterval(() => pushState(true), 200);
    pushState(true);
    return { ok: true, id };
  });

  // opts.protocol === false: nur Transkript behalten, kein Protokoll erstellen (und damit auch nichts verschicken)
  ipcMain.handle('meeting:stop', async (_e, opts = {}) => {
    const r = rec;
    if (!r || r.stopping) return { ok: false };
    r.stopping = true;
    clearInterval(levelTimer);
    await r.pausing;
    await stopCapture(r);
    const m = r.meta;
    m.endedAt = Date.now();
    closePause(m, m.endedAt);
    m.sources = { claude: [...r.sources.claude], codex: [...r.sources.codex], cwds: [...r.sources.cwds] };
    m.status = 'transcribing';
    writeMeta(m);
    pushState(true);
    if (r.queue.length || r.busy) await new Promise((res) => { r.drained = res; });
    rec = null;
    if (opts.protocol === false) { m.status = 'recorded'; writeMeta(m); }
    pushState(true);
    if (opts.protocol !== false) summarize(m.id);
    return { ok: true, id: m.id };
  });

  // Pause gibt Mikrofon und Systemton ganz frei; Fortsetzen startet neue Teilaufnahmen im selben Meeting
  ipcMain.handle('meeting:pause', async (_e, on) => {
    const r = rec;
    if (!r || r.stopping || r.pausing || !!openPause(r.meta) === !!on) return { ok: false };
    const now = Date.now();
    if (on) {
      (r.meta.pauses ||= []).push({ from: now });
      r.pausing = stopCapture(r);
      writeMeta(r.meta); pushState(true);
      await r.pausing;
      r.pausing = null;
    } else {
      closePause(r.meta, now);
      r.warn = null;
      for (const s of ['me', 'other']) r.chans[s] = capture(s, now - r.meta.startedAt);
      writeMeta(r.meta); pushState(true);
    }
    return { ok: true };
  });

  ipcMain.handle('meeting:state', () => state());

  // Wird von pollAi() alle 2 s mit den Agenten-Sitzungen der Kacheln aufgerufen
  function noteActivity({ claude = [], codex = [], cwds = [] }) {
    if (!rec || rec.stopping || openPause(rec.meta)) return;
    claude.forEach((f) => f && rec.sources.claude.add(f));
    codex.forEach((f) => f && rec.sources.codex.add(f));
    cwds.forEach((c) => c && rec.sources.cwds.add(c));
  }

  function shutdown() {
    if (!rec) return;
    for (const c of Object.values(rec.chans)) { try { c.proc.kill(); } catch {} }
    const m = rec.meta;
    m.endedAt = Date.now(); m.status = 'interrupted';
    closePause(m, m.endedAt);
    m.sources = { claude: [...rec.sources.claude], codex: [...rec.sources.codex], cwds: [...rec.sources.cwds] };
    try { writeMeta(m); } catch {}
    rec = null;
  }

  // ---------- Agenten-Aktivität im Zeitraum sammeln ----------
  const clip = (s, n) => { s = String(s || '').trim(); return s.length > n ? s.slice(0, n) + ' …' : s; };
  const hhmm = (ms) => new Date(ms).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  const home = (p) => String(p || '').replace(os.homedir(), '~');

  function claudeActivity(file, from, to) {
    let text; try { text = fs.readFileSync(file, 'utf8'); } catch { return null; }
    const out = { agent: 'Claude Code', cwd: null, title: null, turns: [] };
    let turn = null;
    for (const l of text.split('\n')) {
      if (l.startsWith('{"type":"ai-title"')) { try { out.title = JSON.parse(l).aiTitle; } catch {} continue; }
      if (!l.includes('"type":"user"') && !l.includes('"type":"assistant"')) continue;
      let d; try { d = JSON.parse(l); } catch { continue; }
      if ((d.type !== 'user' && d.type !== 'assistant') || d.isSidechain || d.isMeta) continue;
      const t = Date.parse(d.timestamp);
      if (!(t >= from && t <= to)) continue;
      out.cwd = out.cwd || d.cwd;
      const c = d.message?.content;
      if (d.type === 'user') {
        let p = typeof c === 'string' ? c : Array.isArray(c) && !c.some((x) => x.type === 'tool_result') ? c.filter((x) => x.type === 'text').map((x) => x.text).join('\n') : '';
        const cmd = /<command-name>([^<]*)<\/command-name>[\s\S]*?(?:<command-args>([^<]*)<\/command-args>)?/.exec(p);
        if (cmd) p = `${cmd[1]} ${cmd[2] || ''}`.trim();
        else if (p.trim().startsWith('<')) p = '';
        if (p.trim()) { turn = { t, prompt: p, actions: [], result: '' }; out.turns.push(turn); }
      } else if (turn && Array.isArray(c)) {
        for (const x of c) {
          if (x.type === 'text' && x.text.trim()) turn.result = x.text;
          else if (x.type === 'tool_use') {
            const i = x.input || {};
            if (/^(Edit|Write|MultiEdit|NotebookEdit)$/.test(x.name) && (i.file_path || i.notebook_path)) turn.actions.push('geändert: ' + home(i.file_path || i.notebook_path));
            else if (x.name === 'Bash' && i.command) turn.actions.push('$ ' + clip(i.command.split('\n')[0], 160));
          }
        }
      }
    }
    return out.turns.length ? out : null;
  }

  function codexActivity(file, from, to) {
    let text; try { text = fs.readFileSync(file, 'utf8'); } catch { return null; }
    const out = { agent: 'Codex', cwd: null, title: null, turns: [] };
    let turn = null;
    for (const l of text.split('\n')) {
      if (!l.includes('"item_completed"') && !l.includes('"task_complete"') && !l.includes('"session_meta"')) continue;
      let d; try { d = JSON.parse(l); } catch { continue; }
      const pl = d.payload || {};
      if (d.type === 'session_meta') { out.cwd = pl.cwd || out.cwd; continue; }
      const t = Date.parse(d.timestamp);
      if (!(t >= from && t <= to)) continue;
      if (pl.type === 'task_complete') { if (turn && pl.last_agent_message) turn.result = pl.last_agent_message; continue; }
      const it = pl.item || {};
      const txt = (it.content || []).map((x) => x.text || '').join('\n').trim();
      if (it.type === 'UserMessage' && txt) { turn = { t, prompt: txt, actions: [], result: '' }; out.turns.push(turn); }
      else if (!turn) continue;
      else if (it.type === 'AgentMessage' && txt) turn.result = txt;
      else if (it.type === 'CommandExecution' && it.command) turn.actions.push('$ ' + clip(Array.isArray(it.command) ? it.command[it.command.length - 1] : it.command, 160));
      else if (/file|patch/i.test(it.type || '')) {
        const paths = new Set(); JSON.stringify(it, (k, v) => { if ((k === 'path' || k === 'file_path') && typeof v === 'string') paths.add(v); return v; });
        if (!paths.size && it.changes && typeof it.changes === 'object' && !Array.isArray(it.changes)) Object.keys(it.changes).forEach((p) => paths.add(p));
        paths.forEach((p) => turn.actions.push('geändert: ' + home(p.replace(/^file:\/\//, ''))));
      }
    }
    return out.turns.length ? out : null;
  }

  function gitActivity(cwds, from, to, skip = () => false) {
    const repos = new Set();
    for (const c of cwds) {
      try { repos.add(execFileSync('git', ['-C', c, 'rev-parse', '--show-toplevel'], { encoding: 'utf8', timeout: 3000, stdio: ['ignore', 'pipe', 'ignore'] }).trim()); } catch {}
    }
    const out = [];
    for (const r of repos) {
      const g = (args) => { try { return execFileSync('git', ['-C', r, ...args], { encoding: 'utf8', timeout: 5000, stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return ''; } };
      const raw = g(['log', '--all', `--since=${new Date(from - 60000).toISOString()}`, `--until=${new Date(to + 60000).toISOString()}`,
        '--date=format:%H:%M', '--pretty=format:%x01%ct%x02- %h %ad %s', '--shortstat']);
      const log = raw.split('\x01').filter(Boolean).map((x) => x.split('\x02')).filter(([ct]) => !skip(ct * 1000)).map(([, x]) => x).join('').trim();
      if (log) out.push({ repo: home(r), log });
    }
    return out;
  }

  function activityMarkdown(m) {
    const from = m.startedAt - 60000, to = (m.endedAt || Date.now()) + 60000;
    const sessions = [
      ...(m.sources?.claude || []).map((f) => claudeActivity(f, from, to)),
      ...(m.sources?.codex || []).map((f) => codexActivity(f, from, to)),
    ].filter(Boolean);
    let md = '';
    for (const s of sessions) {
      md += `## ${s.agent} · ${home(s.cwd) || '?'}${s.title ? ` · „${s.title}“` : ''}\n\n`;
      for (const t of s.turns) {
        if (inPause(m, t.t)) continue; // während der Pause: gehört nicht zum Meeting
        md += `### ${hhmm(t.t)} Prompt\n${clip(t.prompt, 2000).replace(/^/gm, '> ')}\n\n`;
        // Geänderte Dateien vollständig, Befehle nur die ersten 10 (sonst geht das Wesentliche unter)
        const uniq = [...new Set(t.actions)];
        const files = uniq.filter((x) => x.startsWith('geändert: ')), cmds = uniq.filter((x) => !x.startsWith('geändert: '));
        const acts = [...files.slice(0, 40), ...cmds.slice(0, 10)];
        const more = uniq.length - acts.length;
        if (acts.length) md += `Aktionen:\n${acts.map((x) => '- ' + x).join('\n')}${more > 0 ? `\n- … und ${more} weitere` : ''}\n\n`;
        if (t.result) md += `Ergebnis:\n${clip(t.result, 2500)}\n\n`;
      }
    }
    for (const g of gitActivity(m.sources?.cwds || [], from, to, (t) => inPause(m, t))) {
      md += `## Git · ${g.repo}\n\n`;
      md += `Commits im Zeitraum:\n${g.log}\n\n`;
    }
    return clip(md, 150000) || '_Keine Agenten-Aktivität und keine Commits im Zeitraum._\n';
  }

  // ---------- Zusammenfassen ----------
  const processing = new Set();
  const fmtT = (ms) => { const s = Math.floor(ms / 1000); return `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };

  function which(cmd) {
    const dirs = [...(process.env.PATH || '').split(':'), path.join(os.homedir(), '.local', 'bin'), path.join(os.homedir(), '.npm-global', 'bin'), '/usr/local/bin', '/usr/bin'];
    for (const d of dirs) { const f = path.join(d, cmd); try { fs.accessSync(f, fs.constants.X_OK); return f; } catch {} }
    return null;
  }

  // Konto mit dem meisten freien Limit (höchste Auslastung seiner Session-/Wochenbalken zählt)
  function agentOrder() {
    const accs = (getLimits()?.accounts || []).filter((a) => a.active);
    const free = (a) => { const b = (a?.bars || []).filter((x) => !x.scoped); return b.length ? 100 - Math.max(...b.map((x) => x.percent || 0)) : 50; };
    const cands = [];
    for (const provider of ['claude', 'codex']) {
      const bin = which(provider);
      if (!bin) continue;
      const acc = accs.find((a) => a.provider === provider);
      cands.push({ provider, bin, free: acc ? free(acc) : -1, account: acc ? acc.label || acc.email || null : null });
    }
    return cands.sort((a, b) => b.free - a.free);
  }

  function runAgent(c, prompt, cwd) {
    return new Promise((resolve) => {
      const env = { ...process.env };
      // Nur das angemeldete Abo verwenden – niemals über API-Schlüssel abrechnen
      delete env.ANTHROPIC_API_KEY; delete env.ANTHROPIC_AUTH_TOKEN; delete env.OPENAI_API_KEY; delete env.CODEX_API_KEY;
      const outFile = path.join(cwd, '.agent-out.md');
      const args = c.provider === 'claude'
        ? ['-p', '--tools', '', '--no-session-persistence', '--strict-mcp-config', '--output-format', 'text']
        : ['exec', '--ephemeral', '--skip-git-repo-check', '-s', 'read-only', '--color', 'never', '-o', outFile, '-'];
      const p = spawn(c.bin, args, { cwd, env, stdio: ['pipe', 'pipe', 'pipe'] });
      let out = '', err = '';
      const timer = setTimeout(() => { err += '\nZeitüberschreitung (15 min)'; p.kill(); }, 15 * 60000);
      p.stdout.on('data', (d) => { out += d; });
      p.stderr.on('data', (d) => { err += d; });
      p.on('error', (e) => { clearTimeout(timer); resolve({ error: String(e.message || e) }); });
      p.on('close', (code) => {
        clearTimeout(timer);
        let text = out;
        if (c.provider === 'codex') { text = readText(outFile); try { fs.unlinkSync(outFile); } catch {} }
        text = text.trim().replace(/^```(?:markdown|md)?\n([\s\S]*)\n```$/, '$1');
        if (code === 0 && text) resolve({ text });
        else resolve({ error: clip((err || out).trim().split('\n').slice(-4).join(' ') || `Exit-Code ${code}`, 400) });
      });
      p.stdin.end(prompt);
    });
  }

  function buildPrompt(m, transcript, activity) {
    const dur = Math.max(1, Math.round(((m.endedAt || Date.now()) - m.startedAt - pausedMs(m)) / 60000));
    const start = new Date(m.startedAt);
    return `Du bist Protokollführer. Erstelle aus dem Material unten ein Meeting-Protokoll auf Deutsch in Markdown.
Verwende keine Werkzeuge. Antworte ausschließlich mit dem Protokoll, ohne Einleitung und ohne Codeblock drumherum.

Aufbau:
# <prägnanter Titel des Meetings>
**Datum:** ${start.toLocaleDateString('de-DE')}, ${hhmm(m.startedAt)}–${hhmm(m.endedAt || Date.now())} Uhr (${dur} min) · **Teilnehmer:** <${m.names?.me || m.names?.other ? `${label(m, 'me')}, ${label(m, 'other')}` : 'Ich und Gegenüber; Namen übernehmen, wenn sie im Gespräch fallen'}>

## Zusammenfassung
<3–5 Sätze>

## Besprochen
<Themen als Stichpunkte mit den wichtigen Details>

## In termdeck bearbeitet
<je Projekt: was den Agenten aufgetragen wurde (sinngemäß, Wichtiges wörtlich) → was dabei herauskam; Commits und geänderte Dateien. Gab es nichts: „Keine Agenten-Aktivität.“>

## Entscheidungen

## Aufgaben
<- [ ] Aufgabe — wer (mit Namen) — bis wann (nur wenn genannt)>

## Offene Punkte

Regeln:
- Nur aufnehmen, was im Material steht. Nichts erfinden. Leere Abschnitte mit „–“ füllen.
- Das Transkript stammt aus automatischer Spracherkennung und enthält Fehler. Korrigiere offensichtliche Erkennungsfehler sinngemäß; Fachbegriffe, Datei- und Projektnamen aus der Agenten-Aktivität helfen dabei.
- Sprecher: „${label(m, 'me')}“ spricht ins Mikrofon und ist der Nutzer von termdeck${m.names?.me ? '' : ' (Name unbekannt)'}; „${label(m, 'other')}“ ist der Ton aus dem Online-Meeting (die anderen Teilnehmer). Verwende im Protokoll diese Namen${m.names?.me || m.names?.other ? '' : ' bzw. Namen, die im Gespräch fallen'}.
- Sind auf der Meeting-Spur mehrere Personen genannt (z. B. „Thomas, Anna“), ordne Aussagen nur dann einer bestimmten Person zu, wenn es aus dem Inhalt eindeutig hervorgeht (z. B. Anrede mit Namen); sonst nenne alle gemeinsam.
- Privates gehört nicht ins Protokoll. Bestimme zuerst, worum es in dem Meeting fachlich geht (Titel, Hauptthemen, Agenten-Aktivität), und prüfe dann jede Passage: Trägt sie zu diesem Thema oder zur Zusammenarbeit bei? Lass Smalltalk und Persönliches vollständig weg, z. B. Wochenende, Urlaub, Familie und Kinder, Gesundheit, Hobbys, Privatkäufe, Klatsch über Dritte. Das gilt für alle Abschnitte, auch Titel, Aufgaben und offene Punkte (private Erledigungen sind keine Aufgaben).
- Hat etwas Privates Folgen für die Arbeit oder für Termine, nenne die Folge; der Grund darf kurz in ein, zwei Worten dabeistehen, so wie er genannt wurde (z. B. „Anna kann morgen nicht (Arzttermin)“, „Thomas ist Freitag nicht dabei (Fußball)“). Weitere Details dazu nicht: keine Diagnosen oder Beschwerden, keine Einzelheiten über Familie oder andere Personen.
- Entscheidend ist der Zusammenhang, nicht das Stichwort: Ist z. B. eine Kita-App oder eine Urlaubsplanung des Teams selbst das Thema, gehört sie ins Protokoll. Im Zweifel: Sachliches mit Bezug zum Thema aufnehmen, Persönliches über einzelne Menschen weglassen.
- Weise nicht darauf hin, dass Privates weggelassen wurde. Gab es nur Privates, schreibe in die Zusammenfassung: „Keine fachlichen Inhalte besprochen.“
- Erwähne keinen Git-Status (nicht committete Änderungen, sauberer oder unsauberer Arbeitsstand, Branch-Zustand), auch wenn er in den Ergebnissen der Agenten steht. Commits aus dem Zeitraum dürfen genannt werden.
- Zeiten im Transkript sind relativ zum Beginn (${hhmm(m.startedAt)} Uhr).
${m.pauses?.length ? `- Die Aufnahme war pausiert: ${m.pauses.map((p) => `${hhmm(p.from)}–${hhmm(p.to || Date.now())} Uhr`).join(', ')}. Die Dauer oben ist ohne Pausen; erwähne die Pausen nicht und vermute nichts über ihren Inhalt.\n` : ''}${m.title && !m.titleAuto ? `- Der Nutzer hat das Meeting „${m.title}“ genannt; nimm das als Titel.\n` : ''}
=== TRANSKRIPT ===
${transcript || '(leer – es wurde nichts gesprochen oder erkannt)'}

=== AGENTEN-AKTIVITÄT IN TERMDECK (Prompts, Aktionen, Ergebnisse, Git) ===
${activity}
`;
  }

  async function summarize(id) {
    if (!validId(id) || processing.has(id)) return { ok: false };
    const m = readJson(path.join(mdir(id), 'meta.json'), null);
    if (!m) return { ok: false, error: 'Meeting nicht gefunden' };
    processing.add(id);
    m.status = 'summarizing'; m.error = null;
    writeMeta(m); pushState(true);
    try {
      const lines = readJson(path.join(mdir(id), 'transcript.json'), []);
      const transcript = clip(lines.map((l) => `[${fmtT(l.t)}] ${label(m, l.speaker)}: ${l.text}`).join('\n'), 250000);
      const activity = activityMarkdown(m);
      fs.writeFileSync(path.join(mdir(id), 'activity.md'), activity);
      const prompt = buildPrompt(m, transcript, activity);
      const order = agentOrder();
      if (!order.length) throw new Error('Kein Agent gefunden – weder „claude“ noch „codex“ ist installiert');
      let res = null; const errors = [];
      for (const c of order) {
        m.agent = c.provider; m.account = c.account; writeMeta(m);
        res = await runAgent(c, prompt, mdir(id));
        if (res.text) break;
        errors.push(`${c.provider === 'claude' ? 'Claude' : 'Codex'}: ${res.error}`);
      }
      if (!res?.text) throw new Error(errors.join(' · '));
      fs.writeFileSync(path.join(mdir(id), 'protokoll.md'), res.text + '\n');
      const h = /^#\s+(.+)$/m.exec(res.text);
      if (m.titleAuto && h) m.title = h[1].trim().slice(0, 120);
      m.status = 'done';
    } catch (err) {
      m.status = 'error'; m.error = String(err.message || err);
    }
    processing.delete(id);
    if (fs.existsSync(mdir(id))) writeMeta(m);
    pushState(true);
    broadcast('meetings:done', { id, ok: m.status === 'done', title: m.title, error: m.error });
    // Beim Start angegebene Empfänger und Ordner: einmalig automatisch beliefern
    const to = m.mail?.ok ? null : m.mailTo, folders = m.saved?.ok ? [] : (m.folders || []).filter((f) => !m.saved?.folders?.includes(f));
    if (m.status === 'done' && (to || folders.length)) {
      const r = await deliver(id, { to, folders, ...formatsOf(m) });
      broadcast('meetings:delivered', { id, ...r });
    }
    return { ok: m.status === 'done' };
  }

  // ---------- Per E-Mail versenden, in Ordnern ablegen ----------
  const MAIL_CSS = `body{font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:14px;line-height:1.55;color:#1f2330;max-width:760px;margin:0 auto;padding:16px}
h1{font-size:20px;margin:0 0 10px}h2{font-size:16px;color:#2f5bd3;border-bottom:1px solid #dde2ee;padding-bottom:3px;margin:20px 0 6px}
h3{font-size:14px;margin:14px 0 4px}ul,ol{padding-left:22px;margin:4px 0}li{margin:2px 0}li.task{list-style:none;margin-left:-18px}
.box{display:inline-block;width:12px;height:12px;border:1px solid #8a90a6;border-radius:3px;margin-right:7px;font-size:10px;line-height:12px;text-align:center;color:#2e9a4d;vertical-align:-1px}
li.done{color:#8a90a6;text-decoration:line-through}code{font-family:Consolas,monospace;font-size:12.5px;background:#f0f2f7;padding:1px 4px;border-radius:3px}
pre{font-family:Consolas,monospace;font-size:12.5px;background:#f0f2f7;padding:6px 10px;border-radius:5px;white-space:pre-wrap}
blockquote{margin:4px 0;padding:2px 10px;border-left:3px solid #dde2ee;color:#555b70}table{border-collapse:collapse}th,td{border:1px solid #dde2ee;padding:3px 8px;text-align:left}
.intro p{margin:0 0 10px}hr.cut{border:none;border-top:1px solid #dde2ee;margin:18px 0}
.foot{margin-top:24px;font-size:12px;color:#8a90a6;border-top:1px solid #dde2ee;padding-top:8px}`;
  // Markdown → gut lesbarer Klartext (Überschriften unterstrichen, Aufgaben als [ ], ohne ** und `)
  function plainText(md) {
    const out = [];
    for (let line of md.replace(/\r/g, '').split('\n')) {
      let m;
      line = line.replace(/\*\*([^*]+)\*\*/g, '$1').replace(/`([^`]+)`/g, '$1').replace(/(^|[\s(])[*_]([^*_\n]+)[*_](?=[\s).,:;!?]|$)/g, '$1$2');
      if ((m = /^#\s+(.*)$/.exec(line))) { out.push(m[1].toUpperCase(), '='.repeat(Math.min(70, m[1].length))); continue; }
      if ((m = /^#{2,4}\s+(.*)$/.exec(line))) { if (out.length && out[out.length - 1] !== '') out.push(''); out.push(m[1], '-'.repeat(Math.min(70, m[1].length))); continue; }
      if (/^\s*```/.test(line)) continue;
      if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) { out.push('-'.repeat(40)); continue; }
      line = line.replace(/^(\s*)[-*]\s+\[([ xX])\]\s+/, (_, sp, x) => `${sp}[${x === ' ' ? ' ' : 'x'}] `).replace(/^(\s*)[-*]\s+/, '$1• ');
      out.push(line);
    }
    return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
  }
  function mailIntro(m, count) {
    const start = new Date(m.startedAt);
    const today = start.toDateString() === new Date().toDateString();
    const which = today ? 'des heutigen Meetings' : `des Meetings vom ${start.toLocaleDateString('de-DE')}`;
    const titled = m.title ? ` „${m.title}“` : '';
    return {
      name: String(m.names?.me || '').trim() || mail.sender?.().name || '', // Name aus termdeck, nicht fest eingetragen
      paras: [
        count > 1 ? 'Hallo zusammen,' : 'Hallo,',
        `anbei das Protokoll ${which}${titled}.`,
      ],
    };
  }
  // Protokoll in den gewünschten Formaten erzeugen: [{ ext, data, contentType }]; md/txt als reiner Text
  async function buildFiles(id, title, protocol, formats) {
    const files = [];
    let warn = null;
    if (formats.includes('pdf')) {
      try {
        if (!renderPdf) throw new Error('PDF-Ausgabe nicht verfügbar');
        const pdf = await renderPdf(protocol, { fallbackTitle: title });
        fs.writeFileSync(path.join(mdir(id), 'protokoll.pdf'), pdf);
        files.push({ ext: 'pdf', data: pdf, contentType: 'application/pdf' });
      } catch (err) { console.error('PDF konnte nicht erstellt werden:', err); warn = 'PDF konnte nicht erstellt werden'; }
    }
    if (formats.includes('md')) files.push({ ext: 'md', data: protocol + '\n', contentType: 'text/markdown; charset=utf-8' });
    if (formats.includes('txt')) files.push({ ext: 'txt', data: plainText(protocol), contentType: 'text/plain; charset=utf-8' });
    return { files, warn };
  }
  // Dateiname: Datum des Meetings (steht am Anfang der ID) + „Meeting-Protokoll“, für Anhänge und Ordner gleich
  const fileBase = (id) => `${id.slice(0, 10)} Meeting-Protokoll`;
  async function mailFiles(m, protocol, files, { to, subject }) {
    const title = m.title || 'Meeting', base = fileBase(m.id);
    // BOM: nach dem Herunterladen fehlt die Kodierungsangabe der Mail – ohne BOM zeigen manche Programme (z. B. Windows-Editor) Umlaute falsch
    const BOM = '﻿';
    const crlf = (t) => t.replace(/\r?\n/g, '\r\n'); // Windows-Zeilenumbrüche: auch ältere Editoren zeigen Zeilen richtig
    const attachments = files.map((f) => ({ filename: `${base}.${f.ext}`, content: typeof f.data === 'string' ? BOM + crlf(f.data) : f.data, contentType: f.contentType }));
    // Begleittext vor dem Protokoll: Anrede, ein Satz, Gruß mit Absendernamen (das Transkript wird nicht mitgeschickt)
    const intro = mailIntro(m, mail.parseRecipients(to).list?.length || 1);
    const escH = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    const introHtml = `<div class="intro">${intro.paras.map((p) => `<p>${escH(p)}</p>`).join('')}<p>Viele Grüße${intro.name ? '<br>' + escH(intro.name) : ''}</p></div><hr class="cut">`;
    const html = `<!doctype html><html><head><meta charset="utf-8"><style>${MAIL_CSS}</style></head><body>${introHtml}${mdToHtml(protocol)}<div class="foot">Erstellt mit termdeck</div></body></html>`;
    const text = `${intro.paras.join('\n\n')}\n\nViele Grüße${intro.name ? '\n' + intro.name : ''}\n\n${'─'.repeat(40)}\n\n${plainText(protocol)}`;
    const r = await mail.send({ to, subject: String(subject || '').trim() || `Protokoll: ${title}`, text, html, attachments, fromName: intro.name || undefined });
    return { ok: r.ok, to: r.ok ? r.to.join(', ') : String(to), error: r.error || null };
  }
  // In Ordner schreiben, je Meeting-Tag in einen Unterordner JJJJ-MM-TT. Vorhandene Dateien werden nie überschrieben, sondern mit „(2)“, „(3)“ … ergänzt.
  function saveFiles(m, files, folders) {
    const base = fileBase(m.id);
    const day = m.id.slice(0, 10); // die ID beginnt mit dem Datum des Meetings
    const done = [], errors = [];
    for (const target of folders) {
      const bad = folderError(target);
      if (bad) { errors.push(bad); continue; }
      const dir = path.join(target, day);
      try {
        fs.mkdirSync(dir, { recursive: true });
        let name = base;
        for (let n = 2; files.some((f) => fs.existsSync(path.join(dir, `${name}.${f.ext}`))); n++) name = `${base} (${n})`;
        for (const f of files) fs.writeFileSync(path.join(dir, `${name}.${f.ext}`), f.data, { flag: 'wx' });
        done.push(target);
      } catch (err) { errors.push(`${dir}: ${err.message || err}`); }
    }
    return { ok: !errors.length, folders: done, day, error: errors.join(' · ') || null };
  }
  // Protokoll an E-Mail-Empfänger und/oder in Ordner liefern; beides unabhängig voneinander
  async function deliver(id, opts = {}) {
    const fail = (error) => ({ ok: false, error });
    if (!validId(id)) return fail('Meeting nicht gefunden');
    const m = readJson(path.join(mdir(id), 'meta.json'), null);
    const protocol = readText(path.join(mdir(id), 'protokoll.md')).trim();
    if (!m || !protocol) return fail('Für dieses Meeting gibt es noch kein Protokoll');
    const to = String(opts.to || '').trim(), folders = cleanFolders(opts.folders), { mailFormats, folderFormats } = formatsOf(opts);
    if (!to && !folders.length) return fail('Bitte mindestens eine E-Mail-Adresse oder einen Ordner angeben');
    if (folders.length && !folderFormats.length) return fail('Zum Speichern im Ordner mindestens ein Dateiformat auswählen');
    const want = [...(to ? mailFormats : []), ...(folders.length ? folderFormats : [])];
    const { files, warn } = await buildFiles(id, m.title || 'Meeting', protocol, want);
    const pick = (formats) => files.filter((f) => formats.includes(f.ext));
    const out = { ok: true, warn, mail: null, saved: null };
    if (folders.length) {
      const own = pick(folderFormats);
      out.saved = own.length ? saveFiles(m, own, folders) : { ok: false, folders: [], error: warn };
      if (out.saved.ok && warn && folderFormats.includes('pdf')) Object.assign(out.saved, { ok: false, error: warn });
    }
    if (to) out.mail = mail ? await mailFiles(m, protocol, pick(mailFormats), { to, subject: opts.subject }) : { ok: false, to, error: 'E-Mail-Versand nicht verfügbar' };
    out.error = [out.mail?.error, out.saved?.error].filter(Boolean).join(' · ') || null;
    out.ok = !out.error;
    const cur = readJson(path.join(mdir(id), 'meta.json'), null);
    if (cur) {
      if (out.mail) cur.mail = { ...out.mail, at: Date.now() };
      if (out.saved) cur.saved = { ...out.saved, folders: [...new Set([...(cur.saved?.folders || []), ...out.saved.folders])], at: Date.now() }; // früher belieferte Ordner behalten
      writeMeta(cur);
    }
    return out;
  }
  ipcMain.handle('meetings:send', (_e, id, opts) => deliver(id, opts || {}));
  ipcMain.handle('folders:pick', (e) => (pickFolder ? pickFolder(e.sender) : null));
  ipcMain.handle('folders:check', (_e, p) => ({ path: cleanFolders([p])[0] || '', error: folderError(p) }));

  // ---------- Meeting-Profile (Vorlagen: Titel, Teilnehmer, Empfänger, Ordner, Formate) ----------
  const PROFILES = path.join(baseDir, 'meeting-profiles.json');
  const loadProfiles = () => { const l = readJson(PROFILES, []); return Array.isArray(l) ? l : []; };
  const storeProfiles = (l) => {
    l.sort((a, b) => a.name.localeCompare(b.name, 'de', { numeric: true }));
    fs.writeFileSync(PROFILES + '.tmp', JSON.stringify(l, null, 1), { mode: 0o600 });
    fs.renameSync(PROFILES + '.tmp', PROFILES);
  };
  ipcMain.handle('profiles:list', () => loadProfiles());
  ipcMain.handle('profiles:save', (_e, d = {}) => {
    const name = String(d.title || d.name || '').trim().slice(0, 120); // der Titel ist zugleich der Profilname
    if (!name) return { ok: false, error: 'Bitte einen Titel eingeben' };
    let mailTo = '';
    if (String(d.mailTo || '').trim()) {
      const r = mail.parseRecipients(d.mailTo);
      if (r.error) return { ok: false, error: r.error };
      mailTo = r.list.join(', ');
    }
    const list = loadProfiles();
    if (list.some((p) => p.id !== d.id && p.name.toLowerCase() === name.toLowerCase())) return { ok: false, error: `Ein Profil „${name}“ gibt es schon` };
    const old = list.find((p) => p.id === d.id);
    const profile = { id: old?.id || `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, name, title: name,
      names: cleanNames(d.names), mailTo, folders: cleanFolders(d.folders), ...formatsOf(d) };
    try { storeProfiles([...list.filter((p) => p !== old), profile]); } catch (err) { return { ok: false, error: String(err.message || err) }; }
    return { ok: true, profile };
  });
  ipcMain.handle('profiles:delete', (_e, id) => {
    try { storeProfiles(loadProfiles().filter((p) => p.id !== id)); return { ok: true }; } catch (err) { return { ok: false, error: String(err.message || err) }; }
  });

  // ---------- Verwalten ----------
  ipcMain.handle('meetings:list', () => safeList()
    .map((id) => readJson(path.join(mdir(id), 'meta.json'), null))
    .filter(Boolean)
    .map((m) => ({ ...m, lines: readJson(path.join(mdir(m.id), 'transcript.json'), []).length, sources: undefined }))
    .sort((a, b) => b.startedAt - a.startedAt));
  ipcMain.handle('meetings:get', (_e, id) => {
    if (!validId(id)) return null;
    const meta = readJson(path.join(mdir(id), 'meta.json'), null);
    if (!meta) return null;
    return { meta, protocol: readText(path.join(mdir(id), 'protokoll.md')), transcript: readJson(path.join(mdir(id), 'transcript.json'), []), activity: readText(path.join(mdir(id), 'activity.md')) };
  });
  ipcMain.handle('meetings:delete', (_e, id) => {
    if (!validId(id) || !fs.existsSync(mdir(id))) return { ok: false, error: 'Meeting nicht gefunden' };
    if (rec?.meta.id === id || processing.has(id)) return { ok: false, error: 'Meeting wird gerade bearbeitet' };
    fs.rmSync(mdir(id), { recursive: true, force: true });
    broadcast('meetings:changed', id);
    return { ok: true };
  });
  ipcMain.handle('meetings:rename', (_e, id, title) => {
    if (!validId(id)) return { ok: false };
    const m = readJson(path.join(mdir(id), 'meta.json'), null);
    if (!m) return { ok: false };
    m.title = String(title || '').trim().slice(0, 120); m.titleAuto = !m.title;
    writeMeta(m);
    if (rec?.meta.id === id) Object.assign(rec.meta, { title: m.title, titleAuto: m.titleAuto });
    return { ok: true };
  });
  ipcMain.handle('meetings:names', (_e, id, names) => {
    if (!validId(id)) return { ok: false };
    const m = readJson(path.join(mdir(id), 'meta.json'), null);
    if (!m) return { ok: false };
    m.names = cleanNames(names);
    writeMeta(m);
    if (rec?.meta.id === id) rec.meta.names = m.names;
    return { ok: true };
  });
  ipcMain.handle('meetings:summarize', (_e, id) => { summarize(id); return { ok: true }; });
  ipcMain.handle('meetings:dir', () => DIR);

  return { get: (id) => (validId(id) && fs.existsSync(mdir(id)) ? { meta: readJson(path.join(mdir(id), 'meta.json'), null), protocol: readText(path.join(mdir(id), 'protokoll.md')) } : null), noteActivity, shutdown, activityMarkdown, plainText, deliver }; // die letzten drei: auch für Tests
};
