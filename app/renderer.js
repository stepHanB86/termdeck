// TARVI – Renderer: Kachel-Layout als Binärbaum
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
  background: '#1b1d21', foreground: '#d3d8e1', cursor: '#e6e9ee', selectionBackground: '#45526b',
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
  el.innerHTML = `<div class="head"><span class="dot"></span><span class="title">Terminal</span><span class="ai" hidden></span><span class="rec-ind" hidden><i class="rec-dot"></i><b class="rec-time">0:00</b><span class="rec-lvl" title="Dein Mikrofon"><i></i></span><span class="rec-lvl rec-loop" title="Gesprächspartner (Headset/Lautsprecher)" hidden><i></i></span><em class="rec-hint">Strg+Shift+␣</em><button type="button" class="rec-x" title="Aufnahme verwerfen, nichts einfügen (Esc)" aria-label="Aufnahme abbrechen">Abbrechen</button><button type="button" class="rec-ok" title="Aufnahme beenden und einfügen (Strg+Shift+Leertaste)">Fertig</button></span>
    <button class="b-mic" title="Spracheingabe (Strg+Shift+Leertaste)"><svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><rect x="5.5" y="1.5" width="5" height="8.5" rx="2.5" fill="currentColor"/><path d="M3.5 8a4.5 4.5 0 0 0 9 0M8 12.5V15M5.5 15h5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg></button>
    <button class="b-detach" title="${SINGLE ? 'Zurück ins Dashboard andocken' : 'Als eigenes Fenster lösen'}">${SINGLE ? '⇲' : '⇱'}</button>
    <button class="b-zoom" title="Maximieren (Strg+Shift+Enter)">⤢</button>
    <button class="b-close" title="Schließen (Strg+Shift+W)">✕</button></div><div class="term"></div>`;
  const termEl = el.querySelector('.term');
  const term = new Terminal({
    fontFamily: "'JetBrains Mono', 'DejaVu Sans Mono', 'Ubuntu Mono', 'Cascadia Mono', Consolas, monospace",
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
  if (cmd) pane.ran = Date.now(); term.onData((d) => { if (!pane.ptyId) return; if (d[0] !== '\x1b') pane.typed = Date.now(); deck.write(pane.ptyId, d); });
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
  el.querySelector('.rec-x').onclick = (e) => { e.stopPropagation(); if (rec?.paneId === id) { stopVoice(false); flash('Aufnahme verworfen, nichts eingefügt.'); } };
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
  if (cmd) deck.start(pane.ptyId, cmd);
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
  if (!text) return flash(res.unclear ? 'Das war zu undeutlich, ich habe nichts eingefügt. Bitte noch einmal sprechen.' : 'Nichts verstanden');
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
  return id;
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
const MAC = deck.platform === 'darwin', keyName = (t) => (!MAC ? t : t.replace('F11', '⌃⌘F').replace('Strg+Shift+', '⇧⌘').replace(/Strg ?\+ ?/, '⌘').replace('Alt+Pfeile', '⌥ + Pfeile').replace('Enter', '↩'));
if (MAC) for (const k of document.querySelectorAll('#help kbd')) k.textContent = keyName(k.textContent);
const typingIn = (el) => !el?.closest?.('.xterm') && !!el?.closest?.('input, textarea, [contenteditable]');
function handleKey(e, pane) {
  if (e.type !== 'keydown') return true;
  const k = e.key.toLowerCase(), mod = e.ctrlKey || (MAC && e.metaKey);
  // Mac: ⌘C, ⌘V und ⌘T wie in jedem Terminal; in Eingabefeldern macht das die Menüleiste
  if (MAC && e.metaKey && !e.shiftKey && !e.ctrlKey && !e.altKey && !typingIn(e.target)) {
    if (k === 'c' && pane) { const s = pane.term.getSelection(); if (s) deck.clipWrite(s); e.preventDefault(); return false; }
    if (k === 'v' && pane) { e.preventDefault(); pasteSmart(pane); return false; }
    if (k === 't') { e.preventDefault(); newTerminal(); return false; }
  }
  if (mod && e.shiftKey && 'twbocvem'.includes(k) && k.length === 1) e.preventDefault();
  if (mod && e.shiftKey) {
    if (k === 't') { newTerminal(); return false; }
    if (k === 'w') { closePane(focusedId); return false; }
    if (k === 'b') { balance(); return false; }
    if (k === 'o') { openTakeover(); return false; }
    if (k === 'e' && !SINGLE) { if (window.phoneUi?.isOn()) window.phoneUi.show(false); else if (window.socialUi?.isOn()) window.socialUi.show(false); else if (window.bueroUi?.isOn()) window.bueroUi.show(false); else if (window.chronikUi?.isOn()) window.chronikUi.show(false); else if (window.aufgabenUi?.isOn()) window.aufgabenUi.show(false); else window.teamUi?.toggle(); return false; }
    if (k === 'm' && !SINGLE) { window.teamUi?.mute(); return false; }
    if (e.code === 'Space' && window.teamUi?.ownsVoice()) { window.teamUi.talk(); return false; }
    if (e.code === 'Space') { toggleVoice(focusedId || rec?.paneId); return false; }
    if (k === 'enter') { toggleZoom(focusedId); return false; }
    if (k === 'c' && pane) { const s = pane.term.getSelection(); if (s) deck.clipWrite(s); return false; }
    if (k === 'v' && pane) { pasteSmart(pane); return false; }
  }
  if (mod && !e.shiftKey && (k === '+' || k === '=')) { setFontSize(fontSize + 1); return false; }
  if (mod && !e.shiftKey && k === '-') { setFontSize(fontSize - 1); return false; }
  if (mod && !e.shiftKey && k === '0') { setFontSize(13); return false; }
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
  window.teamUi?.afterRender();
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
    if (n.type === 'leaf') return leaf(await createPane(n.cwd, n.claude ? n.start || `claude --resume ${n.claude}` : n.codex || n.prog?.cmd || null).then((id) => { if (n.prog) deck.team('prog-back', { ptyId: panes.get(id)?.ptyId, ...n.prog }); return id; }));
    return split(n.dir, await build(n.a), await build(n.b), n.ratio);
  };
  tree = s?.tree ? await build(s.tree) : null;
  if (!tree) tree = leaf(await createPane(null));
  render();
  setFocus(leaves(tree)[0]);
}

// ---------- Bildschirm auslesen (Team-Ansicht) ----------
// Erkennt, ob das Eingabefeld des Agenten aktiv ist, ob dort schon etwas steht und welche Auswahl ein Dialog anbietet.
function readScreen(ptyId) {
  const p = byPty.get(ptyId); if (!p) return null;
  const b = p.term.buffer.active, n = p.term.rows, rows = [];
  for (let y = 0; y < n; y++) rows.push(b.getLine(b.baseY + y)?.translateToString(true) || '');
  const rule = (t) => /^\s*[─━╌-]{12,}/.test(t || '');
  let at = -1;
  for (let y = n - 1; y >= 0; y--) if (/^\s{0,2}[❯›](\s|$)/.test(rows[y]) && (rule(rows[y - 1]) || rows[y].trimStart()[0] === '›') && !/^\s*[❯›]\s*\d\.\s/.test(rows[y])) { at = y; break; }
  let draft = '';
  if (at >= 0) {
    // Der Platzhalter („Try …“) ist gedimmt, echter Text nicht. Das erste Zeichen liegt unter dem Cursor und zählt nicht.
    let dim = 0, solid = '';
    const ln = b.getLine(b.baseY + at), from = rows[at].search(/[❯›]/) + 1;
    for (let x = from, first = true; x < p.term.cols; x++) { const c = ln.getCell(x), ch = c?.getChars(); if (!ch?.trim()) continue; if (!first && c.isDim()) dim++; else solid += ch; first = false; }
    if (!dim) { draft = solid; for (let y = at + 1; y < n && !rule(rows[y]); y++) { if (rows[at].trimStart()[0] === '›') break; draft += rows[y].trim(); } }
  }
  // Langer Text in einer kleinen Kachel: Das Feld rollt, die Zeile mit „❯“ ist nicht mehr zu sehen und der Rahmen meldet „↑ 6 more“
  if (at < 0) for (let y = n - 1, end = -1; y >= 0; y--) { if (/^\s*[─━]+\s*↑\s*\d+\s+\S+\s*[─━]+/.test(rows[y])) { if (end < 0) end = n; if (end > y + 1) { at = y + 1; draft = rows.slice(y + 1, end).map((t) => t.trim()).join(''); } break; } if (rule(rows[y])) { if (end >= 0) break; end = y; } }
  let options = [];
  for (const t of rows) { const m = /^\s*(?:[❯›]\s*)?(\d)\.\s+(?:\[.\]\s*)?(\S.*)$/.exec(t); if (!m) continue; if (+m[1] === 1) options = []; if (+m[1] === options.length + 1) options.push({ n: +m[1], label: m[2].trim().slice(0, 160) }); }
  // Codex zeigt auch den letzten Auftrag mit „›“. Steht darunter eine Auswahl, ist das Eingabefeld nicht aktiv: Enter würde etwas bestätigen.
  if (at >= 0 && rows[at].trimStart()[0] === '›' && rows.slice(at + 1).some((t) => /^\s*[›❯]\s*\d\.\s/.test(t) || /enter to confirm|enter continue/i.test(t))) { at = -1; draft = ''; }
  // Lange Rückfragen ragen über den sichtbaren Teil hinaus
  const deep = []; for (let y = Math.max(0, b.baseY - 160); y < b.baseY; y++) deep.push(b.getLine(y)?.translateToString(true) || '');
  const dialog = at >= 0 ? null : TermDialog.read([...deep, ...rows], p.term.cols);
  const text = rows.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return { active: document.hasFocus() && focusedId === p.id, prompt: at >= 0, paste: p.term.modes.bracketedPasteMode, draft, options, dialog, text: text.slice(-3500) };
}
deck.onScreenGet((id) => { try { return readScreen(id); } catch { return null; } });

// ---------- KI-Status ----------
const MODELS = [
  ['claude-opus-5-6', 'Opus 5.6', 'stärkstes Modell'],
  ['claude-sonnet-5-6', 'Sonnet 5.6', 'schnell & gut'],
  ['claude-haiku-5-5', 'Haiku 5.5', 'am schnellsten, günstig'],
  ['claude-fable-5-2', 'Fable 5.2', ''],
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
    p.aiEl.className = `ai ${/^\w+$/.test(agent) ? agent : ''} ${working ? 'busy' : 'idle'}`;
    const ctxTxt = a.ctxMax ? `${kfmt(a.ctx)}/${kfmt(a.ctxMax)}` : kfmt(a.ctx);
    p.aiEl.innerHTML = `<i></i><em>${esc(agent)}</em><b>${esc(shortModel(a.model) || '…')}</b><span>${ctxTxt} ctx · ${kfmt(a.out)} out</span>`;
    p.aiEl.title = `${{ codex: 'Codex', claude: 'Claude Code', opencode: 'OpenCode' }[agent] || a.model} (${working ? 'arbeitet' : 'bereit'})${a.name ? ' – ' + a.name : ''}\n` +
      `Modell: ${a.model || '?'}\nKontext aktuell: ${(a.ctx || 0).toLocaleString('de')} Tokens${a.ctxMax ? ' von ' + a.ctxMax.toLocaleString('de') : ''}\n` +
      `Ausgabe gesamt: ${(a.out || 0).toLocaleString('de')} Tokens${a.account ? '\nKonto: ' + a.account : ''}\nKlick: Modell wechseln`;
  }
  aiSummary.hidden = !n;
  aiSummary.innerHTML = n ? `<b>${n}</b> ${n > 1 ? 'Agenten' : 'Agent'}${nCodex ? ` <small>(${nCodex} Codex)</small>` : ''}, <b class="${busy ? 'busy' : ''}">${busy}</b> aktiv` : ''; aiSummary.title = `${kfmt(ctx)} Kontext insgesamt`;
});

const menuEl = document.getElementById('menu');
function openModelMenu(pane, e) {
  e.stopPropagation();
  const cur = pane.ai?.model; if (pane.ai && !['claude', 'codex'].includes(pane.ai.agent)) { setFocus(pane.id); pane.term.focus(); return; }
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
  }).join('') : '<div class="t-empty">Keine Claude-Sitzung außerhalb von TARVI.</div>';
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
  waitEl.innerHTML = `⏳ ${waiting.size}<span class="w-t"> ${waiting.size === 1 ? 'wartet' : 'warten'} auf Übernahme</span>`;
  waitEl.title = [...waiting.values()].join('\n');
}
waitEl.onclick = openTakeover;
const flashEars = new Set(), heardFlash = (f) => { flashEars.add(f); return () => flashEars.delete(f); };
function flash(msg, stay) {
  for (const f of flashEars) f(String(msg));
  const f = document.createElement('div'); f.className = 'flash'; f.textContent = msg;
  let box = document.getElementById('flashes');
  if (!box) { box = document.createElement('div'); box.id = 'flashes'; document.body.appendChild(box); }
  box.appendChild(f); if (!stay) setTimeout(() => f.remove(), 4000 + Math.min(4000, msg.length * 25)); return f;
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
  let html = `<div class="lp-head"><b>Konten &amp; Limits</b><button data-a="refresh" title="Jetzt aktualisieren">${ico('again')}</button></div>`;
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
        : `<button class="lp-x" data-a="ask-remove" data-key="${a.key}" title="Konto entfernen">${ico('x')}</button>`;
    html += `<div class="lp-prov ${a.active ? 'active' : 'inactive'}">
      <div class="lp-title">
        <span class="lp-dot">${a.active ? '●' : '○'}</span>
        <span class="lp-who">${nameHtml}</span>
        ${a.plan ? `<small>${esc(a.plan)}</small>` : ''}
        ${a.active ? '<small class="on">angemeldet</small>' : ''}
        <span class="lp-tools"><button class="lp-x" data-a="edit" data-key="${a.key}" title="Namen vergeben">${ico('edit')}</button>${removeBtn}</span>
      </div>
      <div class="lp-meta">${esc(status)}${a.lastSeen ? ' · zuletzt genutzt ' + ago(a.lastSeen) : ''}${a.org && !String(a.org).includes(a.email || '\u0000') ? ' · ' + esc(a.org) : ''}</div>
      ${(a.bars || []).map((b) => meter(b, true)).join('')}
      ${a.extra ? meter({ label: `Extra-Guthaben (${a.extra.used} / ${a.extra.limit} ${a.extra.currency})`, percent: a.extra.percent }, true) : ''}
      ${a.error ? `<div class="lp-err">${esc(a.error)}</div>` : ''}
    </div>`;
  }
  if (!accs.length) html += '<div class="lp-meta">Noch kein Konto gefunden.</div>';
  html += '<div class="lp-foot">● angemeldet · ○ nicht angemeldet, letzter bekannter Stand<br>Session = 5 Stunden, Woche = 7 Tage. Der Pfeil zeigt die Zeit bis zum Zurücksetzen.</div>';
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
document.getElementById('btn-tour').onclick = () => { document.getElementById('help').classList.remove('open'); window.teamUi.tour(); };
window.addEventListener('mousedown', (e) => { if (!e.target.closest('#help, #btn-help')) document.getElementById('help').classList.remove('open'); });

document.getElementById('btn-take').onclick = openTakeover;
document.getElementById('btn-new').onclick = newTerminal;
document.getElementById('btn-balance').onclick = balance;
// ---------- Leere Terminals ----------
// Ist ein Agent fertig und beendet, bleibt eine leere Eingabezeile zurück. Solche Kacheln schließen sich nach drei Minuten selbst.
// Wer dort selbst getippt oder das Terminal selbst geöffnet hat, behält es; dafür gibt es oben „Unbenutzte schließen“.
const btnTidy = document.getElementById('btn-tidy'), REST = +deck.idleTile || 180000;
async function emptyPanes() { const l = new Set(await deck.emptyPtys()); for (const p of panes.values()) { if (p.ai) { p.ran = Date.now(); p.typed = 0; } if (!l.has(p.ptyId) || p.ai) p.bare = 0; else p.bare ||= Date.now(); } return [...panes.values()].filter((p) => p.bare && rec?.paneId !== p.id && Date.now() - (p.typed || 0) > 20000); }
// Endete das Programm mit einer Fehlermeldung, bleibt die Kachel stehen, bis du sie selbst schließt
const failed = (p) => { const b = p.term.buffer.active, l = []; for (let i = b.length - 1; i >= 0 && l.length < 12; i--) { const t = b.getLine(i)?.translateToString(true).trim(); if (t && !/^[❯>│╭╰─]/.test(t)) l.push(t); } if (l.slice(0, 6).some((t) => /--resume\b/.test(t))) return false; /* ordentlich beendet */ return /error|exception|traceback|fatal|\bpanic|\bkilled|aborted|segmentation|core dumped|not found|denied|\bfailed|fehler|abgebrochen|getötet|speicherzugriff|gescheitert|nicht gefunden|verweigert/i.test(l.join('\n')); };
let closed = [];
async function reopen() { const l = closed; closed = []; for (const x of l) { await newTerminal({ cwd: x.cwd }); const p = [...panes.values()].at(-1); p.typed = Date.now(); p.term.write(`${x.data}\r\n`); if (p.ptyId) deck.write(p.ptyId, '\r'); } balance(); }
function closeEmpty(l) { l = l.filter((p) => panes.has(p.id)); if (l.length && l.length === panes.size) l = l.filter((p) => p.id !== (focusedId ?? l[0].id)); if (l.length) closed = l.map((p) => ({ cwd: p.cwd, data: p.ser.serialize({ scrollback: 3000, excludeModes: true }) })); for (const p of l) closePane(p.id); return l.length; }
const closedNote = (n) => { const f = flash(n === 1 ? 'Ein unbenutztes Terminal geschlossen.' : `${n} unbenutzte Terminals geschlossen.`, true), b = document.createElement('button'); b.className = 'undo'; b.textContent = 'Rückgängig'; b.onclick = () => { f.remove(); reopen(); }; f.append(b); setTimeout(() => f.remove(), 12000); };
async function tidy() {
  if (SINGLE || !tree) return; const l = await emptyPanes(), seen = !document.body.classList.contains('team-mode') && document.hasFocus();
  const n = closeEmpty(l.filter((p) => p.ran && !p.typed && !failed(p) && Date.now() - Math.max(p.ran, p.bare) > REST && !(seen && p.id === focusedId))); if (n) { balance(); if (seen) closedNote(n); }
  const k = (await emptyPanes()).length, can = Math.min(k, panes.size - 1); btnTidy.hidden = can < 1; if (can > 0) btnTidy.querySelector('.lbl').textContent = can === 1 ? 'Unbenutztes schließen' : `${can} unbenutzte schließen`;
}
btnTidy.onclick = async () => { const n = closeEmpty(await emptyPanes()); if (n) { balance(); closedNote(n); } tidy(); };
if (!SINGLE) setInterval(() => tidy().catch(() => {}), REST < 60000 ? 700 : 5000);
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
const pauseBtn = document.getElementById('btn-pause');
let meetState = { recording: false, processing: [] };
let meetView = null; // { kind: 'list' | 'detail' | 'start' | 'stop', id, tab }
const fmtClock = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); const h = Math.floor(s / 3600); return (h ? h + ':' : '') + String(Math.floor(s / 60) % 60).padStart(h ? 2 : 1, '0') + ':' + String(s % 60).padStart(2, '0'); };
const fmtDate = (ms) => new Date(ms).toLocaleString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const MEET_STATUS = { recording: ['wird aufgenommen', 'rec'], transcribing: ['wird zu Ende erkannt …', 'busy'], summarizing: ['Protokoll wird erstellt …', 'busy'],
  done: ['Protokoll fertig', 'ok'], error: ['Fehler', 'err'], interrupted: ['unterbrochen', 'warn'] };
MEET_STATUS.recorded = ['ohne Protokoll', ''];
MEET_STATUS.paused = ['pausiert', 'warn'];
const meetStatus = (m) => MEET_STATUS[m.status === 'recording' && m.pauses?.some((p) => !p.to) ? 'paused' : m.status] || [m.status, ''];
// Aufnahmedauer ohne Pausen
const recordedMs = (s) => (s.pausedAt || Date.now()) - s.startedAt - (s.pausedMs || 0);
const meetDur = (m) => { const end = m.endedAt || Date.now(); return end - m.startedAt - (m.pauses || []).reduce((n, p) => n + (p.to || end) - p.from, 0); };
const AGENT_NAME = { claude: 'Claude', codex: 'Codex' };

function renderMeetBtn() {
  const s = meetState;
  meetBtn.classList.toggle('rec', !!s.recording);
  meetBtn.classList.toggle('paused', !!s.recording && !!s.pausedAt);
  pauseBtn.hidden = !s.recording;
  pauseBtn.classList.toggle('on', !!s.pausedAt);
  const pauseHtml = s.pausedAt ? `${ico('play')}<span class="lbl">Fortsetzen</span>` : `${ico('pause')}<span class="lbl">Pause</span>`;
  if (pauseBtn.dataset.html !== pauseHtml) { pauseBtn.innerHTML = pauseBtn.dataset.html = pauseHtml; pauseBtn.title = s.pausedAt ? 'Aufnahme fortsetzen' : 'Aufnahme pausieren – Mikrofon und Systemton werden nicht mehr aufgenommen'; }
  meetBtn.classList.toggle('busy', !s.recording && (!!s.stopping || s.processing.length > 0));
  if (s.recording) {
    meetBtn.innerHTML = `<i class="m-dot"></i><b>${fmtClock(recordedMs(s))}</b><span class="m-lvl" title="Ich"><i style="width:${Math.round(s.level.me * 100)}%"></i></span><span class="m-lvl other" title="Gegenüber"><i style="width:${Math.round(s.level.other * 100)}%"></i></span><span class="lbl"> Beenden</span>`;
    meetBtn.title = `${s.pausedAt ? 'Aufnahme pausiert' : 'Meeting wird aufgenommen'} · ${s.lines} Sätze erkannt${s.pending ? ` · ${s.pending} in Arbeit` : ''}${s.warn ? ' · ' + s.warn : ''} – Klick zum Beenden`;
  } else if (s.stopping || s.processing.length) {
    meetBtn.innerHTML = `${ico('hour')}<span class="lbl">${s.stopping ? 'Erkenne Rest …' : 'Protokoll …'}</span>`;
    meetBtn.title = 'Das Protokoll wird erstellt – Klick zeigt die Meetings';
  } else {
    meetBtn.innerHTML = `${ico('rec')}<span class="lbl">Aufnehmen</span>`;
    meetBtn.title = 'Meeting aufnehmen und protokollieren';
  }
}
deck.onMeetingState((s) => {
  const toggled = !!s.pausedAt !== !!meetState.pausedAt;
  meetState = s; renderMeetBtn();
  if (meetView?.kind === 'stop') { if (!s.recording) closeMeetings(); else if (toggled) showStopDialog(); }
});
async function toggleMeetPause() {
  const on = !meetState.pausedAt;
  const r = await deck.meetingPause(on);
  if (r.ok) flash(on ? 'Aufnahme pausiert – es wird nichts aufgenommen' : 'Aufnahme läuft weiter');
}
pauseBtn.onclick = toggleMeetPause;
setTimeout(() => { for (const b of document.querySelectorAll('[data-ico]')) if (!b.querySelector('.ico')) b.insertAdjacentHTML('afterbegin', ico(b.dataset.ico)); });
deck.meetingState().then((s) => { meetState = s; renderMeetBtn(); });
deck.onMeetingsChanged(() => {
  if (meetView?.kind === 'list') showMeetingList();
  else if (meetView?.kind === 'detail' && !meetEl.contains(document.activeElement?.matches?.('input') ? document.activeElement : null) && !meetEl.querySelector('.m-nm-hint:not([hidden])')) showMeeting(meetView.id, meetView.tab, true);
});
deck.onMeetingDelivered((r) => flash(deliveredText(r)));
deck.onMeetingDone((r) => flash(r.ok ? `Protokoll fertig: ${r.title || 'Meeting'}` : `Protokoll fehlgeschlagen: ${r.error}`));

meetBtn.onclick = () => {
  if (meetState.recording) return showStopDialog();
  if (meetState.stopping || meetState.processing.length) return showMeetingList();
  showStartDialog();
};
document.getElementById('btn-meetings').onclick = () => showMeetingList();

// Strichsymbole für die Meeting-Fenster
const ICONS = { you: '<path d="M4 13l2.6-7.2A1.3 1.3 0 0 1 7.800 5h8.400a1.300 1.300 0 0 1 1.200.8L20 13v4.500A1.500 1.500 0 0 1 18.500 19h-13A1.500 1.500 0 0 1 4 17.500zM4 13h4.500l1.300 2.500h4.400l1.300-2.500H20"/>', vol: '<path d="M4 10v4h4l5 4V6L8 10zM16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11"/>', mute: '<path d="M4 10v4h4l5 4V6L8 10zM16.5 9a4 4 0 0 1 .7 5M19 6.5a8 8 0 0 1 .6 10M4 4l16 16"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
  take: '<path d="M12 4v10M8 10.5l4 4 4-4M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
  play: '<path d="M8 5.5v13l10-6.5z"/>', pause: '<path d="M9 6v12M15 6v12"/>', hour: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.5a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.2.9-1.2 1.8M12 16.7h.01"/>', full: '<path d="M4 9V5.5A1.5 1.5 0 0 1 5.5 4H9M15 4h3.5A1.5 1.5 0 0 1 20 5.5V9M20 15v3.5a1.5 1.5 0 0 1-1.5 1.5H15M9 20H5.5A1.5 1.5 0 0 1 4 18.5V15"/>',
  again: '<path d="M19 12a7 7 0 1 1-2-4.9L19 9M19 4.5V9h-4.5"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>',
  rec: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5" fill="currentColor" stroke="none"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  head: '<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="14" width="4" height="6" rx="1.5"/><rect x="17" y="14" width="4" height="6" rx="1.5"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  edit: '<path d="m4 20 1-4L16 5l3 3L8 19z"/>',
  trash: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>',
  send: '<path d="M21 3 10 14M21 3l-7 18-4-7-7-4z"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
};
const ico = (n) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;
const meetHead = (icon, title, { back = '', extra = '' } = {}) => `<div class="m-head">${back}<span class="m-ico${icon === 'rec' ? ' red' : ''}">${ico(icon)}</span><b>${title}</b>${extra}<button class="t-x" data-a="close" title="Schließen (Esc)">✕</button></div>`;
function openMeetings(html, size = '') {
  const opening = meetEl.style.display !== 'flex'; // nur beim Öffnen einblenden, nicht bei jedem Wechsel der Ansicht
  meetEl.innerHTML = `<div class="t-box m-box ${size === true ? 'wide' : size}${opening ? ' opening' : ''}">${html}</div>`;
  meetEl.style.display = 'flex';
}
function closeMeetings() { meetEl.style.display = 'none'; meetView = null; panes.get(focusedId)?.term.focus(); }

// draft: Vorgaben für das Formular (aus einem Profil oder nach einem Abstecher in die E-Mail-Einstellungen)
async function showStartDialog(draft) {
  const view = meetView = { kind: 'start' };
  const [mc, profiles] = await Promise.all([deck.mailConfig(), deck.profilesList()]);
  if (meetView !== view) return;
  const d = draft || { title: '', names: { me: '', other: localStorage.getItem('termdeck.name.other') || '' }, mailTo: localStorage.getItem('termdeck.mailto') || '',
    folders: lsList('termdeck.folders'), mailFormats: lsList('termdeck.formats.mail', null), folderFormats: lsList('termdeck.formats.folder', null) };
  const cur = profiles.find((p) => p.id === d.profileId);
  Object.assign(view, { profileId: cur?.id || null, mailTo: d.mailTo, mailFormats: d.mailFormats || d.formats });
  const profBtn = (p) => `<button class="m-prof${(p || undefined) === cur ? ' on' : ''}" data-a="prof" data-id="${p ? esc(p.id) : ''}" title="${p ? esc(profileInfo(p)) : 'Einmaliges Meeting ohne Vorlage'}"><b>${p ? esc(profileName(p)) : 'Ohne Profil'}</b><small>${p ? esc(profileShort(p)) : 'einmaliges Meeting'}</small></button>`;
  openMeetings(`${meetHead('rec', 'Meeting aufnehmen', { extra: `<span class="m-tag dirty" id="m-dirty" title="Speichern übernimmt die Änderungen ins Profil, Abbrechen und ✕ verwerfen sie" hidden>● Änderungen nicht gespeichert</span><span class="m-tag" title="Gespeichert wird nur Text, keine Audiodaten">${ico('lock')} Erkennung lokal · nur Text</span>` })}
    <div class="m-cols">
      <nav class="m-rail"><div class="m-cap">Profile</div>${profBtn(null)}${profiles.map(profBtn).join('')}</nav>
      <div class="m-form">
        <section><div class="m-cap">Meeting${cur ? `<button class="m-link warn" data-a="prof-del" data-id="${esc(cur.id)}">Profil löschen</button>` : ''}</div>
          <label><span>Titel${cur ? ' <small>zugleich Name des Profils</small>' : ''}</span><input id="m-title" type="text" maxlength="120" value="${esc(d.title)}" placeholder="optional – sonst wählt ihn der Agent"></label>
          <div class="m-grid">
            <label><span>${ico('mic')} Dein Name <small>Mikrofon</small></span><input id="m-name-me" type="text" maxlength="80" value="${esc(d.names?.me || localStorage.getItem('termdeck.name.me') || '')}" placeholder="Ich"></label>
            <label><span>${ico('head')} Teilnehmer <small>Headset-Ton, mehrere mit Komma</small></span><input id="m-name-other" type="text" maxlength="160" list="m-others" value="${esc(d.names?.other || '')}" placeholder="Gegenüber">${othersList()}</label>
          </div>
        </section>
        <section><div class="m-cap">Protokoll danach automatisch <small>optional</small></div>
          <div class="m-cards">
            <div class="m-card"><div class="m-card-h">${ico('mail')} Per E-Mail senden</div>${mc.configured ? rcptField('m-mailto', d.mailTo, mc) + formatField('m-mail-formats', 'Anhänge', d.mailFormats || d.formats) : MAIL_MISSING}</div>
            <div class="m-card"><div class="m-card-h">${ico('folder')} Im Ordner speichern</div>${foldField('m-folders', d.folders)}${formatField('m-folder-formats', 'Dateien', d.folderFormats || d.formats)}</div>
          </div>
        </section>
        <p class="m-note">Aufgenommen werden dein Mikrofon und alles, was in Headset oder Lautsprecher zu hören ist. Das Protokoll schreibt der angemeldete Agent mit dem meisten freien Limit aus Gespräch und Agenten-Aktivität.</p>
      </div>
    </div>
    <div class="m-foot"><div class="m-status" id="mail-status"></div>
      <label class="m-check"><input id="m-consent" type="checkbox"> Alle Teilnehmer sind mit der Aufnahme einverstanden</label><span class="spacer"></span>
      <button class="m-btn" data-a="close">Abbrechen</button>
      ${cur ? '<button class="m-btn pri" data-a="prof-save" id="m-ok">OK</button>' : `<button class="m-btn" data-a="prof-save" title="Alle Angaben unter dem Titel als Profil speichern">${ico('plus')} Als Profil speichern</button>`}
      <button class="m-btn rec" data-a="start" id="m-start" disabled title="Erst die Einverständnis-Checkbox anhaken">${ico('rec')} Aufnahme starten</button></div>`, 'start');
  rcptRefresh.mc = mc; if (meetEl.querySelector('#m-mailto')) rcptRefresh(meetEl.querySelector('#m-mailto'));
  foldInit(meetEl.querySelector('#m-folders'));
  const consent = meetEl.querySelector('#m-consent');
  consent.onchange = () => { meetEl.querySelector('#m-start').disabled = !consent.checked; };
  meetEl.querySelector('#m-title').focus();
  // Vergleichsstand für „nicht gespeichert“ (bleibt bei einem Abstecher in die E-Mail-Einstellungen erhalten)
  await meetEl.querySelector('#m-folders')?.checks;
  if (meetView === view) { view.base = d.base || startSnapshot(); updateDirty(); }
}
function startSnapshot() {
  const list = (id, paths) => { const f = meetEl.querySelector(id); return f ? [...paths(f), f.querySelector('input').value.trim()].filter(Boolean) : null; };
  return JSON.stringify([...['#m-title', '#m-name-me', '#m-name-other'].map((x) => meetEl.querySelector(x).value.trim()),
    list('#m-mailto', rcptAddrs), list('#m-folders', foldPaths), readFormats('m-mail-formats'), readFormats('m-folder-formats')]);
}
function updateDirty() {
  const ok = meetEl.querySelector('#m-ok'); // nur bei ausgewähltem Profil
  if (!ok || !meetView?.base) return;
  const dirty = startSnapshot() !== meetView.base;
  meetEl.querySelector('#m-dirty').hidden = !dirty;
  ok.textContent = dirty ? 'Speichern' : 'OK';
  ok.title = dirty ? 'Änderungen im Profil speichern' : 'Schließen';
}
for (const ev of ['input', 'change']) meetEl.addEventListener(ev, () => updateDirty());
async function readStartForm() {
  const v = (id) => meetEl.querySelector(id).value.trim();
  const out = { profileId: meetView.profileId, title: v('#m-title'), names: { me: v('#m-name-me'), other: v('#m-name-other') }, folderFormats: readFormats('m-folder-formats'),
    // Ohne eingerichteten E-Mail-Versand gibt es die Felder nicht: Adressen und Formate aus dem Profil trotzdem behalten
    mailFormats: meetEl.querySelector('#m-mail-formats') ? readFormats('m-mail-formats') : meetView.mailFormats,
    mailTo: meetEl.querySelector('#m-mailto') ? readRcpt('m-mailto') : meetView.mailTo || '' };
  out.folders = await readFolders('m-folders');
  return out;
}
const profileName = (p) => p.title || p.name;
const profileShort = (p) => [p.mailTo && `${splitAddrs(p.mailTo).length} E-Mail`, p.folders?.length && `${p.folders.length} Ordner`].filter(Boolean).join(' · ') || 'ohne Versand';
const profileInfo = (p) => [p.title && `Titel: ${p.title}`, p.names?.other && `Teilnehmer: ${p.names.other}`, p.mailTo && `E-Mail: ${p.mailTo} (${formatNames(p.mailFormats || p.formats)})`,
  p.folders?.length && `Ordner: ${p.folders.join(', ')} (${formatNames(p.folderFormats || p.formats)})`].filter(Boolean).join('\n');
// Fehler im Formular anzeigen (Adressen, Ordner, Formate); true = Eingaben in Ordnung
function deliveryOk(mailId, foldId, formats, folders) {
  const bad = meetEl.querySelector(`#${foldId} .rcpt-chip.bad`);
  const err = meetEl.querySelector(`#${mailId} .rcpt-chip.bad`) ? 'Bitte die rot markierten E-Mail-Adressen korrigieren oder entfernen'
    : bad ? `${bad.title} – bitte korrigieren oder entfernen`
      : folders.length && !formats.length ? 'Zum Speichern im Ordner mindestens ein Dateiformat auswählen' : '';
  if (err) formError(err);
  return !err;
}
function formError(msg) { const st = meetEl.querySelector('#mail-status'); st.className = 'm-status err'; st.textContent = msg; st.scrollIntoView({ block: 'nearest' }); }

function showStopDialog() {
  meetView = { kind: 'stop' };
  openMeetings(`${meetHead('rec', meetState.pausedAt ? 'Aufnahme pausiert' : 'Meeting beenden?')}
    <div class="m-form"><div class="m-clock"><b id="m-clock">${fmtClock(recordedMs(meetState))}</b><span id="m-clock-n">${meetState.lines} Sätze erkannt</span></div><p class="m-note">Mit Protokoll: Der Agent erstellt es gleich danach. Ohne Protokoll: Nur das Transkript bleibt unter ☰ Protokolle, es wird nichts verschickt. Dort kannst du das Protokoll später erstellen oder das Meeting löschen.</p></div>
    <div class="m-foot"><span class="spacer"></span><button class="m-btn" data-a="pause">${meetState.pausedAt ? '▶ Fortsetzen' : '⏸ Pausieren'}</button><button class="m-btn" data-a="stop-only">Ohne Protokoll beenden</button><button class="m-btn rec" data-a="stop">Beenden &amp; Protokoll erstellen</button></div>`);
}

async function showMeetingList() {
  meetView = { kind: 'list' };
  const list = await deck.meetingsList();
  if (meetView?.kind !== 'list') return;
  const rec = meetState.recording || meetState.stopping;
  let html = meetHead('list', `Protokolle <small>${list.length}</small>`, { extra: `<button class="m-btn" data-a="mail-setup" title="SMTP-Server und Absendeadresse für den Versand der Protokolle">${ico('mail')} E-Mail-Versand</button>${rec ? '' : `<button class="m-btn rec" data-a="new">${ico('rec')} Neues Meeting</button>`}` });
  html += '<div class="m-list">' + (list.length ? list.map((m) => {
    const [label, cls] = meetStatus(m);
    const dur = fmtClock(meetDur(m));
    const agent = m.agent && (m.status === 'done' || m.status === 'summarizing') ? ` · ${AGENT_NAME[m.agent] || m.agent}${m.account ? ' (' + esc(m.account) + ')' : ''}` : '';
    const sub = `${fmtDate(m.startedAt)} · ${dur} · ${m.lines} Sätze${agent}${mailInfo(m)}${m.status === 'error' ? ' · ' + esc(m.error || '') : ''}`;
    const busy = ['recording', 'transcribing', 'summarizing'].includes(m.status);
    return `<div class="t-row m-row" data-id="${m.id}"><div class="m-date"><b>${new Date(m.startedAt).getDate()}</b>${new Date(m.startedAt).toLocaleDateString('de-DE', { month: 'short' }).replace('.', '')}</div><div class="t-info"><div class="t-main"><b>${esc(m.title || 'Meeting ohne Titel')}</b><span class="m-st ${cls}">${label}</span></div><div class="t-sub">${sub}</div></div>
      <div class="t-act">${['error', 'interrupted', 'recorded'].includes(m.status) ? `<button data-a="resum" data-id="${m.id}">Protokoll erstellen</button>` : ''}<button class="pri" data-a="view" data-id="${m.id}">Ansehen</button>${busy ? '' : `<button class="warn" data-a="del" data-id="${m.id}">Löschen</button>`}</div></div>`;
  }).join('') : '<div class="t-empty">Noch keine Meetings aufgenommen.</div>') + '</div>';
  openMeetings(html, true);
}

async function showMeeting(id, tab = 'protocol', refresh) {
  const d = await deck.meetingsGet(id);
  if (!d) return showMeetingList();
  if (refresh && meetView?.kind !== 'detail') return;
  const m = d.meta;
  if (!d.protocol && tab === 'protocol' && !refresh) tab = 'transcript';
  meetView = { kind: 'detail', id, tab };
  const [label, cls] = meetStatus(m);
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
  openMeetings(`<div class="m-head"><button class="m-btn" data-a="list">‹ Protokolle</button>
      <input class="m-name" value="${esc(m.title)}" placeholder="Meeting ohne Titel" data-id="${m.id}" title="Titel ändern"><span class="m-st ${cls}">${label}</span><button class="t-x" data-a="close">✕</button></div>
    <div class="m-meta">${fmtDate(m.startedAt)} · ${m.endedAt ? fmtClock(meetDur(m)) : 'läuft'}${m.agent ? ` · zusammengefasst von ${AGENT_NAME[m.agent] || m.agent}${m.account ? ' (' + esc(m.account) + ')' : ''}` : ''}${mailInfo(m)}</div>
    <div class="m-names" data-id="${m.id}"><label title="Dein Name (Mikrofon)">${ico('mic')} <input class="m-nm" data-sp="me" type="text" maxlength="80" value="${esc(m.names?.me || '')}" placeholder="Ich"></label>
      <label title="Teilnehmer (Headset-Ton)">${ico('head')} <input class="m-nm" data-sp="other" type="text" maxlength="160" list="m-others" value="${esc(m.names?.other || '')}" placeholder="Gegenüber"></label>${othersList()}
      <span class="m-nm-hint" hidden>Gespeichert${d.protocol && !busy ? ' – <button class="m-link" data-a="resum" data-id="' + m.id + '">Protokoll neu erstellen</button>, damit die Namen übernommen werden' : ''}</span></div>
    <div class="m-tabs">${tabs}<span class="spacer"></span>
      ${d.protocol ? `<button class="pri" data-a="send" data-id="${m.id}">${ico('send')} Senden / Speichern</button>` : ''}
      <button data-a="copy" data-id="${m.id}">Kopieren</button>
      ${busy ? '' : `<button data-a="resum" data-id="${m.id}" title="Protokoll mit dem Agenten mit dem meisten freien Limit erstellen">${d.protocol ? '↻ Neu erstellen' : 'Protokoll erstellen'}</button><button class="warn" data-a="del" data-id="${m.id}">Löschen</button>`}</div>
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
// ---------- Ordner und Dateiformate ----------
const FORMATS = [['pdf', 'PDF', 'PDF-Dokument'], ['md', 'MD', 'Markdown-Datei (.md)'], ['txt', 'TXT', 'Textdatei (.txt)']];
const formatNames = (l) => FORMATS.filter((f) => !l || l.includes(f[0])).map((f) => f[1]).join(', ') || 'ohne Dateien';
const lsList = (key, def = []) => { try { const l = JSON.parse(localStorage.getItem(key)); return Array.isArray(l) ? l : def; } catch { return def; } };
const MAIL_MISSING = '<span class="m-hint">E-Mail-Versand ist noch nicht eingerichtet – <button class="m-link" data-a="mail-setup">jetzt einrichten</button></span>';
const formatField = (id, label, formats) => `<div class="m-formats" id="${id}"><span>${label}</span>${FORMATS.map(([k, n, t]) => `<label class="m-fmt" title="${t}"><input type="checkbox" value="${k}"${!formats || formats.includes(k) ? ' checked' : ''}>${n}</label>`).join('')}</div>`;
const readFormats = (id) => [...meetEl.querySelectorAll(`#${id} input:checked`)].map((x) => x.value);
// Ordnerfeld: jeder Pfad ein Kästchen; auswählen oder eintippen (Enter). Der Hauptprozess prüft, ob es den Ordner gibt.
const shortPath = (p) => { const x = p.split('/').filter(Boolean); return p.length > 34 && x.length > 2 ? '…/' + x.slice(-2).join('/') : p; }; // das Ende sagt mehr als der Anfang; voller Pfad als Tooltip
const foldChip = (p) => `<span class="rcpt-chip fold-chip" data-path="${esc(p)}" title="${esc(p)}"><span>${esc(shortPath(p))}</span><button class="rcpt-x" data-a="fold-del" title="Entfernen">✕</button></span>`;
const foldField = (id, list) => `<div class="fold" id="${id}"><div class="rcpt-box">${(list || []).map(foldChip).join('')}<input class="fold-in" type="text" placeholder="/home/… oder ~/…" autocomplete="off" spellcheck="false"></div><button class="m-btn fold-pick" data-a="fold-pick">${ico('folder')} Ordner auswählen …</button><div class="rcpt-recent"></div></div>`;
const foldPaths = (f) => [...f.querySelectorAll('.fold-chip')].map((c) => c.dataset.path);
async function foldCheck(chip) {
  const r = await deck.checkFolder(chip.dataset.path);
  const f = chip.closest('.fold');
  if (!f) return; // inzwischen entfernt
  if (r.path !== chip.dataset.path && foldPaths(f).includes(r.path)) { chip.remove(); return; }
  chip.dataset.path = r.path; chip.firstElementChild.textContent = shortPath(r.path);
  chip.title = r.error || r.path; chip.classList.toggle('bad', !!r.error);
}
function foldInit(f) { f.checks = Promise.all([...f.querySelectorAll('.fold-chip')].map(foldCheck)); foldRefresh(f); }
function foldRefresh(f) {
  updateDirty();
  const have = foldPaths(f), rest = lsList('termdeck.folders.recent').filter((p) => !have.includes(p));
  f.querySelector('.rcpt-recent').innerHTML = rest.length ? 'Zuletzt: ' + rest.map((p) => `<button class="rcpt-add" data-a="fold-add" data-path="${esc(p)}" title="${esc(p)}">+ ${esc(shortPath(p))}</button>`).join('') : '';
  const st = meetEl.querySelector('#mail-status');
  if (st?.classList.contains('err')) { st.textContent = ''; st.className = 'm-status'; }
}
function foldAdd(f, p) {
  p = String(p || '').trim();
  if (p && !foldPaths(f).includes(p)) {
    const inp = f.querySelector('.fold-in');
    inp.insertAdjacentHTML('beforebegin', foldChip(p));
    f.checks = Promise.all([f.checks, foldCheck(inp.previousElementSibling)]);
  }
  foldRefresh(f);
}
function foldCommit(f) { const inp = f.querySelector('.fold-in'), v = inp.value; inp.value = ''; if (v.trim()) foldAdd(f, v); }
async function readFolders(id) { const f = meetEl.querySelector('#' + id); foldCommit(f); await f.checks; return foldPaths(f); }
function rememberFolders(list) {
  if (list.length) localStorage.setItem('termdeck.folders.recent', JSON.stringify([...new Set([...list, ...lsList('termdeck.folders.recent')])].slice(0, 6)));
}
const savedPaths = (s) => s.folders.map((f) => (s.day ? `${f.replace(/\/$/, '')}/${s.day}` : f)).join(', '); // mit Tagesordner
// Ergebnis einer Lieferung (E-Mail und/oder Ordner) als Meldung
function deliveredText(r) {
  const ok = [r.mail?.ok && `gesendet an ${r.mail.to}`, r.saved?.folders?.length && `gespeichert in ${savedPaths(r.saved)}`].filter(Boolean).join(' und ');
  return [ok && `Protokoll ${ok}`, r.error && `Fehler: ${r.error}`, !r.error && r.warn].filter(Boolean).join(' · ');
}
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
  updateDirty();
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
meetEl.addEventListener('focusout', (e) => { if (e.target.classList?.contains('rcpt-in') && e.target.value.trim()) rcptCommit(e.target.closest('.rcpt'));
  if (e.target.classList?.contains('fold-in') && e.target.value.trim()) foldCommit(e.target.closest('.fold'));
});
meetEl.addEventListener('paste', (e) => {
  if (!e.target.classList?.contains('rcpt-in')) return;
  const t = e.clipboardData.getData('text');
  if (/[,;\s]/.test(t.trim())) { e.preventDefault(); e.target.value += t; rcptCommit(e.target.closest('.rcpt')); }
});
meetEl.addEventListener('mousedown', (e) => { const box = e.target.closest('.rcpt-box'); if (box && e.target === box) { e.preventDefault(); box.querySelector('.rcpt-in, .fold-in').focus(); } });
const recentList = (mc) => `<datalist id="m-recent">${(mc.recent || []).map((r) => `<option value="${esc(r)}">`).join('')}</datalist>`;
function mailInfo(m) {
  const when = (t) => new Date(t).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  let out = '';
  if (m.mail) out += m.mail.ok ? ` · ✉ gesendet an ${esc(m.mail.to)} (${when(m.mail.at)})` : ` · <span class="m-err">✉ Versand fehlgeschlagen: ${esc(m.mail.error)}</span>`;
  else if (m.mailTo && m.status !== 'done') out += ` · wird danach an ${esc(m.mailTo)} gesendet`;
  if (m.saved) {
    if (m.saved.folders?.length) out += ` · 📁 gespeichert in ${esc(savedPaths(m.saved))} (${when(m.saved.at)})`;
    if (!m.saved.ok) out += ` · <span class="m-err">📁 Speichern fehlgeschlagen: ${esc(m.saved.error)}</span>`;
  } else if (m.folders?.length && m.status !== 'done') out += ` · wird danach in ${esc(m.folders.join(', '))} gespeichert`;
  return out;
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
  openMeetings(`${meetHead('mail', 'E-Mail-Versand einrichten', { back: '<button class="m-btn" data-a="mail-back">‹ Zurück</button>' })}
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
    </div>
    <div class="m-foot"><div class="m-status" id="mail-status"></div><span class="spacer"></span><button class="m-btn" data-a="mail-test" title="Schickt eine Test-E-Mail an die Absendeadresse">Test-E-Mail senden</button><button class="m-btn pri" data-a="mail-save">Speichern</button></div>`);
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
  if (r?.kind === 'start') return showStartDialog(r.draft);
  if (r?.kind === 'send') return showSendDialog(r.id);
  return showMeetingList();
}

async function showSendDialog(id) {
  const [d, mc] = await Promise.all([deck.meetingsGet(id), deck.mailConfig()]);
  if (!d) return showMeetingList();
  meetView = { kind: 'send', id };
  const m = d.meta;
  // Nur vorschlagen, was noch aussteht: schon belieferte Ordner weglassen; schlug nur das Speichern fehl, nicht erneut mailen
  const folders = (m.folders || []).filter((f) => !m.saved?.folders?.includes(f));
  const to = m.mail?.ok && m.saved && !m.saved.ok ? '' : m.mail?.to || m.mailTo || (m.folders?.length ? '' : localStorage.getItem('termdeck.mailto') || '');
  openMeetings(`${meetHead('send', 'Senden oder speichern', { back: `<button class="m-btn" data-a="view" data-id="${id}">‹ Zurück</button>` })}
    <div class="m-form"><div class="m-cards">
      <div class="m-card"><div class="m-card-h">${ico('mail')} Per E-Mail senden</div>${mc.configured ? `${rcptField('s-to', to, mc)}${formatField('s-mail-formats', 'Anhänge', m.mailFormats || m.formats)}
        <label>Betreff<input id="s-subject" type="text" value="${esc('Protokoll: ' + (m.title || 'Meeting'))}"></label>
        <p class="m-note">Von ${esc((m.names?.me || mc.fromName) ? `${m.names?.me || mc.fromName} <${mc.from}>` : mc.from)} · <button class="m-link" data-a="mail-setup">ändern</button>${m.names?.me ? '' : '<br>Trage im Meeting deinen Namen ein, dann steht er als Absender und im Gruß.'}<br>Das Protokoll steht immer auch formatiert in der E-Mail.</p>` : MAIL_MISSING}</div>
      <div class="m-card"><div class="m-card-h">${ico('folder')} Im Ordner speichern</div>${foldField('s-folders', folders)}${formatField('s-folder-formats', 'Dateien', m.folderFormats || m.formats)}
        <p class="m-note">Abgelegt wird im Unterordner mit dem Datum des Meetings (${id.slice(0, 10)}). Vorhandene Dateien werden nie überschrieben.</p></div>
    </div></div>
    <div class="m-foot"><div class="m-status" id="mail-status"></div><span class="spacer"></span><button class="m-btn" data-a="view" data-id="${id}">Abbrechen</button><button class="m-btn pri" data-a="send-go" data-id="${id}">${ico('send')} Senden / Speichern</button></div>`, 'send');
  rcptRefresh.mc = mc; if (mc.configured) rcptRefresh(meetEl.querySelector('#s-to'));
  foldInit(meetEl.querySelector('#s-folders'));
  meetEl.querySelector('.rcpt-in, .fold-in').focus();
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
  if (a === 'mail-setup') { const from = meetView; if (from.kind === 'start') from.draft = { ...await readStartForm(), base: from.profileId ? from.base : null }; return showMailSetup(from); }
  if (a === 'prof') {
    if (!id) return showStartDialog();
    const p = (await deck.profilesList()).find((x) => x.id === id);
    return showStartDialog(p && { ...p, title: profileName(p), profileId: p.id });
  }
  if (a === 'prof-save') {
    const d = await readStartForm();
    if (d.profileId && meetView.base === startSnapshot()) return closeMeetings(); // nichts geändert
    if (!d.title) { formError('Bitte einen Titel eingeben – er ist zugleich der Name des Profils'); meetEl.querySelector('#m-title').focus(); return; }
    if (!deliveryOk('m-mailto', 'm-folders', d.folderFormats, d.folders)) return;
    const r = await deck.profilesSave({ ...d, id: d.profileId });
    if (!r.ok) return formError(r.error);
    rememberFolders(r.profile.folders);
    flash(`Profil „${r.profile.name}“ gespeichert`);
    // Fenster bleibt offen: Leiste und Vergleichsstand erneuern, aus „Speichern“ wird wieder „OK“
    const consent = meetEl.querySelector('#m-consent')?.checked;
    await showStartDialog({ ...r.profile, profileId: r.profile.id });
    const box = meetEl.querySelector('#m-consent');
    if (consent && box) { box.checked = true; box.onchange(); }
    return;
  }
  if (a === 'prof-del') {
    if (!b.classList.contains('confirm')) { b.classList.add('confirm'); b.textContent = 'Wirklich löschen?'; setTimeout(() => { if (b.isConnected) { b.classList.remove('confirm'); b.textContent = 'Profil löschen'; } }, 4000); return; }
    const r = await deck.profilesDelete(id);
    if (!r.ok) return formError(r.error);
    flash('Profil gelöscht'); return showStartDialog();
  }
  if (a === 'fold-del') { const f = b.closest('.fold'); b.closest('.fold-chip').remove(); foldRefresh(f); return; }
  if (a === 'fold-add') return foldAdd(b.closest('.fold'), b.dataset.path);
  if (a === 'fold-pick') { const f = b.closest('.fold'), p = await deck.pickFolder(); if (p && f.isConnected) foldAdd(f, p); return; }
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
    const to = readRcpt('s-to'), subject = meetEl.querySelector('#s-subject')?.value, mailFormats = readFormats('s-mail-formats'), folderFormats = readFormats('s-folder-formats');
    b.disabled = true;
    const folders = await readFolders('s-folders');
    if (!to && !folders.length) { b.disabled = false; return formError('Bitte mindestens eine E-Mail-Adresse oder einen Ordner angeben'); }
    if (!deliveryOk('s-to', 's-folders', folderFormats, folders)) { b.disabled = false; return; }
    const old = b.innerHTML; b.textContent = 'Bitte warten …';
    const r = await deck.meetingsSend(id, { to, subject, folders, mailFormats, folderFormats });
    rememberFolders(r.saved?.folders || []);
    if (!b.isConnected) return flash(deliveredText(r));
    if (!r.ok) {
      b.disabled = false; b.innerHTML = old;
      // Was geklappt hat, aus dem Formular nehmen – ein neuer Versuch liefert es sonst doppelt
      const f = meetEl.querySelector('#s-folders');
      for (const c of f.querySelectorAll('.fold-chip')) if (r.saved?.folders?.includes(c.dataset.path)) c.remove();
      foldRefresh(f);
      if (r.mail?.ok) { const t = meetEl.querySelector('#s-to'); t.querySelectorAll('.rcpt-chip').forEach((c) => c.remove()); rcptRefresh(t); }
      return formError(deliveredText(r));
    }
    flash(deliveredText(r));
    return showMeeting(id, 'protocol');
  }
  if (a === 'start') {
    b.disabled = true;
    const d = await readStartForm();
    if (!deliveryOk('m-mailto', 'm-folders', d.folderFormats, d.folders)) { b.disabled = false; return; }
    const hasMail = !!meetEl.querySelector('#m-mailto');
    const r = await deck.meetingStart({ title: d.title, mailTo: hasMail ? d.mailTo : '', names: d.names, folders: d.folders, mailFormats: d.mailFormats, folderFormats: d.folderFormats });
    if (!r.ok) { formError(r.error); b.disabled = false; return; }
    rememberNames(d.names); rememberFolders(d.folders);
    // Vorgaben fürs nächste Mal nur ohne Profil merken – sonst landen Empfänger eines Profils im nächsten Meeting ohne Profil
    if (!d.profileId) {
      if (hasMail) { localStorage.setItem('termdeck.mailto', d.mailTo); localStorage.setItem('termdeck.formats.mail', JSON.stringify(d.mailFormats)); }
      localStorage.setItem('termdeck.folders', JSON.stringify(d.folders));
      localStorage.setItem('termdeck.formats.folder', JSON.stringify(d.folderFormats));
    }
    closeMeetings(); flash('Meeting wird aufgenommen – ⏺ oben beendet die Aufnahme');
    return;
  }
  if (a === 'pause') { closeMeetings(); return toggleMeetPause(); }
  if (a === 'stop-only') { closeMeetings(); deck.meetingStop({ protocol: false }); flash('Aufnahme beendet – ohne Protokoll, das Transkript liegt unter ☰ Protokolle'); return; }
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
  if (e.target.classList.contains('fold-in')) {
    const f = e.target.closest('.fold');
    if (e.key === 'Enter') { e.preventDefault(); foldCommit(f); } else if (e.key === 'Backspace' && !e.target.value) { const c = f.querySelectorAll('.fold-chip'); if (c.length) { c[c.length - 1].remove(); foldRefresh(f); } }
    return;
  }
  if (e.key === 'Enter' && e.target.id === 'm-title') meetEl.querySelector('#m-start:not(:disabled)')?.click();
  if (e.key === 'Enter' && e.target.id === 's-subject') meetEl.querySelector('[data-a="send-go"]')?.click();
  if (e.key === 'Enter' && e.target.classList.contains('m-name')) e.target.blur();
});
window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && meetEl.style.display === 'flex') { e.stopPropagation(); closeMeetings(); } }, true);
setInterval(() => {
  if (!meetState.recording) return;
  renderMeetBtn();
  const c = document.getElementById('m-clock');
  if (c) { c.textContent = fmtClock(recordedMs(meetState)); document.getElementById('m-clock-n').textContent = `${meetState.lines} Sätze erkannt`; }
}, 1000);

// Schieber in Umschaltern: folgt dem gewählten Eintrag, auch wenn sich Breiten ändern
function glide(el) {
  if (!el || el._glide) return; el._glide = true;
  const f = () => { const o = el.querySelector('.on'); if (!o?.offsetWidth) return; el.style.setProperty('--gx', o.offsetLeft + 'px'); el.style.setProperty('--gw', o.offsetWidth + 'px'); };
  new MutationObserver(f).observe(el, { subtree: true, attributes: true, attributeFilter: ['class', 'hidden'] }); const r = new ResizeObserver(f); r.observe(el); for (const b of el.children) r.observe(b); f();
}
glide(document.querySelector('.view-switch'));

// ---------- Hinweise beim Überfahren: aus jedem title wird ein gestalteter Hinweis, Tastenkürzel stehen als Taste daneben ----------
{
  const tip = Object.assign(document.createElement('div'), { id: 'tip', popover: 'manual' }); document.body.append(tip);
  let on = null, timer = 0, last = 0;
  const hide = () => { clearTimeout(timer); if (!on) return; if (tip.matches(':popover-open')) { last = Date.now(); tip.hidePopover(); } if (!on.title) on.title = on._tip; on = null; };
  document.addEventListener('pointerover', (e) => {
    const b = e.target.closest?.('[title]') || (on?.contains(e.target) ? on : null); if (b === on) return; hide(); if (!b?.title || e.pointerType === 'touch' || document.querySelector('.dragging')) return;
    on = b; b._tip = b.title; if (!b.textContent.trim() && !b.ariaLabel) b.ariaLabel = b.title; b.removeAttribute('title');
    timer = setTimeout(() => { if (on !== b || !b.isConnected || document.querySelector('.dragging')) return hide(); const m = /^(.*?)\s*\(((?:Strg|Alt|Taste |Esc|F\d|Enter)[^)]*)\)$/s.exec(b._tip); tip.textContent = m ? m[1] : b._tip; if (m) tip.append(Object.assign(document.createElement('kbd'), { textContent: keyName(m[2].replace('Taste ', '')) })); tip.showPopover(); const q = b.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight; // feste Stelle unter dem Knopf: blendet nur ein, bewegt sich nie
      tip.style.left = Math.round(Math.max(8, Math.min(innerWidth - w - 8, q.left + q.width / 2 - w / 2))) + 'px'; tip.style.top = Math.round(q.bottom + 8 + h > innerHeight ? Math.max(8, q.top - h - 8) : q.bottom + 8) + 'px'; }, Date.now() - last < 400 ? 120 : 600);
  });
  for (const t of ['pointerdown', 'keydown', 'wheel', 'blur']) window.addEventListener(t, hide, true);
}
// Obere Leiste: nimmt sich so viel zurück, wie nötig ist, damit rechts nie etwas aus dem Fenster ragt (Limits, Meldungen und Fensterbreite wechseln)
{ const bar = document.getElementById('bar'), last = document.getElementById('btn-full'); let due = 0;
  const fit = () => { clearTimeout(due); due = 0; for (const e of [bar, document.body, document.documentElement]) if (e.scrollLeft) e.scrollLeft = 0; /* beim Tabben seitlich gerutscht */ delete bar.dataset.eng; delete bar.dataset.kurz; delete bar.dataset.dicht; delete bar.dataset.nurbild; delete bar.dataset.reiter; delete bar.dataset.allebild; for (const [i, w, k, z, d] of [[0, 1], [0, 1, 1], [0, 1, 1, 0, 1], [1, 1], [2, 1], [3, 1], [3, 0], [3, 0, 0, 1], [4, 0], [5, 0], [6, 0]]) { bar.dataset.fit = i; bar.dataset.you = w; if (k) bar.dataset.kurz = 1; if (d) bar.dataset.dicht = 1; /* erst rücken alle etwas zusammen, dann fallen Wörter weg */ if (z) bar.dataset.reiter = 1; /* Reiter außer dem gewählten nur als Zeichen */ /* zuerst entfällt nur „schalten“ */ /* „Für dich“ behält sein Wort, bis alles andere kurz ist */ if (last.getBoundingClientRect().right - bar.getBoundingClientRect().left <= bar.clientWidth - 6) return; } bar.dataset.eng = '1'; if (last.getBoundingClientRect().right - bar.getBoundingClientRect().left > bar.clientWidth - 6) { bar.dataset.eng = '2'; const eng = () => document.getElementById('btn-mute').getBoundingClientRect().right - bar.getBoundingClientRect().left > bar.clientWidth - 4; for (const k of ['1', '2']) if (eng()) bar.dataset.nurbild = k; if (eng()) bar.dataset.eng = '3'; if (eng()) bar.dataset.allebild = 1; } /* sehr schmal: „Für dich“ und „stumm“ bleiben, Seltenes tritt zurück */ };
  const soon = () => { if (!due) due = setTimeout(fit, 16); };
  if (!SINGLE) { window.addEventListener('resize', fit); bar.addEventListener('transitionend', soon); new ResizeObserver(soon).observe(bar); new MutationObserver(soon).observe(bar, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'class'] }); document.fonts?.ready.then(soon); soon(); } }
