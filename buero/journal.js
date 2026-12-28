// termdeck – Büro: Journal. Buchungen lassen sich nur anhängen, sind lückenlos nummeriert und über SHA-256 verkettet.
// Eine Buchung ist ein Bruttobetrag von Soll an Haben; der Steueranteil steht in derselben Zeile. Fehler werden durch eine Gegenbuchung aufgehoben.
'use strict';
const crypto = require('crypto'), g = require('./geld.js'), K = require('./konten.js'), { eine } = require('./daten.js'), { no } = g;
const NULL = '0'.repeat(64), STEUER = { 'expense19': 'input_vat_19', 'expense7': 'input_vat_7', 'revenue19': 'output_vat_19', 'revenue7': 'output_vat_7' };
const FELDER = ['seq', 'booking_date', 'document_date', 'document_number', 'text', 'debit', 'credit', 'amount', 'vat_rate', 'vat_account', 'vat_amount', 'rc_case', 'rc_rate', 'rc_tax', 'receipt_id', 'invoice_id', 'bank_tx_id', 'object', 'reverses', 'grp', 'by', 'at'];
const siegel = (vor, r) => crypto.createHash('sha256').update(vor + JSON.stringify(FELDER.map((k) => r[k] ?? null))).digest('hex');
module.exports = function journal(B) {
  const { q } = B, J = {};
  J.zu = (t) => !!q.one('SELECT 1 AS x FROM monate WHERE period >= ? LIMIT 1', g.monat(t)); // sobald ein späterer Monat fest ist, sind es alle davor auch
  J.gruppe = () => crypto.randomBytes(6).toString('hex');
  const steuer = (f, soll, haben, satz, klein) => { for (const n of [soll, haben]) { const k = B.konto(n); if (!['expense', 'revenue', 'asset'].includes(k.kind)) continue; const r = klein ? 0 : k.vat_rate ?? Number(satz || 0); if (r && !K.SAETZE.includes(r)) no(`Den Steuersatz ${r} % gibt es hier nicht (19, 7 oder 0).`); return [r, r ? K.nr(STEUER[(k.kind === 'revenue' ? 'revenue' : 'expense') + r], f.chart) : null]; } return [0, null]; };
  // Eine Kasse kann nicht mehr hergeben, als drin ist: an keinem Tagesende darf sie unter null fallen
  function kasse(n, tag, betrag) { const t = new Map(q.all('SELECT booking_date AS d, sum(CASE WHEN debit = ? THEN amount ELSE -amount END) AS v FROM journal WHERE debit = ? OR credit = ? GROUP BY 1', n, n, n).map((r) => [r.d, r.v])); t.set(tag, (t.get(tag) || 0) - betrag); let s = 0; for (const d of [...t.keys()].sort()) { s += t.get(d); if (s < 0) no(`Die Kasse ginge am ${g.de(d)} ins Minus (${g.euro(s)}). Fehlt eine Einnahme oder Einlage?`); } }
  J.buchen = (b) => q.tx(() => {
    const f = B.firma(), betrag = b.amount, tag = g.tag(b.booking_date, 'Das Buchungsdatum') || no('Wann war die Zahlung?'), text = eine(b.text), soll = String(b.debit), haben = String(b.credit);
    if (!Number.isInteger(betrag) || betrag <= 0) no('Der Betrag muss größer als 0 sein.'); if (betrag > 1e12) no('Der Betrag ist zu hoch.'); if (soll === haben) no('Soll- und Habenkonto müssen sich unterscheiden.'); if (!text) no('Wofür ist die Buchung?');
    if (+tag.slice(0, 4) < 2000 || tag > g.plus(g.heute(), 1)) no(`Das Buchungsdatum ${g.de(tag)} liegt ${tag > g.heute() ? 'in der Zukunft' : 'zu weit zurück'}.`); if (J.zu(tag)) no(`Der Monat ${tag.slice(5, 7)}/${tag.slice(0, 4)} ist festgeschrieben. Bitte in einem offenen Monat buchen.`);
    if (!b.mirror) for (const n of [soll, haben]) if (!B.konto(n).active) no(`Konto ${n} ist stillgelegt.`); if (haben === K.nr('cash', f.chart)) kasse(haben, tag, betrag);
    let satz = 0, vk = null, vb = 0, fall = b.rc_case || null, fs = b.rc_rate ?? null;
    if (b.mirror) { satz = b.mirror.vat_rate; vk = b.mirror.vat_account; vb = b.mirror.vat_amount; fall = b.mirror.rc_case; fs = b.mirror.rc_rate; } // Storno nimmt genau die damalige Steuer zurück
    else if (fall) { if (!K.FAELLE[fall] || ![19, 7].includes(Number(fs))) no('Diesen Steuerfall gibt es nicht.'); fs = Number(fs); }
    else { [satz, vk] = steuer(f, soll, haben, b.vat_rate, b.regel ? 0 : b.klein ?? B.klein(tag)); vb = b.vat_amount !== undefined && b.vat_amount !== null && satz ? b.vat_amount : g.teile(betrag, satz)[1]; if (vb < 0 || vb > betrag) no('Die Steuer passt nicht zum Betrag.'); }
    const l = q.one('SELECT seq, hash FROM journal ORDER BY seq DESC LIMIT 1'), r = { seq: (l?.seq || 0) + 1, booking_date: tag, document_date: g.tag(b.document_date) || tag, document_number: eine(b.document_number, 60), text, debit: soll, credit: haben, amount: betrag, vat_rate: satz, vat_account: vk, vat_amount: vb, rc_case: fall, rc_rate: fall ? fs : null, rc_tax: fall ? g.anteil(betrag, fs) : null, receipt_id: b.receipt_id ?? null, invoice_id: b.invoice_id ?? null, bank_tx_id: b.bank_tx_id ?? null, object: b.object || '', reverses: b.reverses ?? null, grp: b.grp || J.gruppe(), by: B.wer(), at: g.jetzt() };
    r.prev_hash = l?.hash || NULL; r.hash = siegel(r.prev_hash, r); q.add('journal', r); return r;
  });
  J.zeile = (seq) => q.one('SELECT * FROM journal WHERE seq = ?', seq) || no(`Die Buchung ${seq} gibt es nicht.`);
  // Gegenbuchung mit dem Datum des Originals, solange dessen Monat offen ist; danach heute
  J.gegen = (seq, grund, grp, tag) => { const o = J.zeile(seq); if (o.reverses) no('Eine Stornobuchung wird nicht noch einmal storniert.'); if (q.one('SELECT 1 AS x FROM journal WHERE reverses = ?', seq)) no(`Die Buchung ${seq} ist schon storniert.`); const d = tag || (J.zu(o.booking_date) ? g.heute() : o.booking_date); return J.buchen({ booking_date: d, document_date: o.document_date, document_number: o.document_number, text: `Storno ${seq}: ${grund || o.text}`, debit: o.credit, credit: o.debit, amount: o.amount, receipt_id: o.receipt_id, invoice_id: o.invoice_id, bank_tx_id: o.bank_tx_id, object: o.object, reverses: seq, grp, mirror: o }); };
  J.lebend = (where, ...p) => q.all(`SELECT * FROM journal j WHERE reverses IS NULL AND NOT EXISTS (SELECT 1 FROM journal r WHERE r.reverses = j.seq) AND (${where}) ORDER BY seq`, ...p);
  J.liste = (a = {}) => { const w = ['1'], p = []; if (a.von) { w.push('booking_date >= ?'); p.push(a.von); } if (a.bis) { w.push('booking_date <= ?'); p.push(a.bis); } if (a.konto) { w.push('(debit = ? OR credit = ? OR vat_account = ?)'); p.push(a.konto, a.konto, a.konto); } if (a.q) { w.push('(text LIKE ? OR document_number LIKE ?)'); p.push(`%${a.q}%`, `%${a.q}%`); } return q.all(`SELECT j.*, EXISTS (SELECT 1 FROM journal r WHERE r.reverses = j.seq) AS reversed FROM journal j WHERE ${w.join(' AND ')} ORDER BY seq DESC LIMIT ?`, ...p, a.limit || 500); };
  J.monate = () => q.all('SELECT * FROM monate ORDER BY period');
  J.festschreiben = (m) => q.tx(() => { if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(m || '')) no('Welcher Monat?'); if (m >= g.monat(g.heute())) no('Festschreiben lässt sich nur ein abgelaufener Monat.'); J.vorFest?.(m); const a = g.monat(q.one('SELECT min(booking_date) AS d FROM journal').d || `${m}-01`), neu = []; for (let x = (a < m ? a : m); x <= m; x = g.monat(g.monate(`${x}-01`, 1))) if (q.run('INSERT INTO monate (period, at, by) VALUES (?,?,?) ON CONFLICT DO NOTHING', x, g.jetzt(), B.wer()).changes) neu.push(x); if (neu.length) B.audit('schreibt fest', 'monat', m, null, { neu }); return { neu, monat: m }; });
  J.pruefen = () => { let vor = NULL, n = 0; for (const r of q.all('SELECT * FROM journal ORDER BY seq')) { n++; if (r.seq !== n || r.prev_hash !== vor || siegel(vor, r) !== r.hash) return { ok: false, n, bei: r.seq }; vor = r.hash; } return { ok: true, n, siegel: vor }; };
  J.saldo = (konto, bis) => { const r = q.one('SELECT coalesce(sum(CASE WHEN debit = ? THEN amount ELSE -amount END), 0) AS v FROM journal WHERE (debit = ? OR credit = ?) AND booking_date <= ?', konto, konto, konto, bis || '9999'); return r.v; };
  return J;
};
Object.assign(module.exports, { siegel, NULL });
