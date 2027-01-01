// TARVI – Büro und Social am Handy: dieselben Befehle wie am Rechner, geprüft an einer Stelle.
// Lesen und Vorbereiten geht sofort. Was endgültig ist oder nach außen geht, braucht jedes Mal Face ID. Was ein Fenster am Rechner öffnet, geht nur dort
const path = require('./pfad.js');
const AM_RECHNER = 'Das geht nur am Rechner.';
const BU_NIE = new Set(['f.oeffnen', 'p.oeffnen', 'f.speichern', 'p.speichern', 'sicherung-ordner', 'sicherung-zeigen', 'zurueckspielen', 'sicherung-holen']), SO_NIE = new Set(['google-file', 'google', 'meta-app', 'meta', 'connect-stop', 'folder', 'channel-off', 'channel-del']), SO_FEST = new Set(['release', 'reply']);
const TYP = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' }, kurz = (t, n) => { t = String(t ?? ''); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
module.exports = function bereiche({ buero = () => null, social = () => null, film = null, klein = () => null }) {
  const datei = (r) => (r?.b64 !== undefined ? { name: r.name, mime: r.mime || 'application/octet-stream', buf: Buffer.from(r.b64, 'base64') } : null);
  // Kurzfassung für die Startseite; Einzelheiten holt das Handy erst beim Öffnen
  function stand() {
    const o = {}; try { const s = buero()?.state(); if (s) o.buero = { da: !!(s.firma || s.demo), demo: s.demo || undefined, name: kurz(s.name, 60), neu: s.neu, liest: s.liest || undefined, frei: (s.freigaben || []).slice(0, 30).map((f) => ({ id: f.id, b: f.bereich, buch: f.buch, t: kurz(f.title, 200), d: kurz(f.detail, 700), c: f.amount ?? undefined, w: f.who, at: f.at })), bald: (s.demo ? [] : s.anstehend || []).slice(0, 6).map((f) => ({ b: f.bereich, t: kurz(f.title, 120), n: f.tage, l: f.art === 'liste' || undefined })) }; } catch {}
    try { const s = social()?.state(); if (s) { const l = (s.channels || []).filter((c) => !c.off), sum = (k) => (l.some((c) => typeof c[k] === 'number') ? l.reduce((a, c) => a + (c[k] || 0), 0) : null); o.social = { n: l.length, f: sum('f'), v: sum('v'), frei: (s.posts || []).filter((p) => p.state === 'neu').slice(0, 12).map((p) => ({ id: p.id, t: kurz(p.title, 160), w: p.by })), ask: (s.ideas || []).filter((x) => x.ask).slice(0, 12).map((x) => ({ id: x.id, t: kurz(x.title, 160), q: kurz(x.ask.text, 300) })), talk: (s.comments || []).filter((c) => !c.done && !c.mine && !c.skip).length }; } } catch {}
    return o;
  }
  async function bueroOp(a, { fresh, must, laden, geben }) {
    const B = buero(); if (!B) return { error: 'Das Büro ist gerade nicht bereit.' }; const op = String(a.op || ''), y = a.a && typeof a.a === 'object' ? a.a : {}; if (op === 'state') return B.state(); if (BU_NIE.has(op)) return { error: AM_RECHNER };
    if (B.art(op) === 'fest' || (op === 'freigabe' && y.ja) || (op === 'einstellungen' && (y.zugriff || y.zustaendig))) if (!fresh()) return must();
    const z = { ...y }; if (op === 'ablegen') { const l = await laden([y.datei?.file]); if (!l.length) return { error: 'Die Datei kam nicht an.' }; z.datei = { name: kurz(y.datei.name, 120) || 'Scan', mime: y.datei.mime, b64: l[0].toString('base64') }; } else for (const k of ['datei', 'file']) if (y[k]?.file) { const l = await laden([y[k].file]); z[k] = { ...y[k], file: undefined, b64: l[0]?.toString('base64') }; }
    if (/^[fp]\.export$/.test(op)) z.roh = true; const r = await B.handy(op, z), d = /^[fp]\.(export|datei|tabelle)$/.test(op) ? datei(r) : null; return d ? { file: await geben(d.name, d.mime, d.buf) } : r;
  }
  async function socialOp(a, { fresh, must, geben }) {
    const X = social(); if (!X) return { error: 'Social ist gerade nicht bereit.' }; const op = String(a.op || ''), y = a.a && typeof a.a === 'object' ? a.a : {}; if (op === 'state') return X.state();
    if (op === 'bild') { const u = String(y.u || ''); if (!/^(bild\/[0-9a-f]{20}\.jpg|post\/[\w%.-]{1,80}\/cover(fb)?)$/.test(u)) return { none: true }; const r = X._serve({ url: `sozial://${u}`, headers: new Headers() }); if (r.status !== 200) return { none: true }; const b = Buffer.from(await r.arrayBuffer()), s = klein(b, y.gross ? 900 : 420); return b.length > 4e6 && !s ? { none: true } : { mime: s ? 'image/jpeg' : r.headers.get('content-type'), b64: (s || b).toString('base64') }; }
    if (op === 'film') { const p = X.datei(y.id, y.kind); if (!p || !film) return { error: 'Dieses Video gibt es nicht mehr.' }; const r = film(p); return r.pfad ? { file: await geben(path.basename(p), 'video/mp4', await require('fs').promises.readFile(r.pfad)) } : r; }
    if (SO_NIE.has(op)) return { error: AM_RECHNER }; if (!Object.hasOwn(X._ops, op)) return { error: 'Unbekannter Befehl' }; if (SO_FEST.has(op) && !fresh()) return must(); try { return await X._ops[op](y); } catch (e) { return { error: e.message }; }
  }
  return { stand, buero: bueroOp, social: socialOp };
};
Object.assign(module.exports, { BU_NIE, SO_NIE, SO_FEST });
