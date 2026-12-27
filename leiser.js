// termdeck – Spricht ein Agent, werden Musik und Videos anderer Programme sanft leiser und danach wieder normal (PipeWire).
// Verändert wird nur softVolumes: eine flüchtige Stellgröße neben dem Lautstärkeregler. Regler und gespeicherte Lautstärken bleiben, wie sie sind.
const { execFile, execFileSync } = require('child_process'), fs = require('fs');
const LOW = 0.18, CALL = 0.35, HUSH = { stumm: 0.0005, kaum: 0.004, leicht: 0.012, deutlich: 0.04 }; // Agent spricht: etwa -15 dB, noch da, aber klar im Hintergrund. Du sprichst: einstellbar, üblich etwa -38 dB, leicht zu hören
const run = (c, a) => new Promise((ok) => execFile(c, a, { maxBuffer: 3e7, timeout: 4000 }, (e, o) => ok(e ? null : String(o))));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Welche Tonströme gemeint sind: alles, was gerade etwas abspielt, außer TermDeck selbst. Programme mit offenem Mikrofon (call) können ein Anruf sein oder ein Browser, in dem nebenher ein Film läuft:
// Sie treten nur zurück, wenn ein Agent spricht, und nicht ganz so weit. Sprichst du selbst, bleiben sie, wie sie sind
function pick(dump, own = new Set(), only = null) {
  const n = dump.filter((x) => x.type === 'PipeWire:Interface:Node').map((x) => ({ id: x.id, p: x.info?.props || {}, v: x.info?.params?.Props?.[0] || {} }));
  const who = (p) => String(p['application.process.id'] || p['client.id'] || ''), mic = new Set(n.filter((x) => x.p['media.class'] === 'Stream/Input/Audio' && !x.p['stream.capture.sink'] && !x.p['stream.monitor']).map((x) => who(x.p)).filter(Boolean));
  return n.filter((x) => x.p['media.class'] === 'Stream/Output/Audio' && x.v.channelVolumes?.length && (only ? x.p['node.name'] === only : !own.has(who(x.p)) && !/^termdeck/.test(x.p['node.name'] || ''))).map((x) => ({ id: x.id, serial: x.p['object.serial'], ch: x.v.channelVolumes, call: mic.has(who(x.p)) }));
}
const args = (s, lv) => ['s', String(s.id), 'Props', `{ softVolumes: [ ${s.ch.map((c) => (c * lv).toFixed(5)).join(', ')} ] }`];
module.exports = function leiser({ file, ownPids = () => [], enabled = () => true, soft = () => 'leicht', only = process.env.TERMDECK_DUCK_ONLY || null }) {
  let lv = 1, cv = 1, goal = 1, seq = 0, lease = 0, poll = 0, touched = new Map(), busy = null;
  const list = async () => { try { return pick(JSON.parse(await run('pw-dump', [])), new Set(ownPids().map(String)), only); } catch { return []; } };
  const put = (l) => Promise.all(l.map((s) => run('pw-cli', args(s, s.call ? cv : lv))));
  const note = () => { try { if (touched.size) fs.writeFileSync(file, JSON.stringify([...touched.values()])); else fs.rmSync(file, { force: true }); } catch {} };
  const mark = (l) => { let c = false; for (const s of l) if (touched.get(s.serial)?.ch.join() !== s.ch.join()) { touched.set(s.serial, s); c = true; } if (c) note(); };
  async function fade(to, ms) {
    goal = to; const g = ++seq, from = lv, cf = cv, ct = to === LOW ? CALL : 1; let l = await list(); if (g !== seq) return;
    if (to < 1) mark(l); else l = l.filter((s) => touched.has(s.serial)); // zurück nur, was auch leiser gestellt wurde
    const n = l.length ? Math.max(1, Math.round(ms / 45)) : 1;
    for (let i = 1; i <= n; i++) { const t = Date.now(); lv = from * Math.pow(to / from, i / n); cv = cf * Math.pow(ct / cf, i / n); await put(l); if (g !== seq) return; if (i < n) await sleep(Math.max(0, 45 - (Date.now() - t))); }
    lv = to; cv = ct; if (to === 1) { touched.clear(); note(); }
  }
  async function watch() { if (goal === 1 || busy) return; busy = 1; const g = seq, l = await list(); if (g === seq && goal < 1 && lv === goal) { mark(l); await put(l); } busy = null; } // neues Lied, neues Video, Regler bewegt
  function on(ms = 8000, hush = false) { // gilt nur auf Zeit: Fällt das Fenster aus, wird es von selbst wieder laut
    if (!enabled()) return Promise.resolve(false);
    clearTimeout(lease); lease = setTimeout(off, Math.min(180000, Math.max(1000, +ms || 8000)));
    const want = hush ? HUSH[soft()] || HUSH.leicht : LOW; if (goal === want) return Promise.resolve(true); clearInterval(poll); poll = setInterval(watch, 700); return fade(want, goal < want ? 500 : 230).then(() => true);
  }
  function off() { clearTimeout(lease); clearInterval(poll); return goal === 1 ? Promise.resolve() : fade(1, 800); }
  function stop() { // beim Beenden sofort und verlässlich
    clearTimeout(lease); clearInterval(poll); seq++; lv = cv = goal = 1; if (!touched.size) return; const now = (() => { try { return pick(JSON.parse(execFileSync('pw-dump', [], { maxBuffer: 3e7, timeout: 2000 })), new Set(), only); } catch { return []; } })();
    for (const s of now) if (touched.has(s.serial)) try { execFileSync('pw-cli', args(s, 1), { timeout: 1000, stdio: 'ignore' }); } catch {} touched.clear(); note();
  }
  // Nach einem Absturz: was damals leise blieb, wieder normal stellen
  async function heal() { let old; try { old = new Set(JSON.parse(fs.readFileSync(file, 'utf8')).map((s) => s.serial)); } catch { return; } const l = (await list()).filter((s) => old.has(s.serial)); await Promise.all(l.map((s) => run('pw-cli', args(s, 1)))); if (goal === 1) try { fs.rmSync(file, { force: true }); } catch {} }
  return { on, off, stop, heal, level: () => lv, _crash() { clearTimeout(lease); clearInterval(poll); seq++; } };
};
module.exports.pick = pick;
