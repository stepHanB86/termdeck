// termdeck – Social: öffentliche Zahlen eines YouTube-Kanals, ganz ohne Konto und Zugang. Gelesen wird nur, was jeder Besucher der Kanalseite sieht.
// Ab 1.000 Abos zeigt YouTube gerundete Werte; das wird mitgeteilt („rund“), damit niemand sie für genau hält.
'use strict';
const AGENT = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36';
// „1.046“, „1,23 Tsd.“, „2,1 Mio.“, „Keine“ → Zahl
function zahl(t) { const s = String(t || '').replace(/\u00a0/g, ' ').trim(); if (/^keine?\b/i.test(s)) return { n: 0, rund: false }; const m = /^([\d.]+)(?:,(\d+))?\s*(Tsd|Mio|Mrd)?/.exec(s); if (!m) return null; const n = Number(m[1].replace(/\./g, '') + (m[2] ? '.' + m[2] : '')) * ({ Tsd: 1e3, Mio: 1e6, Mrd: 1e9 }[m[3]] || 1); return Number.isFinite(n) ? { n: Math.round(n), rund: !!m[3] } : null; }
const AUF = /((?:Keine|[\d.]+(?:,\d+)?)(?:[ \u00a0](?:Tsd|Mio|Mrd)\.)?)[ \u00a0]Aufrufe?/, ABO = /((?:Keine|[\d.]+(?:,\d+)?)(?:[ \u00a0](?:Tsd|Mio|Mrd)\.)?)[ \u00a0]Abonnent/;
function lies(html) {
  const m = /ytInitialData\s*=\s*(\{.*?\});<\/script>/s.exec(html); if (!m) return null; let d; try { d = JSON.parse(m[1]); } catch { return null; } const list = [], seen = new Set(); let n = 0;
  const add = (ext, title, text, long, sec) => { if (!/^[\w-]{11}$/.test(ext || '') || !title || seen.has(ext)) return; seen.add(ext); const v = zahl((AUF.exec(text) || [])[1]); list.push({ ext, title: String(title).slice(0, 200), views: v ? v.n : null, long, ...(sec ? { sec } : {}), url: long ? `https://www.youtube.com/watch?v=${ext}` : `https://www.youtube.com/shorts/${ext}`, pic: `https://i.ytimg.com/vi/${ext}/hqdefault.jpg` }); };
  (function walk(o, tief) { if (!o || typeof o !== 'object' || tief > 60 || n++ > 2e5) return; if (Array.isArray(o)) { for (const x of o) walk(x, tief + 1); return; }
    const s = o.shortsLockupViewModel, l = o.lockupViewModel, v = o.videoRenderer || o.gridVideoRenderer;
    if (s) { const t = String(s.accessibilityText || ''), k = t.search(new RegExp(',\\s*' + AUF.source)); add(s.onTap?.innertubeCommand?.reelWatchEndpoint?.videoId || String(s.entityId || '').slice(-11), k > 0 ? t.slice(0, k) : s.overlayMetadata?.primaryText?.content, t, false); }
    else if (l) { const t = JSON.stringify(l.metadata || {}), z = /"text":"(\d+(?::\d\d)+)"/.exec(JSON.stringify(l.contentImage || {})), sec = z ? z[1].split(':').reduce((a, x) => a * 60 + +x, 0) : 0; if (!l.contentType || /VIDEO/.test(l.contentType)) add(l.contentId, l.metadata?.lockupMetadataViewModel?.title?.content, t, true, sec); }
    else if (v) add(v.videoId, v.title?.runs?.[0]?.text || v.title?.simpleText, JSON.stringify(v.viewCountText || ''), true);
    for (const k in o) walk(o[k], tief + 1); })(d, 0);
  const a = zahl((ABO.exec(JSON.stringify(d.header || {})) || ABO.exec(html) || [])[1]), id = /"externalId":"(UC[\w-]{22})"/.exec(html);
  return { f: a ? a.n : null, rund: !!a?.rund, id: id ? id[1] : '', name: d.metadata?.channelMetadataRenderer?.title || '', videos: list };
}
module.exports = ({ url = 'https://www.youtube.com' } = {}) => ({ async read(handle) {
  const h = String(handle || '').trim(), at = /^UC[\w-]{22}$/.test(h) ? `channel/${h}` : `@${encodeURIComponent(h.replace(/^@/, ''))}`; if (at === '@' || url === 'aus') return null; const out = { f: null, rund: false, id: '', name: '', videos: [] }; let ok = 0;
  for (const tab of ['shorts', 'videos']) { const r = await fetch(`${url}/${at}/${tab}?hl=de`, { headers: { 'user-agent': AGENT, 'accept-language': 'de', cookie: 'SOCS=CAI' }, signal: AbortSignal.timeout(20000) }); if (r.status === 404) throw Error('Diesen Kanal gibt es bei YouTube nicht. Prüf den Namen mit @.'); if (!r.ok) throw Error(`YouTube antwortet mit Fehler ${r.status}.`); const x = lies(await r.text()); if (!x) continue; ok++; out.f ??= x.f; out.rund ||= x.rund; out.id ||= x.id; out.name ||= x.name; for (const v of x.videos) if (!out.videos.some((y) => y.ext === v.ext)) out.videos.push(v); }
  if (!ok) throw Error('Die Kanalseite ließ sich nicht lesen. Der nächste Versuch läuft von selbst.'); return out; } });
module.exports.lies = lies; module.exports.zahl = zahl;
