// TARVI – Sprachausgabe über Fish Audio (freiwillig). Die Stimmen liegen als kurze Hörproben bei (assets/stimmen), eigene in ~/.local/share/termdeck/stimmen,
// und werden mit jeder Anfrage mitgeschickt; im Fish-Konto muss nichts angelegt werden.
const fs = require('fs');
const path = require('./pfad.js');
const os = require('os');
const klang = require('./klang.js'), studio = require('./studio.js');

const MODEL = 's3-pro-free'; // das kostenlose Modell, für alles, auch am Telefon. Ein Ausweichen auf ein bezahltes gibt es nicht
const home = (p) => String(p || '').replace(/^~(?=\/|$)/, path.home());

// Kleinster MessagePack-Schreiber: Fish nimmt Hörproben nur binär an
function pack(o) {
  if (Array.isArray(o)) return Buffer.concat([Buffer.from([0x90 | o.length]), ...o.map(pack)]);
  if (Buffer.isBuffer(o)) { const h = Buffer.alloc(5); h[0] = 0xc6; h.writeUInt32BE(o.length, 1); return Buffer.concat([h, o]); }
  if (typeof o === 'number') { const b = Buffer.alloc(5); b[0] = 0xce; b.writeUInt32BE(o, 1); return b; } // nur ganze Zahlen
  if (typeof o === 'object') { const e = Object.entries(o); return Buffer.concat([Buffer.from([0x80 | e.length]), ...e.flatMap(([k, v]) => [pack(k), pack(v)])]); }
  const s = Buffer.from(String(o)), h = Buffer.alloc(5); h[0] = 0xdb; h.writeUInt32BE(s.length, 1); return Buffer.concat([h, s]);
}
// Gleich laut für alle Stimmen: 16-Bit-WAV auf einen festen Pegel bringen, ohne zu übersteuern
function level(wav, target = 0.085) {
  if (wav.length < 48 || wav.toString('latin1', 0, 4) !== 'RIFF') return wav;
  let p = 12; while (p + 8 < wav.length && wav.toString('latin1', p, p + 4) !== 'data') p += 8 + wav.readUInt32LE(p + 4);
  p += 8; if (p >= wav.length || wav.readUInt16LE(34) !== 16) return wav;
  const out = Buffer.from(wav), n = (out.length - p) >> 1; let sum = 0, cnt = 0, peak = 1;
  for (let i = 0; i < n; i++) { const v = out.readInt16LE(p + i * 2); if (Math.abs(v) > 300) { sum += v * v; cnt++; } if (Math.abs(v) > peak) peak = Math.abs(v); }
  if (!cnt) return wav;
  const g = Math.min((target * 32768) / Math.sqrt(sum / cnt), 31000 / peak, 6);
  for (let i = 0; i < n; i++) out.writeInt16LE(Math.round(out.readInt16LE(p + i * 2) * g), p + i * 2);
  // Gestreamte WAV-Dateien nennen keine echte Länge
  out.writeUInt32LE(out.length - 8, 4); out.writeUInt32LE(out.length - p, p - 4);
  return out;
}

module.exports = function fish({ dir, config, usageFile }) {
  const libs = process.env.TERMDECK_STIMMEN ? [process.env.TERMDECK_STIMMEN] : [path.join(__dirname, 'assets', 'stimmen'), path.join(path.home(), '.local', 'share', 'termdeck', 'stimmen')]; // eigene kommen dazu, die mitgelieferten bleiben aktuell
  let voices = null, bad = 0, why = '';
  const cache = new Map(), refs = new Map();
  const list = () => { if (!voices) { voices = []; for (const d of libs) try { for (const v of JSON.parse(fs.readFileSync(path.join(d, 'stimmen.json'), 'utf8'))) { const at = v.id && path.join(d, path.basename(v.file)); if (at && !voices.some((x) => x.id === v.id) && fs.existsSync(at)) voices.push({ ...v, at }); } } catch {} } return voices; };
  const find = (id) => list().find((v) => v.id === id);
  const sample = (id) => { const v = find(id); if (!v) return null; if (!refs.has(id)) refs.set(id, fs.readFileSync(v.at)); return refs.get(id); };
  function key() {
    const c = config() || {}; if (c.key) return c.key;
    try { const l = fs.readFileSync(home(c.keyFile), 'utf8').split('\n').find((x) => x.startsWith('FISH_API_KEY=')); return l ? l.slice(13).trim().replace(/^["']|["']$/g, '') : ''; } catch { return ''; }
  }
  // Neuer Schlüssel: vor dem Speichern prüfen. Ein leerer Sprechauftrag kostet nichts; ist der Schlüssel gültig, bemängelt Fish nur den fehlenden Text (400)
  async function check(k) {
    try {
      const r = await fetch((config()?.url || 'https://api.fish.audio') + '/v1/tts', { method: 'POST', headers: { Authorization: `Bearer ${k}`, 'Content-Type': 'application/msgpack', model: MODEL }, body: pack({ text: '', format: 'wav' }), signal: AbortSignal.timeout(12000) });
      if (r.ok || r.status === 400) { bad = 0; why = ''; return null; }
      return { 401: 'Diesen Schlüssel kennt Fish Audio nicht.', 402: 'Der Schlüssel stimmt, aber Fish Audio verlangt gerade Guthaben, auch für die kostenlose Fassung.', 403: 'Mit diesem Schlüssel darf nicht gesprochen werden. Leg bei Fish Audio einen ohne Einschränkung an.' }[r.status] || `Fish Audio antwortet mit Fehler ${r.status}. Versuch es gleich noch einmal.`;
    } catch { return 'Fish Audio ist gerade nicht erreichbar.'; }
  }
  const ready = () => !!key() && list().length > 0;
  const leitung = (id) => { const v = find(id) || list()[0], k = key(); return v && k && Date.now() >= bad ? { key: k, audio: sample(v.id), text: v.text } : null; }; // für das Live-Gespräch
  const month = () => new Date().toISOString().slice(0, 7);
  const usage = () => { try { const u = JSON.parse(fs.readFileSync(usageFile, 'utf8')); if (u.month === month()) return u; } catch {} return { month: month(), bytes: 0 }; }; // bytes: alles im Monat, free: davon kostenlos
  function count(n) { const u = usage(); u.bytes += n; u.free = (u.free || 0) + n; try { fs.writeFileSync(usageFile, JSON.stringify(u)); } catch {} }

  // Die kostenlose Fassung braucht zeitweise 40 Sekunden je Anfrage, egal wie viele zugleich laufen: also mehrere Sätze nebeneinander, aber immer mit Abstand zur Grenze, die Fish nennt
  let act = 0, most = 4, took = 0; const line = [], slot = () => new Promise((ok) => (act < most ? (act++, ok()) : line.push(ok))), free = () => { const n = line.shift(); if (n) n(); else act--; };
  async function say(text, id) { await slot(); const t0 = Date.now(); try { for (let i = 0; i < 4 && Date.now() - t0 < 90000; i++) { if (i) await new Promise((ok) => setTimeout(ok, [0, 600, 1500, 3000][i])); const w = await once(text, id); if (w || Date.now() < bad || !key()) return w; } return null; } finally { free(); } }
  async function once(text, id) {
    const v = find(id) || list()[0], k = key();
    if (!v || !k || Date.now() < bad) return null;
    const ck = v.id + '|' + text;
    if (cache.has(ck)) { const w = cache.get(ck); cache.delete(ck); cache.set(ck, w); return w; }
    try {
      const t0 = Date.now(), r = await fetch((config().url || 'https://api.fish.audio') + '/v1/tts', {
        method: 'POST', signal: AbortSignal.timeout(100000), headers: { Authorization: `Bearer ${k}`, 'Content-Type': 'application/msgpack', model: MODEL },
        body: pack({ text, references: [{ audio: sample(v.id), text: v.text }], format: 'wav', sample_rate: 44100, language: 'de', latency: 'balanced' }) });
      const lim = +r.headers.get('ratelimit-limit-concurrency'); if (lim > 0) most = Math.max(1, Math.min(6, lim - 1)); took = Date.now() - t0;
      if (!r.ok) { why = { 401: 'Schlüssel ungültig', 402: 'Kostenlose Fassung abgelehnt', 429: 'Grenze der kostenlosen Nutzung erreicht' }[r.status] || `Fehler ${r.status}`; if ([401, 402, 403].includes(r.status)) bad = Date.now() + 60000; return null; } // alles andere wird gleich noch einmal versucht
      let w = level(await studio.fern(level(Buffer.from(await r.arrayBuffer())))); if (w.length < 2000) return null; if (v.klang) w = level(klang(w, v.klang)); // erst reinigen, dann Klangfarbe, immer gleich laut
      why = ''; count(Buffer.byteLength(text)); cache.set(ck, w); if (cache.size > 80) cache.delete(cache.keys().next().value);
      return w;
    } catch { why = 'nicht erreichbar'; return null; }
  }
  const hear = (id) => { const v = find(id), w = sample(id); return v?.klang && w ? klang(w, v.klang) : w; };
  return { say, ready, check, leitung, sample: hear, key, voices: () => list().map(({ id, name, sex, note, group, stil, ok }) => ({ id, name, sex, note, ...(group ? { group, stil, ok } : {}) })), status: () => ({ ready: ready(), took, key: !!key(), error: why, bytes: usage().bytes, free: usage().free || 0 }) };
};
module.exports.pack = pack; module.exports.MODEL = MODEL; module.exports.level = level;
