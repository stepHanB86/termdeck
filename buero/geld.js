// termdeck – Büro: Beträge und Tage. Beträge sind immer ganze Cent, Tage immer 'JJJJ-MM-TT' in Ortszeit. Gerechnet wird mit BigInt, nie mit Kommazahlen.
'use strict';
const pad = (n, k = 2) => String(n).padStart(k, '0');
class Fehler extends Error {} // verständliche Meldung für die Oberfläche
const no = (t) => { throw new Fehler(t); };

// ---------- Beträge ----------
// Kaufmännisch runden: halbe Cent weg von der Null
function div(a, b) { a = BigInt(a); b = BigInt(b); if (b < 0n) { a = -a; b = -b; } const q = a / b, r = a % b, d = 2n * (r < 0n ? -r : r) >= b ? (a < 0n ? -1n : 1n) : 0n; return Number(q + d); }
// „1.190,00“, „1190.5“, „12,50-“, „12,50 S“ → Zahl mit fester Nachkommastellenzahl. Mehrdeutiges („1.190“) gilt deutsch als Tausender
function fest(x, stellen, was = 'Der Betrag') {
  let t = typeof x === 'number' ? (Number.isFinite(x) ? x.toFixed(Math.max(stellen, 6)).replace(/0+$/, '').replace(/\.$/, '') : '') : String(x ?? '').trim();
  if (typeof x !== 'number') { t = t.replace(/[€\s\u00a0\u202f']|EUR/gi, '').replace(/[\u2212–]/g, '-'); if (/^[+-]?.*\d(-|S)$/i.test(t)) t = '-' + t.slice(0, -1).replace(/^[+-]/, ''); else t = t.replace(/(\+|H)$/i, ''); if (/^[+-]?\d{1,3}(\.\d{3})+(,\d+)?$/.test(t) || /^[+-]?\d+,\d+$/.test(t)) t = t.replace(/\./g, '').replace(',', '.'); else if (/^[+-]?\d{1,3}(,\d{3})+\.\d+$/.test(t)) t = t.replace(/,/g, ''); }
  const m = /^([+-]?)(\d{1,12})(?:\.(\d*))?$/.exec(t); if (!m) no(`${was} ist nicht lesbar.`);
  const f = (m[3] || '').replace(/0+$/, ''), n = div(BigInt(m[2] + f) * 10n ** BigInt(stellen), 10n ** BigInt(f.length)); if (stellen > 2 && f.length > stellen) no(`${was} hat zu viele Nachkommastellen.`); return m[1] === '-' && n ? -n : n;
}
const cent = (x, was) => fest(x, 2, was);
const euro = (c, z = false) => { const a = Math.abs(c), g = String(Math.floor(a / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); return `${c < 0 ? '−' : ''}${g},${pad(a % 100)}${z ? '' : ' €'}`; };
const punkt = (c) => `${c < 0 ? '-' : ''}${Math.floor(Math.abs(c) / 100)}.${pad(Math.abs(c) % 100)}`, komma = (c) => punkt(c).replace('.', ',');
const zahl = (n, stellen, min = 0) => { const s = pad(Math.abs(n), stellen + 1), a = s.slice(0, -stellen), f = s.slice(-stellen).replace(/0+$/, '').padEnd(min, '0'); return `${n < 0 ? '-' : ''}${a}${f ? '.' + f : ''}`; };
// Brutto in Netto und Steuer; die Steuer ist der Rest, damit beides genau aufgeht
const teile = (brutto, satz) => { if (!satz) return [brutto, 0]; const n = div(BigInt(brutto) * 100n, 100n + BigInt(satz)); return [n, brutto - n]; };
const anteil = (betrag, prozent) => div(BigInt(betrag) * BigInt(prozent), 100n);

// ---------- Tage ----------
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
let uhr = Date.now; const stellen = (f) => { uhr = f || Date.now; }, heute = () => iso(new Date(uhr())), jetzt = () => new Date(uhr()).toISOString();
const D = (t) => new Date(+t.slice(0, 4), +t.slice(5, 7) - 1, +t.slice(8, 10), 12);
const okTag = (t) => /^\d{4}-\d\d-\d\d$/.test(t || '') && iso(D(t)) === t;
function tag(x, was = 'Das Datum') { if (x === null || x === undefined || x === '') return null; const t = String(x).trim(), m = /^(\d{1,2})\.(\d{1,2})\.(\d{4}|\d{2})$/.exec(t), r = m ? `${m[3].length === 2 ? '20' + m[3] : m[3]}-${pad(m[2])}-${pad(m[1])}` : t.slice(0, 10); if (!okTag(r) || (t.length > 10 && !/^\d{4}-\d\d-\d\d[T ]/.test(t))) no(`${was} „${t.slice(0, 20)}“ gibt es nicht.`); return r; }
const plus = (t, n) => { const d = D(t); d.setDate(d.getDate() + n); return iso(d); }, tage = (a, b) => Math.round((D(b) - D(a)) / 864e5);
const letzter = (j, m) => new Date(j, m, 0).getDate(), monate = (t, n) => { let m = +t.slice(5, 7) - 1 + n, j = +t.slice(0, 4) + Math.floor(m / 12); m = ((m % 12) + 12) % 12; return `${j}-${pad(m + 1)}-${pad(Math.min(+t.slice(8, 10), letzter(j, m + 1)))}`; };
const de = (t) => (t ? `${t.slice(8, 10)}.${t.slice(5, 7)}.${t.slice(0, 4)}` : ''), monat = (t) => t.slice(0, 7);
// Ostern nach Gauß (Fassung von Lichtenberg)
function ostern(j) { const a = j % 19, k = Math.floor(j / 100), m = 15 + Math.floor((3 * k + 3) / 4) - Math.floor((8 * k + 13) / 25), s = 2 - Math.floor((3 * k + 3) / 4), d = (19 * a + m) % 30, r = Math.floor((d + Math.floor(a / 11)) / 29), og = 21 + d - r, sz = 7 - ((j + Math.floor(j / 4) + s) % 7), oe = 7 - ((og - sz) % 7), t = og + oe; return t > 31 ? `${j}-04-${pad(t - 31)}` : `${j}-03-${pad(t)}`; }
const LAENDER = { BW: 'Baden-Württemberg', BY: 'Bayern', BE: 'Berlin', BB: 'Brandenburg', HB: 'Bremen', HH: 'Hamburg', HE: 'Hessen', MV: 'Mecklenburg-Vorpommern', NI: 'Niedersachsen', NW: 'Nordrhein-Westfalen', RP: 'Rheinland-Pfalz', SL: 'Saarland', SN: 'Sachsen', ST: 'Sachsen-Anhalt', SH: 'Schleswig-Holstein', TH: 'Thüringen' };
// Feiertage, die Fristen verschieben: bundesweite und die ganz sicheren des Landes. Regionale (Augsburg, einzelne Gemeinden) bleiben außen vor, die Frist ist dann eher zu früh als zu spät
function feiertag(t, land = '') {
  const j = +t.slice(0, 4), md = t.slice(5), o = ostern(j), in_ = (l) => l.split(' ').includes(land), r = (n) => plus(o, n) === t;
  if (['01-01', '05-01', '10-03', '12-25', '12-26'].includes(md) || r(-2) || r(1) || r(39) || r(50)) return true;
  if (md === '01-06') return in_('BW BY ST'); if (md === '03-08') return in_('BE MV'); if (r(60)) return in_('BW BY HE NW RP SL'); if (md === '08-15') return in_('SL'); if (md === '09-20') return in_('TH'); if (md === '10-31') return in_('BB HB HH MV NI SN ST SH TH'); if (md === '11-01') return in_('BW BY NW RP SL');
  if (land === 'SN') { const d = D(`${j}-11-22`); while (d.getDay() !== 3) d.setDate(d.getDate() - 1); return iso(d) === t; } return false;
}
const werktag = (t, land) => { while ([0, 6].includes(D(t).getDay()) || feiertag(t, land)) t = plus(t, 1); return t; };
module.exports = { Fehler, no, div, fest, cent, euro, punkt, komma, zahl, teile, anteil, iso, stellen, heute, jetzt, okTag, tag, plus, tage, letzter, monate, de, monat, ostern, feiertag, werktag, LAENDER, pad };
