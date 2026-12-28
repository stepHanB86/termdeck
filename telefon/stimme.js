// termdeck – die eigenen Stimmen am Telefon: eine offene Leitung zu Fish Audio, Text geht hinein, während die Antwort noch entsteht,
// Sprache kommt als 8-kHz-Ton heraus. Zwischen den Antworten bleibt die Leitung stehen, das spart den Aufbau.
const { pack, MODEL } = require('../fish.js'), URL_ = process.env.TERMDECK_FISH_LIVE || 'wss://api.fish.audio/v1/tts/live';
function unpack(b) {
  let at = 0; const take = (n) => { if (at + n > b.length) throw new Error('msgpack'); at += n; return b.subarray(at - n, at); }, num = (n) => take(n).readUIntBE(0, Math.min(n, 6));
  const map = (n, d) => { const o = {}; while (n--) { const k = read(d); if (k !== '__proto__') o[k] = read(d); else read(d); } return o; }, list = (n, d) => Array.from({ length: n }, () => read(d));
  const read = (d = 0) => {
    if (++d > 8) throw new Error('msgpack'); const t = take(1)[0]; if (t < 0x80) return t; if (t >= 0xe0) return t - 256; if (t < 0x90) return map(t & 15, d); if (t < 0xa0) return list(t & 15, d); if (t < 0xc0) return take(t & 31).toString();
    if (t === 0xc0) return null; if (t === 0xc2 || t === 0xc3) return t === 0xc3; if (t >= 0xc4 && t <= 0xc6) return take(num(1 << (t - 0xc4))); if (t === 0xca) return take(4).readFloatBE(); if (t === 0xcb) return take(8).readDoubleBE();
    if (t >= 0xcc && t <= 0xce) return num(1 << (t - 0xcc)); if (t === 0xcf) return Number(take(8).readBigUInt64BE()); if (t === 0xd0) return take(1).readInt8(); if (t === 0xd1) return take(2).readInt16BE(); if (t === 0xd2) return take(4).readInt32BE(); if (t === 0xd3) return Number(take(8).readBigInt64BE());
    if (t >= 0xd9 && t <= 0xdb) return take(num(1 << (t - 0xd9))).toString(); if (t === 0xdc) return list(num(2), d); if (t === 0xde) return map(num(2), d); throw new Error('msgpack');
  }; return read();
}
// play(pcm) bekommt den Ton, fail(text) alles, was bei einer Störung noch nicht zu hören war
function speaker({ key, text, audio, play, fail, rate = 8000 }) {
  let ws = null, wait = [], turn = null, rest = Buffer.alloc(0), guard = 0;
  const send = (o) => { const d = pack(o); if (ws?.readyState === 1) ws.send(d); else wait.push(d); };
  function lost() { const t = turn; turn = null; ws = null; wait = []; rest = Buffer.alloc(0); clearTimeout(guard); if (t) fail(t.heard ? '' : t.said.join(' ')); }
  const watch = () => { clearTimeout(guard); guard = setTimeout(() => { const s = ws; lost(); try { s?.close(); } catch {} }, 8000); };
  function open() {
    if (ws) return; const s = ws = new WebSocket(URL_, { headers: { Authorization: 'Bearer ' + key, model: MODEL } }); s.binaryType = 'arraybuffer'; s.onopen = () => { if (s === ws) for (const d of wait.splice(0)) s.send(d); }; s.onerror = () => {}; s.onclose = () => { if (s === ws) lost(); };
    s.onmessage = (e) => { if (s !== ws || !turn) return; let m; try { m = unpack(Buffer.from(e.data)); } catch { return; } if (m.event === 'audio' && m.audio?.length) { turn.heard = true; watch(); const b = Buffer.concat([rest, m.audio]), n = b.length & ~1; rest = b.subarray(n); if (n) play(b.subarray(0, n)); } else if (m.event === 'finish') { if (m.reason === 'error') { ws = null; const t = turn; turn = null; try { s.close(); } catch {} clearTimeout(guard); fail(t.heard ? '' : t.said.join(' ')); return; } clearTimeout(guard); turn = null; rest = Buffer.alloc(0); } };
  }
  function drop() { clearTimeout(guard); turn = null; wait = []; rest = Buffer.alloc(0); const s = ws; ws = null; try { s?.close(); } catch {} }
  return { warm: open, busy: () => !!turn, drop,
    say(t) { t = String(t).trim(); if (!t) return; if (turn?.over) drop(); open(); if (!turn) { turn = { said: [], heard: false }; send({ event: 'start', request: { text: '', references: [{ audio, text }], format: 'pcm', sample_rate: rate, latency: 'low', language: 'de' } }); watch(); } turn.said.push(t); send({ event: 'text', text: t + ' ' }); send({ event: 'flush' }); },
    end() { if (turn && !turn.over) { turn.over = true; send({ event: 'stop' }); } } };
}
module.exports = { speaker, unpack, pack };
