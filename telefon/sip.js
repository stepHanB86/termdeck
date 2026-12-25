// termdeck – kleines IP-Telefon (SIP über UDP, RTP mit G.711). Meldet sich wie ein Telefon an FRITZ!Box, Telefonanlage oder
// Anbieter an: anmelden, anrufen, angerufen werden, Tastentöne. Ein Gespräch zur Zeit, keine weiteren Programme nötig.
const dgram = require('dgram'), dns = require('dns').promises, net = require('net'), crypto = require('crypto'), { EventEmitter } = require('events');
const rnd = (n = 8) => crypto.randomBytes(n).toString('hex'), CRLF = '\r\n', T1 = 500;
const SHORT = { v: 'via', f: 'from', t: 'to', i: 'call-id', m: 'contact', l: 'content-length', c: 'content-type', k: 'supported' };

// G.711, A-Kennlinie und µ-Kennlinie
const A2L = new Int16Array(256), U2L = new Int16Array(256);
for (let i = 0; i < 256; i++) {
  const a = i ^ 0x55, e = (a >> 4) & 7; let m = ((a & 15) << 4) + 8; if (e) m = (m + 256) << (e - 1); A2L[i] = a & 128 ? m : -m;
  const u = ~i & 255, n = (((u & 15) << 3) + 132) << ((u >> 4) & 7); U2L[i] = u & 128 ? 132 - n : n - 132;
}
function l2a(s) { let sign = 0x80; if (s < 0) { s = -s - 1; sign = 0; } if (s > 32767) s = 32767; let e = 7; for (let k = 0x4000; e > 0 && !(s & k); k >>= 1) e--; return (sign | (e << 4) | ((s >> (e ? e + 3 : 4)) & 15)) ^ 0x55; }
function l2u(s) { const sign = s < 0 ? 128 : 0; s = Math.min(32635, Math.abs(s)) + 132; let e = 7; for (let k = 0x4000; e > 0 && !(s & k); k >>= 1) e--; return ~(sign | (e << 4) | ((s >> (e + 3)) & 15)) & 255; }
const decode = (b, pt) => { const t = pt ? A2L : U2L, o = Buffer.allocUnsafe(b.length * 2); for (let i = 0; i < b.length; i++) o.writeInt16LE(t[b[i]], i * 2); return o; };
const encode = (b, pt) => { const f = pt ? l2a : l2u, o = Buffer.allocUnsafe(b.length >> 1); for (let i = 0; i < o.length; i++) o[i] = f(b.readInt16LE(i * 2)); return o; };

function parse(buf) {
  const s = buf.toString('utf8'), i = s.indexOf('\r\n\r\n'); if (i < 0) return null;
  const l = s.slice(0, i).replace(/\r\n[ \t]+/g, ' ').split(CRLF), h = {}, m = { h, body: s.slice(i + 4) };
  const r = /^SIP\/2\.0 (\d{3}) ?(.*)$/.exec(l[0]), q = /^([A-Z]+) (\S+) SIP\/2\.0$/.exec(l[0]); if (r) { m.code = +r[1]; m.reason = r[2]; } else if (q) { m.method = q[1]; m.uri = q[2]; } else return null;
  for (const x of l.slice(1)) { const k = x.indexOf(':'); if (k < 0) continue; let n = x.slice(0, k).trim().toLowerCase(); n = SHORT[n] || n; (h[n] ||= []).push(x.slice(k + 1).trim()); }
  if (!h['call-id'] || !h.cseq || !h.from || !h.to || !h.via) return null;
  [m.seq, m.cm] = h.cseq[0].split(/\s+/); m.seq = +m.seq; m.id = h['call-id'][0]; m.branch = /branch=([^;,\s]+)/.exec(h.via[0])?.[1] || ''; return m;
}
const uriOf = (v) => /<([^>]+)>/.exec(v || '')?.[1] || (v || '').split(';')[0].trim(), tagOf = (v) => /;tag=([^;>\s]+)/.exec(v || '')?.[1] || '', split = (l) => (l || []).flatMap((v) => v.split(/,(?=\s*<)/).map((x) => x.trim()));
function who(m) { const v = m.h['p-asserted-identity']?.[0] || m.h.from[0], n = /sips?:([^@;>]+)@/.exec(v)?.[1] || /tel:([^;>]+)/.exec(v)?.[1] || '', t = decodeURIComponent(n.replace(/%(?![0-9a-f]{2})/gi, '%25')); return /anonym/i.test(t) || !/^\+?[\d*#]+$/.test(t) ? '' : t; }
function sdpOf(t) {
  const c = /^c=IN IP4 (\S+)/m.exec(t || ''), m = /^m=audio (\d+) \S+ ([\d ]+)/m.exec(t || ''); if (!c || !m) return null; const pts = m[2].trim().split(/\s+/).map(Number), pt = pts.find((x) => x === 8 || x === 0); if (pt === undefined) return null;
  return { ip: /^m=audio[\s\S]*?^c=IN IP4 (\S+)/m.exec(t)?.[1] || c[1], port: +m[1], pt, ev: +(/^a=rtpmap:(\d+) telephone-event\/8000/mi.exec(t)?.[1] ?? 101) };
}

class Call extends EventEmitter {
  constructor(phone, o) { super(); Object.assign(this, { phone, state: 'dialing', id: rnd(12) + '@termdeck', tag: rnd(), rtag: '', seq: 1, routes: [], out: [], rest: Buffer.alloc(0), pt: 8, ev: 101, cap: 0, started: 0 }, o); }
  async media() {
    const s = this.rtp = dgram.createSocket('udp4'); s.on('error', () => {}); await new Promise((r) => s.bind(0, this.phone.ip, r)); this.port = s.address().port;
    s.on('message', (b, r) => {
      if (!this.peer || r.address !== this.peer.ip || b.length < 13 || b[0] >> 6 !== 2) return; if (r.port !== this.peer.port) this.peer.port = r.port;
      let o = 12 + (b[0] & 15) * 4; if (b[0] & 16) o += 4 + b.readUInt16BE(o + 2) * 4; let e = b.length; if (b[0] & 32) e -= b[e - 1]; if ((b[1] & 127) !== this.pt || o >= e) return;
      this.heard = Date.now(); const p = b.subarray(o, e); this.emit('raw', p); if (this.listenerCount('audio')) this.emit('audio', decode(p, this.pt));
    });
  }
  sdp() { const p = this.phone, n = this.sid ||= Date.now(); const l = this.offer ? [this.pt] : [8, 0], ev = this.offer ? this.ev : 101; return ['v=0', `o=termdeck ${n} ${n} IN IP4 ${p.ip}`, 's=termdeck', `c=IN IP4 ${p.ip}`, 't=0 0', `m=audio ${this.port} RTP/AVP ${l.join(' ')} ${ev}`, ...l.map((x) => `a=rtpmap:${x} ${x ? 'PCMA' : 'PCMU'}/8000`), `a=rtpmap:${ev} telephone-event/8000`, `a=fmtp:${ev} 0-15`, 'a=ptime:20', 'a=sendrecv', ''].join(CRLF); }
  link(s) { if (!s) return false; this.peer = { ip: s.ip === '0.0.0.0' ? this.phone.to.address : s.ip, port: s.port }; this.pt = s.pt; this.ev = s.ev; return true; }
  // Sprache abspielen: PCM (play) oder schon G.711 (playRaw). cap begrenzt den Rückstand bei Live-Ton
  play(b) { this.playRaw(encode(b, this.pt)); }
  playRaw(b) { b = this.rest.length ? Buffer.concat([this.rest, b]) : b; let i = 0; for (; i + 160 <= b.length; i += 160) this.out.push(Buffer.from(b.subarray(i, i + 160))); this.rest = Buffer.from(b.subarray(i)); if (this.cap && this.out.length > this.cap) this.out.splice(0, this.out.length - this.cap); }
  clear() { const n = this.out.length; this.out = []; this.rest = Buffer.alloc(0); return n; }
  run() {
    if (this.timer || this.state === 'ended') return; let seq = crypto.randomInt(65536), ts = crypto.randomInt(2 ** 31), next = performance.now(); const ssrc = crypto.randomInt(2 ** 32 - 1), quiet = Buffer.alloc(160, this.pt ? 0xd5 : 0xff); this.heard = Date.now(); let first = true;
    const pack = (pt, mark, t, p) => { const h = Buffer.alloc(12); h[0] = 128; h[1] = (mark ? 128 : 0) | pt; h.writeUInt16BE(seq = (seq + 1) & 65535, 2); h.writeUInt32BE(t >>> 0, 4); h.writeUInt32BE(ssrc, 8); if (this.peer) this.rtp.send(Buffer.concat([h, p]), this.peer.port, this.peer.ip, () => {}); };
    const step = () => {
      const now = performance.now(); if (now - next > 400) next = now;
      while (next <= now) {
        next += 20; ts = (ts + 160) >>> 0; const k = this.keys?.[0];
        if (k) { const d = Math.min(k.n + 1, 8), end = k.n >= 7; if (!k.n) k.ts = ts; const p = Buffer.from([k.code, (end ? 128 : 0) | 10, 0, 0]); p.writeUInt16BE(d * 160, 2); pack(this.ev, !k.n, k.ts, p); if (++k.n > 9) this.keys.shift(); continue; }
        const f = this.out.shift(); pack(this.pt, first, ts, f || quiet); first = false; if (f) this.emit('played', f);
      }
      if (Date.now() - this.heard > 60e3) return this.hangup('Es kam kein Ton mehr an.'); this.timer = setTimeout(step, Math.max(1, next - performance.now()));
    }; this.timer = setTimeout(step, 0);
  }
  dtmf(d) { const code = '0123456789*#'.indexOf(d); if (code >= 0 && d) (this.keys ||= []).push({ code, n: 0 }); }
  up() { if (this.state === 'connected' || this.state === 'ended') return; this.state = 'connected'; this.started = Date.now(); this.run(); this.emit('answer'); }
  end(status, reason = '') { if (this.state === 'ended') return; const was = this.state; this.state = 'ended'; clearTimeout(this.timer); clearTimeout(this.re); clearTimeout(this.late); try { this.rtp?.close(); } catch {} this.phone.calls.delete(this.id); this.emit('end', { status, reason, was, seconds: this.started ? Math.round((Date.now() - this.started) / 1000) : 0 }); }

  // ---- ausgehend ----
  async dial() {
    await this.media(); if (this.state === 'ended') return; const p = this.phone; this.from = `<sip:${p.user}@${p.domain}>;tag=${this.tag}`; this.target = `sip:${this.number}@${p.domain}`; this.toH = `<${this.target}>`;
    this.late = setTimeout(() => this.hangup(), 90e3);
    this.inv = p.request('INVITE', this.target, { call: this, body: this.sdp() }, (m) => this.answered(m));
  }
  answered(m) {
    if (this.state === 'ended' && !(m?.code >= 200 && m.code < 300)) return;
    if (!m) return this.end('failed', 'Die Telefonanlage antwortet nicht.');
    if (m.code === 100) return; this.rtag = tagOf(m.h.to[0]) || this.rtag;
    if (m.code < 200) { if (this.link(sdpOf(m.body))) this.run(); if (this.state === 'dialing') { this.state = 'ringing'; this.emit('ringing'); } return; }
    if (m.code < 300) {
      this.toH = m.h.to[0]; this.target = uriOf(m.h.contact?.[0]) || this.target; this.routes = split(m.h['record-route']).reverse(); this.phone.ack(this, m); clearTimeout(this.late);
      if (this.quit || this.state === 'ended') { this.phone.request('BYE', this.target, { call: this }, () => {}); return this.end('canceled'); }
      if (!this.link(sdpOf(m.body)) && !this.peer) { this.hangup('Die Gegenstelle versteht das Tonformat nicht.'); return; } return this.up();
    }
    this.end(this.quit ? 'canceled' : [486, 600].includes(m.code) ? 'busy' : [408, 480, 487, 603].includes(m.code) ? 'no-answer' : 'failed', [486, 600, 408, 480, 487, 603].includes(m.code) ? '' : m.code === 404 || m.code === 484 ? 'Die Nummer ist nicht vergeben oder unvollständig.' : `Die Telefonanlage hat den Anruf abgelehnt (${m.code}${m.reason ? ' ' + m.reason : ''}).`);
  }

  // ---- eingehend ----
  accept() { if (!this.offer || this.state !== 'ringing') return false; this.reply(200, 'OK', this.sdp()); let n = T1; const again = () => { if (this.acked || this.state === 'ended') return; if (n > 16000) return this.hangup('Der Anruf kam nicht zustande.'); this.reply(200, 'OK', this.sdp()); n *= 2; this.re = setTimeout(again, Math.min(n, 4000)); }; this.re = setTimeout(again, n); this.up(); return true; }
  reply(code, text, body) { this.last = this.phone.respond(this.offer, this.src, code, text, { tag: this.tag, body, contact: true }); }
  hangup(reason) {
    if (this.state === 'ended') return;
    if (this.state === 'connected') { this.phone.request('BYE', this.target, { call: this }, () => {}); return this.end('completed', reason); }
    if (this.offer) { this.reply(reason === 'busy' ? 486 : 480, reason === 'busy' ? 'Busy Here' : 'Temporarily Unavailable'); return this.end('no-answer'); }
    this.quit = true; if (this.inv?.seen) { this.phone.cancel(this.inv); clearTimeout(this.late); this.late = setTimeout(() => this.end('canceled'), 4000); } else if (this.inv) this.inv.onFirst = () => this.phone.cancel(this.inv); else this.end('canceled');
    if (!this.late) this.late = setTimeout(() => this.end('canceled'), 4000);
  }
}

class Phone extends EventEmitter {
  constructor(c) { super(); Object.assign(this, { host: c.host, port: +c.port || 5060, user: c.user, auth: c.auth || c.user, pass: c.password, domain: c.domain || c.host, registered: false, error: '', calls: new Map(), tx: new Map(), done: new Map(), regId: rnd(12), regSeq: 0, regTag: rnd() }); }
  async start() {
    this.closed = false; try { await this.open(); } catch (e) { this.fail(e.code === 'ENOTFOUND' || e.code === 'EAI_AGAIN' ? 'Der Name der Telefonanlage ist nicht bekannt.' : 'Die Telefonanlage ist nicht erreichbar.'); return this.again(20e3); } this.register();
  }
  async open() {
    let host = this.host, port = this.port; if (!net.isIP(host) && port === 5060) { const l = await Promise.race([dns.resolveSrv('_sip._udp.' + host).catch(() => []), new Promise((r) => setTimeout(r, 2500, []).unref())]); if (l[0]) { l.sort((a, b) => a.priority - b.priority || b.weight - a.weight); host = l[0].name; port = l[0].port; } }
    const { address } = net.isIPv4(host) ? { address: host } : await dns.lookup(host, { family: 4 }), ip = await new Promise((r, n) => { const s = dgram.createSocket('udp4'); s.on('error', n); s.connect(port, address, () => { const a = s.address().address; s.close(); r(a); }); });
    if (this.closed) return; this.to = { address, port }; if (this.sock && this.ip === ip) return; try { this.sock?.close(); } catch {} this.ip = ip; const s = this.sock = dgram.createSocket('udp4'); s.on('error', () => {}); s.on('message', (b, r) => { if (r.address === this.to.address) try { this.take(b, r); } catch (e) { this.emit('trouble', e); } }); await new Promise((r) => s.bind(0, ip, r)); this.lport = s.address().port;
    clearInterval(this.alive); this.alive = setInterval(() => this.raw(CRLF + CRLF), 25e3);
  }
  fail(t) { const was = this.registered; this.registered = false; if (this.error !== t || was) { this.error = t; this.emit('state'); } }
  again(ms) { clearTimeout(this.next); if (!this.closed) this.next = setTimeout(async () => { try { await this.open(); this.register(); } catch { this.fail('Die Telefonanlage ist nicht erreichbar.'); this.again(20e3); } }, ms); }
  register(expires = 300) {
    return new Promise((ok) => this.request('REGISTER', `sip:${this.domain}`, { expires }, (m) => {
      ok(); if (this.closed) return; if (!m) { this.fail('Die Telefonanlage antwortet nicht.'); return this.again(20e3); }
      if (m.code < 300) { const own = (m.h.contact || []).join(',').split(/,(?=\s*<)/).find((x) => x.includes(`:${this.lport}`)), e = +(/expires=(\d+)/i.exec(own || '')?.[1] || m.h.expires?.[0] || expires); if (!this.registered) { this.registered = true; this.error = ''; this.emit('state'); } return this.again(Math.max(20, e * 0.8) * 1000); }
      if (m.code === 423) return this.register(+m.h['min-expires']?.[0] || 3600); this.fail([401, 403, 407].includes(m.code) ? 'Benutzername oder Passwort stimmen nicht.' : m.code === 404 ? 'Dieser Benutzername ist der Telefonanlage nicht bekannt.' : `Die Telefonanlage lehnt die Anmeldung ab (${m.code}).`); this.again([401, 403, 407].includes(m.code) ? 300e3 : 60e3);
    }));
  }
  async stop() { for (const c of [...this.calls.values()]) c.hangup(); this.closed = true; clearTimeout(this.next); if (this.registered) await Promise.race([this.register(0), new Promise((r) => setTimeout(r, 1200))]); this.registered = false; clearInterval(this.alive); for (const t of this.tx.values()) clearTimeout(t.timer); this.tx.clear(); try { this.sock?.close(); } catch {} this.sock = null; }
  busy() { return this.calls.size > 0; }
  call(number) { const c = new Call(this, { number }); this.calls.set(c.id, c); c.dial().catch(() => c.end('failed', 'Der Anruf konnte nicht vorbereitet werden.')); return c; }

  raw(s, to = this.to) { try { this.sock?.send(Buffer.from(s), to.port, to.address, () => {}); } catch {} }
  contact() { return `<sip:${encodeURIComponent(this.user)}@${this.ip}:${this.lport}>`; }
  authLine(m, method, uri) {
    const l = [...(m.h['www-authenticate'] || []), ...(m.h['proxy-authenticate'] || [])].filter((x) => /^digest/i.test(x)).map((x) => { const g = (k) => new RegExp(`(?:^|[\\s,])${k}=(?:"([^"]*)"|([^\\s,]+))`, 'i').exec(x), v = (k) => g(k)?.[1] ?? g(k)?.[2] ?? ''; return { realm: v('realm'), nonce: v('nonce'), qop: v('qop'), opaque: v('opaque'), alg: v('algorithm') || 'MD5' }; }), c = l.find((x) => /^md5$/i.test(x.alg)) || l.find((x) => /^sha-256$/i.test(x.alg)); if (!c) return '';
    const H = (s) => crypto.createHash(/sha/i.test(c.alg) ? 'sha256' : 'md5').update(s).digest('hex'), q = c.qop.split(',').map((x) => x.trim()).includes('auth'), cn = rnd(), nc = '00000001', a = H(`${this.auth}:${c.realm}:${this.pass}`), b = H(`${method}:${uri}`), r = q ? H(`${a}:${c.nonce}:${nc}:${cn}:auth:${b}`) : H(`${a}:${c.nonce}:${b}`);
    return `${m.code === 407 ? 'Proxy-Authorization' : 'Authorization'}: Digest username="${this.auth}", realm="${c.realm}", nonce="${c.nonce}", uri="${uri}", response="${r}", algorithm=${c.alg}${q ? `, qop=auth, nc=${nc}, cnonce="${cn}"` : ''}${c.opaque ? `, opaque="${c.opaque}"` : ''}`;
  }
  request(method, uri, o, cb, auth = '') {
    const c = o.call, branch = 'z9hG4bK' + rnd(), seq = c ? (method === 'INVITE' && !auth ? c.seq : ++c.seq) : ++this.regSeq, t = { method, uri, o, branch, seq, cb, tried: !!auth, seen: false };
    const me = c ? c.from : `<sip:${this.user}@${this.domain}>;tag=${this.regTag}`, to = c ? c.toH + (c.rtag && !/;tag=/.test(c.toH) ? `;tag=${c.rtag}` : '') : `<sip:${this.user}@${this.domain}>`;
    t.head = [`Via: SIP/2.0/UDP ${this.ip}:${this.lport};branch=${branch};rport`, 'Max-Forwards: 70', ...(c?.routes || []).map((r) => 'Route: ' + r), `From: ${me}`, `To: ${to}`, `Call-ID: ${c ? c.id : this.regId}`]; if (method === 'INVITE') t.toH = to;
    const b = o.body || ''; t.msg = [`${method} ${uri} SIP/2.0`, ...t.head, `CSeq: ${seq} ${method}`, `Contact: ${this.contact()}`, ...(method === 'REGISTER' ? [`Expires: ${o.expires}`] : []), ...(auth ? [auth] : []), 'User-Agent: termdeck', 'Allow: INVITE, ACK, CANCEL, BYE, OPTIONS', ...(b ? ['Content-Type: application/sdp'] : []), `Content-Length: ${Buffer.byteLength(b)}`, '', b].join(CRLF);
    let n = T1; const t0 = Date.now(), again = () => { if (t.seen && method === 'INVITE') return; if (Date.now() - t0 > 12000) { this.tx.delete(branch); return cb(null); } this.raw(t.msg); t.timer = setTimeout(again, n); n = Math.min(n * 2, 4000); }; this.tx.set(branch, t); again(); return t;
  }
  cancel(t) { if (t.canceled) return; t.canceled = true; this.raw([`CANCEL ${t.uri} SIP/2.0`, ...t.head, `CSeq: ${t.seq} CANCEL`, 'Content-Length: 0', '', ''].join(CRLF)); }
  ack(c, m) { this.raw(c.ackMsg = [`ACK ${c.target} SIP/2.0`, `Via: SIP/2.0/UDP ${this.ip}:${this.lport};branch=z9hG4bK${rnd()};rport`, 'Max-Forwards: 70', ...c.routes.map((r) => 'Route: ' + r), `From: ${c.from}`, `To: ${m.h.to[0]}`, `Call-ID: ${c.id}`, `CSeq: ${m.seq} ACK`, 'Content-Length: 0', '', ''].join(CRLF)); this.done.set(c.id, c.ackMsg); setTimeout(() => this.done.delete(c.id), 40e3).unref(); }
  respond(m, src, code, text, { tag, body = '', contact } = {}) { const h = m.h, to = h.to[0] + (tag && !/;tag=/.test(h.to[0]) ? `;tag=${tag}` : ''), via = [h.via[0].replace(/;rport(?!=)/, `;rport=${src.port};received=${src.address}`), ...h.via.slice(1)], s = [`SIP/2.0 ${code} ${text}`, ...via.map((v) => 'Via: ' + v), ...(h['record-route'] || []).map((v) => 'Record-Route: ' + v), `From: ${h.from[0]}`, `To: ${to}`, `Call-ID: ${m.id}`, `CSeq: ${h.cseq[0]}`, ...(contact ? [`Contact: ${this.contact()}`] : []), 'User-Agent: termdeck', 'Allow: INVITE, ACK, CANCEL, BYE, OPTIONS', ...(body ? ['Content-Type: application/sdp'] : []), `Content-Length: ${Buffer.byteLength(body)}`, '', body].join(CRLF); this.raw(s, src); return s; }
  take(b, src) {
    const m = parse(b); if (!m) return;
    if (m.code) {
      const t = this.tx.get(m.branch); if (!t) { if (m.cm === 'INVITE' && m.code >= 200 && m.code < 300 && this.done.has(m.id)) this.raw(this.done.get(m.id)); return; } if (m.cm !== t.method) return; // Antwort auf CANCEL
      if (!t.seen) { t.seen = true; if (t.method === 'INVITE') clearTimeout(t.timer); t.onFirst?.(); } if (m.code < 200) return t.cb(m);
      clearTimeout(t.timer); this.tx.delete(m.branch); if (t.method === 'INVITE' && m.code >= 300) this.raw([`ACK ${t.uri} SIP/2.0`, ...t.head.map((x) => (x.startsWith('To: ') ? 'To: ' + m.h.to[0] : x)), `CSeq: ${t.seq} ACK`, 'Content-Length: 0', '', ''].join(CRLF));
      if ((m.code === 401 || m.code === 407) && !t.tried && !t.o.call?.quit) { const a = this.authLine(m, t.method, t.uri); if (a) { const n = this.request(t.method, t.uri, t.o, t.cb, a); if (t.method === 'INVITE') { t.o.call.inv = n; } return; } } return t.cb(m);
    }
    const c = this.calls.get(m.id);
    if (m.method === 'INVITE') {
      if (c) { if (c.offer && m.branch === c.offer.branch) { if (c.last) this.raw(c.last, src); return; } if (c.state !== 'connected') return void this.respond(m, src, 491, 'Request Pending', { tag: c.tag }); c.link(sdpOf(m.body)); this.respond(m, src, 200, 'OK', { tag: c.tag, body: c.sdp(), contact: true }); return; }
      if (this.gone?.id === m.id) return; const s = sdpOf(m.body); if (this.calls.size || (m.body && !s)) { this.respond(m, src, this.calls.size ? 486 : 488, this.calls.size ? 'Busy Here' : 'Not Acceptable Here', { tag: rnd() }); return; }
      if (!s) return void this.respond(m, src, 488, 'Not Acceptable Here', { tag: rnd() });
      const n = new Call(this, { id: m.id, number: who(m), offer: m, src: { address: src.address, port: src.port }, state: 'ringing' }); this.calls.set(m.id, n); n.rtag = tagOf(m.h.from[0]); n.toH = m.h.from[0]; n.from = m.h.to[0] + `;tag=${n.tag}`; n.target = uriOf(m.h.contact?.[0]); n.routes = split(m.h['record-route']); n.link(s); this.respond(m, src, 100, 'Trying');
      n.media().then(() => { if (n.state !== 'ringing') return; n.reply(180, 'Ringing'); this.emit('incoming', n); }); return;
    }
    if (m.method === 'ACK') { if (c) { c.acked = true; clearTimeout(c.re); } return; }
    if (m.method === 'CANCEL') { this.respond(m, src, 200, 'OK', { tag: c?.tag }); if (c?.offer && c.state === 'ringing') { c.reply(487, 'Request Terminated'); this.gone = { id: m.id }; c.end('no-answer'); } return; }
    if (m.method === 'BYE') { if (!c) return void this.respond(m, src, 481, 'Call Does Not Exist', { tag: rnd() }); this.respond(m, src, 200, 'OK', { tag: c.tag }); return c.end('completed'); }
    this.respond(m, src, ['OPTIONS', 'NOTIFY', 'INFO', 'UPDATE'].includes(m.method) ? 200 : 405, ['OPTIONS', 'NOTIFY', 'INFO', 'UPDATE'].includes(m.method) ? 'OK' : 'Method Not Allowed', { tag: c?.tag || rnd() });
  }
}
module.exports = { Phone, decode, encode, parse, sdpOf };
