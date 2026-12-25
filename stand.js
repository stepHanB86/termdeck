// termdeck – Fortschritt laufender Befehle: liest das Ende ihrer Ausgabedatei und erkennt „37 von 130“, „37/130“ oder „28 %“.
// Gezeigt wird erst, was sich bei gleichem Ziel wirklich vorwärts bewegt hat. So werden Datum, Bildformat oder Auslastung nicht für Fortschritt gehalten.
const fs = require('fs');
const UNIT = '(?:Stück|Teil|Szene|Bild|Video|Kapitel|Datei|Seite|Schritt|Folge|Lektion|Abschnitt|Prüfung|Clip)\\p{L}*';
function parse(text) {
  const l = String(text || '').replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').split(/[\r\n]+/).filter((x) => x.trim()).slice(-30);
  for (let i = l.length - 1; i >= 0; i--) {
    const a = [...l[i].matchAll(/(?<![\d.,:/-])(\d{1,7})\s*(?:von|of|\/)\s*(\d{1,7})(?![\d.,]*[:/\d-])/gi)].at(-1); if (a && +a[2] >= 3 && +a[1] <= +a[2]) return { n: +a[1], m: +a[2] };
    const p = [...l[i].matchAll(/(?<![\d.,])(\d{1,3}(?:[.,]\d+)?)\s?%/g)].at(-1); if (p && parseFloat(p[1].replace(',', '.')) <= 100) return { n: parseFloat(p[1].replace(',', '.')), m: 100, pc: true };
  }
  return null;
}
function said(text) { const t = String(text || ''), a = new RegExp(`${UNIT}\\s+(\\d+)\\s+von\\s+(\\d+)`, 'iu').exec(t) || new RegExp(`(\\d+)\\s+von\\s+(\\d+)\\s+${UNIT}`, 'iu').exec(t); return a && +a[2] >= 3 && +a[1] < +a[2] ? { n: +a[1], m: +a[2] } : null; }
module.exports = function stand() {
  const seen = new Map();
  function sample(id, pid, now = Date.now()) {
    let e = seen.get(id); if (!e) seen.set(id, e = { file: null, mt: 0, h: [] }); e.used = now;
    if (e.file === null) { e.file = ''; for (const f of require('./proz.js').output(pid)) try { if (f.startsWith('/') && !f.startsWith('/dev/') && fs.statSync(f).isFile()) { e.file = f; break; } } catch {} }
    if (!e.file) return null;
    try {
      const st = fs.statSync(e.file); if (st.mtimeMs === e.mt) return e.r || null; e.mt = st.mtimeMs;
      const n = Math.min(st.size, 6000), b = Buffer.alloc(n), fd = fs.openSync(e.file, 'r'); try { fs.readSync(fd, b, 0, n, st.size - n); } finally { fs.closeSync(fd); }
      const x = parse(b.toString('utf8')), z = e.h.at(-1); if (!x) return e.r || null;
      if (!z || z.m !== x.m || x.n < z.n) { e.h = [{ ...x, t: now }]; e.r = null; return null; }
      if (x.n > z.n) { e.h.push({ ...x, t: now }); if (e.h.length > 60) e.h.splice(1, 1); }
      const a = e.h[0], c = e.h.at(-1); if (e.h.length < 2) return null; const dt = c.t - a.t;
      return e.r = { n: x.n, m: x.m, pc: !!x.pc, left: dt >= 15000 && x.n < x.m ? Math.round((x.m - x.n) * dt / (c.n - a.n)) : null, at: now };
    } catch { return e.r || null; }
  }
  const tidy = (now = Date.now()) => { for (const [k, e] of seen) if (now - e.used > 60000) seen.delete(k); };
  return { sample, tidy };
};
Object.assign(module.exports, { parse, said });
