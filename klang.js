// termdeck – Klangfarbe für künstliche Stimmen. Die Sprache bleibt klar, es kommt nur ein Hauch Technik oder Raum dazu.
// echo: [ms, Rückkopplung, Anteil], schweben: [ms, Tiefe ms, Hz, Anteil], ring: [Hz, Anteil], aus: Nachklang in ms
const ART = {
  glas: { echo: [[7.3, 0.18, 0.3], [11.9, 0.1, 0.18]], schweben: [6, 0.7, 0.35, 0.22], aus: 80 },
  schimmer: { schweben: [11, 2.2, 0.55, 0.42], echo: [[23, 0.22, 0.14]], aus: 120 },
  hall: { schweben: [14, 2.6, 0.4, 0.3], echo: [[41.3, 0.52, 0.17], [53.9, 0.5, 0.15], [67.1, 0.48, 0.13]], aus: 700 },
  tief: { echo: [[9.1, 0.34, 0.32], [47.7, 0.36, 0.12]], schweben: [17, 1.4, 0.25, 0.2], aus: 350 },
  metall: { echo: [[3.1, 0.55, 0.36], [4.7, 0.4, 0.2]], aus: 60 },
  robo: { ring: [52, 0.34], echo: [[5.2, 0.42, 0.34]], aus: 60 },
};
function klang(wav, art) {
  const a = Object.hasOwn(ART, art || '') ? ART[art] : null; if (!a || wav.length < 48 || wav.toString('latin1', 0, 4) !== 'RIFF' || wav.readUInt16LE(34) !== 16 || wav.readUInt16LE(22) !== 1) return wav;
  let p = 12; while (p + 8 < wav.length && wav.toString('latin1', p, p + 4) !== 'data') p += 8 + wav.readUInt32LE(p + 4); p += 8; if (p >= wav.length) return wav;
  const rate = wav.readUInt32LE(24), len = Math.min(wav.length - p, wav.readUInt32LE(p - 4)) >> 1, n = len + Math.round((a.aus * rate) / 1000), x = new Float32Array(n), y = new Float32Array(n);
  for (let i = 0; i < len; i++) x[i] = wav.readInt16LE(p + i * 2) / 32768;
  if (a.ring) { const [hz, m] = a.ring, w = (2 * Math.PI * hz) / rate; for (let i = 0; i < len; i++) x[i] = x[i] * (1 - m) + x[i] * m * 1.4 * Math.sin(w * i); }
  y.set(x);
  for (const [ms, back, mix] of a.echo || []) { const d = Math.round((ms * rate) / 1000), z = new Float32Array(n); for (let i = d; i < n; i++) { z[i] = x[i - d] + z[i - d] * back; y[i] += z[i] * mix; } }
  if (a.schweben) { const [ms, deep, hz, mix] = a.schweben, w = (2 * Math.PI * hz) / rate; for (let i = 0; i < n; i++) { const q = i - ((ms + deep * Math.sin(w * i)) * rate) / 1000, k = Math.floor(q); if (k >= 0 && k + 1 < n) y[i] += (x[k] + (x[k + 1] - x[k]) * (q - k)) * mix; } }
  let top = 0; for (const v of y) top = Math.max(top, Math.abs(v)); const g = top > 0.95 ? 0.95 / top : 1, out = Buffer.alloc(p + n * 2); wav.copy(out, 0, 0, p);
  for (let i = 0; i < n; i++) out.writeInt16LE(Math.round(y[i] * g * 32767), p + i * 2);
  out.writeUInt32LE(out.length - 8, 4); out.writeUInt32LE(n * 2, p - 4); return out;
}
module.exports = klang; module.exports.ART = ART;
