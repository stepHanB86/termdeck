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
  fanShare: [0, 0.1, 0.25],    // Mitglieder in Prozent der Abos
  fanEur: 2.5,                 // Euro je Mitglied und Monat, nach Abzug von YouTube
  affRpm: [0, 0, 0],           // Empfehlungslinks: Euro je 1.000 Aufrufe langer Videos, erst wenn eingerichtet
  ownRpm: [0, 0, 0],           // eigene Angebote: Euro je 1.000 Aufrufe auf allen Kanälen, erst wenn es welche gibt
  growShort: [4, 8, 14], growLong: [8, 14, 22], // Wachstum der monatlichen Aufrufe über 24 Monate
  ypp: { subs: 1000, hours: 8000, shorts: 20e6, shortsPay: 10e6, fanSubs: 500, fanHours: 3000, fanShorts: 3e6 }, // Partnerprogramm von YouTube, Regeln ab 01.02.2027
};
// Woher Geld kommen kann, in fester Reihenfolge. Die Bedingungen stehen in needs()
const SOURCES = ['ads', 'deals', 'fb', 'fans', 'shorts', 'aff', 'own'];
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
  const b = start(c, now), k = keep(b.days)[s], rows = []; if (b.followers === null) return { base: b, rows: null }; let f = b.followers, ypp = !!c.partner, fan = ypp; const hours = [], shorts = [], longs = [];
  const m0 = (b.month ?? 0) * k, base = c.kind === 'youtube' ? m0 * (1 - b.share) : m0, perLong = Math.max(b.perLong ?? 0, m0 * 0.01) * [0.5, 0.8, 1.2][s], tail = [0.06, 0.08, 0.1][s], mins = num(c.minutes) ? c.minutes : A.longMinutes, per = clamp(b.per1000 ?? 4, 0.5, 25) * [0.8, 1, 1.1][s]; let start365 = b.hours ?? 0;
  for (let m = 0; m < n; m++) {
    const g = curve(m, n)[s], x = m / (n - 1), sv = base * mix(1, A.growShort[s], g); let lv = 0; const src = {};
    if (c.kind === 'youtube') { longs.push(perLong * mix(1, A.growLong[s], g) * A.longPerWeek * 4.35); lv = longs.at(-1) + longs.slice(0, -1).reduce((a, v) => a + v * tail, 0); hours.push((lv * mins) / 60); shorts.push(sv); }
    f += ((sv + lv) / 1000) * per * (1 - 0.6 * x);
    if (c.kind === 'youtube') {
      const h = hours.slice(-12).reduce((a, v) => a + v, 0) + (m < 11 ? start365 : 0), q = shorts.slice(-3).reduce((a, v) => a + v, 0), was = ypp, wasFan = fan; if (!fan && f >= A.ypp.fanSubs && (h >= A.ypp.fanHours || q >= A.ypp.fanShorts)) fan = true; if (!ypp && f >= A.ypp.subs && (h >= A.ypp.hours || q >= A.ypp.shorts)) ypp = true;
      if (was) { src.ads = (lv / 1000) * A.rpmLong[s]; if (q >= A.ypp.shortsPay) src.shorts = (sv / 1000) * A.rpmShort[s]; } // im ersten Monat prüft YouTube noch
      if (wasFan) src.fans = f * (A.fanShare[s] / 100) * A.fanEur; src.aff = (lv / 1000) * A.affRpm[s];
    } else if (c.kind === 'instagram') { if (f >= A.dealsFrom) src.deals = A.deals[s] * (f / 1000) * A.dealEur[s]; } else if (m >= A.fbFrom) src.fb = (sv / 1000) * A.fbRpm[s];
    src.own = ((sv + lv) / 1000) * A.ownRpm[s]; for (const k of Object.keys(src)) if (!(src[k] > 0)) delete src[k];
    rows.push({ f, v: sv + lv, lv, eur: Object.values(src).reduce((a, x) => a + x, 0), src, ...(c.kind === 'youtube' ? { h: hours.slice(-12).reduce((a, v) => a + v, 0) + (m < 11 ? start365 : 0), q: shorts.slice(-3).reduce((a, v) => a + v, 0), ypp, fan } : {}) });
  }
  return { base: b, rows };
}
// Shorts-Aufrufe der letzten 90 Tage. Ist der Kanal jünger, zählen alle; ohne passenden Messpunkt bleibt es unbekannt
function shorts90(c, now) { const b = start(c, now); if (b.views === null) return null; if (b.days <= 90) return Math.round(b.views * (1 - b.share)); const a = c.points.filter((p) => num(p.v) && p.t <= now - 90 * DAY).sort((x, y) => x.t - y.t).at(-1); return a ? Math.max(0, Math.round((b.views - a.v) * (1 - b.share))) : null; }
// Was ein Kanal für eine Quelle braucht. „or“ fasst Bedingungen zusammen, von denen eine genügt; have null heißt nicht gemessen
function needs(k, c, b, A, now) {
  const Y = A.ypp, f = b.followers, h = b.hours, q = c.kind === 'youtube' ? shorts90(c, now) : null, yt = (subs, hours, sh) => [{ k: 'subs', have: f, need: subs, key: 'f' }, { k: 'hours', have: h, need: hours, key: 'h', or: 1 }, { k: 'shorts90', have: q, need: sh, key: 'q', or: 1 }];
  if (k === 'ads') return c.partner ? [] : yt(Y.subs, Y.hours, Y.shorts); if (k === 'fans') return c.partner ? [] : yt(Y.fanSubs, Y.fanHours, Y.fanShorts); if (k === 'shorts') return [...(c.partner ? [] : [{ k: 'partner', have: 0, need: 1, key: 'ypp' }]), { k: 'shorts90', have: q, need: Y.shortsPay, key: 'q' }]; if (k === 'deals') return [{ k: 'followers', have: f, need: A.dealsFrom, key: 'f' }]; if (k === 'fb') return [{ k: 'invite' }]; return [{ k: 'setup' }];
}
const FITS = { ads: 'youtube', shorts: 'youtube', fans: 'youtube', aff: 'youtube', deals: 'instagram', fb: 'facebook' };
function months(now, n) { const d = new Date(now); return Array.from({ length: n }, (_, i) => { const x = new Date(d.getFullYear(), d.getMonth() + 1 + i, 1); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`; }); }
function forecast({ channels = [], now = Date.now(), assume = {}, n = 24, plain = false } = {}) {
  const A = settings(assume), list = months(now, n), use = channels.filter((c) => !c.off), out = { months: list, assume: A, scenarios: {}, base: {}, goals: [], sources: [], levers: [], days: 0 };
  NAMES.forEach((name, s) => {
    const per = use.map((c) => ({ c, ...channel(c, now, A, n, s) })); if (s === 1) for (const p of per) out.base[p.c.id] = p.base;
    out.scenarios[name] = list.map((month, m) => { const r = { month, f: 0, v: 0, eur: 0, src: {}, by: {} }; for (const p of per) if (p.rows) { const x = p.rows[m]; r.f += x.f; r.v += x.v; r.eur += x.eur; for (const [k, e] of Object.entries(x.src)) r.src[k] = (r.src[k] || 0) + e; r.by[p.c.id] = { f: Math.round(x.f), v: Math.round(x.v), eur: Math.round(x.eur * 100) / 100, src: Object.fromEntries(Object.entries(x.src).map(([k, e]) => [k, Math.round(e * 100) / 100])), ...(x.h !== undefined ? { h: Math.round(x.h), q: Math.round(x.q), lv: Math.round(x.lv), ypp: x.ypp, fan: x.fan } : {}) }; } r.f = Math.round(r.f); r.v = Math.round(r.v); r.eur = Math.round(r.eur); for (const k of Object.keys(r.src)) r.src[k] = Math.round(r.src[k] * 100) / 100; r.gain = r.eur - A.costs; return r; });
  });
  out.known = use.filter((c) => out.base[c.id]?.followers !== null).length; out.days = Math.floor(Math.max(0, ...use.map((c) => out.base[c.id]?.days || 0)));
  // Ziele: der nächste runde Follower-Stand und das Partnerprogramm, jeweils als Spanne aus den drei Szenarien
  for (const c of use) {
    const b = out.base[c.id]; if (!b || b.followers === null) continue;
    const hit = (f) => NAMES.map((name) => { const i = out.scenarios[name].findIndex((r) => r.by[c.id] && f(r.by[c.id])); return i < 0 ? null : list[i]; }), next = [1e3, 5e3, 1e4, 25e3, 5e4, 1e5, 25e4, 5e5, 1e6].find((x) => x > b.followers);
    if (next) { const d = b.daily > 0 ? (next - b.followers) / (b.daily * keep(b.days)[1]) : Infinity; out.goals.push({ id: c.id, kind: 'followers', goal: next, have: b.followers, soon: d <= 31 ? Math.max(1, Math.ceil(d)) : null, when: hit((x) => x.f >= next) }); }
    if (c.kind === 'youtube' && !c.partner) out.goals.push({ id: c.id, kind: 'partner', subs: A.ypp.subs, hours: A.ypp.hours, have: b.followers, haveHours: b.hours, when: hit((x) => x.ypp) });
  }
  if (plain) return out;
  // Je Quelle: ab wann, wie viel und was dafür noch fehlt
  for (const k of SOURCES) {
    const l = use.filter((c) => (!FITS[k] || c.kind === FITS[k]) && out.base[c.id]?.followers !== null), S = NAMES.map((s) => out.scenarios[s]), hit = (s, f) => { const i = S[s].findIndex(f); return i < 0 ? null : list[i]; }; if (!l.length) continue;
    const of = (id) => ({ when: NAMES.map((_, s) => hit(s, (r) => (id ? r.by[id]?.src[k] : r.src[k]) > 0)), m12: S.map((q) => (id ? q[11]?.by[id]?.src[k] : q[11]?.src[k]) || 0), m24: S.map((q) => (id ? q.at(-1).by[id]?.src[k] : q.at(-1).src[k]) || 0), sum: S.map((q) => q.reduce((a, r) => a + ((id ? r.by[id]?.src[k] : r.src[k]) || 0), 0)) });
    out.sources.push({ k, on: !{ aff: A.affRpm, own: A.ownRpm, fans: A.fanShare }[k]?.every((x) => !x), ...of(), channels: k === 'own' ? [] : l.map((c) => ({ id: c.id, ...of(c.id), needs: needs(k, c, out.base[c.id], A, now).map(({ key, ...x }) => ({ ...x, ...(key ? { when: NAMES.map((_, s) => hit(s, (r) => (x.need === 1 ? r.by[c.id]?.[key] : r.by[c.id]?.[key] >= x.need))) } : {}) })) })) });
  }
  // Was sich am meisten lohnt: dieselbe Rechnung mit einer geänderten Stellschraube
  if (out.known) { const tot = (o, s = 'mittel') => o.scenarios[s].reduce((a, r) => a + r.eur, 0), t0 = tot(out), first = (o) => { const i = o.scenarios.mittel.findIndex((r) => r.eur > 0); return i < 0 ? null : list[i]; }, alt = (k, set) => { const o = forecast({ channels, now, assume: { ...assume, ...set }, n, plain: true }); out.levers.push({ k, set, plus: tot(o) - t0, span: ['vorsichtig', 'optimistisch'].map((s) => Math.max(0, tot(o, s) - tot(out, s))), m24: o.scenarios.mittel.at(-1).eur - out.scenarios.mittel.at(-1).eur, first: first(o), was: first(out) }); };
    const yt = use.some((c) => c.kind === 'youtube' && out.base[c.id].followers !== null); if (yt && A.longPerWeek <= 13) alt('long', { longPerWeek: A.longPerWeek + 1 }); if (yt && use.some((c) => c.kind === 'youtube' && !num(c.minutes))) alt('hold', { longMinutes: A.longMinutes + 1 }); if (yt) alt('aff', { affRpm: A.affRpm.map((x, i) => x + [0.5, 1, 2][i]) }); if (use.some((c) => c.kind === 'instagram')) alt('deals', { deals: A.deals.map((x) => x + 1) }); out.levers.sort((a, b) => b.plus - a.plus); }
  return out;
}
module.exports = { forecast, settings, rate, start, DEFAULTS, NAMES, SOURCES };
