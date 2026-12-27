// termdeck – Was die Chronik festhalten darf. Stufen: voll | zeit (nur Zeit, Beteiligte, Art) | aus (gar nicht).
// Gesperrt wird nach Bereich, Person, Datei oder Nennung. Die Sperre gilt für den ganzen Vorgang und wandert mit, wenn jemand etwas daraus weitergibt.
const fs = require('fs'), path = require('path');
const norm = (s) => ` ${String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
const STEUER = /(umsatz|mehrwert|vor|einkommen|gewerbe|körperschaft|lohn|kapitalertrag)steuer|steuer(erklärung|meldung|anmeldung|voranmeldung|berat|bescheid|nummer|zahlung|schuld|prüfung|satz|pflicht|frei|frage|recht)|finanzamt|datev|kleinunternehmer[- ]?(regel|status)|(als|zum|zur) kleinunternehmer|kleinunternehmer (wird|werden|bleib|ist|sind)/i;
module.exports = function sperre({ file, projects = () => [], outside = () => false, deptsOf = () => [], home = '' }) {
  let R = { zeit: [], aus: null }; const read = () => { try { const x = JSON.parse(fs.readFileSync(file, 'utf8')); R = { zeit: [].concat(x.zeit || []).map(String), aus: Array.isArray(x.aus) ? x.aus.map(String) : null, auto: x.auto !== false, steuern: x.steuern === true }; } catch {} }; read();
  const aus = () => R.aus || ['Privat'], eq = (a, b) => norm(a) === norm(b), full = (p) => path.resolve(String(p).replace(/^~(?=\/|$)/, home));
  const paths = (l) => l.flatMap((n) => (/^[~/]/.test(n) ? [full(n)] : projects().filter((p) => p.path && (eq(p.name, n) || (p.depts || []).some((d) => eq(d, n)))).map((p) => p.path)));
  const inside = (f, l) => l.some((p) => f === p || String(f).startsWith(p + '/'));
  // Bereich nennen: auch Unterabteilungen und deren Projekte
  function level({ p = '', key = null, keys = [], files = [], cwd = '', text = '', kind = '', cmds = [], reach = [] }) {
    const who = [key, ...keys].filter(Boolean), dep = who.flatMap((k) => deptsOf(k)), pd = projects().filter((x) => x.name === p).flatMap((x) => x.depts || []), hit = (l) => l.some((n) => eq(n, p) || pd.some((d) => eq(d, n)) || dep.some((d) => eq(d, n)));
    const A = aus(), Z = R.zeit; if (hit(A) || inside(cwd, paths(A)) || files.some((f) => inside(f, paths(A)))) return 'aus';
    if (kind === 'telefon' || who.some(outside) || hit(Z) || inside(cwd, paths(Z)) || files.some((f) => inside(f, paths(Z)))) return 'zeit';
    // Terminalbefehle: Ein Pfad in einen gesperrten Bereich sperrt. Wer dort Zugriff hat und an unklarem Ort liest, gilt ebenfalls als gesperrt
    const zp = paths(Z), tilde = (x) => (home && x.startsWith(home) ? '~' + x.slice(home.length) : x), free = projects().filter((x) => x.path && !zp.includes(x.path)).map((x) => x.path);
    if (cmds.some((c) => zp.some((x) => c.c.includes(x) || c.c.includes(tilde(x))))) return 'zeit';
    if (reach.some((d) => zp.some((x) => d === x || d.startsWith(x + '/') || x.startsWith(d + '/'))) && cmds.some((c) => !inside(c.w || '', free) && !free.some((x) => c.c.includes(x) || c.c.includes(tilde(x))))) return 'zeit';
    const t = norm(text); return Z.some((n) => !/^[~/]/.test(n) && norm(n).trim().length > 3 && t.includes(norm(n))) ? 'zeit' : 'voll';
  }
  // Thema: Steuerfragen der Firma tauchen auch in anderen Projekten auf. Betroffene Sätze fallen weg, übrig bleibt höchstens der kurze Ersatz
  const heikel = (t) => !!R.steuern && STEUER.test(String(t || '')), thema = (t, statt = '') => { const s = String(t || ''); if (!heikel(s)) return s; let da = false; return s.split(/(?<=[.!?])\s+|\n+/).map((x) => (!heikel(x) ? x : da || !statt ? '' : ((da = true), statt))).filter(Boolean).join(' '); };
  const set = (x) => { const s = (l) => [...new Set((l || []).map((y) => String(y).trim().slice(0, 200)).filter(Boolean))].slice(0, 60); R = { zeit: s(x.zeit), aus: s(x.aus), auto: x.auto !== false, steuern: 'steuern' in x ? x.steuern === true : !!R.steuern }; fs.writeFileSync(file, JSON.stringify(R, null, 1), { mode: 0o600 }); return { ok: true }; };
  return { level, rules: () => ({ zeit: R.zeit, aus: aus(), auto: R.auto !== false, steuern: !!R.steuern }), set, read, thema, heikel };
};
