// termdeck – Sprache in Stücke schneiden: Pausen beenden ein Stück, Rauschen zählt nicht. Für Aufnahmen und für Agenten, die im Meeting zuhören
const RATE = 16000;
const FRAME = 480;              // 30 ms
const PRE_FRAMES = 10;          // 300 ms vor Sprechbeginn mitnehmen
const END_SILENCE = 27;         // 0,8 s Stille beendet ein Stück
const MAX_SEG = 25 * RATE;      // spätestens nach 25 s schneiden
const MIN_VOICED = 8;           // mind. ~0,25 s Sprache
const HALLUCINATION = /untertitel|amara\.org|zdf|swr|copyright|vielen dank für(s| das) zuschauen|abonnier/i;
class Segmenter {
  constructor(speaker, floor, base = 0, out = () => {}) { // base: Beginn dieser Teilaufnahme in ms seit Meetingbeginn
    Object.assign(this, { speaker, floor, base, out, rest: Buffer.alloc(0), pos: 0, noise: floor / 2, pre: [], cur: null, silent: 0, voiced: 0, start: 0, peak: 0 });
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
    this.out({ speaker: this.speaker, t: this.base + Math.round((this.start / RATE) * 1000), audio });
  }
}
// Leise Stücke anheben (Whisper erkennt sehr leise Sprache schlechter)
function normalize(a) {
  let peak = 0; for (let i = 0; i < a.length; i++) peak = Math.max(peak, Math.abs(a[i]));
  const g = peak > 0 ? Math.min(20, 0.9 / peak) : 1;
  if (g > 1.05) for (let i = 0; i < a.length; i++) a[i] *= g;
  return a;
}
const words = (s) => new Set(s.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter((w) => w.length > 2));
function similar(a, b) {
  const A = words(a), B = words(b);
  if (!A.size || !B.size) return false;
  let n = 0; for (const w of A) if (B.has(w)) n++;
  return n / Math.min(A.size, B.size) >= 0.6;
}
module.exports = { Segmenter, normalize, similar, RATE, HALLUCINATION };
