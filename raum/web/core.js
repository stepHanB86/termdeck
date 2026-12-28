// termdeck – Räume: Verschlüsselung, Verbindung und Zustand. Läuft unverändert im Browser und in TermDeck.
// Das Geheimnis steht nur im Link hinter dem „#“. Der Server bekommt davon abgeleitet einen Ausweis, aber nie den Schlüssel für die Inhalte.
const Raum = (() => {
  const te = new TextEncoder(), td = new TextDecoder(), C = globalThis.crypto, sub = C.subtle;
  const b64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const un64 = (s) => Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const rnd = (n) => C.getRandomValues(new Uint8Array(n)), secret = (n = 16) => b64(rnd(n)), uid = () => b64(rnd(9));
  const roomId = () => { const a = 'abcdefghijkmnpqrstuvwxyz', s = [...rnd(40)].filter((x) => x < 240).map((x) => a[x % 24]).join(''); return `${s.slice(0, 3)}-${s.slice(3, 7)}-${s.slice(7, 10)}`; };
  const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join(''), sha = async (s) => hex(await sub.digest('SHA-256', te.encode(s)));
  const LINK = /^(https?:\/\/[^/\s#]+)\/([rm])\/([a-z]{3}-[a-z]{4}-[a-z]{3})#([\w-]{22})(?:\.([\w-]{32}))?$/;
  const parseLink = (t) => { const m = LINK.exec(String(t || '').trim()); return m ? { base: m[1], id: m[3], secret: m[4], meet: m[2] === 'm', ...(m[5] ? { token: m[5] } : {}) } : null; }, linkOf = (r, meet, key) => `${r.base}/${meet ? 'm' : 'r'}/${r.id}#${r.secret}${key ? '.' + key : ''}`; // mit key: persönlicher Zugang
  async function keys(sec, id) {
    const k = await sub.importKey('raw', un64(sec), 'HKDF', false, ['deriveBits']), d = async (info) => new Uint8Array(await sub.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: te.encode('termdeck-raum:' + id), info: te.encode(info) }, k, 256));
    const box = await sub.importKey('raw', await d('inhalt'), 'AES-GCM', false, ['encrypt', 'decrypt']), aad = te.encode(id);
    const seal = async (u) => { const iv = rnd(12), c = new Uint8Array(await sub.encrypt({ name: 'AES-GCM', iv, additionalData: aad }, box, u)), o = new Uint8Array(12 + c.length); o.set(iv); o.set(c, 12); return o; }, open = async (u) => new Uint8Array(await sub.decrypt({ name: 'AES-GCM', iv: u.subarray(0, 12), additionalData: aad }, box, u.subarray(12)));
    return { auth: b64(await d('ausweis')), media: b64(await d('ton-und-bild')), seal, open, pack: async (o) => b64(await seal(te.encode(JSON.stringify(o)))), unpack: async (s) => JSON.parse(td.decode(await open(un64(s)))) };
  }
  // ---------- Zustand: entsteht allein aus den Ereignissen, in ihrer Reihenfolge ----------
  const S = (x, n) => String(x ?? '').slice(0, n), files = (l) => (Array.isArray(l) ? l : []).slice(0, 20).filter((f) => /^[\w-]{12,40}$/.test(f?.id)).map((f) => ({ id: f.id, name: S(f.name, 160) || 'Datei', size: +f.size || 0, type: S(f.type, 90) }));
  const blank = () => ({ title: '', about: '', when: '', hue: -1, pins: [], meets: [], people: {}, msgs: [], tasks: [], notes: [], seq: 0 });
  const STATES = ['offen', 'angenommen', 'erledigt', 'abgelehnt'];
  function fold(z, e) {
    z.seq = Math.max(z.seq, e.seq || 0); const d = e.d, at = e.at, from = e.from; if (!d || typeof d !== 'object') return z; const id = S(d.id, 40);
    if (d.t === 'ich') z.people[from] = { ...z.people[from], name: S(d.name, 80) || 'Gast', kind: d.kind === 'deck' ? 'deck' : 'gast', org: S(d.org, 80) };
    else if (d.t === 'raum') { if (d.title !== undefined) z.title = S(d.title, 120); if (d.about !== undefined) z.about = S(d.about, 2000); if (d.when !== undefined) z.when = S(d.when, 80); if (Number.isFinite(d.hue)) z.hue = Math.max(-1, Math.min(360, Math.round(d.hue))); }
    else if (d.t === 'sagen' && id && !z.msgs.some((m) => m.id === id)) z.msgs.push({ id, from, at, text: S(d.text, 20000), files: files(d.files), by: S(d.by, 80), title: S(d.title, 160), re: S(d.re, 40), likes: {} });
    else if (d.t === 'weg') { const m = z.msgs.find((x) => x.id === id && x.from === from); if (m) Object.assign(m, { gone: true, text: '', files: [], title: '' }); }
    else if (d.t === 'pin' && id) { z.pins = z.pins.filter((x) => x !== id); if (d.on) z.pins.push(id); }
    else if (d.t === 'treff' && id) { const m = z.meets.find((x) => x.id === id); if (d.on && !m) z.meets.push({ id, from, at, end: 0, who: [] }); else if (m && !d.on) { m.end = at; m.who = (Array.isArray(d.who) ? d.who : []).slice(0, 60).map((x) => S(x, 80)); } }
    else if (d.t === 'mag') { const m = z.msgs.find((x) => x.id === id), k = S(d.emoji, 16); if (m) { if (k && m.likes[from] !== k) m.likes[from] = k; else delete m.likes[from]; } }
    else if (d.t === 'aufgabe' && id && !z.tasks.some((x) => x.id === id)) z.tasks.push({ id, from, at, title: S(d.title, 200), text: S(d.text, 20000), to: S(d.to, 40), due: S(d.due, 20), files: files(d.files), state: 'offen', log: [] });
    else if (d.t === 'stand') { const x = z.tasks.find((y) => y.id === id); if (x) { if (STATES.includes(d.state)) { x.state = d.state; x.who = from; x.doneAt = d.state === 'erledigt' ? at : 0; } if (d.to !== undefined) x.to = S(d.to, 40); if (d.text || d.files?.length || d.state) x.log.push({ from, at, state: STATES.includes(d.state) ? d.state : '', text: S(d.text, 20000), files: files(d.files), by: S(d.by, 80) }); } }
    else if (d.t === 'protokoll') !z.notes.some((x) => x.id === id) && z.notes.push({ id, from, at, treff: S(d.treff, 40), title: S(d.title, 160), text: S(d.text, 60000), files: files(d.files) });
    return z;
  }
  // ---------- Verbindung ----------
  // room: { base, id, secret, host?, mid?, token? } – mid und token kommen beim Eintreten und gelten für immer
  function client(room, { onState = () => {}, onEvent = () => {}, onFlash = () => {}, onLink = () => {}, onAll = null, since = 0, me = { name: 'Gast', kind: 'gast' } } = {}) {
    let K, z = { ...blank(), seq: since }, live = {}, info = {}, stop = false, going = false, ctl = null, up = false, tries = 0, chain = Promise.resolve(); let wakeUp = null, last = 0; const wait = (ms) => new Promise((r) => setTimeout(r, ms)), rest = (ms) => new Promise((r) => { const t = setTimeout(r, ms); wakeUp = () => { clearTimeout(t); r(); }; });
    const head = (x = {}) => ({ authorization: `Raum ${K.auth}`, ...(room.host ? { 'x-host': room.host } : {}), ...(room.token ? { 'x-member': room.token } : {}), ...x });
    async function api(p, o = {}) {
      K ||= await keys(room.secret, room.id); let r; const body = o.raw ?? (o.body === undefined ? undefined : JSON.stringify(o.body));
      try { r = await fetch(`${room.base}/api/r/${room.id}${p}`, { method: o.method || (body === undefined ? 'GET' : 'POST'), headers: head(o.raw ? { 'content-type': 'application/octet-stream' } : body === undefined ? {} : { 'content-type': 'application/json' }), body, signal: o.signal }); } catch (e) { if (e.name === 'AbortError') throw e; throw Object.assign(new Error('Keine Verbindung zum Raum. Ich versuche es weiter.'), { net: true }); }
      if (o.stream) { if (!r.ok) throw Object.assign(new Error((await r.json().catch(() => ({}))).error || `Fehler ${r.status}`), { code: r.status }); return r; }
      if (o.bytes && r.ok) return new Uint8Array(await r.arrayBuffer()); const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error || `Fehler ${r.status}`), { code: r.status }); return j;
    }
    const pub = () => onState({ ...z, live, info, me: room.mid, up });
    async function join() {
      const j = await api('/join', { body: { kind: me.kind, name: me.name ? await (K ||= await keys(room.secret, room.id)).pack({ name: me.name, org: me.org || '' }) : '' } }); room.mid = j.mid; room.token = j.token || room.token; info = { ...info, ...j, token: undefined }; return j;
    }
    // Ereignisse strikt nacheinander entschlüsseln und einspielen
    const take = (m) => { chain = chain.then(async () => {
      if (m.k === 'e') { if (m.seq <= z.seq) return; let d = null; try { d = await K.unpack(m.d); } catch {} const e = { ...m, d }; fold(z, e); onAll?.(e); if (up) onEvent(e, z); pub(); }
      else if (m.k === 'x') { let d; try { d = await K.unpack(m.d); } catch { return; } onFlash({ from: m.from, d }); }
      else if (m.k === 'da') { const p = {}; for (const x of m.people) { let n = {}; try { n = await K.unpack(x.name); } catch {} p[x.mid] = { ...x, name: S(n.name, 80) || 'Gast', org: S(n.org, 80) }; } live = p; info = { ...info, ...m.room, state: p[room.mid]?.state || info.state }; pub(); }
      else if (m.k === 'bereit') { up = true; tries = 0; onLink(true); pub(); }
      else if (m.k === 'raus') { stop = true; info = { ...info, state: 'raus', why: m.why }; pub(); ctl?.abort(); }
    }).catch(() => {}); return chain; };
    async function run() {
      while (!stop) {
        try {
          if (!room.token || !room.mid) await join(); ctl = new AbortController(); last = Date.now(); const r = await api(`/stream?since=${z.seq}`, { stream: true, signal: ctl.signal }), rd = r.body.getReader(), dog = setInterval(() => { if (Date.now() - last > 50000) ctl.abort(); }, 5000); let buf = ''; const off = new Promise((_, no) => ctl.signal.addEventListener('abort', () => no(new Error('getrennt')))); off.catch(() => {});
          try { const dec = new TextDecoder(); while (true) { const { done, value } = await Promise.race([rd.read(), off]); if (done) break; last = Date.now(); buf += dec.decode(value, { stream: true }); let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); if (l.startsWith('data: ')) await take(JSON.parse(l.slice(6))); } } } finally { clearInterval(dog); }
        } catch (e) { if (e.code === 410 || e.code === 404) { stop = true; info = { ...info, state: 'weg', why: e.message }; pub(); break; } if (e.code === 401) { if (room.token && !room.host) { room.token = ''; stop = true; info = { ...info, state: 'raus', why: 'Dein Zutritt ist abgelaufen oder wurde beendet.' }; pub(); break; } room.token = ''; if (tries > 3) { stop = true; info = { ...info, state: 'raus', why: e.message }; pub(); break; } } }
        if (stop) break; if (up) { up = false; onLink(false); pub(); } await rest(Math.min(15000, 400 * 2 ** Math.min(tries++, 5)) * (0.7 + Math.random() * 0.6)); wakeUp = null;
      }
    }
    async function send(d, { eph = false } = {}) { K ||= await keys(room.secret, room.id); const body = { d: await K.pack(d), ...(eph ? { eph: true } : {}) }; for (let i = 0; ; i++) try { return await api('/send', { body }); } catch (e) { if (eph || !e.net || i > 3) throw e; await wait(500 * 2 ** i); } }
    return {
      room, start: async () => { if (going) return; going = true; K ||= await keys(room.secret, room.id); if (!stop) run(); }, stop: () => { stop = true; ctl?.abort(); wakeUp?.(); },
      // Das Handy war gesperrt oder im Hintergrund: Der alte Strom ist dann meist tot, ohne dass es jemand merkt. Sofort neu verbinden
      nudge: (force) => { tries = 0; if (wakeUp) wakeUp(); else if (force || Date.now() - last > 25000) ctl?.abort(); }, state: () => ({ ...z, live, info, me: room.mid, up }), api, send, join, keys: async () => (K ||= await keys(room.secret, room.id)),
      say: async (text, o = {}) => { const id = uid(); await send({ t: 'sagen', id, text, ...o }); return id; }, task: async (o) => { const id = uid(); await send({ t: 'aufgabe', id, ...o }); return id; }, setTask: (id, o) => send({ t: 'stand', id, ...o }),
      async upload(name, type, bytes) { K ||= await keys(room.secret, room.id); const id = uid() + uid(), c = await K.seal(bytes); await api(`/blob/${id}`, { method: 'PUT', raw: c }); return { id, name, type, size: bytes.length }; },
      drop: (f) => api(`/blob/${f.id}`, { method: 'DELETE' }), download: async (f) => (K ||= await keys(room.secret, room.id)).open(await api(`/blob/${f.id}`, { bytes: true })),
      media: () => api('/media', { body: {} }), host: (what, o = {}) => api('/host', { body: { what, ...o } }), leave: () => api('/leave', { body: {} }),
    };
  }
  async function create(base, key, { title, about = '', lobby = true, host = secret(32) } = {}) {
    const room = { base, id: roomId(), secret: secret(), host }, K = await keys(room.secret, room.id);
    const an = async () => ({ id: room.id, auth: await sha(K.auth), host: await sha(host), lobby, title: await K.pack({ title }) }); if (typeof key === 'function') { const y = await key(await an()); if (!y?.ok) throw new Error(y?.error || 'Der Raum ließ sich nicht anlegen.'); return room; } // Ein verbundenes TermDeck meldet den Raum an. Es sieht nur Prüfsummen, nie das Geheimnis
    let r; try { r = await fetch(`${base}/api/rooms`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-create': key }, body: JSON.stringify(await an()) }); } catch { throw new Error('Der Raum-Server ist gerade nicht erreichbar.'); }
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || `Fehler ${r.status}`); return room;
  }
  return { client, create, keys, fold, blank, parseLink, linkOf, roomId, secret, uid, sha, STATES };
})();
if (typeof module !== 'undefined') module.exports = Raum;
