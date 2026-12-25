// termdeck – WhatsApp-Verläufe auf diesem Rechner: beide Richtungen, Gruppen, Zitate, Reaktionen, Häkchen, Anhänge.
// Liefert dieselben Antworten wie die Chat-Wege des TARVI-Servers, damit die Oberfläche nur eine Form kennt.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const JID = /^[0-9A-Za-z-]{5,60}@(s\.whatsapp\.net|lid|g\.us)$/, PER_CHAT = 2000, FILE_MAX = 16 * 1024 * 1024, KEEP = 30 * 864e5, HOURLY = 200;
const uid = () => crypto.randomUUID().replace(/-/g, ''), now = () => new Date().toISOString(), RANK = ['sent', 'delivered', 'read', 'played'];

module.exports = function chats({ dir, act, name, linked, fail, onChange = () => {} }) {
  const FILE = path.join(dir, 'chats.json'), MEDIA = path.join(dir, 'medien'); let C; try { C = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { C = {}; }
  let timer = 0; const write = () => { clearTimeout(timer); timer = 0; fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); fs.writeFileSync(FILE + '.neu', JSON.stringify(C), { mode: 0o600 }); fs.renameSync(FILE + '.neu', FILE); }, save = (id) => { if (!timer) { timer = setTimeout(write, 500); timer.unref?.(); } onChange(id); };
  const ops = new Map(), live = new Map(), fetching = new Map(), sent = [];
  const chat = (id, o = {}) => { if (!JID.test(id)) throw fail('Diesen Chat gibt es nicht.', 404); const c = C[id] ||= { id, name: '', group: id.endsWith('@g.us'), read: '', m: [] }; if (o.name) c.name = String(o.name).slice(0, 100); return c; };
  const phone = (id) => (id.endsWith('@s.whatsapp.net') ? id.split('@')[0] : ''), title = (c) => (phone(c.id) && name(phone(c.id))?.name) || c.name || (phone(c.id) ? '+' + phone(c.id) : 'Unbekannt');
  const msg = (c, id) => { const m = c.m.find((x) => x.id === id); if (!m || m.deleted) throw fail('Die Nachricht gibt es nicht mehr.', 404); return m; };
  const quote = (m) => m && { id: m.id, text: (m.text || '').slice(0, 300), me: m.me, name: m.name || '', kind: m.media?.kind || '' };
  // --- was WhatsApp meldet ---
  function add(id, m, o = {}) {
    const c = chat(id, o); if (c.m.some((x) => x.id === m.id) || (o.past && c.forgot?.includes(m.id))) return; const x = { id: m.id, me: !!m.me, sender: m.sender || '', name: m.name || '', text: String(m.text || '').slice(0, 8000), at: m.at || now(), status: m.me ? m.status || 'sent' : 'received', quoted: m.quoted || (m.quotes ? quote(c.m.find((y) => y.id === m.quotes)) || { id: m.quotes, text: m.quoteText || '', me: false, name: '', kind: '' } : null), media: m.media || null, thumb: m.thumb || null, forwarded: !!m.forwarded, reactions: {}, raw: m.raw || null };
    c.m.push(x); if (c.m.length > 1 && c.m.at(-2).at > x.at) c.m.sort((a, b) => (a.at < b.at ? -1 : 1)); if (o.past && !c.read) c.read = now(); if (c.m.length > PER_CHAT) c.m.splice(0, c.m.length - PER_CHAT); if (x.me) c.read = x.at > c.read ? x.at : c.read; live.delete(id); save(id); return x;
  }
  function react(id, key, who, emoji, n = '') { const m = C[id]?.m.find((x) => x.id === key); if (!m) return; if (emoji) m.reactions[who] = { e: String(emoji).slice(0, 16), n }; else delete m.reactions[who]; save(id); }
  function status(id, key, s) { const m = C[id]?.m.find((x) => x.id === key); if (m?.me && RANK.indexOf(s) > RANK.indexOf(m.status)) { m.status = s; save(id); } }
  function change(id, key, me, text) { const m = C[id]?.m.find((x) => x.id === key && x.me === !!me); if (m) { m.text = String(text).slice(0, 8000); m.edited = true; save(id); } }
  function remove(id, key) { const m = C[id]?.m.find((x) => x.id === key); if (m) { Object.assign(m, { deleted: true, text: '', media: null, thumb: null, raw: null, reactions: {} }); fs.rmSync(file(id, key), { force: true }); save(id); } }
  function presence(id, p) { const o = live.get(id) || {}; live.set(id, { ...o, ...p, t: Date.now() }); onChange(id); }
  const file = (id, key) => path.join(MEDIA, crypto.createHash('sha256').update(id + '|' + key).digest('hex').slice(0, 40)), keep = (id, key, b) => { fs.mkdirSync(MEDIA, { recursive: true, mode: 0o700 }); fs.writeFileSync(file(id, key), b, { mode: 0o600 }); };
  try { for (const f of fs.readdirSync(MEDIA)) { const p = path.join(MEDIA, f); if (Date.now() - fs.statSync(p).mtimeMs > KEEP) fs.rmSync(p); } } catch {}
  // --- was der Nutzer tut: jede Aktion läuft höchstens einmal ---
  let line = Promise.resolve();
  function op(kind, id, info, run) {
    if (!linked()) throw fail('WhatsApp ist nicht gekoppelt.', 409); if (kind === 'send') { while (sent.length && Date.now() - sent[0] > 36e5) sent.shift(); if (sent.length >= HOURLY) throw fail(`Höchstens ${HOURLY} Nachrichten pro Stunde. Bitte später erneut versuchen.`, 429); sent.push(Date.now()); }
    const o = { id: uid(), kind, chat: id, ...info, at: now(), status: 'queued', error: '' }; ops.set(o.id, o); if (ops.size > 400) ops.delete(ops.keys().next().value);
    line = line.then(async () => { if (!ops.has(o.id)) return; o.status = 'running'; try { await run(); ops.delete(o.id); } catch (e) { o.status = 'failed'; o.error = e.nice ? e.message : 'WhatsApp hat das nicht angenommen.'; } onChange(id); }); return { op: o.id };
  }
  const nice = (t) => Object.assign(new Error(t), { nice: true });
  const POST = {
    send(b) {
      const c = chat(b.chat), q = b.quoted ? msg(c, b.quoted) : null, text = String(b.text || ''); let data = null, media = null;
      if (b.data) { data = Buffer.from(b.data, 'base64'); if (!data.length || data.length > FILE_MAX) throw fail('Dateien dürfen höchstens 16 MB groß sein.', 413); const mime = b.mime || 'application/octet-stream', kind = /^image\/(jpeg|png|webp)$/.test(mime) ? 'image' : mime === 'video/mp4' ? 'video' : mime.startsWith('audio/') ? 'audio' : 'document'; media = { kind, mime, size: data.length, name: String(b.name || 'Datei').replace(/[\x00-\x1f/\\]/g, '_').slice(0, 200), voice: !!b.voice, seconds: +b.seconds || 0 }; }
      else if (!text.trim()) throw fail('Die Nachricht ist leer.');
      return op('send', b.chat, { text, file: media?.name || '', what: media?.kind || '' }, async () => { const r = await act.send(b.chat, { text, data, media, quoted: q?.raw || null }); const m = add(b.chat, { id: r.id || uid(), me: true, text, media, quoted: quote(q), raw: r.raw, thumb: media?.kind === 'image' && data.length < 60000 ? b.data : null }); if (data && m) keep(b.chat, m.id, data); });
    },
    forward(b) { const m = msg(chat(b.chat), b.id); chat(b.to); return op('send', b.to, { text: m.text }, async () => { const r = m.raw ? await act.forward(b.to, m.raw) : await act.send(b.to, { text: m.text }); add(b.to, { id: r.id ||= uid(), me: true, text: m.text, media: m.media, thumb: m.thumb, forwarded: true, raw: r.raw }); if (fs.existsSync(file(b.chat, m.id))) keep(b.to, r.id, fs.readFileSync(file(b.chat, m.id))); }); },
    react(b) { const m = msg(chat(b.chat), b.id); return op('react', b.chat, {}, async () => { await act.react(b.chat, m, b.emoji || ''); react(b.chat, m.id, 'me', b.emoji); }); },
    edit(b) { const m = msg(chat(b.chat), b.id); if (!String(b.text || '').trim()) throw fail('Die Nachricht ist leer.'); return op('edit', b.chat, {}, async () => { if (!m.me || m.media || Date.now() - new Date(m.at) > 9e5) throw nice('Ändern geht nur bei eigenen Textnachrichten in den ersten 15 Minuten.'); await act.edit(b.chat, m, b.text); change(b.chat, m.id, true, b.text); }); },
    delete(b) { const c = chat(b.chat); if (b.on === false) { c.forgot = [...(c.forgot || []), b.id].slice(-500); c.m = c.m.filter((x) => x.id !== b.id); fs.rmSync(file(b.chat, b.id), { force: true }); save(b.chat); return { deleted: true }; } const m = msg(c, b.id); return op('delete', b.chat, {}, async () => { if (!m.me) throw nice('Für alle löschen geht nur bei eigenen Nachrichten.'); await act.remove(b.chat, m); remove(b.chat, m.id); }); },
    typing(b) { return op('typing', b.chat, {}, () => act.typing(b.chat, b.on !== false, !!b.audio)); },
    history(b) { const m = chat(b.chat).m[0]; if (!m) throw fail('Zu diesem Chat gibt es hier noch keine Nachricht, an der das Handy anknüpfen kann.', 409); return op('history', b.chat, {}, () => act.history(b.chat, m)); },
    open(b) { const c = chat(b.chat); return op('open', b.chat, {}, async () => { await act.open(b.chat); if (!c.picAt || Date.now() - c.picAt > 7 * 864e5) await picture(c); }); },
    read(b) { const c = chat(b.chat); if (b.on === false) { c.marked = true; save(b.chat); return { unread: true }; } const l = c.m.filter((m) => !m.me && m.at > (c.read || '')); c.read = now(); c.marked = false; save(b.chat); if (l.length && linked()) op('read', b.chat, {}, () => act.read(b.chat, l)); return { marked: l.length }; },
    flags(b) { const c = chat(b.chat); for (const k of ['pinned', 'archived', 'muted']) if (typeof b[k] === 'boolean') c[k] = b[k]; save(b.chat); return { saved: true }; },
    star(b) { msg(chat(b.chat), b.id).starred = b.on !== false; save(b.chat); return { starred: b.on !== false }; },
  };
  async function picture(c) { c.picAt = Date.now(); try { const b = await act.avatar(c.id); c.pic = b ? Buffer.from(b).toString('base64') : ''; } catch { c.pic = ''; } save(c.id); }
  const view = (c, m) => { const { raw: _r, reactions: r, ...x } = m; return { ...x, name: (c.group && name(m.sender.split('@')[0])?.name) || m.name, edited: !!m.edited, deleted: !!m.deleted, starred: !!m.starred, reactions: Object.entries(r || {}).map(([who, v]) => ({ who, emoji: v.e, name: v.n })) }; };
  return {
    // Alle Gruppen des Kontos, auch solche ohne neue Nachricht
    groups(l) { const on = new Set(l.map((g) => g.id)); for (const g of l) { const c = chat(g.id, { name: g.name }); c.group = true; c.closed = !!g.closed; c.gone = false; if (!c.read) c.read = now(); } for (const c of Object.values(C)) if (c.group && !on.has(c.id)) c.gone = c.closed = true; save(''); },
    add, react, status, change, remove, presence, write, has: (id, key) => !!C[id]?.m.some((x) => x.id === key), all: () => C, rename: (id, n) => { if (C[id] && n) { C[id].name = n; save(id); } },
    list(q = '') {
      const l = Object.values(C).filter((c) => c.m.length || (c.group && !c.gone)).map((c) => { const m = c.m.at(-1) || { id: '', text: '', at: null, me: false, status: '', name: '' }, p = live.get(c.id), k = name(phone(c.id)); return { id: c.id, name: title(c), contact_id: k?.id || '', phone: phone(c.id), group: !!c.group, closed: !!c.closed, pinned: !!c.pinned, archived: !!c.archived, muted: !!c.muted, marked: !!c.marked, unread: c.m.filter((x) => !x.me && !x.deleted && x.at > (c.read || '')).length, online: !!p?.online && Date.now() - p.t < 9e5, last_seen: p?.seen || null, typing: p?.typing && Date.now() - p.t < 2e4 ? p.typing : '', picture: c.pic ? String(c.picAt) : '', last: { id: m.id, text: (m.text || '').slice(0, 200), at: m.at, me: m.me, status: m.status, deleted: !!m.deleted, kind: m.media?.kind || '', voice: !!m.media?.voice, name: m.name } }; }).sort((a, b) => !!b.pinned - !!a.pinned || ((a.last.at || '') < (b.last.at || '') ? 1 : -1));
      const s = String(q).trim().toLowerCase(), hits = s.length > 1 ? Object.values(C).flatMap((c) => c.m.filter((m) => !m.deleted && m.text?.toLowerCase().includes(s)).map((m) => ({ chat: c.id, id: m.id, text: m.text, at: m.at, from_me: m.me }))).sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 40) : []; return { chats: l.slice(0, 400), hits };
    },
    pictures() { const l = Object.values(C).filter((c) => !c.picAt).slice(0, 12); if (linked()) for (const c of l) op('avatar', c.id, {}, () => picture(c)); return { pictures: Object.fromEntries(Object.values(C).filter((c) => c.pic).map((c) => [c.id, c.pic])) }; },
    page(id, before, limit = 60) { const c = C[id] || { m: [] }, t = before ? new Date(before).toISOString() : '', l = t ? c.m.filter((m) => m.at < t) : c.m, n = Math.min(200, Math.max(1, +limit || 60)); return { messages: l.slice(-n).map((m) => view(c, m)), more: l.length > n, waiting: [...ops.values()].filter((o) => o.chat === id && o.kind === 'send').map((o) => ({ id: o.id, text: o.text, file: o.file, kind: o.what, at: o.at, status: o.status, error: o.error })) }; },
    media(id, key) { const m = msg(chat(id), key), f = file(id, key), k = id + key; if (fs.existsSync(f)) return { mime: m.media?.mime || 'application/octet-stream', data: fs.readFileSync(f).toString('base64') }; const o = ops.get(fetching.get(k)); if (o?.status === 'failed') { fetching.delete(k); throw fail(o.error, 410); } if (!o) fetching.set(k, op('media', id, {}, async () => { if (!m.raw) throw nice('Dieser Anhang ist nur noch am Handy vorhanden.'); const b = await act.download(m.raw); if (!b?.length) throw nice('WhatsApp hat diesen Anhang nicht mehr.'); keep(id, key, b); }).op); return { pending: true }; },
    drop(k) { const o = ops.get(k); if (o && o.status !== 'running') ops.delete(k); return { dropped: !!o }; },
    post(k, b) { if (!POST[k]) throw fail('Dieser Weg ist nicht freigegeben.', 404); return POST[k](b); },
  };
};
module.exports.JID = JID;
