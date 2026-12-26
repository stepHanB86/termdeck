// termdeck – Nachrichtenbuch: was Kräfte einander sagen, fragen und übergeben, in der Reihenfolge, in der es passiert ist.
// Eintrag: { id, t, kind, from, to, names: [von, an], say, text, thread, call }. Bleibt über Neustarts und nach dem Ende eines Gesprächs erhalten.
const fs = require('fs'), crypto = require('crypto');
const MAX = 4000, DAYS = 180, CALL_DAYS = 30, SHOWN = 60;
module.exports = ({ file, nameOf, changed = () => {} }) => {
  let L = [], timer = 0; try { L = JSON.parse(fs.readFileSync(file, 'utf8')).filter((x) => x?.id && x.t); } catch {}
  const flush = () => { clearTimeout(timer); timer = 0; try { fs.writeFileSync(file + '.neu', JSON.stringify(L), { mode: 0o600 }); fs.renameSync(file + '.neu', file); } catch (e) { console.error('nachrichten', e.message); } };
  const save = () => { if (!timer) { timer = setTimeout(flush, 400); timer.unref?.(); } };
  // Gesprächsergebnisse vom Telefon werden nach 30 Tagen gelöscht, wie auf dem Server
  function tidy() { const n = L.length, now = Date.now(); L = L.filter((x) => now - x.t < (x.kind === 'telefon' ? CALL_DAYS : DAYS) * 864e5).slice(-MAX); if (L.length !== n) save(); }
  tidy(); setInterval(tidy, 6 * 36e5).unref?.();
  function add({ kind, from = null, to = null, say = '', text = '', thread = null, call, id, t }) {
    if (id && L.some((x) => x.id === id)) return null; say = String(say || '').trim().slice(0, 600); text = String(text || '').trim().slice(0, 16000); if (!say && !text) return null; if (!say) say = text.replace(/\s+/g, ' ').slice(0, 280);
    const x = { id: id || crypto.randomUUID(), t: t || Date.now(), kind, from, to, names: [nameOf(from), nameOf(to)], say, ...(text && text !== say ? { text } : {}), ...(thread ? { thread } : {}), ...(call ? { call } : {}) };
    let i = L.length; while (i && L[i - 1].t > x.t) i--; L.splice(i, 0, x); tidy(); save(); changed(); return x;
  }
  // Neueste zuerst gesucht, ältere auf Wunsch; für eine Kraft nur, was sie gesagt oder bekommen hat
  function list({ key, before, n = SHOWN, q } = {}) { const w = String(q || '').toLowerCase().trim(), l = L.filter((x) => (!key || x.from === key || x.to === key) && (!before || x.t < before) && (!w || `${x.names.join(' ')} ${x.say} ${x.text || ''}`.toLowerCase().includes(w))); return { ok: true, list: l.slice(-n), more: l.length > n }; }
  const get = (id) => ({ ok: true, item: L.find((x) => x.id === id) || null });
  return { add, list, get, tail: () => L.slice(-SHOWN), forget: (call) => { const n = L.length; L = L.filter((x) => x.call !== call); if (L.length !== n) { save(); changed(); } }, flush: () => timer && flush(), size: () => L.length };
};
