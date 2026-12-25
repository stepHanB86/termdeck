// termdeck – was ein Agent abgeliefert hat: Dateien und Webseiten aus seiner letzten Antwort, zum Ansehen mit einem Klick.
// Geöffnet und als Vorschau gelesen wird nur, was hier gefunden wurde, und nur ungefährliche Arten (keine Programme, keine Skripte).
const fs = require('fs'), path = require('path'), os = require('os'), { execFile } = require('child_process');
const IMG = /\.(png|jpe?g|webp|gif)$/i, VID = /\.(mp4|webm|mov|mkv)$/i, EXT = 'pdf|png|jpe?g|webp|gif|svg|mp4|webm|mov|mkv|mp3|wav|ogg|flac|docx|xlsx|pptx|odt|ods|odp|csv|html?|md|txt';
const SECRET = /(^|\/)(\.env|\.ssh|\.gnupg|\.aws|\.netrc)|passw|secret|credential|zugangsdaten/i;
const isFile = (f) => { try { return fs.statSync(f).isFile(); } catch { return false; } };
function find(text, cwd) {
  const t = String(text || ''), out = [], add = (x) => { if (out.length < 4 && !out.some((y) => y.id === x.id)) out.push(x); };
  const file = (raw) => {
    let f = raw.trim().replace(/^file:\/\//, ''); try { if (/%[0-9a-f]{2}/i.test(f)) f = decodeURIComponent(f); } catch {} if (f.startsWith('~/')) f = os.homedir() + f.slice(1);
    const tries = path.isAbsolute(f) ? [f] : cwd ? [path.join(cwd, f), ...(!f.includes('/') ? (() => { try { return fs.readdirSync(cwd, { withFileTypes: true }).filter((d) => d.isDirectory() && !/^(\.|node_modules$)/.test(d.name)).slice(0, 60).map((d) => path.join(cwd, d.name, f)); } catch { return []; } })() : [])] : [];
    const hit = tries.find(isFile); if (hit && !SECRET.test(hit)) add({ id: hit, kind: IMG.test(hit) ? 'bild' : VID.test(hit) ? 'video' : /\.pdf$/i.test(hit) ? 'pdf' : /\.(mp3|wav|ogg|flac)$/i.test(hit) ? 'ton' : 'datei', name: path.basename(hit), path: hit });
  };
  for (const m of t.matchAll(new RegExp(`[„“"'\`(]([^„“”"'\`()\\n]{1,200}\\.(?:${EXT}))[“”"'\`)]`, 'gi'))) file(m[1]);
  for (const m of t.matchAll(new RegExp(`(?<![\\p{L}\\d:/.])((?:~?/|\\.{0,2}/)?[\\p{L}\\d_.@+-]+(?:/[\\p{L}\\d_.@+-]+)*\\.(?:${EXT}))(?![\\p{L}\\d/])`, 'giu'))) file(m[1]);
  for (const m of t.matchAll(/https?:\/\/[^\s<>()"'`„“”\]]+/g)) { const u = m[0].replace(/[.,;:!?*_]+$/, ''); try { const x = new URL(u); if (!x.username && !x.password) add({ id: u, kind: 'web', name: (x.host.replace(/^www\./, '') + (x.pathname === '/' ? '' : x.pathname)).slice(0, 60), url: u }); } catch {} }
  return out.slice(0, 3);
}
module.exports = function ergebnisse({ dir }) {
  const known = new Map(), cache = new Map(), thumbs = new Map();
  function of(key, at, text, cwd) { const c = cache.get(key); if (c && c.at === at) return c.l; const l = find(text, cwd); cache.set(key, { at, l }); for (const x of l) known.set(x.id, x); return l; }
  const run = (c, a) => new Promise((ok) => execFile(c, a, { timeout: 15000 }, (e) => ok(!e)));
  async function thumb(id, small) { // liefert ein kleines Bild als Daten-URL
    const x = known.get(id); if (!x?.path || !/^(bild|pdf|video)$/.test(x.kind)) return null; let st; try { st = fs.statSync(x.path); } catch { return null; } const k = id + st.mtimeMs; if (thumbs.has(k)) return thumbs.get(k);
    const base = path.join(dir, `vorschau-${process.pid}-${thumbs.size}`); let f = x.path, made = null;
    try {
      if (x.kind === 'pdf') { if (await run('pdftoppm', ['-png', '-f', '1', '-l', '1', '-singlefile', '-scale-to', '480', x.path, base])) f = made = base + '.png'; else f = null; }
      else if (x.kind === 'video') { made = base + '.jpg'; f = await run('ffmpeg', ['-y', '-loglevel', 'error', '-ss', '1', '-i', x.path, '-frames:v', '1', '-vf', 'scale=480:-2', made]) ? made : null; }
      const r = f ? small(f) : null; if (thumbs.size > 60) thumbs.delete(thumbs.keys().next().value); thumbs.set(k, r); return r;
    } catch { return null; } finally { if (made) try { fs.rmSync(made, { force: true }); } catch {} }
  }
  return { of, thumb, get: (id) => known.get(id) || null };
};
module.exports.find = find;
