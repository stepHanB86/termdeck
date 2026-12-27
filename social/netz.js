// termdeck – gemeinsame Teile für die Kanal-Anbindungen: Anfragen, Anmeldung über den Browser, Eckdaten einer Videodatei
'use strict';
const http = require('http'), crypto = require('crypto'), fs = require('fs');
class ApiError extends Error { constructor(text, o = {}) { super(text); Object.assign(this, o); } }
// Anfrage mit Zeitgrenze; bei Störungen auf der Gegenseite zwei weitere Versuche, aber nur, wenn nichts doppelt geschehen kann
async function call(url, { method = 'GET', headers = {}, body, ms = 60000, tries = method === 'GET' ? 3 : 1, raw = false, wait = 700 } = {}) {
  for (let i = 1; ; i++) {
    let r; try { r = await fetch(url, { method, headers, body, signal: AbortSignal.timeout(ms), redirect: raw ? 'manual' : 'follow', ...(body && typeof body.pipe === 'function' ? { duplex: 'half' } : {}) }); } catch (e) { if (i < tries) { await new Promise((f) => setTimeout(f, wait * i)); continue; } throw new ApiError('Keine Verbindung', { net: true, cause: e }); }
    if (raw) return r; const t = await r.text(); let j = null; try { j = t ? JSON.parse(t) : {}; } catch {}
    if (r.ok && j) return j; if (r.status >= 500 && i < tries) { await new Promise((f) => setTimeout(f, wait * i)); continue; }
    const e = j?.error, g = typeof e === 'object' ? e : {}; throw new ApiError(String(g.error_user_msg || g.message || j?.error_description || (typeof e === 'string' ? e : '') || `Antwort ${r.status}`).replace(/<[^>]+>/g, '').slice(0, 300), { status: r.status, code: g.code ?? e, sub: g.error_subcode, reason: g.errors?.[0]?.reason || '' });
  }
}
const form = (o) => new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined && v !== null)).toString();
const FORM = { 'content-type': 'application/x-www-form-urlencoded' };
// Anmeldung im Browser: lauscht nur auf diesem Rechner, nimmt genau eine Antwort mit passender Kennung an
function consent({ host = '127.0.0.1', make, open, ms = 5 * 60e3 }) {
  let stop; const done = new Promise((ok, no) => {
    const state = crypto.randomBytes(24).toString('base64url'), srv = http.createServer((q, a) => {
      const u = new URL(q.url, 'http://x'), good = u.searchParams.get('state') === state, code = good && u.searchParams.get('code'); if (!good) { a.writeHead(404); return void a.end(); }
      a.writeHead(200, { 'content-type': 'text/html; charset=utf-8', connection: 'close' }); a.end(`<!doctype html><meta charset="utf-8"><title>termdeck</title><body style="font:500 18px/1.5 system-ui;display:grid;place-content:center;height:90vh;text-align:center"><p>${code ? 'Verbunden. Du kannst dieses Fenster schließen und zu termdeck zurückkehren.' : 'Nicht verbunden. Du kannst es in termdeck noch einmal versuchen.'}</p>`);
      end(); code ? ok({ code, redirect }) : no(new ApiError(u.searchParams.get('error') === 'access_denied' ? 'Du hast die Anmeldung abgebrochen.' : 'Die Anmeldung wurde abgelehnt.'));
    }); let redirect = ''; const end = () => { clearTimeout(t); srv.close(); srv.closeIdleConnections?.(); }, t = setTimeout(() => { end(); no(new ApiError('Die Anmeldung hat zu lange gedauert. Versuch es noch einmal.')); }, ms); t.unref?.();
    stop = () => { end(); no(new ApiError('Abgebrochen', { quiet: true })); };
    srv.on('error', (e) => { clearTimeout(t); no(e); }); srv.listen(0, '127.0.0.1', () => { redirect = `http://${host}:${srv.address().port}/`; open(make({ redirect, state })); });
  }); return { done, stop };
}
const pkce = () => { const v = crypto.randomBytes(48).toString('base64url'); return { v, c: crypto.createHash('sha256').update(v).digest('base64url') }; };
// Dauer und Bildgröße aus dem Kopf einer MP4-Datei, ohne fremde Programme
function clip(file) {
  const fd = fs.openSync(file, 'r'); try {
    const size = fs.fstatSync(fd).size, h = Buffer.alloc(16), out = { size, sec: 0, w: 0, h: 0, fast: false }; let at = 0, moov = null, data = -1;
    for (let i = 0; i < 200 && at + 8 <= size; i++) { fs.readSync(fd, h, 0, 16, at); let n = h.readUInt32BE(0); const k = h.toString('latin1', 4, 8); if (n === 1) n = Number(h.readBigUInt64BE(8)); else if (n === 0) n = size - at; if (n < 8) break; if (k === 'mdat' && data < 0) data = at; if (k === 'moov') { if (n > 64e6) break; moov = Buffer.alloc(Math.min(n, size - at)); fs.readSync(fd, moov, 0, moov.length, at); out.fast = data < 0; break; } at += n; }
    if (!moov) return null;
    const walk = (a, b) => { while (a + 8 <= b) { let n = moov.readUInt32BE(a); const k = moov.toString('latin1', a + 4, a + 8); if (n < 8 || a + n > b) n = b - a; const p = a + 8;
      if (k === 'mvhd') { const v = moov[p]; const s = moov.readUInt32BE(p + (v ? 20 : 12)), d = v ? Number(moov.readBigUInt64BE(p + 24)) : moov.readUInt32BE(p + 16); if (s) out.sec = d / s; }
      else if (k === 'tkhd') { const e = a + n, w = moov.readUInt32BE(e - 8) / 65536, y = moov.readUInt32BE(e - 4) / 65536; if (w > out.w) { out.w = Math.round(w); out.h = Math.round(y); } } else if (k === 'trak') walk(p, a + n); a += n; } };
    walk(8, moov.length); return out.sec > 0 && out.w ? out : null;
  } catch { return null; } finally { fs.closeSync(fd); }
}
module.exports = { call, form, FORM, consent, pkce, clip, ApiError };
