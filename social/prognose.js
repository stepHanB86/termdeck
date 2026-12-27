// termdeck – Hochrechnung für die eigenen Kanäle: 24 Monate, drei Szenarien, aus den gemessenen Zahlen.
// Reine Rechnung ohne Zugriff auf Dateien oder Netz. Was nicht gemessen ist, steht als Annahme in DEFAULTS und lässt sich ändern.
'use strict';
const DAY = 864e5, NAMES = ['vorsichtig', 'mittel', 'optimistisch'];
// Dreierwerte gelten für vorsichtig / mittel / optimistisch
const DEFAULTS = {
  longPerWeek: 1,              // lange Videos je Woche und YouTube-Kanal
  longMinutes: 5,              // angesehene Minuten je Aufruf eines langen Videos, solange nichts gemessen ist
  costs: 0,                    // laufende Kosten im Monat, Euro
  rpmLong: [4, 5.5, 7],        // Euro je 1.000 Aufrufe langer Videos
  rpmShort: [0.03, 0.05, 0.06],
  dealsFrom: 5000,             // Kooperationen erst ab so vielen Followern
  deals: [0.5, 1, 2],          // Kooperationen im Monat
  dealEur: [10, 15, 20],       // Euro je 1.000 Follower und Kooperation
  fbFrom: 6,                   // Facebook zahlt frühestens nach so vielen Monaten
  fbRpm: [0.1, 0.2, 0.3],
  growShort: [4, 8, 14], growLong: [8, 14, 22], // Wachstum der monatlichen Aufrufe über 24 Monate
  ypp: { subs: 1000, hours: 8000, shorts: 20e6, shortsPay: 10e6 }, // Partnerprogramm von YouTube, Regeln ab 01.02.2027
};
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), num = (x) => typeof x === 'number' && Number.isFinite(x), mix = (a, b, t) => a + (b - a) * t;
function settings(own = {}) {
  const o = structuredClone(DEFAULTS); if (!own || typeof own !== 'object') return o;
  for (const k of Object.keys(DEFAULTS)) { const v = own[k], d = DEFAULTS[k]; if (Array.isArray(d)) { if (Array.isArray(v) && v.length === 3 && v.every((x) => num(x) && x >= 0 && x < 1e6)) o[k] = v; } else if (num(d) && num(v) && v >= 0 && v < 1e7) o[k] = v; }
  o.longPerWeek = clamp(o.longPerWeek, 0, 14); return o;
}
// Tägliche Rate aus den Messpunkten der letzten 28 Tage. Ohne zwei Punkte im Abstand von mindestens 20 Stunden gibt es keine
function rate(points, key, now, days = 28) {
  const l = points.filter((p) => num(p[key]) && p.t <= now).sort((a, b) => a.t - b.t); if (l.length < 2) return null; const z = l.at(-1), a = l.find((p) => p.t >= z.t - days * DAY && z.t - p.t >= DAY * 0.8); return a ? (z[key] - a[key]) / ((z.t - a.t) / DAY) : null;
}
// Wie viele Tage der Kanal schon Zahlen hat: vom ersten Video oder ersten Messpunkt an
const age = (c, now) => { const t = [...c.points.map((p) => p.t), ...c.videos.map((v) => v.at)].filter(num); return t.length ? Math.max(0, (now - Math.min(...t)) / DAY) : 0; };
// Der Schwung der ersten Tage hält selten: Je kürzer gemessen wurde, desto stärker wird er abgezogen
const trust = (days) => clamp((days - 7) / 53, 0, 1), keep = (days) => [[0.12, 0.8], [0.2, 1], [0.35, 1.15]].map(([a, b]) => mix(a, b, trust(days)));
function curve(m, n, k = [0.35, 0.4, 0.45], mid = [14, 12, 10]) { return NAMES.map((_, s) => { const L = (t) => 1 / (1 + Math.exp(-k[s] * (t - mid[s]))); return clamp((L(m) - L(0)) / (L(n - 1) - L(0)), 0, 1); }); }
function start(c, now) { // Ausgangslage eines Kanals, null heißt: nicht gemessen
  const p = [...c.points].sort((a, b) => a.t - b.t), last = (k) => p.findLast((x) => num(x[k]))?.[k] ?? null, days = age(c, now), views = last('v'), long = c.videos.filter((v) => v.long && num(v.views)), short = c.videos.filter((v) => !v.long && num(v.views));
  const lv = long.reduce((a, v) => a + v.views, 0), daily = rate(p, 'v', now) ?? (views !== null && days >= 1 ? views / days : null), share = lv + short.reduce((a, v) => a + v.views, 0) ? lv / (lv + short.reduce((a, v) => a + v.views, 0)) : 0;
  return { followers: last('f'), views, hours: last('h'), days, month: daily === null ? null : Math.max(0, daily * 30.4), share, perLong: long.length ? lv / long.length : null, per1000: views && num(last('f')) ? (last('f') / views) * 1000 : null, daily: rate(p, 'f', now, 7) ?? (days >= 1 && num(last('f')) ? last('f') / days : null) };
}
function channel(c, now, A, n, s, paid) {
  const b = start(c, now), k = keep(b.days)[s], rows = []; if (b.followers === null) return { base: b, rows: null }; let f = b.followers, ypp = !!c.partner; const hours = [], shorts = [], longs = [];
  const m0 = (b.month ?? 0) * k, base = c.kind === 'youtube' ? m0 * (1 - b.share) : m0, perLong = Math.max(b.perLong ?? 0, m0 * 0.01) * [0.5, 0.8, 1.2][s], tail = [0.06, 0.08, 0.1][s], mins = num(c.minutes) ? c.minutes : A.longMinutes, per = clamp(b.per1000 ?? 4, 0.5, 25) * [0.8, 1, 1.1][s]; let start365 = b.hours ?? 0;
  for (let m = 0; m < n; m++) {
    const g = curve(m, n)[s], x = m / (n - 1), sv = base * mix(1, A.growShort[s], g); let lv = 0, eur = 0;
    if (c.kind === 'youtube') { longs.push(perLong * mix(1, A.growLong[s], g) * A.longPerWeek * 4.35); lv = longs.at(-1) + longs.slice(0, -1).reduce((a, v) => a + v * tail, 0); hours.push((lv * mins) / 60); shorts.push(sv); }
    f += ((sv + lv) / 1000) * per * (1 - 0.6 * x);
    if (c.kind === 'youtube') {
      const h = hours.slice(-12).reduce((a, v) => a + v, 0) + (m < 11 ? start365 : 0), q = shorts.slice(-3).reduce((a, v) => a + v, 0), was = ypp; if (!ypp && f >= A.ypp.subs && (h >= A.ypp.hours || q >= A.ypp.shorts)) ypp = true;
      if (was) eur = (lv / 1000) * A.rpmLong[s] + (q >= A.ypp.shortsPay ? (sv / 1000) * A.rpmShort[s] : 0); // im ersten Monat prüft YouTube noch
      rows.push({ f, v: sv + lv, h, eur, ypp });
    } else { eur = c.kind === 'instagram' ? (f >= A.dealsFrom ? A.deals[s] * (f / 1000) * A.dealEur[s] : 0) : m >= A.fbFrom ? (sv / 1000) * A.fbRpm[s] : 0; rows.push({ f, v: sv, eur }); }
  }
  return { base: b, rows };
}
function months(now, n) { const d = new Date(now); return Array.from({ length: n }, (_, i) => { const x = new Date(d.getFullYear(), d.getMonth() + 1 + i, 1); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`; }); }
function forecast({ channels = [], now = Date.now(), assume = {}, n = 24 } = {}) {
  const A = settings(assume), list = months(now, n), use = channels.filter((c) => !c.off), out = { months: list, assume: A, scenarios: {}, base: {}, goals: [], days: 0 };
  NAMES.forEach((name, s) => {
    const per = use.map((c) => ({ c, ...channel(c, now, A, n, s) })); if (s === 1) for (const p of per) out.base[p.c.id] = p.base;
    out.scenarios[name] = list.map((month, m) => { const r = { month, f: 0, v: 0, eur: 0, by: {} }; for (const p of per) if (p.rows) { const x = p.rows[m]; r.f += x.f; r.v += x.v; r.eur += x.eur; r.by[p.c.id] = { f: Math.round(x.f), v: Math.round(x.v), eur: Math.round(x.eur * 100) / 100, ...(x.h !== undefined ? { h: Math.round(x.h), ypp: x.ypp } : {}) }; } r.f = Math.round(r.f); r.v = Math.round(r.v); r.eur = Math.round(r.eur); r.gain = r.eur - A.costs; return r; });
  });
  out.known = use.filter((c) => out.base[c.id]?.followers !== null).length; out.days = Math.floor(Math.max(0, ...use.map((c) => out.base[c.id]?.days || 0)));
  // Ziele: der nächste runde Follower-Stand und das Partnerprogramm, jeweils als Spanne aus den drei Szenarien
  for (const c of use) {
    const b = out.base[c.id]; if (!b || b.followers === null) continue;
    const hit = (f) => NAMES.map((name) => { const i = out.scenarios[name].findIndex((r) => r.by[c.id] && f(r.by[c.id])); return i < 0 ? null : list[i]; }), next = [1e3, 5e3, 1e4, 25e3, 5e4, 1e5, 25e4, 5e5, 1e6].find((x) => x > b.followers);
    if (next) { const d = b.daily > 0 ? (next - b.followers) / (b.daily * keep(b.days)[1]) : Infinity; out.goals.push({ id: c.id, kind: 'followers', goal: next, have: b.followers, soon: d <= 31 ? Math.max(1, Math.ceil(d)) : null, when: hit((x) => x.f >= next) }); }
    if (c.kind === 'youtube' && !c.partner) out.goals.push({ id: c.id, kind: 'partner', subs: A.ypp.subs, hours: A.ypp.hours, have: b.followers, haveHours: b.hours, when: hit((x) => x.ypp) });
  }
  return out;
}
module.exports = { forecast, settings, rate, start, DEFAULTS, NAMES };
