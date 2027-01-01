// TARVI – was ein Agent abgeliefert hat: Dateien und Webseiten aus seinen Antworten, zum Ansehen mit einem Klick.
// Webseiten gelten für die letzte Antwort, Dateien bleiben je Kraft gemerkt (keep), auch nach weiteren Antworten und nach einem Neustart.
// Geöffnet und als Vorschau gelesen wird nur, was hier gefunden wurde, und nur ungefährliche Arten (keine Programme, keine Skripte).
const fs = require('fs'), path = require('./pfad.js'), os = require('os'), { execFile } = require('child_process');
const IMG = /\.(png|jpe?g|webp|gif)$/i, VID = /\.(mp4|webm|mov|mkv)$/i, EXT = 'pdf|png|jpe?g|webp|gif|svg|mp4|webm|mov|mkv|mp3|wav|ogg|flac|docx|xlsx|pptx|odt|ods|odp|csv|html?|md|txt';
const SECRET = /(^|\/)(\.env|\.ssh|\.gnupg|\.aws|\.netrc)|passw|secret|credential|zugangsdaten/i;
const isFile = (f) => { try { return fs.statSync(f).isFile(); } catch { return false; } };
const kindOf = (f) => (IMG.test(f) ? 'bild' : VID.test(f) ? 'video' : /\.pdf$/i.test(f) ? 'pdf' : /\.(mp3|wav|ogg|flac)$/i.test(f) ? 'ton' : 'datei');
const safe = (f) => typeof f === 'string' && path.isAbsolute(f) && new RegExp(`\\.(?:${EXT})$`, 'i').test(f) && !SECRET.test(f);
function find(text, cwd, max = 3) {
  const t = path.win ? String(text || '').replace(/(?:\b[a-z]:|~|\.{1,2})\\[^\s"'`„“”()<>|*?]+/gi, (m) => path.slash(m)) : String(text || ''), out = [], add = (x) => { if (out.length < max + 1 && !out.some((y) => y.id === x.id)) out.push(x); };
  const file = (raw) => {
    let f = path.slash(raw.trim().replace(path.win ? /^file:\/\/\/?/ : /^file:\/\//, '')); try { if (/%[0-9a-f]{2}/i.test(f)) f = decodeURIComponent(f); } catch {} if (f.startsWith('~/')) f = path.home() + f.slice(1);
    const tries = path.isAbsolute(f) ? [f] : cwd ? [path.join(cwd, f), ...(!f.includes('/') ? (() => { try { return fs.readdirSync(cwd, { withFileTypes: true }).filter((d) => d.isDirectory() && !/^(\.|node_modules$)/.test(d.name)).slice(0, 60).map((d) => path.join(cwd, d.name, f)); } catch { return []; } })() : [])] : [];
    const hit = tries.find(isFile); if (hit && !SECRET.test(hit)) add({ id: hit, kind: kindOf(hit), name: path.basename(hit), path: hit });
  };
  for (const m of t.matchAll(new RegExp(`[„“"'\`(]([^„“”"'\`()\\n]{1,200}\\.(?:${EXT}))[“”"'\`)]`, 'gi'))) file(m[1]);
  for (const m of t.matchAll(new RegExp(`(?<![\\p{L}\\d:/.])((?:${path.win ? '[A-Za-z]:/|' : ''}~?/|\\.{0,2}/)?[\\p{L}\\d_.@+-]+(?:/[\\p{L}\\d_.@+-]+)*\\.(?:${EXT}))(?![\\p{L}\\d/])`, 'giu'))) file(m[1]);
  for (const m of t.matchAll(/https?:\/\/[^\s<>()"'`„“”\]]+/g)) { const u = m[0].replace(/[.,;:!?*_]+$/, ''); try { const x = new URL(u); if (!x.username && !x.password) add({ id: u, kind: 'web', name: (x.host.replace(/^www\./, '') + (x.pathname === '/' ? '' : x.pathname)).slice(0, 60), url: u }); } catch {} }
  return out.slice(0, max);
}
module.exports = function ergebnisse({ dir }) {
  const known = new Map(), cache = new Map(), thumbs = new Map();
  function of(key, at, text, cwd) { const c = cache.get(key); if (c && c.at === at) return c.l; const l = find(text, cwd); cache.set(key, { at, l }); for (const x of l) known.set(x.id, x); return l; }
  // Merkt sich Dateien aus neuen Antworten: texts = [{ t, text }], älteste zuerst. s = Stand beim letzten Öffnen
  const KEEP = 40, seenAt = new Map();
  function keep(list, texts, cwd) {
    const l = [...(list || [])]; for (const x of texts) for (const y of find(x.text, cwd, 12).filter((z) => z.path).reverse()) { const i = l.findIndex((z) => z.f === y.path), old = i < 0 ? null : l.splice(i, 1)[0]; l.unshift({ f: y.path, t: x.t, ...(old?.s ? { s: old.s } : {}) }); }
    return l.slice(0, KEEP);
  }
  const stamp = (f) => { const c = seenAt.get(f), n = Date.now(); if (c && n - c.at < 4000) return c.m; let m = 0; try { const st = fs.statSync(f); if (st.isFile()) m = Math.round(st.mtimeMs); } catch {} if (seenAt.size > 3000) seenAt.clear(); seenAt.set(f, { at: n, m }); return m; };
  // Was es nicht mehr gibt, wird nicht gezeigt, bleibt aber gemerkt: Kommt die Datei wieder, ist auch der Eintrag wieder da
  function view(list) { const o = []; for (const e of list || []) { const m = safe(e?.f) ? stamp(e.f) : 0; if (!m) continue; const x = { id: e.f, kind: kindOf(e.f), name: path.basename(e.f), path: e.f, t: e.t, m, neu: e.s && m > e.s ? true : undefined }; known.set(x.id, x); o.push(x); } return o; }
  const api = { opened: null }, opened = (id) => { const x = known.get(id); if (x?.path) { seenAt.delete(x.path); api.opened?.(x.path, stamp(x.path)); } };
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
  return Object.assign(api, { of, keep, view, thumb, seen: opened, get: (id) => { const x = known.get(id); return !x || (x.path && !isFile(x.path)) ? null : x; } });
};
module.exports.find = find;
