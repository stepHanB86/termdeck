// TARVI – Instagram und Facebook über die Graph-Schnittstelle von Meta mit der eigenen Meta-App.
// Für eigene Konten reicht dort der einfache Zugang ohne App-Prüfung.
'use strict';
const fs = require('fs'), path = require('../pfad.js'), { call, form, FORM, consent, ApiError } = require('./netz.js');
const V = 'v27.0', SCOPES = ['pages_show_list', 'pages_read_engagement', 'pages_read_user_content', 'pages_manage_posts', 'pages_manage_engagement', 'read_insights', 'business_management', 'instagram_basic', 'instagram_manage_insights', 'instagram_manage_comments', 'instagram_content_publish'].join(',');
const n = (x) => (x === undefined || x === null ? null : Number(x)), sleep = (ms) => new Promise((f) => setTimeout(f, ms));
async function many(list, f, k = 4) { const out = []; let i = 0; await Promise.all(Array.from({ length: Math.min(k, list.length) }, async () => { while (i < list.length) { const j = i++; out[j] = await f(list[j]); } })); return out; }
module.exports = function meta({ urls = {}, open }) {
  const U = { dialog: `https://www.facebook.com/${V}/dialog/oauth`, api: `https://graph.facebook.com/${V}`, vid: `https://graph-video.facebook.com/${V}`, up: 'https://rupload.facebook.com', ...urls };
  const wrap = async (f) => { try { return await f(); } catch (e) { if (e.code === 190) throw new ApiError('Die Anmeldung bei Meta ist abgelaufen. Melde den Kanal neu an.', { login: true }); throw e; } };
  const H = (key) => ({ authorization: `Bearer ${key.token}` }); // Schlüssel nie in der Adresse
  const get = (key, p, q = {}) => wrap(() => call(`${U.api}/${p}?${form(q)}`, { headers: H(key) })), post = (key, p, q = {}) => wrap(() => call(`${U.api}/${p}`, { method: 'POST', headers: { ...H(key), ...FORM }, body: form(q), ms: 120e3 }));
  function login(app) {
    const f = consent({ host: 'localhost', open, make: ({ redirect, state }) => `${U.dialog}?${form({ client_id: app.id, redirect_uri: redirect, state, scope: SCOPES, response_type: 'code', auth_type: 'rerequest' })}` });
    return { stop: f.stop, done: f.done.then(async ({ code, redirect }) => {
      const ex = (o) => call(`${U.api}/oauth/access_token`, { method: 'POST', headers: FORM, body: form({ client_id: app.id, client_secret: app.secret, ...o }) }), a = await ex({ code, redirect_uri: redirect }), b = await ex({ grant_type: 'fb_exchange_token', fb_exchange_token: a.access_token }), key = { token: b.access_token };
      const r = await get(key, 'me/accounts', { fields: 'id,name,access_token,followers_count,picture{url},instagram_business_account{id,username,name,followers_count,profile_picture_url}', limit: 100 }), out = [];
      for (const p of r.data || []) { const k = { token: p.access_token, page: p.id }; out.push({ kind: 'facebook', key: k, me: { ext: p.id, name: p.name, handle: '', f: n(p.followers_count), pic: p.picture?.data?.url || '' } }); const i = p.instagram_business_account; if (i) out.push({ kind: 'instagram', key: { ...k }, me: { ext: i.id, name: i.name || i.username, handle: '@' + i.username, f: n(i.followers_count), pic: i.profile_picture_url || '' } }); }
      if (!out.length) throw new ApiError('Meta hat keine Seite freigegeben. Wähle bei der Anmeldung deine Facebook-Seiten und Instagram-Konten aus.'); return out;
    }) };
  }
  const vals = (r) => Object.fromEntries((r.data || []).map((m) => [m.name, m.total_value?.value ?? m.values?.[0]?.value ?? null]));
  async function sync(kind, key, ext) {
    const warn = [], part = async (what, f) => { try { return await f(); } catch (e) { if (e.login) throw e; if (!warn.some((w) => w.startsWith(what))) warn.push(`${what}: ${e.message}`); return null; } }, videos = [];
    if (kind === 'instagram') {
      const u = await get(key, ext, { fields: 'username,name,followers_count,profile_picture_url' }), l = [];
      await part('Beiträge', async () => { let after; for (let i = 0; i < 3; i++) { const r = await get(key, `${ext}/media`, { fields: 'id,caption,media_type,media_product_type,timestamp,permalink,thumbnail_url,media_url,like_count,comments_count', limit: 50, after }); l.push(...(r.data || [])); after = r.paging?.cursors?.after; if (!r.paging?.next || !after) break; } });
      await many(l, async (m) => { const s = await part('Aufrufe', async () => vals(await get(key, `${m.id}/insights`, { metric: 'views,reach,saved,shares,total_interactions' }))) || {}; let w = {}; if (m.media_product_type === 'REELS') try { w = vals(await get(key, `${m.id}/insights`, { metric: 'reels_skip_rate' })); } catch (e) { if (e.login) throw e; } // laut Meta geschätzt und in Entwicklung, darf also fehlen
        videos.push({ ext: m.id, title: String(m.caption || '').split('\n')[0].slice(0, 120) || 'Beitrag', at: Date.parse(m.timestamp), long: false, views: n(s.views), likes: n(m.like_count), comments: n(m.comments_count), shares: n(s.shares), saves: n(s.saved), skip: n(w.reels_skip_rate), pic: m.thumbnail_url || (m.media_type === 'IMAGE' ? m.media_url : '') || '', url: m.permalink }); });
      return { me: { ext, name: u.name || u.username, handle: '@' + u.username, pic: u.profile_picture_url || '', f: n(u.followers_count) }, videos: videos.sort((a, b) => b.at - a.at), warn };
    }
    const u = await get(key, ext, { fields: 'name,followers_count,picture{url}' }), seen = new Set(), l = [];
    for (const [edge, what] of [['video_reels', 'Reels'], ['videos', 'Videos']]) for (const v of (await part(what, () => get(key, `${ext}/${edge}`, { fields: 'id,title,description,created_time,permalink_url,picture,length,published', limit: 50 })))?.data || []) if (!seen.has(v.id) && v.published !== false) { seen.add(v.id); l.push(v); }
    await many(l, async (v) => { const s = await part('Aufrufe', async () => vals(await get(key, `${v.id}/video_insights`, { metric: 'fb_reels_total_plays,blue_reels_play_count,total_video_views' }))) || {}, c = await part('Reaktionen', () => get(key, v.id, { fields: 'comments.summary(true).limit(0),likes.summary(true).limit(0)' })) || {}; videos.push({ ext: v.id, title: v.title || String(v.description || '').split('\n')[0].slice(0, 120) || 'Video', at: Date.parse(v.created_time), sec: n(v.length), long: v.length > 180, views: n(s.fb_reels_total_plays) ?? n(s.blue_reels_play_count) ?? n(s.total_video_views), likes: n(c.likes?.summary?.total_count), comments: n(c.comments?.summary?.total_count), pic: v.picture || '', url: v.permalink_url ? new URL(v.permalink_url, 'https://www.facebook.com').href : '' }); });
    return { me: { ext, name: u.name, handle: '', pic: u.picture?.data?.url || '', f: n(u.followers_count) }, videos: videos.sort((a, b) => b.at - a.at), warn };
  }
  async function comments(kind, key, ext, videos) {
    const ig = kind === 'instagram', out = []; await many(videos.filter((v) => v.comments !== 0).slice(0, 40), async (v) => { const r = await get(key, `${v.ext}/comments`, { fields: ig ? 'id,text,username,timestamp,like_count,from,replies{username,from}' : 'id,message,from,created_time,like_count,comments{from}', limit: 50, ...(ig ? {} : { order: 'reverse_chronological' }) });
      for (const c of r.data || []) { const own = (x) => x?.from?.id === ext || (ig && x?.username && x.username === key.user), sub = (ig ? c.replies : c.comments)?.data || []; out.push({ ext: c.id, video: v.ext, who: ig ? c.username || '' : c.from?.name || 'Facebook-Nutzer', text: c.text ?? c.message ?? '', at: Date.parse(c.timestamp || c.created_time), likes: n(c.like_count) || 0, mine: own(c), done: sub.some(own), url: v.url }); } }); return out;
  }
  const reply = async (kind, key, ext, text) => (await post(key, `${ext}/${kind === 'instagram' ? 'replies' : 'comments'}`, { message: text })).id;
  const send = async (url, key, file) => { const size = fs.statSync(file).size; return wrap(() => call(url, { method: 'POST', ms: 30 * 60e3, headers: { authorization: `OAuth ${key.token}`, offset: '0', file_size: String(size), 'content-length': String(size) }, body: fs.createReadStream(file) })); };
  const picture = async (key, p, file, more = {}) => { const f = new FormData(); for (const [k, v] of Object.entries(more)) f.append(k, String(v)); f.append('source', new Blob([fs.readFileSync(file)], { type: /\.png$/i.test(file) ? 'image/png' : 'image/jpeg' }), path.basename(file).replace(/[^\w.-]/g, '_')); return wrap(() => call(`${U.api}/${p}`, { method: 'POST', headers: H(key), body: f, ms: 120e3 })); };
  // Instagram kann nicht vorausplanen: vorbereiten, warten, bis das Video verarbeitet ist, und zum Termin veröffentlichen.
  // Das Titelbild muss Meta über eine Adresse abholen, deshalb liegt es kurz unveröffentlicht bei der eigenen Facebook-Seite. Klappt das nicht, geht nichts ohne Titelbild online
  async function prepare(key, ext, x, { pct = () => {}, wait = 5000, rounds = 90 } = {}) {
    let cover, temp; try {
      if (x.cover) { const p = await picture(key, `${key.page}/photos`, x.cover, { published: false, temporary: true }); temp = p.id; const im = (await get(key, p.id, { fields: 'images' })).images || []; cover = im.sort((a, b) => b.width - a.width)[0]?.source; if (!cover) throw new ApiError('Das Titelbild ließ sich nicht hochladen.'); }
      const c = await post(key, `${ext}/media`, { media_type: 'REELS', upload_type: 'resumable', caption: x.text || '', share_to_feed: true, cover_url: cover }); pct(0.1); await send(c.uri || `${U.up}/ig-api-upload/${V}/${c.id}`, key, x.file); pct(0.7);
      for (let i = 0; i < rounds; i++) { const s = await get(key, c.id, { fields: 'status_code,status' }); if (s.status_code === 'FINISHED') { pct(1); return { box: c.id, boxAt: Date.now() }; } if (s.status_code === 'ERROR' || s.status_code === 'EXPIRED') throw new ApiError(`Instagram konnte das Video nicht verarbeiten${s.status ? `: ${String(s.status).slice(0, 160)}` : '.'}`); await sleep(wait); } throw new ApiError('Instagram braucht ungewöhnlich lange für dieses Video.');
    } finally { if (temp) call(`${U.api}/${temp}`, { method: 'DELETE', headers: H(key) }).catch(() => {}); }
  }
  async function publish(key, ext, box) { const r = await post(key, `${ext}/media_publish`, { creation_id: box }); let url = ''; try { url = (await get(key, r.id, { fields: 'permalink' })).permalink || ''; } catch {} return { ext: r.id, url }; }
  // Facebook: hochkant bis 90 Sekunden als Reel, alles andere als normales Video. Geplantes stellt Facebook selbst online
  async function page(key, ext, x, { save, now = Date.now, pct = () => {} }) {
    const later = x.at > now() + 12 * 60e3, reel = x.sec <= 90 && x.h > x.w, when = Math.floor(x.at / 1000); let id = x.ext;
    if (reel) { if (!id) { const a = await post(key, `${ext}/video_reels`, { upload_phase: 'start' }); await send(a.upload_url || `${U.up}/video-upload/${V}/${a.video_id}`, key, x.file); id = a.video_id; save({ ext: id }); pct(0.8); } if (x.cover) await cover(id); save({ sending: true }); await post(key, `${ext}/video_reels`, { upload_phase: 'finish', video_id: id, video_state: later ? 'SCHEDULED' : 'PUBLISHED', scheduled_publish_time: later ? when : undefined, title: x.title, description: x.text }); }
    else {
      const size = fs.statSync(x.file).size, V2 = `${U.vid}/${ext}/videos`, P = (o) => wrap(() => call(V2, { method: 'POST', headers: { ...H(key), ...FORM }, body: form(o), ms: 120e3 })), a = await P({ upload_phase: 'start', file_size: size }); id = a.video_id; let s = +a.start_offset, e = +a.end_offset; const fd = await fs.promises.open(x.file, 'r');
      try { while (s < e) { const b = Buffer.alloc(e - s); await fd.read(b, 0, b.length, s); const f = new FormData(); f.append('upload_phase', 'transfer'); f.append('upload_session_id', a.upload_session_id); f.append('start_offset', String(s)); f.append('video_file_chunk', new Blob([b]), 'teil'); const r = await wrap(() => call(V2, { method: 'POST', headers: H(key), body: f, ms: 10 * 60e3, tries: 3 })); s = +r.start_offset; e = +r.end_offset; pct(Math.min(0.9, s / size)); } } finally { await fd.close(); }
      save({ ext: id, sending: true }); await P({ upload_phase: 'finish', upload_session_id: a.upload_session_id, title: x.title, description: x.text, ...(later ? { published: false, scheduled_publish_time: when } : {}) }); if (x.cover) try { await cover(id); } catch (err) { return { ext: id, later, url: `https://www.facebook.com/${id}`, warn: err.message }; }
    }
    pct(1); return { ext: id, later, url: reel ? `https://www.facebook.com/reel/${id}` : `https://www.facebook.com/${id}` };
    async function cover(v) { try { await picture(key, `${v}/thumbnails`, x.cover, { is_preferred: true }); } catch (e) { throw new ApiError(`Das Titelbild ließ sich nicht setzen: ${e.message}`, { login: e.login }); } }
  }
  const drop = async (key, id) => wrap(() => call(`${U.api}/${id}`, { method: 'DELETE', headers: H(key) }));
  return { login, sync, comments, reply, prepare, publish, page, drop };
};
