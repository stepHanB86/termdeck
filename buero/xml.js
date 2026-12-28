// termdeck – Büro: XML lesen und schreiben. Fremde Dateien werden nie aufgelöst: kein DOCTYPE, keine Entitäten außer den fünf festen.
'use strict';
const { no } = require('./geld.js');
const esc = (s) => String(s ?? '').replace(/[^\x09\x0a\x0d\x20-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
function text(buf) { const b = Buffer.from(buf); if (b[0] === 0xff && b[1] === 0xfe) return b.subarray(2).toString('utf16le'); if (b[0] === 0xfe && b[1] === 0xff) { const c = Buffer.from(b.subarray(2)); if (c.length % 2) no('Die XML-Datei ist fehlerhaft.'); return c.swap16().toString('utf16le'); } if ((b[0] === 0x3c && b[1] === 0) || (b[0] === 0 && b[1] === 0x3c)) no('Diese XML-Datei hat eine unbekannte Zeichenkodierung.'); const kopf = b.subarray(0, 200).toString('latin1'), enc = /encoding\s*=\s*["']([\w-]+)/i.exec(kopf)?.[1]?.toLowerCase() || 'utf-8'; if (/^utf-?8$/.test(enc)) return b.toString('utf8').replace(/^\ufeff/, ''); if (/^(iso-8859-1|iso-8859-15|windows-1252|us-ascii)$/.test(enc)) return new TextDecoder(enc === 'us-ascii' ? 'windows-1252' : enc).decode(b); return no('Diese XML-Datei hat eine unbekannte Zeichenkodierung.'); }
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }, un = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);?/gi, (m, e) => { if (e[0] === '#') { const c = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1); return c > 0 && c <= 0x10ffff && !(c >= 0xd800 && c < 0xe000) ? String.fromCodePoint(c) : ''; } return ENT[e] ?? no('XML mit eigenen Entitäten wird nicht gelesen.'); });
// Knoten: { n: Name ohne Kürzel, ns: Namensraum, a: Eigenschaften, k: Kinder, t: Text }
function lesen(buf) {
  if (buf.length > 20e6) no('Die XML-Datei ist zu groß.'); const s = text(buf); if (/<!(DOCTYPE|ENTITY)/i.test(s)) no('XML mit DOCTYPE wird aus Sicherheitsgründen nicht gelesen.');
  const root = { n: '', k: [], t: '', m: {} }, st = [root]; let i = 0, zahl = 0; const bad = () => no('Die XML-Datei ist fehlerhaft und nicht lesbar.');
  while (i < s.length) {
    const j = s.indexOf('<', i), top = st.at(-1); if (j < 0) { if (st.length > 1 || s.slice(i).trim()) bad(); break; } if (j > i) { const x = s.slice(i, j); if (st.length > 1) top.t += un(x); else if (x.trim()) bad(); }
    if (s.startsWith('<!--', j)) { const e = s.indexOf('-->', j); if (e < 0) bad(); i = e + 3; continue; } if (s.startsWith('<![CDATA[', j)) { const e = s.indexOf(']]>', j); if (e < 0) bad(); top.t += s.slice(j + 9, e); i = e + 3; continue; } if (s.startsWith('<?', j)) { const e = s.indexOf('?>', j); if (e < 0) bad(); i = e + 2; continue; }
    let e = j + 1, q = ''; for (; e < s.length; e++) { const c = s[e]; if (q) { if (c === q) q = ''; } else if (c === '"' || c === "'") q = c; else if (c === '>') break; } if (e >= s.length) bad(); const tag = s.slice(j + 1, e); i = e + 1;
    if (tag[0] === '/') { if (st.length < 2 || top.q !== tag.slice(1).trim()) bad(); st.pop(); continue; }
    const m = /^([^\s/]+)([\s\S]*?)(\/?)$/.exec(tag); if (!m || ++zahl > 400000 || st.length > 100) bad(); const a = {}, map = { ...top.m }; for (const x of m[2].matchAll(/([^\s=]+)\s*=\s*("([^"]*)"|'([^']*)')/g)) { const v = un(x[3] ?? x[4] ?? ''); if (x[1] === 'xmlns') map[''] = v; else if (x[1].startsWith('xmlns:')) map[x[1].slice(6)] = v; else a[x[1].split(':').at(-1)] = v; }
    const [p, l] = m[1].includes(':') ? m[1].split(':') : ['', m[1]], n = { q: m[1], n: l, ns: map[p] || '', a, k: [], t: '', m: map }; top.k.push(n); if (!m[3]) st.push(n);
  }
  if (st.length !== 1 || root.k.length !== 1) bad(); return root.k[0];
}
const alle = (n, pfad) => { let l = n ? [n] : []; for (const p of pfad.split('/')) l = l.flatMap((x) => x.k.filter((c) => c.n === p)); return l; }, eins = (n, pfad) => alle(n, pfad)[0] || null, wert = (n, pfad) => eins(n, pfad)?.t.trim() || '';
const tief = (n, name, out = []) => { for (const c of n.k) { if (c.n === name) out.push(c); tief(c, name, out); } return out; };
// Schreiben: ['cbc:ID', 'Text', { attr }] oder ['cac:Party', [Kinder]]; leere Knoten entfallen
const bau = (l, e = 0) => l.filter(Boolean).map(([n, v, a]) => { if (v === '' || v === null || v === undefined || (Array.isArray(v) && !v.filter(Boolean).length)) return ''; const o = '  '.repeat(e), at = Object.entries(a || {}).map(([k, x]) => ` ${k}="${esc(x)}"`).join(''); return Array.isArray(v) ? `${o}<${n}${at}>\n${bau(v, e + 1)}${o}</${n}>\n` : `${o}<${n}${at}>${esc(v)}</${n}>\n`; }).join('');
module.exports = { esc, lesen, alle, eins, wert, tief, bau };
