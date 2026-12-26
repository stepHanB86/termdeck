// termdeck – Raum-Server: verteilt verschlüsselte Nachrichten, bewahrt sie auf, lässt Gäste ein und stellt Eintrittskarten für Bild und Ton (LiveKit) aus.
// Er kennt weder Namen noch Inhalte. Keine Abhängigkeiten.
const http = require('http'), net = require('net'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const E = process.env, sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex'), same = (a, b) => a?.length === b?.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b)), uid = (n = 9) => crypto.randomBytes(n).toString('base64url');
const HEUTE = 12 * 3600e3; // so lange gilt ein einmaliger Zutritt
const LIM = { ev: 400e3, blob: 95e6, room: 2e9, all: 20e9, log: 60e6, people: 60 };

module.exports = function raumServer({ dir, createKey, web = path.join(__dirname, 'web'), lk = {}, proxy = false, log = () => {} }) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); const rooms = new Map(), bad = new Map();
  const ID = /^[a-z]{3}-[a-z]{4}-[a-z]{3}$/, at = (id, ...p) => path.join(dir, id, ...p);
  function load(id) {
    if (!ID.test(id)) return null; let r = rooms.get(id); if (r) return r; let j; try { j = JSON.parse(fs.readFileSync(at(id, 'raum.json'), 'utf8')); } catch { return null; }
    let ev = []; try { ev = fs.readFileSync(at(id, 'verlauf.jsonl'), 'utf8').split('\n').flatMap((l) => { try { return l ? [JSON.parse(l)] : []; } catch { return []; } }); } catch {}
    r = { ...j, ev, seq: ev.at(-1)?.seq || 0, bytes: ev.reduce((n, e) => n + e.d.length, 0), subs: new Set() }; rooms.set(id, r); return r;
  }
  const save = (r) => { const { ev, seq, bytes, subs, ...j } = r, f = at(r.id, 'raum.json'); r.used = j.used = Date.now(); fs.writeFileSync(f + '.t', JSON.stringify(j), { mode: 0o600 }); fs.renameSync(f + '.t', f); };
  const put = (s, m) => { try { s.res.write(`data: ${JSON.stringify(m)}\n\n`); } catch {} };
  const inside = (r) => [...r.subs].filter((s) => r.people[s.mid]?.state === 'da');
  const roster = (r, all) => ({ k: 'da', room: { lobby: r.lobby, locked: !!r.locked }, people: Object.entries(r.people).filter(([, p]) => all || p.state === 'da').map(([mid, p]) => ({ mid, name: p.name, kind: p.kind, host: !!p.host, state: p.state, fest: !p.bis, on: [...r.subs].some((s) => s.mid === mid), ...(all ? { seen: p.seen || 0, invited: !!p.invited } : {}) })) });
  // Wer im Warteraum sitzt, erfährt nur seinen eigenen Stand; die Liste der Wartenden sieht nur die Leitung
  const people = (r) => { for (const s of r.subs) { const p = r.people[s.mid]; if (!p) continue; put(s, p.state === 'da' ? roster(r, p.host) : { k: 'da', room: { lobby: r.lobby, hostOn: inside(r).some((x) => r.people[x.mid].host) }, people: [{ mid: s.mid, name: p.name, kind: p.kind, state: p.state, on: true }] }); } };
  const catchUp = (r, s, since) => { for (const e of r.ev) if (e.seq > since) put(s, { k: 'e', ...e }); put(s, { k: 'bereit', seq: r.seq }); };
  const jwt = (p) => { const b = (o) => Buffer.from(JSON.stringify(o)).toString('base64url'), t = `${b({ alg: 'HS256', typ: 'JWT' })}.${b({ iss: lk.key, nbf: Math.floor(Date.now() / 1000) - 10, exp: Math.floor(Date.now() / 1000) + 6 * 3600, ...p })}`; return `${t}.${crypto.createHmac('sha256', lk.secret).update(t).digest('base64url')}`; };
  const twirp = async (m, o, room) => { const r = await fetch(`http://${lk.host || '127.0.0.1'}:${lk.port || 7880}/twirp/livekit.RoomService/${m}`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${jwt({ sub: 'raum', video: { roomAdmin: true, room, roomList: true, roomCreate: true } })}` }, body: JSON.stringify({ room, ...o }) }); return r.ok ? r.json() : null; };
  const drop = (r, mid, why) => { for (const s of [...r.subs]) if (s.mid === mid) { put(s, { k: 'raus', why }); s.res.end(); r.subs.delete(s); } if (lk.key) twirp('RemoveParticipant', { identity: mid }, r.id).catch(() => {}); };
  const body = (q, max) => new Promise((ok, no) => { const l = []; let n = 0; q.on('data', (d) => { n += d.length; if (n > max) { no(Object.assign(new Error('Das ist zu groß.'), { code: 413 })); q.resume(); q.removeAllListeners('data'); } else l.push(d); }); q.on('end', () => ok(Buffer.concat(l))); q.on('error', no); q.on('aborted', () => no(new Error('abgebrochen'))); });
  const json = async (q) => { try { return JSON.parse((await body(q, LIM.ev + 2000)).toString('utf8')) || {}; } catch (e) { throw Object.assign(new Error(e.code === 413 ? e.message : 'Das kam nicht vollständig an.'), { code: e.code || 400 }); } };
  const du = (d) => { try { return fs.readdirSync(d, { withFileTypes: true }).reduce((n, f) => n + (f.isDirectory() ? du(path.join(d, f.name)) : fs.statSync(path.join(d, f.name)).size), 0); } catch { return 0; } };
  const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
  const CSP = "default-src 'none'; script-src 'self'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob:; font-src 'self'; connect-src 'self' ws: wss:; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
  function page(q, r, p) {
    if (p === '/handy' || (p === '/' && /^deck\./i.test(q.headers.host || ''))) { r.writeHead(302, { location: '/handy/', 'cache-control': 'no-store' }); return r.end(); } // TermDeck fürs Handy
    const f = p === '/handy/' ? 'handy/index.html' : p === '/' || /^\/[rm]\//.test(p) ? 'index.html' : decodeURIComponent(p.slice(1)), full = path.join(web, f), ext = path.extname(full); if (!full.startsWith(web + path.sep) || !TYPES[ext] || !fs.existsSync(full)) { r.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }); return r.end('Diese Seite gibt es nicht.'); }
    const st = fs.statSync(full), tag = `"${st.size.toString(36)}-${Math.floor(st.mtimeMs).toString(36)}"`, h = { 'content-type': TYPES[ext], 'cache-control': 'private, no-cache', etag: tag, 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex, nofollow', 'content-security-policy': CSP, 'permissions-policy': 'camera=(self), microphone=(self), display-capture=(self), fullscreen=(self), geolocation=(), payment=()', 'strict-transport-security': 'max-age=31536000' };
    if (q.headers['if-none-match'] === tag) { r.writeHead(304, h); return r.end(); } r.writeHead(200, { ...h, 'content-length': st.size }); if (q.method === 'HEAD') return r.end(); fs.createReadStream(full).pipe(r);
  }
  async function handle(q, r) {
    const u = new URL(q.url, 'http://x'), p = u.pathname, ip = (proxy && q.headers['cf-connecting-ip']) || q.socket.remoteAddress, cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type, x-host, x-member, x-create', 'access-control-allow-methods': 'GET, POST, PUT, DELETE', 'access-control-max-age': '86400' };
    const send = (c, o) => { r.writeHead(c, { ...cors, 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }); r.end(JSON.stringify(o)); }, no = (c, t) => { throw Object.assign(new Error(t), { code: c }); };
    try {
      if (q.method === 'OPTIONS') { r.writeHead(204, cors); return r.end(); }
      if (p === '/gesund') return send(200, { ok: true, rooms: rooms.size, media: !!lk.key }); if (lk.key && /^\/rtc(\/|$)/.test(p)) { const x = http.request({ host: lk.host || '127.0.0.1', port: lk.port || 7880, path: q.url, method: q.method, headers: q.headers }, (y) => { r.writeHead(y.statusCode, y.headers); y.pipe(r); }); x.on('error', () => { r.writeHead(502); r.end(); }); return void q.pipe(x); }
      if (!p.startsWith('/api/')) return q.method === 'GET' || q.method === 'HEAD' ? page(q, r, p) : send(405, { error: 'So geht das nicht.' });
      const b = bad.get(ip), slow = b && Date.now() - b.t < 60000; if (slow && b.n > 40) return send(429, { error: 'Zu viele Versuche. Bitte eine Minute warten.' }); const miss = (c, t) => { if (bad.size > 5000) bad.clear(); bad.set(ip, { n: slow ? b.n + 1 : 1, t: slow ? b.t : Date.now() }); no(c, t); };
      if (p === '/api/rooms' && q.method === 'POST') {
        if (!createKey || !same(sha(q.headers['x-create'] || ''), sha(createKey))) miss(403, 'Mit diesem Zugang lassen sich keine Räume anlegen.'); const o = await json(q); if (!ID.test(o.id) || !/^[0-9a-f]{64}$/.test(o.auth) || !/^[0-9a-f]{64}$/.test(o.host)) no(400, 'Unvollständig.'); if (load(o.id)) no(409, 'Diesen Raum gibt es schon.');
        fs.mkdirSync(at(o.id, 'dateien'), { recursive: true, mode: 0o700 }); const x = { id: o.id, auth: o.auth, host: o.host, title: String(o.title || '').slice(0, 4000), lobby: o.lobby !== false, people: {}, made: Date.now() }; save(x); return send(200, { ok: true });
      }
      const m = /^\/api\/r\/([a-z-]{12})(?:\/(join|stream|send|media|host|leave|blob)(?:\/([\w-]{12,40}))?)?$/.exec(p), room = m && load(m[1]); if (!room) miss(404, 'Diesen Raum gibt es nicht oder nicht mehr.');
      if (!same(sha((q.headers.authorization || '').replace(/^Raum /, '')), room.auth)) miss(404, 'Dieser Link ist unvollständig oder gilt nicht mehr.');
      const isHost = !!q.headers['x-host'] && same(sha(q.headers['x-host']), room.host), what = m[2]; if (q.headers['x-host'] && !isHost) miss(403, 'Das darf nur, wer den Raum leitet.');
      const tok = q.headers['x-member'], mine = tok && Object.entries(room.people).find(([, x]) => same(x.token, sha(tok))), mid = mine?.[0]; let me = mine?.[1];
      // Ein einmaliger Zutritt endet nach einigen Stunden, aber nie mitten in der Sitzung
      if (me?.bis && me.bis < Date.now() && ![...room.subs].some((s) => s.mid === mid)) { delete room.people[mid]; save(room); people(room); me = undefined; }
      if (!what) { if (q.method === 'DELETE') { if (!isHost) no(403, 'Das darf nur, wer den Raum leitet.'); for (const s of room.subs) { put(s, { k: 'raus', why: 'Der Raum wurde gelöscht.' }); s.res.end(); } rooms.delete(room.id); fs.rmSync(at(room.id), { recursive: true, force: true }); if (lk.key) twirp('DeleteRoom', {}, room.id).catch(() => {}); return send(200, { ok: true }); } return send(200, { title: room.title, lobby: room.lobby, locked: !!room.locked, me: me ? { name: me.name, state: me.state, host: !!me.host, fest: !me.bis } : null, hostOn: inside(room).some((s) => room.people[s.mid].host) }); }
      
      if (what === 'join' && q.method === 'POST') {
        const o = await json(q), name = String(o.name || '').slice(0, 2000); if (me) { me.name = name || me.name; if (isHost) { me.host = true; me.state = 'da'; delete me.bis; } save(room); people(room); return send(200, { mid, state: me.state, host: !!me.host }); }
        if (room.locked && !isHost) no(423, 'Der Raum ist gerade abgeschlossen.'); if (Object.keys(room.people).length >= 400) for (const [k, x] of Object.entries(room.people)) if (x.state !== 'da') delete room.people[k]; if (Object.values(room.people).filter((x) => x.state === 'wartet').length > LIM.people) no(429, 'Im Warteraum ist gerade kein Platz.');
        const id = uid(), t = uid(24), state = isHost || !room.lobby ? 'da' : 'wartet'; room.people[id] = { token: sha(t), name, kind: o.kind === 'deck' ? 'deck' : 'gast', state, ...(isHost ? { host: true } : { bis: Date.now() + HEUTE }), at: Date.now() }; save(room); people(room); return send(200, { mid: id, token: t, state, host: isHost });
      }
      if (!me || me.state === 'raus') no(401, 'Bitte tritt dem Raum noch einmal bei.');
      if (what === 'stream') {
        r.writeHead(200, { ...cors, 'content-type': 'text/event-stream', 'cache-control': 'no-store, no-transform', 'x-accel-buffering': 'no' }); const s = { res: r, mid }; room.subs.add(s); me.seen = Date.now(); q.socket.setNoDelay(true); r.write(': da\n\n'); if (me.state === 'da') catchUp(room, s, +u.searchParams.get('since') || 0); people(room);
        const beat = setInterval(() => r.write(': \n\n'), 20000); r.on('close', () => { clearInterval(beat); room.subs.delete(s); if (rooms.get(room.id) !== room) return; const x = room.people[mid]; if (x) { x.seen = Date.now(); if (x.bis) x.bis = Math.max(x.bis, Date.now() + 18e5); save(room); } people(room); }); return;
      }
      if (me.state !== 'da') no(403, 'Du bist noch im Warteraum.');
      if (what === 'send' && q.method === 'POST') {
        const o = await json(q), d = String(o.d || ''); if (!d || d.length > LIM.ev) no(413, 'Die Nachricht ist zu lang.'); const n = Date.now(); me.rate = me.rate?.t > n - 10000 ? { t: me.rate.t, n: me.rate.n + 1 } : { t: n, n: 1 }; if (me.rate.n > 400) no(429, 'Zu viele Nachrichten auf einmal.');
        if (o.eph) { for (const s of inside(room)) put(s, { k: 'x', from: mid, d }); return send(200, { ok: true }); } if (room.bytes + d.length > LIM.log) no(507, 'Der Raum ist voll.');
        const e = { seq: ++room.seq, from: mid, at: n, d }; fs.appendFileSync(at(room.id, 'verlauf.jsonl'), JSON.stringify(e) + '\n', { mode: 0o600 }); room.ev.push(e); room.bytes += d.length; room.used = n; for (const s of inside(room)) put(s, { k: 'e', ...e }); return send(200, { ok: true, seq: e.seq });
      }
      if (what === 'blob' && m[3]) {
        const f = at(room.id, 'dateien', m[3]); if (q.method === 'GET') { if (!fs.existsSync(f)) no(404, 'Diese Datei gibt es nicht mehr.'); r.writeHead(200, { ...cors, 'content-type': 'application/octet-stream', 'content-length': fs.statSync(f).size, 'cache-control': 'private, max-age=86400', 'x-content-type-options': 'nosniff' }); return fs.createReadStream(f).pipe(r); }
        if (q.method === 'DELETE') { if (!me.host) no(403, 'Das darf nur, wer den Raum leitet.'); fs.rmSync(f, { force: true }); return send(200, { ok: true }); }
        if (q.method !== 'PUT') no(405, 'So geht das nicht.'); if (fs.existsSync(f)) no(409, 'Gibt es schon.'); if (+q.headers['content-length'] > LIM.blob) no(413, 'Die Datei ist größer als 95 MB.'); if (du(at(room.id)) > LIM.room || du(dir) > LIM.all) no(507, 'Der Speicher des Raums ist voll.');
        const d = await body(q, LIM.blob).catch((e) => { throw e.code === 413 ? Object.assign(e, { message: 'Die Datei ist größer als 95 MB.' }) : e; }); fs.writeFileSync(f + '.t', d, { mode: 0o600 }); fs.renameSync(f + '.t', f); return send(200, { ok: true });
      }
      if (what === 'media' && q.method === 'POST') { if (!lk.key) no(503, 'Bild und Ton sind auf diesem Server nicht eingerichtet.'); return send(200, { token: jwt({ sub: mid, video: { room: room.id, roomJoin: true, canPublish: true, canSubscribe: true, canPublishData: true } }) }); }
      if (what === 'leave' && q.method === 'POST') { drop(room, mid, 'Du hast den Raum verlassen.'); delete room.people[mid]; save(room); people(room); return send(200, { ok: true }); }
      if (what === 'host' && q.method === 'POST') {
        if (!me.host) no(403, 'Das darf nur, wer den Raum leitet.'); const o = await json(q), x = room.people[o.mid];
        // Persönlicher Zugang: gilt ohne Warteraum, bis die Leitung ihn beendet. Ein neuer Schlüssel macht den alten ungültig
        if (o.what === 'invite') { if (Object.values(room.people).filter((y) => !y.bis).length >= 200) no(429, 'Mehr als 200 dauerhafte Zugänge gehen nicht.'); const id = uid(), t = uid(24); room.people[id] = { token: sha(t), name: String(o.name || '').slice(0, 2000), kind: 'gast', state: 'da', invited: true, at: Date.now() }; save(room); people(room); return send(200, { ok: true, mid: id, token: t }); }
        if (o.what === 'token') { if (!x || x.host) no(404, 'Diese Person ist nicht mehr da.'); const t = uid(24); drop(room, o.mid, 'Für dich gibt es einen neuen persönlichen Link. Dieser hier gilt nicht mehr.'); x.token = sha(t); x.state = 'da'; x.invited = true; delete x.bis; save(room); people(room); return send(200, { ok: true, token: t }); }
        if (o.what === 'lobby') room.lobby = !!o.on; else if (o.what === 'lock') room.locked = !!o.on; else if (o.what === 'title') room.title = String(o.title || '').slice(0, 4000);
        else if (!x) no(404, 'Diese Person ist nicht mehr da.');
        else if (o.what === 'admit') { if (x.state === 'wartet') { x.state = 'da'; if (o.fest) delete x.bis; else x.bis = Date.now() + HEUTE; save(room); for (const s of room.subs) if (s.mid === o.mid) catchUp(room, s, 0); } }
        else if (o.what === 'fest') { if (x.host) no(403, 'Die Leitung hat immer Zutritt.'); if (o.on) delete x.bis; else x.bis = Date.now() + HEUTE; }
        else if (o.what === 'kick') { if (x.host) no(403, 'Die Leitung lässt sich nicht entfernen.'); drop(room, o.mid, x.state === 'wartet' ? 'Du wurdest gerade nicht eingelassen.' : 'Dein Zutritt zu diesem Raum wurde beendet.'); delete room.people[o.mid]; if (x.state === 'da' && !room.lobby) room.lobby = true; /* sonst käme die Person mit dem alten Link gleich wieder herein */ }
        else if (o.what === 'mute') { const p = lk.key && await twirp('GetParticipant', { identity: o.mid }, room.id); for (const t of p?.tracks || []) if (t.source === (o.source || 'MICROPHONE') && !t.muted) await twirp('MutePublishedTrack', { identity: o.mid, track_sid: t.sid, muted: true }, room.id); return send(200, { ok: true }); }
        else no(400, 'Unbekannt.'); save(room); people(room); return send(200, { ok: true });
      }
      no(405, 'So geht das nicht.');
    } catch (e) { if (r.headersSent) return r.end(); if (!e.code) log(e); send(Number.isInteger(e.code) ? e.code : 500, { error: Number.isInteger(e.code) ? e.message : 'Das hat auf dem Server nicht geklappt.' }); }
  }
  const srv = http.createServer((q, r) => { handle(q, r).catch(() => r.destroy()); }); srv.requestTimeout = 0; srv.headersTimeout = 20000; srv.keepAliveTimeout = 65000;
  // Signalweg von LiveKit über dieselbe Adresse; angemeldet wird dort mit der Eintrittskarte
  srv.on('upgrade', (q, s, h) => {
    if (!lk.key || !/^\/rtc(\/|\?|$)/.test(q.url)) return s.destroy(); const t = net.connect(lk.port || 7880, lk.host || '127.0.0.1', () => { t.write(`${q.method} ${q.url} HTTP/1.1\r\n${q.rawHeaders.reduce((o, x, i) => o + (i % 2 ? `${x}\r\n` : `${x}: `), '')}\r\n`); if (h.length) t.write(h); s.pipe(t).pipe(s); }); const end = () => { s.destroy(); t.destroy(); }; t.on('error', end); s.on('error', end); t.on('close', end); s.on('close', end); s.setNoDelay(true); t.setNoDelay(true);
  });
  // Unbenutzte Räume verschwinden nach gut einem Jahr
  const sweep = setInterval(() => { for (const id of fs.readdirSync(dir)) if (ID.test(id)) { const r = load(id); if (r && !r.subs.size && Date.now() - (r.used || r.made) > 400 * 864e5) { rooms.delete(id); fs.rmSync(at(id), { recursive: true, force: true }); } } }, 6 * 3600e3); sweep.unref();
  return { srv, listen: (port, host) => new Promise((ok, no) => { srv.once('error', no); srv.listen(port, host, () => ok(srv.address().port)); }), close: () => new Promise((ok) => { clearInterval(sweep); for (const r of rooms.values()) for (const s of r.subs) s.res.destroy(); srv.closeAllConnections(); srv.close(() => ok()); }) };
};

if (require.main === module) {
  const s = module.exports({ dir: E.RAUM_DATEN || '/daten', createKey: E.RAUM_SCHLUESSEL, lk: { key: E.LIVEKIT_KEY, secret: E.LIVEKIT_SECRET, host: E.LIVEKIT_HOST, port: +E.LIVEKIT_PORT || 7880 }, proxy: E.RAUM_PROXY === '1', log: (e) => console.error(new Date().toISOString(), e.stack || e) });
  s.listen(+E.RAUM_PORT || 8090, E.RAUM_HOST || '127.0.0.1').then((p) => console.log('Raum-Server bereit auf', p)); for (const k of ['SIGTERM', 'SIGINT']) process.on(k, () => s.close().then(() => process.exit(0)));
}
