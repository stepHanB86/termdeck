// termdeck – Renderer: Kachel-Layout als Binärbaum
// node = { type:'split', dir:'row'|'col', ratio, a, b } | { type:'leaf', id }
'use strict';

const rootEl = document.getElementById('root');
const dropEl = document.getElementById('drop-indicator');
const ghostEl = document.getElementById('drag-ghost');

const panes = new Map(); // leafId -> { id, ptyId, term, fit, el, titleEl, title, cwd }
const byPty = new Map(); // ptyId -> pane
let tree = null;
let focusedId = null;
let lastFocusedId = null; // bleibt nach dem Abwählen erhalten: Platz für neue Kacheln, Alt+Pfeile
let zoomedId = null;
let nextLeaf = 1;
let fontSize = 13;
const SHOT = new URLSearchParams(location.search).has('shot');
const SINGLE = +new URLSearchParams(location.search).get('single') || 0; // gelöstes Einzelfenster
if (SINGLE) document.body.classList.add('single');

const THEME = {
  background: '#1a1b26', foreground: '#c0caf5', cursor: '#c0caf5', selectionBackground: '#33467c',
  black: '#15161e', red: '#f7768e', green: '#9ece6a', yellow: '#e0af68', blue: '#7aa2f7',
  magenta: '#bb9af7', cyan: '#7dcfff', white: '#a9b1d6', brightBlack: '#414868', brightRed: '#f7768e',
  brightGreen: '#9ece6a', brightYellow: '#e0af68', brightBlue: '#7aa2f7', brightMagenta: '#bb9af7',
  brightCyan: '#7dcfff', brightWhite: '#c0caf5',
};

// ---------- Baum-Helfer ----------
const leaf = (id) => ({ type: 'leaf', id });
const split = (dir, a, b, ratio = 0.5) => ({ type: 'split', dir, ratio, a, b });

function leaves(node, out = []) {
  if (!node) return out;
  if (node.type === 'leaf') out.push(node.id); else { leaves(node.a, out); leaves(node.b, out); }
  return out;
}
function replaceNode(node, target, repl) {
  if (node === target) return repl;
  if (node.type === 'split') { node.a = replaceNode(node.a, target, repl); node.b = replaceNode(node.b, target, repl); }
  return node;
}
function findLeaf(node, id) {
  if (!node) return null;
  if (node.type === 'leaf') return node.id === id ? node : null;
  return findLeaf(node.a, id) || findLeaf(node.b, id);
}
function removeLeaf(node, id) {
  if (!node) return null;
  if (node.type === 'leaf') return node.id === id ? null : node;
  const a = removeLeaf(node.a, id), b = removeLeaf(node.b, id);
  if (!a) return b;
  if (!b) return a;
  node.a = a; node.b = b; return node;
}
// Ausgewogenes Raster aus einer Liste von Blättern
function buildGrid(ids, w, h) {
  const n = ids.length;
  if (!n) return null;
  const cols = Math.ceil(Math.sqrt(n * (w / h) / 1.6)) || 1;
  const nCols = Math.min(Math.max(cols, 1), n);
  const groups = [];
  let i = 0;
  for (let c = 0; c < nCols; c++) {
    const size = Math.floor(n / nCols) + (c < n % nCols ? 1 : 0);
    groups.push(ids.slice(i, i + size)); i += size;
  }
  const chain = (items, dir) => {
    if (items.length === 1) return items[0];
    const k = Math.floor(items.length / 2);
    return split(dir, chain(items.slice(0, k), dir), chain(items.slice(k), dir), k / items.length);
  };
  return chain(groups.map((g) => chain(g.map(leaf), 'col')), 'row');
}

// ---------- Terminals ----------
async function createPane(cwd, cmd, attach) {
  const id = nextLeaf++;
  const el = document.createElement('div');
  el.className = 'leaf';
  el.innerHTML = `<div class="head"><span class="dot"></span><span class="title">Terminal</span><span class="ai" hidden></span><span class="rec-ind" hidden><i class="rec-dot"></i><b class="rec-time">0:00</b><span class="rec-lvl" title="Dein Mikrofon"><i></i></span><span class="rec-lvl rec-loop" title="Gesprächspartner (Headset/Lautsprecher)" hidden><i></i></span><em class="rec-hint">Strg+Shift+␣ fertig · Esc abbrechen</em></span>
    <button class="b-mic" title="Spracheingabe (Strg+Shift+Leertaste)"><svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><rect x="5.5" y="1.5" width="5" height="8.5" rx="2.5" fill="currentColor"/><path d="M3.5 8a4.5 4.5 0 0 0 9 0M8 12.5V15M5.5 15h5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg></button>
    <button class="b-detach" title="${SINGLE ? 'Zurück ins Dashboard andocken' : 'Als eigenes Fenster lösen'}">${SINGLE ? '⇲' : '⇱'}</button>
    <button class="b-zoom" title="Maximieren (Strg+Shift+Enter)">⤢</button>
    <button class="b-close" title="Schließen (Strg+Shift+W)">✕</button></div><div class="term"></div>`;
  const termEl = el.querySelector('.term');
  const term = new Terminal({
    fontFamily: "'JetBrains Mono', 'DejaVu Sans Mono', 'Ubuntu Mono', monospace",
    fontSize, theme: THEME, scrollback: 10000, allowProposedApi: true, cursorBlink: true,
  });
  const fit = new FitAddon.FitAddon();
  term.loadAddon(fit);
  const ser = new SerializeAddon.SerializeAddon();
  term.loadAddon(ser);
  const pane = { id, term, fit, el, titleEl: el.querySelector('.title'), aiEl: el.querySelector('.ai'), ai: null, ser, title: '', cwd, ptyId: null };
  panes.set(id, pane);
  term.open(termEl);
  if (!SHOT) try { const gl = new WebglAddon.WebglAddon(); gl.onContextLoss(() => gl.dispose()); term.loadAddon(gl); } catch {}

  term.attachCustomKeyEventHandler((e) => handleKey(e, pane));
  term.onData((d) => pane.ptyId && deck.write(pane.ptyId, d));
  term.onResize(({ cols, rows }) => pane.ptyId && deck.resize(pane.ptyId, cols, rows));
  term.onTitleChange((t) => { pane.title = t; updateTitle(pane); });
  term.onBell(() => { if (focusedId !== id) el.classList.add('bell'); });
  term.onSelectionChange(() => { const s = term.getSelection(); if (s) deck.clipWrite(s, 'selection'); });
  term.textarea?.addEventListener('focus', () => setFocus(id));
  termEl.addEventListener('mousedown', () => setFocus(id));
  termEl.addEventListener('auxclick', async (e) => { if (e.button === 1) term.paste(await deck.clipRead('selection')); });
  // Einfügen läuft nur über unsere Handler (Strg+Shift+V, Rechts-/Mittelklick). Das native
  // paste-Event des Browsers würde sonst zusätzlich in xterm landen → Text kam doppelt an.
  termEl.addEventListener('paste', (e) => { e.preventDefault(); e.stopImmediatePropagation(); }, true);
  termEl.addEventListener('contextmenu', async (e) => {
    e.preventDefault();
    const s = term.getSelection();
    if (s) { deck.clipWrite(s); term.clearSelection(); } else pasteSmart(pane);
  });

  // Dateien/Bilder hineinziehen → Pfad einfügen (Claude Code/Codex hängen Bilder dann an)
  const isFileDrag = (e) => [...(e.dataTransfer?.types || [])].some((t) => t === 'Files' || t === 'text/uri-list');
  let dragDepth = 0;
  el.addEventListener('dragenter', (e) => { if (!isFileDrag(e)) return; e.preventDefault(); dragDepth++; el.classList.add('file-over'); });
  el.addEventListener('dragover', (e) => { if (!isFileDrag(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
  el.addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; el.classList.remove('file-over'); } });
  el.addEventListener('drop', async (e) => {
    e.preventDefault(); e.stopPropagation();
    dragDepth = 0; el.classList.remove('file-over');
    setFocus(id);
    const paths = await droppedPaths(e.dataTransfer);
    if (paths.length) { term.paste(paths.map(shellQuote).join(' ') + ' '); term.focus(); }
    else flash('Nichts Einfügbares gefunden');
  });

  const head = el.querySelector('.head');
  head.addEventListener('mousedown', (e) => { if (e.button === 0 && !SINGLE && !e.target.closest('button, .ai, .rec-ind')) startDrag(e, id); });
  el.querySelector('.b-detach').onclick = () => (SINGLE ? dockBack(id) : detachPane(id));
  pane.aiEl.addEventListener('mousedown', (e) => e.stopPropagation());
  pane.aiEl.addEventListener('click', (e) => openModelMenu(pane, e));
  head.addEventListener('dblclick', (e) => { if (!e.target.closest('button')) toggleZoom(id); });
  el.querySelector('.b-close').onclick = () => closePane(id);
  el.querySelector('.b-zoom').onclick = () => toggleZoom(id);
  el.querySelector('.b-mic').onclick = () => toggleVoice(id);
  // Auch die Aufnahmeanzeige beendet die Aufnahme – so bleibt sie in winzigen Kacheln erreichbar
  el.querySelector('.rec-ind').onclick = (e) => { e.stopPropagation(); if (rec?.paneId === id) toggleVoice(id); };
  el.querySelector('.rec-ind').title = 'Klicken: Aufnahme beenden und einfügen';

  new ResizeObserver(() => fitPane(pane)).observe(termEl);

  if (attach) {
    pane.ptyId = attach.ptyId;
    pane.title = attach.title || '';
    byPty.set(pane.ptyId, pane);
    const init = await attach.init();
    if (init?.data) term.write(init.data);
    if (init?.pending) term.write(init.pending);
    if (init?.cwd) pane.cwd = init.cwd;
  } else {
    pane.ptyId = await deck.createPty({ cols: 80, rows: 24, cwd });
    byPty.set(pane.ptyId, pane);
  }
  fitPane(pane);
  if (cmd) deck.write(pane.ptyId, cmd + '\r');
  updateTitle(pane);
  return id;
}

function fitPane(pane) {
  if (!pane.el.isConnected || pane.el.offsetWidth === 0) return;
  try { pane.fit.fit(); } catch {}
}
function updateTitle(pane) {
  const t = pane.title || (pane.cwd ? pane.cwd.replace(/^\/home\/[^/]+/, '~') : 'Terminal');
  pane.titleEl.textContent = t;
  pane.el.title = '';
  if (SINGLE) { deck.setTitle(t); document.title = t; }
}

deck.onData((ptyId, data) => {
  const p = byPty.get(ptyId);
  if (!p) return;
  p.term.write(data);
  if (focusedId !== p.id) p.el.classList.add('unseen');
});
deck.onExit((ptyId) => { const p = byPty.get(ptyId); if (p) closePane(p.id, true); });

// ---------- Einfügen: Text, Bilder, Dateien ----------
const shellQuote = (p) => (/^[\w@%+=:,./-]+$/.test(p) ? p : `'${p.replace(/'/g, `'\\''`)}'`);
async function droppedPaths(dt) {
  const out = [];
  for (const f of [...(dt.files || [])]) {
    let p = deck.pathForFile(f);
    if (!p) { // z. B. Bild aus dem Browser: Inhalt speichern
      try { p = await deck.saveDrop(f.name || 'bild.png', new Uint8Array(await f.arrayBuffer())); } catch { p = null; }
    }
    if (p) out.push(p);
  }
  if (!out.length) { // nur eine Adresse (Bild aus dem Browser ohne Datei)
    const urls = (dt.getData('text/uri-list') || '').split(/\r?\n/).filter((u) => u && !u.startsWith('#'));
    for (const u of urls) {
      if (u.startsWith('file://')) out.push(decodeURIComponent(u.slice(7)));
      else { const p = await deck.saveDropUrl(u); if (p) out.push(p); }
    }
  }
  return out;
}
// Zwischenablage: Text normal einfügen, sonst Bild als Datei speichern und Pfad einfügen
async function pasteSmart(pane) {
  const t = await deck.clipRead();
  if (t) return pane.term.paste(t);
  const img = await deck.clipImage();
  if (img) pane.term.paste(shellQuote(img) + ' ');
}
// Ablegen außerhalb einer Kachel darf die Seite nicht ersetzen
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => e.preventDefault());

// ---------- Spracheingabe ----------
// Aufnahme per AudioWorklet (rohe Samples, kein Codec), Erkennung lokal mit Whisper im Hauptprozess.
let rec = null; // { paneId, stream, ctx, chunks, rate, started, level, loop, loopLevel, timer }
const MAX_REC_MS = 120000;
// Gesprächsmodus: Systemton (z. B. Meeting im Headset) wird mit aufgenommen und mit dem Mikrofon gemischt
let meeting = localStorage.getItem('termdeck.meeting') === '1';
function setMeeting(on) {
  meeting = on;
  localStorage.setItem('termdeck.meeting', on ? '1' : '0');
  const b = document.getElementById('btn-meeting');
  if (b) b.classList.toggle('on', on);
}
window.addEventListener('storage', (e) => { if (e.key === 'termdeck.meeting') setMeeting(e.newValue === '1'); });
deck.onLoopLevel((v) => { if (rec?.loop) rec.loopLevel = Math.max(rec.loopLevel * 0.85, Math.min(1, v * 3)); });
let voiceStarting = null; // { paneId, cancel } – solange Modell/Mikrofon noch hochfahren
async function toggleVoice(paneId) {
  // Zweiter Klick während des Startens bricht ab, statt eine zweite Aufnahme zu öffnen
  if (voiceStarting) { voiceStarting.cancel = true; return; }
  if (!panes.has(paneId)) return;
  if (rec) { const same = rec.paneId === paneId; await stopVoice(true); if (same) return; }
  startVoice(paneId);
}
async function startVoice(paneId) {
  const pane = panes.get(paneId);
  const st = voiceStarting = { paneId, cancel: false };
  pane.el.classList.add('voice-starting');
  let loop = false, stream = null, ctx = null;
  const gone = () => st.cancel || !panes.has(paneId);
  const abort = (msg) => {
    if (stream) stream.getTracks().forEach((t) => t.stop());
    if (ctx) ctx.close();
    if (loop) deck.loopStop();
    if (msg) flash(msg);
  };
  try {
    const prep = await deck.voicePrepare(); // lädt das Modell schon, während du sprichst
    if (!prep.ok) return abort(prep.error);
    if (gone()) return abort();
    if (meeting) {
      const r = await deck.loopStart();
      if (r.ok) loop = true; else flash(r.error + ' – nehme nur das Mikrofon auf');
    }
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch (err) { return abort('Kein Zugriff aufs Mikrofon: ' + err.message); }
    ctx = new AudioContext();
    await ctx.audioWorklet.addModule('voice-worklet.js');
    if (gone()) return abort();
  } catch (err) { return abort('Spracheingabe konnte nicht starten: ' + err.message); }
  finally { voiceStarting = null; pane.el.classList.remove('voice-starting'); }
  const src = ctx.createMediaStreamSource(stream);
  const node = new AudioWorkletNode(ctx, 'termdeck-capture');
  const mute = ctx.createGain(); mute.gain.value = 0;
  src.connect(node); node.connect(mute); mute.connect(ctx.destination);
  rec = { paneId, stream, ctx, chunks: [], rate: ctx.sampleRate, started: Date.now(), level: 0, loop, loopLevel: 0 };
  node.port.onmessage = (e) => {
    if (!rec) return;
    const d = e.data; rec.chunks.push(d);
    let sum = 0; for (let i = 0; i < d.length; i++) sum += d[i] * d[i];
    rec.level = Math.max(rec.level * 0.85, Math.min(1, Math.sqrt(sum / d.length) * 6));
  };
  pane.el.classList.add('recording');
  const ind = pane.el.querySelector('.rec-ind'); ind.hidden = false;
  ind.querySelector('.rec-loop').hidden = !loop;
  const tick = () => {
    if (!rec) return;
    const ms = Date.now() - rec.started;
    ind.querySelector('.rec-time').textContent = `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
    ind.querySelector('.rec-lvl i').style.width = Math.round(rec.level * 100) + '%';
    if (rec.loop) ind.querySelector('.rec-loop i').style.width = Math.round(rec.loopLevel * 100) + '%';
    if (ms > MAX_REC_MS) stopVoice(true);
  };
  rec.timer = setInterval(tick, 80); tick();
}
// Auf 16 kHz herunterrechnen (Mittelwert je Ausgabe-Sample)
function to16k(chunks, rate) {
  let n = 0; for (const c of chunks) n += c.length;
  const all = new Float32Array(n); let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; }
  if (rate === 16000) return all;
  const ratio = rate / 16000, out = new Float32Array(Math.floor(n / ratio));
  for (let i = 0; i < out.length; i++) {
    const a = Math.floor(i * ratio), b = Math.min(n, Math.floor((i + 1) * ratio));
    let s = 0; for (let j = a; j < b; j++) s += all[j]; out[i] = s / Math.max(1, b - a);
  }
  return out;
}
// Systemton (16 kHz, Float32 als Bytes) zum Mikrofon addieren
function mixIn(mic, bytes) {
  if (!bytes || bytes.byteLength < 4) return mic;
  const sys = new Float32Array(bytes.slice(0, bytes.byteLength & ~3).buffer);
  const out = new Float32Array(Math.max(mic.length, sys.length));
  out.set(mic);
  for (let i = 0; i < sys.length; i++) { const v = Number.isFinite(sys[i]) ? sys[i] : 0; out[i] = Math.max(-1, Math.min(1, out[i] + v)); }
  return out;
}
async function stopVoice(transcribe) {
  const r = rec; rec = null;
  if (!r) return;
  clearInterval(r.timer);
  r.stream.getTracks().forEach((t) => t.stop());
  r.ctx.close();
  const loopBuf = r.loop ? await deck.loopStop() : null;
  const pane = panes.get(r.paneId);
  if (!pane) return;
  pane.el.classList.remove('recording');
  pane.el.querySelector('.rec-ind').hidden = true;
  if (!transcribe) return;
  const audio = mixIn(to16k(r.chunks, r.rate), loopBuf);
  if (audio.length < 16000 * 0.4) return flash('Zu kurz – nichts erkannt');
  pane.el.classList.add('transcribing');
  const res = await deck.voiceTranscribe(audio);
  pane.el.classList.remove('transcribing');
  if (!panes.has(r.paneId)) return;
  if (res.error) return flash(res.error);
  const text = (res.text || '').trim();
  if (!text) return flash('Nichts verstanden');
  pane.term.paste(text);     // ohne Enter – du prüfst und schickst selbst ab
  setFocus(pane.id); pane.term.focus();
}

// ---------- Lösen / Andocken ----------
async function packPane(p) {
  await deck.hold(p.ptyId);                         // Ausgabe puffern
  await new Promise((r) => p.term.write('', r));    // bereits empfangene Ausgabe fertig verarbeiten
  return { data: p.ser.serialize({ scrollback: 3000 }), title: p.title, cwd: p.cwd };
}
async function detachPane(id) {
  const p = panes.get(id);
  if (!p?.ptyId || SINGLE) return;
  const payload = await packPane(p);
  deck.detach(p.ptyId, payload);
  dropPane(id);
}
async function dockBack(id) {
  const p = panes.get(id);
  if (!p?.ptyId) return;
  deck.dock(p.ptyId, await packPane(p));
}
// Kachel entfernen, ohne das Terminal zu beenden
function dropPane(id) {
  const p = panes.get(id);
  byPty.delete(p.ptyId);
  p.ptyId = null;
  closePane(id, true);
}
deck.onAdopt(async (ptyId, payload) => {
  await newTerminal({ attach: { ptyId, title: payload?.title, init: async () => ({ ...(await deck.adoptInit(ptyId)), data: payload?.data }) } });
});

function setFocus(id) {
  if (focusedId === id) return;
  panes.get(focusedId)?.term.blur();
  focusedId = id;
  if (id) lastFocusedId = id;
  for (const p of panes.values()) p.el.classList.toggle('focused', p.id === id);
  const p = panes.get(id);
  if (p) { p.el.classList.remove('unseen', 'bell'); p.term.focus(); }
}

// ---------- Aktionen ----------
async function newTerminal(opts) {
  if (!opts || opts instanceof Event) opts = {};
  const refId = focusedId || lastFocusedId;
  const ref = panes.get(refId);
  const cwd = opts.attach ? null : opts.cwd || (ref?.ptyId ? await deck.cwd(ref.ptyId) : null);
  const id = await createPane(cwd, opts.cmd, opts.attach);
  if (!tree) tree = leaf(id);
  else {
    let target = (zoomedId && findLeaf(tree, zoomedId)) || findLeaf(tree, refId) || tree;
    const rectOf = (n) => (n.type === 'leaf' ? panes.get(n.id).el.getBoundingClientRect() : rootEl.getBoundingClientRect());
    // Wäre die Hälfte der gewählten Kachel zu klein, lieber die größte Kachel teilen –
    // sonst entstehen beim wiederholten Teilen winzige Kacheln, deren Knöpfe nicht mehr passen
    if (!zoomedId && target.type === 'leaf') {
      const r = rectOf(target);
      if ((r.width / 1.6 >= r.height ? r.width / 2 < 360 : r.height / 2 < 140)) {
        let best = target, area = r.width * r.height;
        for (const lid of leaves(tree)) { const q = panes.get(lid)?.el.getBoundingClientRect(); if (q && q.width * q.height > area) { area = q.width * q.height; best = findLeaf(tree, lid); } }
        target = best;
      }
    }
    const rect = rectOf(target);
    const dir = rect.width / 1.6 >= rect.height ? 'row' : 'col';
    tree = replaceNode(tree, target, split(dir, target, leaf(id)));
  }
  zoomedId = null;
  render();
  setFocus(id);
}

function closePane(id, exited = false) {
  const p = panes.get(id);
  if (!p) return;
  if (rec?.paneId === id) stopVoice(false);
  if (!exited && p.ptyId) deck.kill(p.ptyId);
  byPty.delete(p.ptyId);
  p.term.dispose();
  p.el.remove();
  panes.delete(id);
  tree = removeLeaf(tree, id);
  if (zoomedId === id) zoomedId = null;
  if (focusedId === id) { focusedId = null; const next = leaves(tree)[0]; render(); if (next) setFocus(next); }
  else render();
  if (!tree) { if (SINGLE) window.close(); else newTerminal(); }
}

function toggleZoom(id) {
  zoomedId = zoomedId === id ? null : id;
  render();
  setFocus(id);
}

function balance() {
  const r = rootEl.getBoundingClientRect();
  tree = buildGrid(leaves(tree), r.width, r.height);
  zoomedId = null;
  render();
}

function moveFocus(dx, dy) {
  const cur = panes.get(focusedId);
  if (!cur) { const p = panes.get(lastFocusedId) || panes.values().next().value; if (p) setFocus(p.id); return; }
  const a = cur.el.getBoundingClientRect();
  const ax = a.left + a.width / 2, ay = a.top + a.height / 2;
  let best = null, bestD = Infinity;
  for (const p of panes.values()) {
    if (p.id === cur.id) continue;
    const b = p.el.getBoundingClientRect();
    const bx = b.left + b.width / 2, by = b.top + b.height / 2;
    const vx = bx - ax, vy = by - ay;
    if (vx * dx + vy * dy <= 0) continue;
    const d = Math.abs(vx * dx + vy * dy) + 2 * Math.abs(vx * dy - vy * dx);
    if (d < bestD) { bestD = d; best = p; }
  }
  if (best) { if (zoomedId) { zoomedId = null; render(); } setFocus(best.id); }
}

function setFontSize(s) {
  fontSize = Math.min(28, Math.max(8, s));
  for (const p of panes.values()) { p.term.options.fontSize = fontSize; fitPane(p); }
  saveSoon();
}

// ---------- Tastatur ----------
function handleKey(e, pane) {
  if (e.type !== 'keydown') return true;
  const k = e.key.toLowerCase();
  if (e.ctrlKey && e.shiftKey && 'twbocv'.includes(k) && k.length === 1) e.preventDefault();
  if (e.ctrlKey && e.shiftKey) {
    if (k === 't') { newTerminal(); return false; }
    if (k === 'w') { closePane(focusedId); return false; }
    if (k === 'b') { balance(); return false; }
    if (k === 'o') { openTakeover(); return false; }
    if (e.code === 'Space') { toggleVoice(focusedId || rec?.paneId); return false; }
    if (k === 'enter') { toggleZoom(focusedId); return false; }
    if (k === 'c' && pane) { const s = pane.term.getSelection(); if (s) deck.clipWrite(s); return false; }
    if (k === 'v' && pane) { pasteSmart(pane); return false; }
  }
  if (e.ctrlKey && !e.shiftKey && (k === '+' || k === '=')) { setFontSize(fontSize + 1); return false; }
  if (e.ctrlKey && !e.shiftKey && k === '-') { setFontSize(fontSize - 1); return false; }
  if (e.ctrlKey && !e.shiftKey && k === '0') { setFontSize(13); return false; }
  if (e.altKey && !e.ctrlKey && k.startsWith('arrow')) {
    const d = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k];
    moveFocus(...d); return false;
  }
  if (e.key === 'F11') { deck.toggleFullscreen(); return false; }
  if (e.key === 'Escape' && voiceStarting) { voiceStarting.cancel = true; return false; }
  if (e.key === 'Escape' && rec) { stopVoice(false); return false; }
  return true;
}
window.addEventListener('keydown', (e) => { if (!e.target.closest?.('.xterm') && handleKey(e, panes.get(focusedId)) === false) e.preventDefault(); });

// ---------- Rendern ----------
function render() {
  // Blatt-Elemente bleiben erhalten und werden nur umgehängt
  const build = (node, parentSplit) => {
    if (node.type === 'leaf') {
      const el = panes.get(node.id).el;
      el.classList.toggle('zoomed', node.id === zoomedId);
      return el;
    }
    const s = document.createElement('div');
    s.className = `split ${node.dir}`;
    const ca = document.createElement('div'); ca.className = 'child';
    const cb = document.createElement('div'); cb.className = 'child';
    ca.style.flex = `${node.ratio} 1 0`; cb.style.flex = `${1 - node.ratio} 1 0`;
    const dv = document.createElement('div'); dv.className = 'divider';
    dv.addEventListener('mousedown', (e) => startResize(e, node, s, ca, cb, dv));
    dv.addEventListener('dblclick', () => { node.ratio = 0.5; render(); });
    ca.appendChild(build(node.a)); cb.appendChild(build(node.b));
    s.append(ca, dv, cb);
    return s;
  };
  const frag = tree ? build(tree) : document.createDocumentFragment();
  rootEl.replaceChildren(frag);
  requestAnimationFrame(() => { for (const p of panes.values()) fitPane(p); });
  saveSoon();
}

// ---------- Größe ändern ----------
function startResize(e, node, s, ca, cb, dv) {
  e.preventDefault();
  const rect = s.getBoundingClientRect();
  const horiz = node.dir === 'row';
  const total = horiz ? rect.width : rect.height;
  const minPx = horiz ? 160 : 90;
  document.body.classList.add(horiz ? 'resizing-row' : 'resizing-col');
  dv.classList.add('active');
  const move = (ev) => {
    const pos = horiz ? ev.clientX - rect.left : ev.clientY - rect.top;
    const r = Math.min(Math.max(pos / total, minPx / total), 1 - minPx / total);
    node.ratio = r;
    ca.style.flex = `${r} 1 0`; cb.style.flex = `${1 - r} 1 0`;
  };
  const up = () => {
    window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up);
    document.body.classList.remove('resizing-row', 'resizing-col'); dv.classList.remove('active');
    saveSoon();
  };
  window.addEventListener('mousemove', move); window.addEventListener('mouseup', up);
}

// ---------- Drag & Drop ----------
function startDrag(e, srcId) {
  const sx = e.clientX, sy = e.clientY;
  let active = false, drop = null;
  const move = (ev) => {
    if (!active) {
      if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
      active = true;
      document.body.classList.add('dragging');
      detachEl.style.display = 'flex';
      ghostEl.textContent = panes.get(srcId).titleEl.textContent;
      ghostEl.style.display = 'block';
      if (zoomedId) { zoomedId = null; render(); }
    }
    ghostEl.style.left = ev.clientX + 12 + 'px'; ghostEl.style.top = ev.clientY + 12 + 'px';
    drop = computeDrop(ev.clientX, ev.clientY, srcId);
    detachEl.classList.toggle('hot', !!drop?.detach);
    if (!drop || drop.detach) { dropEl.style.display = 'none'; return; }
    const r = drop.rect;
    Object.assign(dropEl.style, { display: 'block', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
  };
  const up = () => {
    window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up);
    document.body.classList.remove('dragging');
    ghostEl.style.display = 'none'; dropEl.style.display = 'none';
    detachEl.style.display = 'none'; detachEl.classList.remove('hot');
    if (active && drop?.detach) detachPane(srcId);
    else if (active && drop) applyDrop(srcId, drop);
    else setFocus(srcId);
  };
  window.addEventListener('mousemove', move); window.addEventListener('mouseup', up);
}

const detachEl = document.getElementById('detach-zone');
function computeDrop(x, y, srcId) {
  // Lösen: in die Zone oben ziehen oder aus dem Fenster hinaus
  const dz = detachEl.getBoundingClientRect();
  if (y <= dz.bottom || x <= 0 || y <= 0 || x >= innerWidth - 1 || y >= innerHeight - 1) return { detach: true };
  for (const p of panes.values()) {
    if (p.id === srcId) continue;
    const r = p.el.getBoundingClientRect();
    if (x < r.left || x > r.right || y < r.top || y > r.bottom) continue;
    const fx = (x - r.left) / r.width, fy = (y - r.top) / r.height;
    let zone = 'center';
    if (!(fx > 0.3 && fx < 0.7 && fy > 0.3 && fy < 0.7)) {
      const d = { left: fx, right: 1 - fx, top: fy, bottom: 1 - fy };
      zone = Object.keys(d).reduce((a, b) => (d[a] <= d[b] ? a : b));
    }
    const rect = { left: r.left, top: r.top, width: r.width, height: r.height };
    if (zone === 'left') rect.width /= 2;
    if (zone === 'right') { rect.width /= 2; rect.left += rect.width; }
    if (zone === 'top') rect.height /= 2;
    if (zone === 'bottom') { rect.height /= 2; rect.top += rect.height; }
    return { targetId: p.id, zone, rect };
  }
  return null;
}

function applyDrop(srcId, { targetId, zone }) {
  if (zone === 'center') {
    const a = findLeaf(tree, srcId), b = findLeaf(tree, targetId);
    a.id = targetId; b.id = srcId;
  } else {
    tree = removeLeaf(tree, srcId);
    const t = findLeaf(tree, targetId);
    const dir = zone === 'left' || zone === 'right' ? 'row' : 'col';
    const first = zone === 'left' || zone === 'top';
    tree = replaceNode(tree, t, first ? split(dir, leaf(srcId), t) : split(dir, t, leaf(srcId)));
  }
  render();
  setFocus(srcId);
}

// ---------- Sitzung ----------
let saveTimer = null;
function saveSoon() { clearTimeout(saveTimer); saveTimer = setTimeout(save, 400); }
function save() {
  if (SINGLE) return;
  const ser = (n) => n && (n.type === 'leaf'
    ? { type: 'leaf', ptyId: panes.get(n.id)?.ptyId, cwd: panes.get(n.id)?.cwd }
    : { type: 'split', dir: n.dir, ratio: n.ratio, a: ser(n.a), b: ser(n.b) });
  deck.saveSession({ fontSize, tree: ser(tree) });
}
setInterval(save, 15000);
window.addEventListener('beforeunload', save);

async function restore() {
  if (SINGLE) {
    const id = await createPane(null, null, { ptyId: SINGLE, init: () => deck.singleInit(SINGLE) });
    tree = leaf(id); render(); setFocus(id);
    return;
  }
  const s = await deck.loadSession();
  if (s?.fontSize) fontSize = s.fontSize;
  const build = async (n) => {
    if (!n) return null;
    if (n.type === 'leaf') return leaf(await createPane(n.cwd, n.claude ? `claude --resume ${n.claude}` : null));
    return split(n.dir, await build(n.a), await build(n.b), n.ratio);
  };
  tree = s?.tree ? await build(s.tree) : null;
  if (!tree) tree = leaf(await createPane(null));
  render();
  setFocus(leaves(tree)[0]);
}

// ---------- KI-Status ----------
const MODELS = [
  ['claude-opus-5-5', 'Opus 5.5', 'stärkstes Modell'],
  ['claude-sonnet-5-5', 'Sonnet 5.5', 'schnell & gut'],
  ['claude-haiku-5-5', 'Haiku 5.5', 'am schnellsten, günstig'],
  ['claude-fable-5-1', 'Fable 5.1', ''],
];
const kfmt = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1000 ? Math.round(n / 1000) + 'k' : String(n || 0));
const shortModel = (m) => (m || '').replace(/^claude-/, '').replace(/-(\d+)-(\d+)(-.*)?$/, ' $1.$2');
const aiSummary = document.getElementById('ai-summary');

deck.onAiStatus((all) => {
  let n = 0, busy = 0, ctx = 0, nCodex = 0;
  for (const p of panes.values()) {
    const a = all[p.ptyId] || null;
    p.ai = a;
    p.aiEl.hidden = !a;
    p.el.classList.toggle('working', !!a && !!a.status && a.status !== 'idle');
    if (!a) continue;
    n++; ctx += a.ctx || 0;
    const working = a.status && a.status !== 'idle';
    if (working) busy++;
    const agent = a.agent || 'claude';
    if (agent === 'codex') nCodex++;
    p.aiEl.className = `ai ${agent} ${working ? 'busy' : 'idle'}`;
    const ctxTxt = a.ctxMax ? `${kfmt(a.ctx)}/${kfmt(a.ctxMax)}` : kfmt(a.ctx);
    p.aiEl.innerHTML = `<i></i><em>${agent}</em><b>${esc(shortModel(a.model) || '…')}</b><span>${ctxTxt} ctx · ${kfmt(a.out)} out</span>`;
    p.aiEl.title = `${agent === 'codex' ? 'Codex' : 'Claude Code'} (${working ? 'arbeitet' : 'bereit'})${a.name ? ' – ' + a.name : ''}\n` +
      `Modell: ${a.model || '?'}\nKontext aktuell: ${(a.ctx || 0).toLocaleString('de')} Tokens${a.ctxMax ? ' von ' + a.ctxMax.toLocaleString('de') : ''}\n` +
      `Ausgabe gesamt: ${(a.out || 0).toLocaleString('de')} Tokens${a.account ? '\nKonto: ' + a.account : ''}\nKlick: Modell wechseln`;
  }
  aiSummary.hidden = !n;
  aiSummary.innerHTML = n ? `<b>${n}</b> agent${n > 1 ? 's' : ''}${nCodex ? ` <small>(${n - nCodex} claude · ${nCodex} codex)</small>` : ''} · <b class="${busy ? 'busy' : ''}">${busy}</b> aktiv · <b>${kfmt(ctx)}</b> ctx` : '';
});

const menuEl = document.getElementById('menu');
function openModelMenu(pane, e) {
  e.stopPropagation();
  const cur = pane.ai?.model;
  if (pane.ai?.agent === 'codex') {
    menuEl.innerHTML = '<div class="m-head">Codex</div><button data-codex="1"><b>Modell-Auswahl öffnen</b><span>tippt /model in Codex</span></button>';
    const r = pane.aiEl.getBoundingClientRect();
    Object.assign(menuEl.style, { display: 'block', left: Math.min(r.left, innerWidth - 230) + 'px', top: r.bottom + 4 + 'px' });
    menuEl.onclick = () => { closeMenu(); deck.write(pane.ptyId, '/model\r'); setFocus(pane.id); pane.term.focus(); };
    return;
  }
  menuEl.innerHTML = '<div class="m-head">Modell wechseln</div>' + MODELS.map(([id, name, d]) =>
    `<button data-id="${id}" class="${id === cur ? 'cur' : ''}"><b>${name}</b><span>${d}</span></button>`).join('');
  const r = pane.aiEl.getBoundingClientRect();
  Object.assign(menuEl.style, { display: 'block', left: Math.min(r.left, innerWidth - 230) + 'px', top: r.bottom + 4 + 'px' });
  menuEl.onclick = (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    closeMenu();
    if (b.dataset.id !== cur) deck.write(pane.ptyId, `/model ${b.dataset.id}\r`);
    setFocus(pane.id); pane.term.focus();
  };
}
function closeMenu() { menuEl.style.display = 'none'; }
window.addEventListener('mousedown', (e) => { if (!e.target.closest('#menu')) closeMenu(); });
// Klick neben die Kacheln (z. B. in die Leiste) wählt das Terminal ab
window.addEventListener('mousedown', (e) => { if (!SINGLE && !e.target.closest('.leaf, .divider, #menu, #takeover')) setFocus(null); });

// ---------- Übernehmen ----------
const takeEl = document.getElementById('takeover');
const waiting = new Map(); // pid -> name
const home = (p) => (p || '').replace(/^\/home\/[^/]+/, '~');
const esc = (x) => String(x ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const STATUS = { idle: 'bereit', busy: 'arbeitet', shell: 'Hintergrund-Befehle laufen' };

async function openTakeover() {
  const { claudes, shells } = await deck.takeoverList();
  const row = (main, sub, actions) => `<div class="t-row"><div class="t-info"><div class="t-main">${main}</div><div class="t-sub">${sub}</div></div><div class="t-act">${actions}</div></div>`;
  let html = '<div class="t-head"><b>Terminals übernehmen</b><button class="t-x" data-a="close">✕</button></div>';
  html += '<div class="t-sec">Claude-Sitzungen</div>';
  html += claudes.length ? claudes.map((c) => {
    const st = c.status || '?', idle = st === 'idle';
    const main = `<span class="st ${idle ? 'idle' : 'busy'}"></span>${esc(c.title || c.name || 'Claude')}`;
    const sub = `${esc(home(c.cwd))} · ${esc(STATUS[st] || st)}${c.model ? ' · ' + esc(shortModel(c.model)) : ''}${c.ctx ? ' · ' + kfmt(c.ctx) + ' Kontext' : ''}${c.hasTranscript ? '' : ' · noch leer'}`;
    let act;
    if (waiting.has(c.pid) || c.pending) act = `<span class="t-wait">wartet …</span><button data-a="cancel" data-pid="${c.pid}">Abbrechen</button>`;
    else if (idle) act = `<button class="pri" data-a="claude" data-pid="${c.pid}">Übernehmen</button>`;
    else act = `<button class="pri" data-a="claude-wait" data-pid="${c.pid}" title="Übernimmt automatisch, sobald Claude fertig ist">Wenn fertig</button><button class="warn" data-a="claude" data-pid="${c.pid}" title="Bricht die laufende Arbeit ab!">Sofort</button>`;
    return row(main, sub, act);
  }).join('') : '<div class="t-empty">Keine Claude-Sitzung außerhalb von termdeck.</div>';
  html += '<div class="t-sec">Andere Terminals</div>';
  html += shells.length ? shells.map((sh) => {
    const busy = sh.running.length > 0;
    const sub = busy ? `läuft: ${esc(sh.running.join(', '))} – bleibt offen, nur der Ordner wird geöffnet` : `${esc(sh.shell)} · nichts läuft – altes Fenster wird geschlossen`;
    return row(`<span class="st ${busy ? 'busy' : 'idle'}"></span>${esc(home(sh.cwd))}`, sub,
      `<button class="pri" data-a="shell" data-pid="${sh.pid}" data-close="${busy ? '' : '1'}">${busy ? 'Ordner öffnen' : 'Übernehmen'}</button>`);
  }).join('') : '<div class="t-empty">Keine weiteren Terminals gefunden.</div>';
  takeEl.innerHTML = `<div class="t-box">${html}</div>`;
  takeEl.style.display = 'flex';
}
function closeTakeover() { takeEl.style.display = 'none'; panes.get(focusedId)?.term.focus(); }

takeEl.addEventListener('click', async (e) => {
  if (e.target === takeEl) return closeTakeover();
  const b = e.target.closest('button[data-a]');
  if (!b) return;
  const pid = +b.dataset.pid, a = b.dataset.a;
  if (a === 'close') return closeTakeover();
  if (a === 'cancel') { deck.takeoverCancel(pid); waiting.delete(pid); updateWaiting(); return openTakeover(); }
  if (a === 'shell') {
    const r = await deck.takeoverShell(pid, !!b.dataset.close);
    closeTakeover(); return newTerminal({ cwd: r.cwd });
  }
  if (a === 'claude' || a === 'claude-wait') {
    const wait = a === 'claude-wait';
    b.disabled = true;
    if (wait) { waiting.set(pid, b.closest('.t-row').querySelector('.t-main').textContent); updateWaiting(); openTakeover(); }
    else closeTakeover();
    const r = await deck.takeoverClaude(pid, wait);
    waiting.delete(pid); updateWaiting();
    if (r.cancelled) return;
    if (r.error) { flash(r.error); return; }
    await newTerminal({ cwd: r.cwd, cmd: r.cmd });
    if (takeEl.style.display === 'flex') openTakeover();
  }
});
window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && takeEl.style.display === 'flex') closeTakeover(); }, true);

const waitEl = document.getElementById('waiting');
function updateWaiting() {
  waitEl.hidden = !waiting.size;
  waitEl.textContent = `⏳ ${waiting.size} wartet auf Übernahme`;
  waitEl.title = [...waiting.values()].join('\n');
}
waitEl.onclick = openTakeover;
function flash(msg) {
  const f = document.createElement('div'); f.className = 'flash'; f.textContent = msg;
  document.body.appendChild(f); setTimeout(() => f.remove(), 4000);
}

// ---------- Limits (Session/Woche je Anbieter) ----------
const limitsEl = document.getElementById('limits');
const limitsPop = document.getElementById('limits-pop');
let limitsData = null;
const level = (pc) => (pc >= 90 ? 'crit' : pc >= 70 ? 'warn' : 'ok');
function until(ts) {
  if (!ts) return '';
  let m = Math.max(0, Math.round((ts - Date.now()) / 60000));
  if (m < 60) return m + 'm';
  const h = Math.floor(m / 60); m %= 60;
  if (h < 24) return `${h}h${String(m).padStart(2, '0')}`;
  return `${Math.floor(h / 24)}T ${h % 24}h`;
}
const ago = (ts) => { const m = Math.round((Date.now() - ts) / 60000); return m < 1 ? 'gerade eben' : m < 60 ? `vor ${m} min` : m < 1440 ? `vor ${Math.round(m / 60)} h` : `vor ${Math.round(m / 1440)} T`; };
const SHORT = { Session: '5H', Woche: '7D' };
const meter = (b, big) => {
  const pc = Math.max(0, Math.min(100, Math.round(b.percent ?? 0)));
  return `<div class="meter ${level(pc)}${big ? ' big' : ''}" title="${esc(b.label)}: ${pc}% verbraucht${b.resetsAt ? ' · Reset ' + new Date(b.resetsAt).toLocaleString('de', { weekday: 'short', hour: '2-digit', minute: '2-digit' }) : ''}">
    <span class="m-l">${big ? esc(b.label) : SHORT[b.label] || esc(b.label)}</span>
    <span class="m-bar"><i style="width:${pc}%"></i></span>
    <span class="m-v">${pc}<small>%</small></span>
    <span class="m-r">${b.resetsAt ? '↻' + until(b.resetsAt) : ''}</span></div>`;
};
const accName = (a) => a.label || a.email || `Konto ${a.idShort}`;
const shortName = (a) => { const n = a.label || (a.email ? a.email.split('@')[0] : `#${a.idShort}`); return n.length > 16 ? n.slice(0, 15) + '…' : n; };
function renderLimits() {
  const accs = limitsData?.accounts || [];
  document.getElementById('bar').classList.toggle('many', accs.length > 2);
  limitsEl.innerHTML = accs.map((a) => {
    const main = (a.bars || []).filter((b) => !b.scoped);
    const worst = Math.max(0, ...(a.bars || []).map((b) => b.percent || 0));
    return `<div class="prov ${a.active ? 'active' : 'inactive'} ${a.error && !main.length ? 'err' : ''} lv-${level(worst)}" title="${esc(a.name)} · ${esc(accName(a))}${a.plan ? ' · ' + esc(a.plan) : ''}${a.active ? ' · angemeldet' : ' · nicht angemeldet (letzter Stand)'}">
      <span class="p-name">${esc(a.name)}${a.plan ? `<small>${esc(a.plan)}</small>` : ''}<i>${a.active ? '●' : '○'} ${esc(shortName(a))}</i></span>
      ${main.length ? main.map((b) => meter(b)).join('') : `<span class="p-err">${esc(a.error || 'noch keine Daten')}</span>`}
      ${a.error && main.length ? '<span class="p-warn">!</span>' : ''}
    </div>`;
  }).join('');
  if (limitsPop.style.display === 'block') openLimitsPop();
}
let confirmKey = null, editKey = null;
function openLimitsPop() {
  const accs = limitsData?.accounts || [];
  let html = `<div class="lp-head"><b>Konten &amp; Limits</b><button data-a="refresh" title="Jetzt aktualisieren">⟳</button></div>`;
  let lastProv = null;
  for (const a of accs) {
    if (a.provider !== lastProv) { html += `<div class="lp-group">${esc(a.name)}</div>`; lastProv = a.provider; }
    const status = a.updatedAt ? (a.active && a.provider === 'claude' ? 'live · ' + ago(a.updatedAt) : 'Stand ' + ago(a.updatedAt)) : 'keine Limit-Daten';
    const nameHtml = editKey === a.key
      ? `<input class="lp-edit" data-key="${a.key}" value="${esc(a.label || '')}" placeholder="${esc(a.email || 'Name für dieses Konto')}" maxlength="40">`
      : `<span class="lp-mail">${esc(accName(a))}</span>${a.label && a.email ? `<span class="lp-sub">${esc(a.email)}</span>` : ''}`;
    const removeBtn = a.active
      ? `<button class="lp-x" disabled title="Angemeldetes Konto – zum Entfernen erst abmelden">✕</button>`
      : confirmKey === a.key
        ? `<button class="lp-x sure" data-a="remove" data-key="${a.key}">wirklich entfernen?</button>`
        : `<button class="lp-x" data-a="ask-remove" data-key="${a.key}" title="Konto entfernen">✕</button>`;
    html += `<div class="lp-prov ${a.active ? 'active' : 'inactive'}">
      <div class="lp-title">
        <span class="lp-dot">${a.active ? '●' : '○'}</span>
        <span class="lp-who">${nameHtml}</span>
        ${a.plan ? `<small>${esc(a.plan)}</small>` : ''}
        ${a.active ? '<small class="on">angemeldet</small>' : ''}
        <span class="lp-tools"><button class="lp-x" data-a="edit" data-key="${a.key}" title="Namen vergeben">✎</button>${removeBtn}</span>
      </div>
      <div class="lp-meta">${esc(status)}${a.lastSeen ? ' · zuletzt genutzt ' + ago(a.lastSeen) : ''}${a.org && !String(a.org).includes(a.email || '\u0000') ? ' · ' + esc(a.org) : ''}</div>
      ${(a.bars || []).map((b) => meter(b, true)).join('')}
      ${a.extra ? meter({ label: `Extra-Guthaben (${a.extra.used} / ${a.extra.limit} ${a.extra.currency})`, percent: a.extra.percent }, true) : ''}
      ${a.error ? `<div class="lp-err">${esc(a.error)}</div>` : ''}
    </div>`;
  }
  if (!accs.length) html += '<div class="lp-meta">Noch kein Konto gefunden.</div>';
  html += '<div class="lp-foot">● angemeldet · ○ nicht angemeldet, letzter bekannter Stand<br>Session = 5 h · Woche = 7 Tage · ↻ = Zeit bis zum Reset · ✎ = Name · ✕ = Konto entfernen</div>';
  limitsPop.innerHTML = html;
  const r = limitsEl.getBoundingClientRect();
  Object.assign(limitsPop.style, { display: 'block', top: r.bottom + 6 + 'px', right: Math.max(8, innerWidth - r.right) + 'px' });
  const inp = limitsPop.querySelector('.lp-edit');
  if (inp) { inp.focus(); inp.select(); }
}
limitsPop.addEventListener('keydown', async (e) => {
  const inp = e.target.closest('.lp-edit');
  if (!inp) return;
  e.stopPropagation();
  if (e.key === 'Enter') { editKey = null; limitsData = await deck.renameAccount(inp.dataset.key, inp.value); renderLimits(); openLimitsPop(); }
  if (e.key === 'Escape') { editKey = null; openLimitsPop(); }
});
limitsEl.addEventListener('click', (e) => { e.stopPropagation(); limitsPop.style.display === 'block' ? (limitsPop.style.display = 'none') : openLimitsPop(); });
limitsPop.addEventListener('click', async (e) => {
  e.stopPropagation();
  const b = e.target.closest('button[data-a]');
  if (!b) return;
  const key = b.dataset.key, a = b.dataset.a;
  if (a === 'refresh') { limitsData = await deck.getLimits(true); renderLimits(); }
  else if (a === 'edit') { editKey = editKey === key ? null : key; confirmKey = null; openLimitsPop(); }
  else if (a === 'ask-remove') { confirmKey = key; editKey = null; openLimitsPop(); }
  else if (a === 'remove') { confirmKey = null; limitsData = await deck.removeAccount(key); renderLimits(); openLimitsPop(); }
});
window.addEventListener('mousedown', (e) => { if (!e.target.closest('#limits-pop, #limits')) limitsPop.style.display = 'none'; });
deck.onLimits((l) => { limitsData = l; renderLimits(); });
setInterval(renderLimits, 30000); // Countdown weiterzählen
if (!SINGLE) deck.getLimits().then((l) => { limitsData = l; renderLimits(); });

document.getElementById('btn-help').onclick = (e) => { e.stopPropagation(); document.getElementById('help').classList.toggle('open'); };
window.addEventListener('mousedown', (e) => { if (!e.target.closest('#help, #btn-help')) document.getElementById('help').classList.remove('open'); });

document.getElementById('btn-take').onclick = openTakeover;
document.getElementById('btn-new').onclick = newTerminal;
document.getElementById('btn-balance').onclick = balance;
document.getElementById('btn-full').onclick = () => deck.toggleFullscreen();
document.getElementById('btn-meeting').onclick = () => {
  setMeeting(!meeting);
  flash(meeting ? 'Gesprächsmodus an – Spracheingabe nimmt auch deinen Gesprächspartner im Headset auf' : 'Gesprächsmodus aus – nur dein Mikrofon');
};
setMeeting(meeting);
restore();

// ---------- Meetings aufnehmen & protokollieren ----------
const meetEl = document.getElementById('meetings');
const meetBtn = document.getElementById('btn-meet');
let meetState = { recording: false, processing: [] };
let meetView = null; // { kind: 'list' | 'detail' | 'start' | 'stop', id, tab }
const fmtClock = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); const h = Math.floor(s / 3600); return (h ? h + ':' : '') + String(Math.floor(s / 60) % 60).padStart(h ? 2 : 1, '0') + ':' + String(s % 60).padStart(2, '0'); };
const fmtDate = (ms) => new Date(ms).toLocaleString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const MEET_STATUS = { recording: ['wird aufgenommen', 'rec'], transcribing: ['wird zu Ende erkannt …', 'busy'], summarizing: ['Protokoll wird erstellt …', 'busy'],
  done: ['Protokoll fertig', 'ok'], error: ['Fehler', 'err'], interrupted: ['unterbrochen', 'warn'] };
const AGENT_NAME = { claude: 'Claude', codex: 'Codex' };

function renderMeetBtn() {
  const s = meetState;
  meetBtn.classList.toggle('rec', !!s.recording);
  meetBtn.classList.toggle('busy', !s.recording && (!!s.stopping || s.processing.length > 0));
  if (s.recording) {
    meetBtn.innerHTML = `<i class="m-dot"></i><b>${fmtClock(Date.now() - s.startedAt)}</b><span class="m-lvl" title="Ich"><i style="width:${Math.round(s.level.me * 100)}%"></i></span><span class="m-lvl other" title="Gegenüber"><i style="width:${Math.round(s.level.other * 100)}%"></i></span><span class="lbl"> Beenden</span>`;
    meetBtn.title = `Meeting wird aufgenommen · ${s.lines} Sätze erkannt${s.pending ? ` · ${s.pending} in Arbeit` : ''}${s.warn ? ' · ' + s.warn : ''} – Klick zum Beenden`;
  } else if (s.stopping || s.processing.length) {
    meetBtn.innerHTML = `⏳<span class="lbl"> ${s.stopping ? 'Erkenne Rest …' : 'Protokoll …'}</span>`;
    meetBtn.title = 'Das Protokoll wird erstellt – Klick zeigt die Meetings';
  } else {
    meetBtn.innerHTML = '⏺<span class="lbl"> Meeting</span>';
    meetBtn.title = 'Meeting aufnehmen und protokollieren';
  }
}
deck.onMeetingState((s) => { meetState = s; renderMeetBtn(); if (meetView?.kind === 'stop' && !s.recording) closeMeetings(); });
deck.meetingState().then((s) => { meetState = s; renderMeetBtn(); });
deck.onMeetingsChanged(() => {
  if (meetView?.kind === 'list') showMeetingList();
  else if (meetView?.kind === 'detail' && !meetEl.contains(document.activeElement?.matches?.('input') ? document.activeElement : null) && !meetEl.querySelector('.m-nm-hint:not([hidden])')) showMeeting(meetView.id, meetView.tab, true);
});
deck.onMeetingMailed((r) => flash(r.ok ? `Protokoll automatisch gesendet an ${r.to}` : `Protokoll konnte nicht gesendet werden: ${r.error}`));
deck.onMeetingDone((r) => flash(r.ok ? `Protokoll fertig: ${r.title || 'Meeting'}` : `Protokoll fehlgeschlagen: ${r.error}`));

meetBtn.onclick = () => {
  if (meetState.recording) return showStopDialog();
  if (meetState.stopping || meetState.processing.length) return showMeetingList();
  showStartDialog();
};
document.getElementById('btn-meetings').onclick = () => showMeetingList();

function openMeetings(html, wide) {
  meetEl.innerHTML = `<div class="t-box m-box${wide ? ' wide' : ''}">${html}</div>`;
  meetEl.style.display = 'flex';
}
function closeMeetings() { meetEl.style.display = 'none'; meetView = null; panes.get(focusedId)?.term.focus(); }

async function showStartDialog() {
  meetView = { kind: 'start' };
  const mc = await deck.mailConfig();
  openMeetings(`<div class="t-head"><b>⏺ Meeting aufnehmen</b><button class="t-x" data-a="close">✕</button></div>
    <div class="m-form">
      <label>Titel <small>(optional – sonst wählt ihn der Agent)</small><input id="m-title" type="text" maxlength="120" placeholder="z. B. Abstimmung Rezeptübertragung"></label>
      <div class="m-grid">
        <label>🎙 Dein Name <small>(Mikrofon)</small><input id="m-name-me" type="text" maxlength="80" value="${esc(localStorage.getItem('termdeck.name.me') || '')}" placeholder="Ich"></label>
        <label>🎧 Gesprächspartner <small>(Headset-Ton, mehrere mit Komma)</small><input id="m-name-other" type="text" maxlength="160" list="m-others" value="${esc(localStorage.getItem('termdeck.name.other') || '')}" placeholder="Gegenüber">${othersList()}</label>
      </div>
      <p class="m-note">Aufgenommen werden dein Mikrofon („Ich“) und alles, was in deinem Headset bzw. Lautsprecher zu hören ist („Gegenüber“). Die Erkennung läuft lokal, gespeichert wird nur der Text – keine Audiodaten. Am Ende fasst der angemeldete Agent mit dem meisten freien Limit Gespräch und Agenten-Aktivität zu einem Protokoll zusammen.</p>
      <div class="m-field">Protokoll danach per E-Mail senden an <small>(optional, beliebig viele Empfänger)</small>
        ${mc.configured ? rcptField('m-mailto', localStorage.getItem('termdeck.mailto') || '', mc)
          : '<span class="m-hint">E-Mail-Versand ist noch nicht eingerichtet – <button class="m-link" data-a="mail-setup">jetzt einrichten</button></span>'}</div>
      <label class="m-check"><input id="m-consent" type="checkbox"> Alle Teilnehmer sind mit der Aufnahme einverstanden.</label>
      <div class="t-act m-actions"><button data-a="close">Abbrechen</button><button class="pri" data-a="start" id="m-start" disabled>⏺ Aufnahme starten</button></div>
    </div>`);
  rcptRefresh.mc = mc; if (meetEl.querySelector('#m-mailto')) rcptRefresh(meetEl.querySelector('#m-mailto'));
  const consent = meetEl.querySelector('#m-consent');
  consent.onchange = () => { meetEl.querySelector('#m-start').disabled = !consent.checked; };
  meetEl.querySelector('#m-title').focus();
}
function showStopDialog() {
  meetView = { kind: 'stop' };
  openMeetings(`<div class="t-head"><b>Meeting beenden?</b><button class="t-x" data-a="close">✕</button></div>
    <div class="m-form"><p>Die Aufnahme läuft seit ${fmtClock(Date.now() - meetState.startedAt)} (${meetState.lines} Sätze erkannt). Danach erstellt der Agent das Protokoll.</p>
    <div class="t-act m-actions"><button data-a="close">Weiter aufnehmen</button><button class="pri" data-a="stop">⏹ Beenden &amp; Protokoll erstellen</button></div></div>`);
}

async function showMeetingList() {
  meetView = { kind: 'list' };
  const list = await deck.meetingsList();
  if (meetView?.kind !== 'list') return;
  const rec = meetState.recording || meetState.stopping;
  let html = `<div class="t-head"><b>Meetings</b><button class="m-back" data-a="mail-setup" title="SMTP-Server und Absendeadresse für den Versand der Protokolle">✉ E-Mail-Versand</button>${rec ? '' : '<button class="m-new" data-a="new">⏺ Neues Meeting aufnehmen</button>'}<button class="t-x" data-a="close">✕</button></div>`;
  html += list.length ? list.map((m) => {
    const [label, cls] = MEET_STATUS[m.status] || [m.status, ''];
    const dur = m.endedAt ? fmtClock(m.endedAt - m.startedAt) : fmtClock(Date.now() - m.startedAt);
    const agent = m.agent && (m.status === 'done' || m.status === 'summarizing') ? ` · ${AGENT_NAME[m.agent] || m.agent}${m.account ? ' (' + esc(m.account) + ')' : ''}` : '';
    const sub = `${fmtDate(m.startedAt)} · ${dur} · ${m.lines} Sätze${agent}${mailInfo(m)}${m.status === 'error' ? ' · ' + esc(m.error || '') : ''}`;
    const busy = ['recording', 'transcribing', 'summarizing'].includes(m.status);
    return `<div class="t-row m-row" data-id="${m.id}"><div class="t-info"><div class="t-main"><span class="m-st ${cls}">${label}</span>${esc(m.title || 'Meeting ohne Titel')}</div><div class="t-sub">${sub}</div></div>
      <div class="t-act">${m.status === 'error' || m.status === 'interrupted' ? `<button data-a="resum" data-id="${m.id}">Protokoll erstellen</button>` : ''}<button class="pri" data-a="view" data-id="${m.id}">Ansehen</button>${busy ? '' : `<button class="warn" data-a="del" data-id="${m.id}">Löschen</button>`}</div></div>`;
  }).join('') : '<div class="t-empty">Noch keine Meetings aufgenommen.</div>';
  openMeetings(html, true);
}

async function showMeeting(id, tab = 'protocol', refresh) {
  const d = await deck.meetingsGet(id);
  if (!d) return showMeetingList();
  if (refresh && meetView?.kind !== 'detail') return;
  const m = d.meta;
  if (!d.protocol && tab === 'protocol' && !refresh) tab = 'transcript';
  meetView = { kind: 'detail', id, tab };
  const [label, cls] = MEET_STATUS[m.status] || [m.status, ''];
  const SP = { me: m.names?.me || 'Ich', other: m.names?.other || 'Gegenüber' };
  let body;
  if (tab === 'protocol') {
    body = d.protocol ? `<div class="md">${mdToHtml(d.protocol)}</div>`
      : `<div class="t-empty">${m.status === 'summarizing' || m.status === 'transcribing' ? 'Das Protokoll wird gerade erstellt …' : m.status === 'error' ? 'Fehler: ' + esc(m.error) : 'Noch kein Protokoll.'}</div>`;
  } else if (tab === 'transcript') {
    body = d.transcript.length ? `<div class="m-tr">${d.transcript.map((l) => `<div class="m-line ${l.speaker}"><span class="m-t">${fmtClock(l.t)}</span><b title="${esc(SP[l.speaker] || l.speaker)}">${esc(SP[l.speaker] || l.speaker)}</b><span>${esc(l.text)}</span></div>`).join('')}</div>`
      : '<div class="t-empty">Kein Text erkannt.</div>';
  } else {
    body = d.activity ? `<div class="md">${mdToHtml(d.activity)}</div>` : '<div class="t-empty">Wird beim Erstellen des Protokolls gesammelt.</div>';
  }
  const busy = ['recording', 'transcribing', 'summarizing'].includes(m.status);
  const tabs = [['protocol', 'Protokoll'], ['transcript', `Transkript (${d.transcript.length})`], ['activity', 'Agenten-Aktivität']]
    .map(([k, n]) => `<button class="m-tab${k === tab ? ' on' : ''}" data-a="tab" data-tab="${k}">${n}</button>`).join('');
  openMeetings(`<div class="t-head"><button class="m-back" data-a="list">‹ Meetings</button>
      <input class="m-name" value="${esc(m.title)}" placeholder="Meeting ohne Titel" data-id="${m.id}" title="Titel ändern"><span class="m-st ${cls}">${label}</span><button class="t-x" data-a="close">✕</button></div>
    <div class="m-meta">${fmtDate(m.startedAt)} · ${m.endedAt ? fmtClock(m.endedAt - m.startedAt) : 'läuft'}${m.agent ? ` · zusammengefasst von ${AGENT_NAME[m.agent] || m.agent}${m.account ? ' (' + esc(m.account) + ')' : ''}` : ''}${mailInfo(m)}</div>
    <div class="m-names" data-id="${m.id}">Teilnehmer: <label>🎙 <input class="m-nm" data-sp="me" type="text" maxlength="80" value="${esc(m.names?.me || '')}" placeholder="Ich"></label>
      <label>🎧 <input class="m-nm" data-sp="other" type="text" maxlength="160" list="m-others" value="${esc(m.names?.other || '')}" placeholder="Gegenüber"></label>${othersList()}
      <span class="m-nm-hint" hidden>Gespeichert${d.protocol && !busy ? ' – <button class="m-link" data-a="resum" data-id="' + m.id + '">Protokoll neu erstellen</button>, damit die Namen übernommen werden' : ''}</span></div>
    <div class="m-tabs">${tabs}<span class="spacer"></span>
      ${d.protocol ? `<button class="pri" data-a="send" data-id="${m.id}">✉ Senden</button>` : ''}
      <button data-a="copy" data-id="${m.id}">Kopieren</button>
      ${busy ? '' : `<button data-a="resum" data-id="${m.id}" title="Protokoll mit dem Agenten mit dem meisten freien Limit neu erstellen">↻ Neu erstellen</button><button class="warn" data-a="del" data-id="${m.id}">Löschen</button>`}</div>
    <div class="m-body">${body}</div>`, true);
}

// Namen merken: eigener Name als Vorgabe, Gesprächspartner als Vorschlagsliste
function rememberNames(n) {
  if (n.me) localStorage.setItem('termdeck.name.me', n.me);
  if (n.other) {
    localStorage.setItem('termdeck.name.other', n.other);
    const list = JSON.parse(localStorage.getItem('termdeck.name.others') || '[]').filter((x) => x !== n.other);
    localStorage.setItem('termdeck.name.others', JSON.stringify([n.other, ...list].slice(0, 12)));
  }
}
const othersList = () => `<datalist id="m-others">${JSON.parse(localStorage.getItem('termdeck.name.others') || '[]').map((x) => `<option value="${esc(x)}">`).join('')}</datalist>`;
// Empfängerfeld: jede Adresse ein Kästchen, zuletzt verwendete per Klick hinzufügen
const MAIL_RE = /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[^\s@<>(),;:"]+$/;
const splitAddrs = (t) => String(t || '').split(/[,;\s]+/).map((x) => x.trim().replace(/^<|>$/g, '')).filter(Boolean);
const chipHtml = (a) => `<span class="rcpt-chip${MAIL_RE.test(a) ? '' : ' bad'}" data-addr="${esc(a)}" title="${MAIL_RE.test(a) ? esc(a) : 'Ungültige Adresse'}">${esc(a)}<button class="rcpt-x" data-a="rcpt-del" title="Entfernen">✕</button></span>`;
function rcptField(id, initial, mc) {
  const list = [...new Set(splitAddrs(initial))];
  return `<div class="rcpt" id="${id}"><div class="rcpt-box">${list.map(chipHtml).join('')}<input class="rcpt-in" type="text" placeholder="${list.length ? 'weitere Adresse …' : 'name@firma.de'}" autocomplete="off"></div>
    <div class="rcpt-recent"></div></div>`;
}
function rcptAddrs(field) { return [...field.querySelectorAll('.rcpt-chip')].map((c) => c.dataset.addr); }
// Zuletzt verwendete Adressen (ohne die schon eingetragenen) als Vorschläge zeigen
async function rcptRefresh(field) {
  const mc = rcptRefresh.mc || (rcptRefresh.mc = await deck.mailConfig());
  const have = new Set(rcptAddrs(field).map((a) => a.toLowerCase()));
  const rest = (mc.recent || []).filter((r) => !have.has(r.toLowerCase()));
  field.querySelector('.rcpt-recent').innerHTML = rest.length ? 'Zuletzt: ' + rest.map((r) => `<button class="rcpt-add" data-a="rcpt-add" data-addr="${esc(r)}">+ ${esc(r)}</button>`).join('') : '';
  field.querySelector('.rcpt-in').placeholder = have.size ? 'weitere Adresse …' : 'name@firma.de';
  const st = meetEl.querySelector('#mail-status');
  if (st?.classList.contains('err') && !field.querySelector('.rcpt-chip.bad')) { st.textContent = ''; st.className = 'm-status'; }
}
function rcptCommit(field) {
  const inp = field.querySelector('.rcpt-in');
  const have = new Set(rcptAddrs(field).map((a) => a.toLowerCase()));
  for (const a of splitAddrs(inp.value)) if (!have.has(a.toLowerCase())) { inp.insertAdjacentHTML('beforebegin', chipHtml(a)); have.add(a.toLowerCase()); }
  inp.value = '';
  rcptRefresh(field);
}
function readRcpt(id) { const f = meetEl.querySelector('#' + id); if (!f) return ''; rcptCommit(f); return rcptAddrs(f).join(', '); }
function rcptKey(e) {
  const f = e.target.closest('.rcpt');
  if (e.key === 'Enter' || e.key === ',' || e.key === ';' || (e.key === ' ' && e.target.value.trim())) {
    if (e.target.value.trim()) { e.preventDefault(); rcptCommit(f); return; }
    if (e.key === 'Enter') { e.preventDefault(); (meetEl.querySelector('[data-a="send-go"]') || meetEl.querySelector('#m-start:not(:disabled)'))?.click(); }
  } else if (e.key === 'Backspace' && !e.target.value) {
    const chips = f.querySelectorAll('.rcpt-chip'); if (chips.length) { chips[chips.length - 1].remove(); rcptRefresh(f); }
  }
}
meetEl.addEventListener('focusout', (e) => { if (e.target.classList?.contains('rcpt-in') && e.target.value.trim()) rcptCommit(e.target.closest('.rcpt')); });
meetEl.addEventListener('paste', (e) => {
  if (!e.target.classList?.contains('rcpt-in')) return;
  const t = e.clipboardData.getData('text');
  if (/[,;\s]/.test(t.trim())) { e.preventDefault(); e.target.value += t; rcptCommit(e.target.closest('.rcpt')); }
});
meetEl.addEventListener('mousedown', (e) => { const box = e.target.closest('.rcpt-box'); if (box && e.target === box) { e.preventDefault(); box.querySelector('.rcpt-in').focus(); } });
const recentList = (mc) => `<datalist id="m-recent">${(mc.recent || []).map((r) => `<option value="${esc(r)}">`).join('')}</datalist>`;
function mailInfo(m) {
  if (!m.mail && m.mailTo && m.status !== 'done') return ` · wird danach an ${esc(m.mailTo)} gesendet`;
  if (!m.mail) return '';
  return m.mail.ok ? ` · ✉ gesendet an ${esc(m.mail.to)} (${new Date(m.mail.at).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })})`
    : ` · <span class="m-err">✉ Versand fehlgeschlagen: ${esc(m.mail.error)}</span>`;
}

// E-Mail-Versand einrichten
const MAIL_PRESETS = {
  gmx: ['GMX', 'mail.gmx.net', 587, 'starttls', 'In den GMX-Einstellungen muss „POP3/IMAP Abruf“ (und damit SMTP) erlaubt sein.'],
  webde: ['WEB.DE', 'smtp.web.de', 587, 'starttls', 'In den WEB.DE-Einstellungen muss „POP3/IMAP Abruf“ (und damit SMTP) erlaubt sein.'],
  gmail: ['Gmail', 'smtp.gmail.com', 465, 'ssl', 'Gmail braucht ein App-Passwort (Google-Konto → Sicherheit → 2-Faktor → App-Passwörter).'],
  tonline: ['T-Online', 'securesmtp.t-online.de', 465, 'ssl', 'T-Online braucht das separate E-Mail-Passwort aus dem Kundencenter.'],
  icloud: ['iCloud', 'smtp.mail.me.com', 587, 'starttls', 'iCloud braucht ein app-spezifisches Passwort (appleid.apple.com).'],
  mailbox: ['mailbox.org', 'smtp.mailbox.org', 465, 'ssl', ''],
  posteo: ['Posteo', 'posteo.de', 465, 'ssl', ''],
};
let mailReturn = null;
async function showMailSetup(from) {
  mailReturn = from && from.kind !== 'mail' ? { ...from } : mailReturn;
  meetView = { kind: 'mail' };
  const c = await deck.mailConfig();
  const opt = (v, n, cur) => `<option value="${v}"${v === cur ? ' selected' : ''}>${n}</option>`;
  openMeetings(`<div class="t-head"><button class="m-back" data-a="mail-back">‹ Zurück</button><b>✉ E-Mail-Versand einrichten</b><button class="t-x" data-a="close">✕</button></div>
    <div class="m-form">
      <p class="m-note">Protokolle werden über den SMTP-Server deines E-Mail-Anbieters von deiner Absendeadresse verschickt.</p>
      <label>Anbieter <select id="mc-preset"><option value="">– manuell eintragen –</option>${Object.entries(MAIL_PRESETS).map(([k, p]) => `<option value="${k}">${p[0]}</option>`).join('')}</select></label>
      <div class="m-grid">
        <label>Absendeadresse<input id="mc-from" type="text" value="${esc(c.from)}" placeholder="du@example.de"></label>
        <label>Absendername <small>(optional – sonst „Dein Name“ aus dem Meeting)</small><input id="mc-name" type="text" value="${esc(c.fromName)}" placeholder="leer lassen"></label>
        <label>SMTP-Server<input id="mc-host" type="text" value="${esc(c.host)}" placeholder="smtp.example.de"></label>
        <div class="m-row2"><label>Port<input id="mc-port" type="text" value="${c.port}"></label>
          <label>Verschlüsselung<select id="mc-sec">${opt('starttls', 'STARTTLS', c.security)}${opt('ssl', 'SSL/TLS', c.security)}${opt('none', 'keine', c.security)}</select></label></div>
        <label>Benutzername <small>(meist die Adresse)</small><input id="mc-user" type="text" value="${esc(c.user)}" placeholder="du@example.de"></label>
        <label>Passwort<input id="mc-pass" type="password" placeholder="${c.hasPassword ? '•••••••• (gespeichert – leer lassen zum Behalten)' : ''}" autocomplete="off"></label>
      </div>
      <p class="m-note" id="mc-hint"></p>
      <p class="m-note">${c.keyring ? '🔒 Das Passwort wird verschlüsselt im System-Schlüsselbund gespeichert.' : '⚠ Kein System-Schlüsselbund gefunden – das Passwort wird nur verschleiert in ~/.config/termdeck/mail.json gespeichert (nur für dich lesbar).'}</p>
      <div class="m-status" id="mail-status"></div>
      <div class="t-act m-actions"><button data-a="mail-test" title="Schickt eine Test-E-Mail an die Absendeadresse">Test-E-Mail senden</button><button class="pri" data-a="mail-save">Speichern</button></div>
    </div>`);
  const fromEl = meetEl.querySelector('#mc-from'), userEl = meetEl.querySelector('#mc-user');
  meetEl.querySelector('#mc-preset').onchange = (e) => {
    const p = MAIL_PRESETS[e.target.value]; if (!p) return;
    meetEl.querySelector('#mc-host').value = p[1]; meetEl.querySelector('#mc-port').value = p[2]; meetEl.querySelector('#mc-sec').value = p[3];
    meetEl.querySelector('#mc-hint').textContent = p[4];
    if (!userEl.value) userEl.value = fromEl.value;
  };
  fromEl.oninput = () => { if (!userEl.dataset.touched) userEl.value = fromEl.value; };
  userEl.oninput = () => { userEl.dataset.touched = '1'; };
  if (!c.from) fromEl.focus();
}
function readMailForm() {
  const v = (id) => meetEl.querySelector(id).value;
  return { from: v('#mc-from'), fromName: v('#mc-name'), host: v('#mc-host'), port: v('#mc-port'), security: v('#mc-sec'), user: v('#mc-user'), password: v('#mc-pass') || undefined };
}
function backFromMail() {
  const r = mailReturn; mailReturn = null;
  if (r?.kind === 'detail') return showMeeting(r.id, r.tab);
  if (r?.kind === 'start') return showStartDialog();
  if (r?.kind === 'send') return showSendDialog(r.id);
  return showMeetingList();
}

async function showSendDialog(id) {
  const [d, mc] = await Promise.all([deck.meetingsGet(id), deck.mailConfig()]);
  if (!d) return showMeetingList();
  if (!mc.configured) { flash('Bitte zuerst den E-Mail-Versand einrichten'); return showMailSetup({ kind: 'send', id }); }
  meetView = { kind: 'send', id };
  const m = d.meta;
  const to = m.mail?.to || m.mailTo || localStorage.getItem('termdeck.mailto') || '';
  openMeetings(`<div class="t-head"><button class="m-back" data-a="view" data-id="${id}">‹ Zurück</button><b>✉ Protokoll senden</b><button class="t-x" data-a="close">✕</button></div>
    <div class="m-form">
      <div class="m-field">An <small>(beliebig viele Empfänger – Enter, Komma oder Leerzeichen trennt)</small>${rcptField('s-to', to, mc)}</div>
      <label>Betreff<input id="s-subject" type="text" value="${esc('Protokoll: ' + (m.title || 'Meeting'))}"></label>
      <p class="m-note">Von: ${esc((m.names?.me || mc.fromName) ? `${m.names?.me || mc.fromName} <${mc.from}>` : mc.from)}${m.names?.me ? '' : ' <span class="m-hint">(trage oben im Meeting „Teilnehmer 🎙“ deinen Namen ein, dann steht er als Absender und im Gruß)</span>'} · <button class="m-link" data-a="mail-setup">ändern</button><br>Das Protokoll steht formatiert in der E-Mail und hängt zusätzlich als PDF, Markdown (.md) und Textdatei (.txt) an.</p>
      <div class="m-status" id="mail-status"></div>
      <div class="t-act m-actions"><button data-a="view" data-id="${id}">Abbrechen</button><button class="pri" data-a="send-go" data-id="${id}">✉ Senden</button></div>
    </div>`);
  rcptRefresh.mc = mc; rcptRefresh(meetEl.querySelector('#s-to'));
  meetEl.querySelector('#s-to .rcpt-in').focus();
}

meetEl.addEventListener('click', async (e) => {
  if (e.target === meetEl) return closeMeetings();
  const b = e.target.closest('button[data-a]');
  if (!b) return;
  const a = b.dataset.a, id = b.dataset.id;
  if (a === 'close') return closeMeetings();
  if (a === 'new') return showStartDialog();
  if (a === 'list') return showMeetingList();
  if (a === 'view') return showMeeting(id);
  if (a === 'tab') return showMeeting(meetView.id, b.dataset.tab);
  if (a === 'mail-setup') return showMailSetup(meetView);
  if (a === 'mail-back') return backFromMail();
  if (a === 'mail-preset') return;
  if (a === 'mail-test' || a === 'mail-save') {
    const cfg = readMailForm();
    b.disabled = true; const old = b.textContent; b.textContent = a === 'mail-test' ? 'Sende …' : 'Speichere …';
    const r = a === 'mail-test' ? await deck.mailTest(cfg) : await deck.mailSave(cfg);
    b.disabled = false; b.textContent = old;
    const st = meetEl.querySelector('#mail-status');
    if (!r.ok) { st.className = 'm-status err'; st.textContent = r.error; return; }
    if (a === 'mail-test') { st.className = 'm-status ok'; st.textContent = `Test-E-Mail an ${cfg.from} verschickt – bitte im Postfach prüfen.`; return; }
    flash('E-Mail-Versand gespeichert'); return backFromMail();
  }
  if (a === 'rcpt-del') { const f = b.closest('.rcpt'); b.closest('.rcpt-chip').remove(); rcptRefresh(f); f.querySelector('.rcpt-in').focus(); return; }
  if (a === 'rcpt-add') { const f = b.closest('.rcpt'); f.querySelector('.rcpt-in').value = b.dataset.addr; rcptCommit(f); f.querySelector('.rcpt-in').focus(); return; }
  if (a === 'send') return showSendDialog(id);
  if (a === 'send-go') {
    const to = readRcpt('s-to'), subject = meetEl.querySelector('#s-subject').value;
    const st = meetEl.querySelector('#mail-status');
    if (!to) { st.className = 'm-status err'; st.textContent = 'Bitte mindestens eine Empfängeradresse eintragen'; return; }
    if (meetEl.querySelector('#s-to .rcpt-chip.bad')) { st.className = 'm-status err'; st.textContent = 'Bitte die rot markierten Adressen korrigieren oder entfernen'; return; }
    b.disabled = true; b.textContent = 'Sende …';
    const r = await deck.meetingsSend(id, { to, subject });
    if (!r.ok) { b.disabled = false; b.textContent = '✉ Senden'; const st = meetEl.querySelector('#mail-status'); st.className = 'm-status err'; st.textContent = r.error; return; }
    flash(`Protokoll gesendet an ${r.to.join(', ')}`);
    return showMeeting(id, 'protocol');
  }
  if (a === 'start') {
    b.disabled = true;
    if (meetEl.querySelector('#m-mailto .rcpt-chip.bad')) { flash('Bitte die rot markierten E-Mail-Adressen korrigieren oder entfernen'); b.disabled = false; return; }
    const mailTo = meetEl.querySelector('#m-mailto') ? readRcpt('m-mailto') : '';
    const names = { me: meetEl.querySelector('#m-name-me').value.trim(), other: meetEl.querySelector('#m-name-other').value.trim() };
    const r = await deck.meetingStart({ title: meetEl.querySelector('#m-title').value, mailTo, names });
    if (r.ok) rememberNames(names);
    if (r.ok && meetEl.querySelector('#m-mailto')) localStorage.setItem('termdeck.mailto', mailTo);
    if (!r.ok) { flash(r.error); b.disabled = false; return; }
    closeMeetings(); flash('Meeting wird aufgenommen – ⏺ oben beendet die Aufnahme');
    return;
  }
  if (a === 'stop') { closeMeetings(); deck.meetingStop(); flash('Aufnahme beendet – das Protokoll wird erstellt'); return; }
  if (a === 'resum') { await deck.meetingsSummarize(id); return meetView?.kind === 'detail' ? showMeeting(id, 'protocol') : showMeetingList(); }
  if (a === 'copy') {
    const d = await deck.meetingsGet(id);
    const tab = meetView?.tab || 'protocol';
    const nm = (sp) => d.meta.names?.[sp] || (sp === 'me' ? 'Ich' : 'Gegenüber');
    const text = tab === 'transcript' ? d.transcript.map((l) => `[${fmtClock(l.t)}] ${nm(l.speaker)}: ${l.text}`).join('\n') : tab === 'activity' ? d.activity : d.protocol;
    deck.clipWrite(text || ''); flash('In die Zwischenablage kopiert'); return;
  }
  if (a === 'del') {
    if (!b.classList.contains('confirm')) { b.classList.add('confirm'); b.textContent = 'Wirklich löschen?'; setTimeout(() => { if (b.isConnected) { b.classList.remove('confirm'); b.textContent = 'Löschen'; } }, 4000); return; }
    const r = await deck.meetingsDelete(id);
    if (!r.ok) return flash(r.error);
    flash('Meeting gelöscht'); return showMeetingList();
  }
});
meetEl.addEventListener('change', async (e) => {
  if (e.target.classList.contains('m-name')) deck.meetingsRename(e.target.dataset.id, e.target.value);
  if (e.target.classList.contains('m-nm')) {
    const box = e.target.closest('.m-names');
    const names = { me: box.querySelector('[data-sp="me"]').value.trim(), other: box.querySelector('[data-sp="other"]').value.trim() };
    await deck.meetingsNames(box.dataset.id, names);
    rememberNames(names);
    const h = box.querySelector('.m-nm-hint'); if (h) h.hidden = false;
  }
});
meetEl.addEventListener('keydown', (e) => {
  if (e.target.classList.contains('rcpt-in')) return rcptKey(e);
  if (e.key === 'Enter' && e.target.id === 'm-title') meetEl.querySelector('#m-start:not(:disabled)')?.click();
  if (e.key === 'Enter' && e.target.id === 's-subject') meetEl.querySelector('[data-a="send-go"]')?.click();
  if (e.key === 'Enter' && e.target.classList.contains('m-name')) e.target.blur();
});
window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && meetEl.style.display === 'flex') { e.stopPropagation(); closeMeetings(); } }, true);
setInterval(() => { if (meetState.recording) renderMeetBtn(); }, 1000);
