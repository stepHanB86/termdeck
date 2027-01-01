// TARVI – kleine Fassung eines Videos fürs Handy: Freigeben soll man es unterwegs ansehen können, das Original hat oft mehrere hundert Megabyte
const fs = require('fs'), path = require('./pfad.js'), crypto = require('crypto'), { spawn } = require('child_process');
const MAX = 45e6;
module.exports = function film({ dir, lauf = (cmd, args) => new Promise((ok) => { const p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'ignore'] }); let o = ''; p.stdout.on('data', (d) => { o += d; if (o.length > 1e5) o = o.slice(-1e5); }); p.on('error', () => ok(null)); p.on('exit', (c) => ok(c === 0 ? o : null)); }) }) {
  const D = path.join(dir, 'handy-filme'), an = new Map(); let kette = Promise.resolve();
  const weg = () => { let l = []; try { l = fs.readdirSync(D).filter((f) => f.endsWith('.mp4')).map((f) => ({ f: path.join(D, f), t: fs.statSync(path.join(D, f)).mtimeMs })).sort((a, b) => b.t - a.t); } catch {} for (const x of l.filter((y, i) => i > 11 || Date.now() - y.t > 14 * 864e5)) fs.rmSync(x.f, { force: true }); };
  async function klein(q, z) {
    const t = z.replace(/\.mp4$/, '.neu.mp4'); fs.mkdirSync(D, { recursive: true, mode: 0o700 }); fs.rmSync(t, { force: true });
    const s = parseFloat(await lauf('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', q])) || 0;
    if (s) { const kb = Math.max(150, Math.min(1500, Math.floor((MAX * 0.9 * 8) / 1000 / s) - 64)), h = kb < 450 ? 480 : 720; await lauf('nice', ['-n', '12', 'ffmpeg', '-v', 'error', '-y', '-threads', '3', '-i', q, '-vf', `scale='if(gt(iw,ih),-2,min(${h},iw))':'if(gt(iw,ih),min(${h},ih),-2)'`, '-r', '30', '-c:v', 'libx264', '-preset', 'veryfast', '-b:v', `${kb}k`, '-maxrate', `${Math.round(kb * 1.5)}k`, '-bufsize', `${kb * 3}k`, '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '64k', '-ac', '1', '-movflags', '+faststart', t]); }
    else if (process.platform === 'darwin') await lauf('/usr/bin/avconvert', ['--source', q, '--preset', 'PresetMediumQuality', '--output', t, '--replace']); // gehört zu macOS
    if (!fs.existsSync(t) || !fs.statSync(t).size || fs.statSync(t).size > 60e6) { fs.rmSync(t, { force: true }); return { error: 'Dieses Video ist zu groß fürs Handy. Sieh es dir am Rechner an.' }; } fs.renameSync(t, z); weg(); return { pfad: z };
  }
  // Gibt den Pfad zurück, oder { wartet } solange noch gerechnet wird. Es läuft immer nur ein Video
  return function (q) {
    const st = fs.statSync(q); if (st.size <= MAX) return { pfad: q }; const k = crypto.createHash('sha256').update(`${q}|${st.size}|${st.mtimeMs}`).digest('hex').slice(0, 24), z = path.join(D, k + '.mp4'); if (fs.existsSync(z)) return { pfad: z };
    const a = an.get(k); if (a?.r) { an.delete(k); return a.r; } if (!a) { const e = { r: null }; an.set(k, e); kette = kette.then(() => klein(q, z)).then((r) => { e.r = r; }, () => { e.r = { error: 'Das Video ließ sich nicht verkleinern.' }; }); } return { wartet: true };
  };
};
