// termdeck – Verbindung mit dem TermDeck eines anderen Menschen: Er steht als Mitglied im Team, Aufträge, Rückfragen und Ergebnisse gehen direkt hin und her.
// Beide Seiten treffen sich in einem eigenen, Ende-zu-Ende verschlüsselten Raum auf dem Raum-Server. Wer den Code hat, muss trotzdem erst angenommen werden.
// Was ankommt, startet nie von selbst Arbeit, und niemand sieht Agenten, Gespräche oder Dateien der anderen Seite.
const fs = require('fs'), path = require('path'), R = require('./raum/web/core.js');
const BIG = 200e3, FILE = 90e6, HEAD = 'termdeck:';
const code = (r) => HEAD + Buffer.from(JSON.stringify([r.base, r.id, r.secret])).toString('base64url');
function parse(t) {
  const m = /termdeck:([\w-]{40,400})/.exec(String(t || '')); if (!m) return null; let a; try { a = JSON.parse(Buffer.from(m[1], 'base64url').toString()); } catch { return null; }
  return Array.isArray(a) && /^https:\/\/[\w.-]+(:\d+)?$|^http:\/\/127\.0\.0\.1:\d+$/.test(a[0]) && /^[a-z]{3}-[a-z]{4}-[a-z]{3}$/.test(a[1]) && /^[\w-]{22}$/.test(a[2]) ? { base: a[0], id: a[1], secret: a[2] } : null;
}
module.exports = function verbund({ dir, box, S, uid, clip, safeText, take, onBound, onGone, say, changed, here = () => ({}), onMsg = () => {}, onMark = () => {}, onUp = () => {}, onListe = () => {} }) {
  // Anwesenheit: Beide Seiten sagen sich flüchtig, ob jemand am Rechner sitzt und wie viele Agenten arbeiten. Nie Namen, nie Inhalte
  const mood = new Map(), hail = (x) => { const c = run.get(x.id); if (x.key && c?.state().up) c.send({ t: 'deck', k: 'hier', v: 2, ...here() }, { eph: true }).catch(() => {}); };
  const F = path.join(dir, 'verbund.json'), run = new Map(); let l = []; try { l = JSON.parse(fs.readFileSync(F, 'utf8')); } catch {}
  const save = () => { fs.writeFileSync(F + '.t', JSON.stringify(l, (k, v) => (k[0] === '_' ? undefined : v), 1), { mode: 0o600 }); fs.renameSync(F + '.t', F); };
  const server = () => { try { const c = JSON.parse(fs.readFileSync(path.join(box, 'zugang.json'), 'utf8')); return c.base && c.key ? c : null; } catch { return null; } };
  const byId = (id) => l.find((x) => x.id === id), of = (key) => l.find((x) => x.key === key && !x.gone), clean = (n) => clip(safeText(n).replace(/\s+/g, ' ').trim(), 40);
  const bitten = new Map(), geber = () => l.filter((x) => !x.host && x.key && !x.gone); let t = 0; const push = () => { clearTimeout(t); t = setTimeout(changed, 60); };
  function end(x, why) { if (x.gone) return; x.gone = why; save(); run.get(x.id)?.stop(); run.delete(x.id); onGone(x, why); push(); }
  function connect(x) {
    if (run.has(x.id) || x.gone) return run.get(x.id); let chain = Promise.resolve(), asked = '', told = '', kept = '';
    const c = R.client(x.room, { me: { name: x.me || S.settings.me || 'TermDeck', kind: 'deck' }, since: x.seq || 0,
      onState: (s) => {
        if (x.room.token && kept !== x.room.token) { kept = x.room.token; save(); }
        if (s.info.state === 'raus' || s.info.state === 'weg') return end(x, x.key ? 'Die Verbindung wurde beendet.' : 'Die Anfrage wurde nicht angenommen oder ist abgelaufen.');
        const p = Object.values(s.live);
        if (x.host) {
          for (const y of p) if (y.state === 'wartet' && y.mid !== s.me) { if (x.peer) { c.host('kick', { mid: y.mid }).catch(() => {}); continue; } if (asked !== y.mid) { asked = y.mid; say({ ask: x.id, mid: y.mid, name: y.name, text: `${y.name} möchte sich mit deinem TermDeck verbinden.` }); } }
          if (x.peer && s.up && p.length && !s.live[x.peer]) return end(x, `${x.name} hat die Verbindung beendet.`);
        } else if (s.info.state === 'da' && !x.key) { const h = p.find((y) => y.host); if (h) { x.peer = h.mid; x.name = clean(h.name); onBound(x); save(); } }
        if (x.key && x.peer && s.up) { const there = !!s.live[x.peer]?.on; if (there !== !!x._there) { x._there = there; x.seen = Date.now(); if (there) hail(x); else mood.delete(x.id); } if (!x._up) { x._up = true; hail(x); onUp(x); } } else x._up = false;
        const on = `${s.up}|${p.map((y) => y.mid + y.state + y.on)}`; if (on !== told) { told = on; push(); }
      },
      onFlash: ({ from, d }) => { if (d?.t !== 'deck' || d.k !== 'hier' || !x.key || x.peer && from !== x.peer) return; const was = JSON.stringify(mood.get(x.id)), now = { away: !!d.away, n: Math.max(0, Math.min(99, d.n | 0)), quiet: !!d.quiet }; mood.set(x.id, now); x.seen = Date.now(); if (x.v !== 2) { x.v = 2; save(); hail(x); onUp(x); } if (was !== JSON.stringify(now)) push(); },
      onAll: (e) => { chain = chain.then(async () => {
        if (e.seq <= (x.seq || 0)) return; const mine = e.from === c.state().me || e.from === x.room.mid, d = e.d;
        if (!mine && d?.t === 'deck' && x.key && (!x.peer || e.from === x.peer)) {
          if (d.k === 'da') take(x, { got: String(d.id || '') });
          else if (d.k === 'liste' && d.body && typeof d.body === 'object') { let b = d.body; if (b.file) try { b = JSON.parse(Buffer.from(await c.download(b.file)).toString('utf8')); } catch (err) { if (err.net) throw err; b = null; } if (b) onListe(x, b); }
          // Der andere hat keinen eigenen Raum-Server und möchte sein Handy verbinden: Raum für ihn anmelden, höchstens fünf je Verbindung. Zu sehen sind hier nur Prüfsummen
          else if (d.k === 'raum' && x.host) { const s = server(), b = d.body || {}, sag = (o) => c.send({ t: 'deck', k: 'raum-da', n: String(d.n || '').slice(0, 40), ...o }).catch(() => {}); x.raeume = (x.raeume || []).filter((y) => Date.now() - y < 90 * 864e5);
            if (!s || new URL(s.base).origin !== new URL(x.room.base).origin) sag({ error: 'Dort ist kein passender Raum-Server eingetragen.' }); else if (x.raeume.length >= 5) sag({ error: 'Über diese Verbindung sind schon fünf Handys angemeldet.' }); else if (!/^[a-z]{3}-[a-z]{4}-[a-z]{3}$/.test(b.id) || !/^[0-9a-f]{64}$/.test(b.auth) || !/^[0-9a-f]{64}$/.test(b.host)) sag({ error: 'Die Anfrage war unvollständig.' });
            else { const r = await fetch(`${s.base}/api/rooms`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-create': s.key }, body: JSON.stringify({ id: b.id, auth: b.auth, host: b.host, lobby: true, title: String(b.title || '').slice(0, 4000) }) }).then((y) => (y.ok ? { ok: true } : { error: 'Der Raum-Server hat das abgelehnt.' }), () => ({ error: 'Der Raum-Server ist gerade nicht erreichbar.' })); if (r.ok) { x.raeume.push(Date.now()); save(); say({ text: `${x.name} verbindet ein Handy über deinen Raum-Server. Mitlesen kannst du dort nichts.` }); } sag(r); } }
          else if (d.k === 'raum-da') { const w = bitten.get(String(d.n)); if (w) { bitten.delete(String(d.n)); w(d.ok ? { ok: true } : { error: clip(safeText(d.error || 'Das hat nicht geklappt.'), 200) }); } }
          else if (d.k === 'marke') onMark(x, { ids: (Array.isArray(d.ids) ? d.ids : []).slice(0, 200).map(String), read: !!d.read });
          else if (d.k === 'msg' && typeof d.id === 'string') { let m = d; if (d.file) try { m = { ...d, ...JSON.parse(Buffer.from(await c.download(d.file)).toString('utf8')) }; } catch { m = { ...d, text: '(Die Nachricht ließ sich nicht laden.)' }; } if (await onMsg(x, { id: d.id.slice(0, 40), text: String(m.text || '').slice(0, 100000), files: (Array.isArray(m.files) ? m.files : []).slice(0, 20), load: (f) => c.download(f) })) c.send({ t: 'deck', k: 'marke', ids: [d.id.slice(0, 40)] }).catch(() => {}); }
          else if (d.k === 'hand') { let b = d.body; if (d.file) for (let i = 0; ; i++) try { b = JSON.parse(Buffer.from(await c.download(d.file)).toString('utf8')); break; } catch (err) { if (!err.net || i > 4 || run.get(x.id) !== c) { b = null; break; } await new Promise((ok) => setTimeout(ok, 2000)); } if (b && await take(x, { body: b, load: (f) => c.download(f) })) c.send({ t: 'deck', k: 'da', id: String(b.id || '').slice(0, 40) }).catch(() => {}); }
        }
        x.seq = e.seq; save();
      }).catch((err) => { console.error('verbund', err.message); x.seq = e.seq; save(); }); } });
    run.set(x.id, c); c.start(); return c;
  }
  const ops = {
    'link-new': async ({ dept, key, me }) => {
      const s = server(); if (!s) return { error: 'Einladen kann, wer einen Raum-Server eingetragen hat (unter „Räume“). Lass dir sonst einen Code von der anderen Seite geben.' };
      let room; try { room = await R.create(s.base, s.key, { title: 'TermDeck-Verbindung', lobby: true }); } catch (e) { return { error: e.message }; }
      const x = { id: uid(), host: true, room, me, dept, want: key || null, key: null, seq: 0, at: Date.now() }; l.push(x); save(); connect(x); push(); return { ok: true, id: x.id, code: code(room) };
    },
    'link-code': ({ id }) => { const x = byId(id); return x?.host && !x.key && !x.gone ? { ok: true, id, code: code(x.room) } : { error: 'Diese Einladung gilt nicht mehr.' }; },
    'link-join': async ({ code: t, dept, key, me }) => {
      const room = parse(t); if (!room) return { error: 'Das ist kein vollständiger Verbindungs-Code.' }; const old = l.find((x) => x.room.id === room.id && !x.gone);
      if (old) return { error: old.host ? 'Das ist deine eigene Einladung. Schick sie der anderen Person.' : old.key ? `Mit ${old.name} bist du schon verbunden.` : 'Diese Anfrage läuft schon. Die andere Person muss sie noch annehmen.' };
      try { await R.client({ ...room }).api(''); } catch (e) { return { error: e.net ? 'Der Server hinter diesem Code ist gerade nicht erreichbar.' : 'Diese Einladung gilt nicht mehr. Bitte um einen neuen Code.' }; }
      l = l.filter((x) => x.room.id !== room.id); const x = { id: uid(), room, me, dept, want: key || null, key: null, seq: 0, at: Date.now() }; l.push(x); save(); connect(x); push(); return { ok: true, id: x.id };
    },
    'link-admit': async ({ id, mid, no }) => {
      const x = byId(id), c = run.get(id), p = c?.state().live[mid]; if (!x?.host || !c || x.gone) return { error: 'Diese Einladung gilt nicht mehr.' }; if (x.peer) return { error: `Hier bist du schon mit ${x.name} verbunden.` }; if (!p) return { error: 'Die Anfrage ist nicht mehr da.' };
      try { await c.host(no ? 'kick' : 'admit', { mid, fest: true }); } catch (e) { return { error: e.message }; } if (no) return { ok: true };
      x.peer = mid; x.name = clean(p.name); onBound(x); save(); push(); return { ok: true, name: x.name, key: x.key };
    },
    'link-end': async ({ id }) => {
      const x = byId(id); if (!x) return { ok: true }; const c = run.get(id); x.gone ||= 'Von dir beendet.'; l = l.filter((y) => y !== x); save(); run.delete(id);
      if (c) { await (x.host ? c.api('', { method: 'DELETE' }) : c.leave()).catch(() => {}); c.stop(); } if (x.key) onGone(x, ''); push(); return { ok: true };
    },
  };
  return { ops, parse, of, byKey: (key) => { const x = of(key); if (!x) return null; const c = run.get(x.id), s = c?.state(); const on = !!s?.live[x.peer]?.on; return { id: x.id, on, up: !!s?.up, v: x.v || 1, seen: x.seen || 0, ...(on ? mood.get(x.id) : {}) }; },
    hail: () => { for (const x of l) if (x.key && !x.gone) { if (x._there) x.seen = Date.now(); hail(x); } },
    mark: (key, ids, read) => { const x = of(key), c = x && run.get(x.id); return c && ids.length ? c.send({ t: 'deck', k: 'marke', ids, ...(read ? { read: true } : {}) }) : Promise.resolve(); },
    // Geteilte Einkaufsliste: Angebot, Antwort und Änderungen, nur Text
    async liste(key, body) { const x = of(key), c = x && run.get(x.id); if (!c) return { error: 'Die Verbindung zu diesem TermDeck besteht nicht mehr.' }; if (!c.state().up) return { wait: true }; try { const raw = Buffer.from(JSON.stringify(body)); await c.send({ t: 'deck', k: 'liste', body: raw.length > BIG ? { file: await c.upload('liste', 'application/json', raw) } : body }); return { ok: true }; } catch (e) { return { error: String(e.message || e) }; } },
    async msg(key, m) {
      const x = of(key), c = x && run.get(x.id); if (!c) return { error: 'Die Verbindung zu diesem TermDeck besteht nicht mehr.' }; if (!c.state().up) return { wait: true };
      try { const up = []; for (const f of m.files) { const st = fs.statSync(f); if (!st.isFile() || st.size > FILE) return { error: `„${path.basename(f)}“ ist keine Datei oder größer als 90 MB.` }; up.push(await c.upload(path.basename(f), '', await fs.promises.readFile(f))); }
        const raw = Buffer.from(JSON.stringify({ text: m.text, files: up })); await c.send({ t: 'deck', k: 'msg', id: m.id, ...(raw.length > BIG ? { file: await c.upload('nachricht', 'application/json', raw) } : { text: m.text, files: up }) }); return { ok: true };
      } catch (e) { return e.net ? { wait: true } : { error: e.code === 507 ? 'Der Speicher dieser Verbindung ist voll. Trennt und verbindet euch neu.' : String(e.message || e) }; }
    },
    // Große Übergaben und Dateien liegen verschlüsselt auf dem Server, die Nachricht nennt nur, wo
    async send(key, body, files = []) {
      const x = of(key), c = x && run.get(x.id); if (!c) return { error: 'Die Verbindung zu diesem TermDeck besteht nicht mehr.' };
      try { const up = []; for (const f of files) { const n = path.basename(f), st = fs.statSync(f); if (!st.isFile()) return { error: `„${n}“ ist keine Datei.` }; if (st.size > FILE) return { error: `„${n}“ ist größer als 90 MB.` }; up.push(await c.upload(n, '', await fs.promises.readFile(f))); }
        if (up.length) body = { ...body, results: body.results.map((r, i) => (i ? r : { ...r, files: up })) }; const raw = Buffer.from(JSON.stringify(body));
        await c.send(raw.length > BIG ? { t: 'deck', k: 'hand', file: await c.upload('uebergabe', 'application/json', raw) } : { t: 'deck', k: 'hand', body }); return { ok: true };
      } catch (e) { return { error: e.net ? 'Gerade keine Verbindung. Es ist nichts verschickt.' : e.code === 507 ? 'Der Speicher dieser Verbindung ist voll. Trennt und verbindet euch neu.' : String(e.message || e) }; }
    },
    view: () => l.map((x) => { const s = run.get(x.id)?.state(), w = x.host && !x.peer && s ? Object.values(s.live).find((p) => p.state === 'wartet') : null; return { id: x.id, host: !!x.host, key: x.key, name: x.name || '', at: x.at, gone: x.gone || '', up: !!s?.up, on: !!(x.peer && s?.live[x.peer]?.on), ask: w ? { mid: w.mid, name: w.name } : null }; }),
    // Handy ohne eigenen Raum-Server: ein verbundenes TermDeck meldet den Raum an
    leihen: () => { const x = geber().find((y) => run.get(y.id)?.state().up && run.get(y.id).state().live[y.peer]?.on) || geber()[0]; if (!x) return null; const c = run.get(x.id); return { base: x.room.base, name: x.name, on: !!(c?.state().up && c.state().live[x.peer]?.on), anmelden: async (body) => { if (!c?.state().up || !c.state().live[x.peer]?.on) return { error: `Dafür muss das TermDeck von ${x.name} gerade laufen. Versuch es später noch einmal.` }; const n = uid(), w = new Promise((ok) => { bitten.set(n, ok); setTimeout(() => { if (bitten.delete(n)) ok({ error: `Das TermDeck von ${x.name} hat nicht geantwortet. Es braucht dafür die neueste Fassung.` }); }, 15000).unref?.(); }); try { await c.send({ t: 'deck', k: 'raum', n, body }); } catch (e) { bitten.delete(n); return { error: String(e.message || e) }; } return w; } }; },
    can: () => !!server(), start: () => { for (const x of l) connect(x); }, stop: () => { for (const c of run.values()) c.stop(); } };
};
module.exports.parse = parse; module.exports.code = code;
