// termdeck – Mitteilungen aufs Handy (Web Push): Inhalt verschlüsselt nach RFC 8291, Absender ausgewiesen nach RFC 8292. Keine Bibliothek
const C = require('crypto'), b = (x) => Buffer.from(x).toString('base64url'), un = (s) => Buffer.from(String(s), 'base64url');
// Nur an die Zustelldienste der Handyhersteller und Browser: Die Adresse kommt vom Handy und darf TermDeck nirgendwo anders hinschicken
const HOSTS = /^https:\/\/([\w-]+\.)*(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)\//;
const keys = () => { const k = C.generateKeyPairSync('ec', { namedCurve: 'P-256' }), j = k.privateKey.export({ format: 'jwk' }); return { jwk: j, pub: b(Buffer.concat([Buffer.from([4]), un(j.x), un(j.y)])) }; };
function seal(sub, text, { salt = C.randomBytes(16), pair } = {}) {
  const e = pair || (() => { const x = C.createECDH('prime256v1'); x.generateKeys(); return x; })(), ua = un(sub.p256dh), as = e.getPublicKey(), hk = (ikm, s, info, n) => Buffer.from(C.hkdfSync('sha256', ikm, s, info, n));
  const ikm = hk(e.computeSecret(ua), un(sub.auth), Buffer.concat([Buffer.from('WebPush: info\0'), ua, as]), 32), key = hk(ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16), iv = hk(ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12);
  const c = C.createCipheriv('aes-128-gcm', key, iv), body = Buffer.concat([c.update(Buffer.concat([Buffer.from(text), Buffer.from([2])])), c.final(), c.getAuthTag()]), rs = Buffer.alloc(4); rs.writeUInt32BE(4096); return Buffer.concat([salt, rs, Buffer.from([as.length]), as, body]);
}
function pass(url, vapid, who) { const t = `${b(JSON.stringify({ typ: 'JWT', alg: 'ES256' }))}.${b(JSON.stringify({ aud: new URL(url).origin, exp: Math.floor(Date.now() / 1000) + 11 * 3600, sub: who }))}`; return `vapid t=${t}.${b(C.sign('sha256', Buffer.from(t), { key: C.createPrivateKey({ key: vapid.jwk, format: 'jwk' }), dsaEncoding: 'ieee-p1363' }))}, k=${vapid.pub}`; }
async function send(sub, msg, vapid, who, go = fetch) {
  if (!HOSTS.test(sub?.endpoint || '')) return { gone: true };
  try { const r = await go(sub.endpoint, { method: 'POST', redirect: 'error', headers: { authorization: pass(sub.endpoint, vapid, who), 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: '14400', urgency: 'high' }, body: seal(sub, JSON.stringify(msg)), signal: AbortSignal.timeout(12000) }); return { ok: r.ok, gone: r.status === 404 || r.status === 410, status: r.status }; } catch (e) { return { error: e.message }; }
}
module.exports = { keys, seal, pass, send, ok: (s) => HOSTS.test(s?.endpoint || '') && un(s.p256dh).length === 65 && un(s.auth).length === 16 };
