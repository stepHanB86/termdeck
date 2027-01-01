// TARVI – Telefon und WhatsApp. Drei Orte mit derselben Oberfläche, jederzeit umschaltbar:
//  lokal:  eigene Telefonanlage und eigenes Handy direkt an diesem Rechner (telefon/lokal.js, eigener Prozess)
//  dienst: derselbe Dienst wie lokal, aber rund um die Uhr auf einem eigenen Rechner (telefon/dienst.js), erreichbar per SSH
//  server: ein vorhandener TARVI-Server bedient Leitung und WhatsApp, TARVI spricht per SSH mit ihm (telefon.py)
// Passwörter liegen verschlüsselt über den Schlüsselbund des Systems und gehen nie an die Oberfläche.
const { spawn } = require('child_process');
const fs = require('fs'), path = require('./pfad.js'), { PACKS } = require('./telefon/wa.js');
const crypto = require('crypto'), os = require('os');
const HOST = /^(?!-)[A-Za-z0-9._-]+(@[A-Za-z0-9][A-Za-z0-9.:_-]*)?$/, NAME = /^[A-Za-z0-9][A-Za-z0-9_.-]*$/, IDLE = 4 * 60e3;

// Stimmen, mit denen der Telefonassistent auf dem TARVI-Server spricht
const HOUSE = [['marin', 'Marin', 'w'], ['coral', 'Coral', 'w'], ['sage', 'Sage', 'w'], ['shimmer', 'Shimmer', 'w'], ['cedar', 'Cedar', 'm'], ['ballad', 'Ballad', 'm']].map(([id, name, sex]) => ({ id, name, sex, note: '', house: true }));
module.exports = function telefon({ fishKey = () => '', ipcMain, session, dir, send, safeStorage, notify, savePdf, voiceDir = process.env.TERMDECK_STIMMEN, back, lib = path.join(process.env.XDG_DATA_HOME || path.join(path.home(), '.local/share'), 'termdeck', 'whatsapp'), own = () => ({}), melde = () => null, forgot = () => {}, wake = () => {}, boot = { get: () => false, set() {} } }) {
  const FILE = path.join(dir, 'telefon.json');
  const SIGN = 'Gesendet von T·A·R·V·I.\nMehr Infos unter tarvi.de'; // wortgleich mit app/whatsapp/service.py in TARVI
  let cfg = null, p = null, ready = null, n = 0, open = new Map(), idle = 0, talk = '', off = false, tries = 0, busy = false;
  const safe = () => { try { return safeStorage.isEncryptionAvailable(); } catch { return false; } }, seal = (v) => (safe() ? { v: safeStorage.encryptString(v).toString('base64'), enc: 'safe' } : { v: Buffer.from(v).toString('base64'), enc: 'b64' }), unseal = (x) => { try { return !x?.v ? '' : x.enc === 'safe' ? safeStorage.decryptString(Buffer.from(x.v, 'base64')) : Buffer.from(x.v, 'base64').toString(); } catch { return ''; } };
  const server = (c) => { const r = { mode: 'server', ssh: String(c?.ssh || '').trim(), core: String(c?.core || 'jarvis-core').trim(), calls: String(c?.calls || 'tarvi-calls-worker').trim() }; return HOST.test(r.ssh) && NAME.test(r.core) && NAME.test(r.calls) ? r : null; };
  const house = (c) => { const r = { mode: 'dienst', ssh: String(c?.ssh || '').trim(), box: String(c?.box || 'termdeck-telefon').trim() }; return HOST.test(r.ssh) && NAME.test(r.box) ? r : null; }; let far = null, trying = false; const always = () => cfg?.mode === 'lokal' || cfg?.mode === 'dienst';
  try { const c = JSON.parse(fs.readFileSync(FILE, 'utf8')); cfg = c.mode === 'lokal' ? c : c.mode === 'dienst' ? house(c) : server(c); } catch {}
  const store = () => { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(cfg), { mode: 0o600 }); if (cfg.ssh && ways[cfg.mode] !== cfg.ssh) { ways[cfg.mode] = cfg.ssh; saveWays(); } care(); }, view = () => (!cfg ? null : cfg.mode === 'server' ? cfg : cfg.mode === 'dienst' ? { ...cfg, land: '49', sip: null, ki: false, fish: false, ...far, mine: !!fishKey(), keyring: true } : { mode: 'lokal', fish: !!fishKey(), land: cfg.land, sip: cfg.sip ? { host: cfg.sip.host, port: cfg.sip.port, user: cfg.sip.user, auth: cfg.sip.auth, has: !!cfg.sip.pass } : null, ki: !!cfg.ki, keyring: safe() });
  // Reste der früheren Einbettung samt Anmeldung entfernen
  const OLD = path.join(dir, 'tarvi.json');
  const tidy = async () => { if (!fs.existsSync(OLD)) return; try { const s = session.fromPartition('persist:tarvi'); await s.clearStorageData(); await s.clearCache(); fs.unlinkSync(OLD); } catch {} };

  const why = (t) => (cfg?.mode === 'lokal' ? 'Der Telefondienst wurde beendet und startet neu.' : /permission denied|publickey/i.test(t) ? 'Der Server lehnt den Zugang ab. Prüfe den SSH-Schlüssel.' : /host key|verification failed/i.test(t) ? 'Der Server ist diesem Rechner noch nicht bekannt. Melde dich einmal im Terminal per ssh an.' : /no such container|is not running/i.test(t) ? (cfg?.mode === 'dienst' ? 'Der Telefondienst läuft auf dem Server gerade nicht.' : 'Der TARVI-Server läuft gerade nicht.') : /dienst laeuft nicht/.test(t) ? 'Der Telefondienst startet gerade.' : /timed out|unreachable|refused|resolve|no route/i.test(t) ? 'Der Server ist gerade nicht erreichbar.' : 'Die Verbindung zum Server wurde beendet.');
  function stop() { const q = p; p = null; ready = null; clearTimeout(idle); for (const w of open.values()) w({ error: 'Die Verbindung wurde beendet.' }); open.clear(); if (!q) return Promise.resolve(); q.stdin.end(); return new Promise((r) => { const t = setTimeout(() => { q.kill('SIGKILL'); r(); }, 4000); q.once('close', () => { clearTimeout(t); r(); }); }); }
  // Weg wechseln, ohne dass eine Anfrage der Oberfläche dazwischen den alten wieder startet
  const swap = (c) => { const s = stop(); cfg = c; ready = null; return s; };
  function rest() { clearTimeout(idle); if (always()) return; idle = setTimeout(() => (talk || open.size ? rest() : stop()), IDLE); idle.unref?.(); }
  function launch() {
    if (cfg.mode === 'lokal') { const q = spawn(process.execPath, [path.join(__dirname, 'telefon', 'lokal.js')], { stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } }), s = cfg.sip; return [q, JSON.stringify({ init: { dir: path.join(dir, 'telefon'), lib, land: cfg.land || '49', sip: s ? { host: s.host, port: s.port, user: s.user, auth: s.auth, password: unseal(s.pass) } : null, ki: cfg.ki ? { key: unseal(cfg.ki) } : null, fish: fishKey() ? { key: fishKey() } : null, voices: voiceDir } })]; }
    if (cfg.mode === 'dienst') return [spawn('ssh', ['-T', '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=8', '-o', 'ServerAliveInterval=5', '-o', 'ServerAliveCountMax=3', cfg.ssh, `docker exec -i ${cfg.box} node /app/telefon/dienst.js verbinden`], { stdio: ['pipe', 'pipe', 'pipe'] }), JSON.stringify({ init: 1 })];
    const src = Buffer.from(`BRIDGE_HOST=${JSON.stringify(cfg.calls)}\n` + fs.readFileSync(path.join(__dirname, 'telefon.py'), 'utf8')).toString('base64');
    return [spawn('ssh', ['-T', '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=8', '-o', 'ServerAliveInterval=5', '-o', 'ServerAliveCountMax=3', cfg.ssh, `docker exec -i ${cfg.core} python -u -c 'import sys,base64;exec(base64.b64decode(sys.stdin.buffer.raw.readline()))'`], { stdio: ['pipe', 'pipe', 'pipe'] }), src];
  }
  function start() {
    if (ready) return ready; if (!cfg || off) return Promise.reject(new Error('Telefon und WhatsApp sind noch nicht eingerichtet.'));
    const [q, hello] = launch(); p = q; let buf = '', err = '';
    return ready = new Promise((yes, no) => {
      const late = setTimeout(() => q.kill(), 25000);
      const end = () => { clearTimeout(late); const e = new Error(why(err)); if (p === q) { p = null; ready = null; for (const w of open.values()) w({ error: e.message }); open.clear(); if (talk) { send({ a: 'end', k: talk, error: e.message }); talk = ''; } if (always() && !off && !trying) setTimeout(() => always() && start().catch(() => {}), Math.min(60e3, 1000 * 2 ** tries++)); } no(e); };
      q.on('error', (e) => { err += e.message; end(); }); q.on('close', end); q.stdin.on('error', () => {});
      q.stderr.on('data', (d) => { err = (err + d).slice(-2000); });
      q.stdout.setEncoding('utf8'); q.stdout.on('data', (d) => {
        buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) {
          const l = buf.slice(0, i); buf = buf.slice(i + 1); let m; try { m = JSON.parse(l); } catch { continue; }
          if (m.ready) { clearTimeout(late); if (m.cfg) far = m.cfg; setTimeout(() => { if (p === q) tries = 0; }, 30e3).unref?.(); yes(); } else if (m.a) { if (m.a === 'end' && m.k === talk) talk = ''; if (m.a === 'ring') notify?.(m); send(m); } else { open.get(m.id)?.(m); open.delete(m.id); }
        }
      });
      q.stdin.write(hello + '\n');
    });
  }
  // Stimmen von TARVI beim eigenen Server bekannt machen: nur, was dort fehlt oder sich geändert hat. So ist die Auswahl überall dieselbe.
  const V = { list: [], state: 'neu', mark: '', job: null }, DIRS = voiceDir ? [voiceDir] : [path.join(__dirname, 'assets', 'stimmen'), path.join(path.home(), '.local', 'share', 'termdeck', 'stimmen')]; // wie in fish.js
  const mark = () => { const t = DIRS.map((d) => { try { return fs.statSync(path.join(d, 'stimmen.json')).mtimeMs; } catch { return ''; } }).join('|'); return /\d/.test(t) ? `${cfg?.ssh}|${t}` : ''; };
  function deckVoices() { const o = []; for (const d of DIRS) try { for (const v of JSON.parse(fs.readFileSync(path.join(d, 'stimmen.json'), 'utf8'))) { const at = v.id && v.file && path.join(d, path.basename(v.file)); if (at && !o.some((x) => x.id === v.id) && fs.existsSync(at)) o.push({ ...v, at }); } } catch {} return o; }
  function sync() {
    const haus = cfg?.mode === 'server'; if (cfg?.mode !== 'dienst' && !(haus && V.kann)) return Promise.resolve(); // Ein älterer TARVI-Server spricht am Telefon nur mit seinen eigenen Stimmen
    const m = mark(); if (V.job) return V.job; if (!m || (V.mark === m && V.state === 'da')) return Promise.resolve();
    return V.job = (async () => {
      const l = deckVoices(), raw = (v) => fs.readFileSync(v.at), meta = (v) => ({ id: v.id, name: v.name, sex: v.sex, note: v.note || '', text: v.text || '' });
      const r = await ask('PUT', '/calls/voices', { voices: l.map((v) => ({ ...meta(v), hash: crypto.createHash('sha256').update(raw(v)).digest('hex') })) }); if (r.error) { V.state = r.status === 404 || r.status === 405 ? 'alt' : 'neu'; return; }
      if (haus) { V.fehlt = new Set(r.body.missing || []); r.body.missing = []; } // dort liegen nur die Stimmen, die wirklich telefonieren: Die Aufnahme geht mit, sobald eine gewählt ist
      const bad = new Set(); for (const k of r.body.missing || []) { const v = l.find((x) => x.id === k); if (!v) continue; const x = await ask('POST', '/calls/voices', { ...meta(v), data: raw(v).toString('base64') }); if (x.error) bad.add(k); }
      V.list = l.filter((v) => !bad.has(v.id)).map(({ id, name, sex, note, group }) => ({ id, name, sex, note, group })); V.state = 'da'; V.mark = bad.size ? '' : m;
    })().catch(() => {}).finally(() => { V.job = null; });
  }
  const put = (o) => p?.stdin.write(JSON.stringify(o) + '\n');
  const wahl = (b) => { const l = [b?.voice, b?.preferences?.voice, b?.profile?.voice]; return l.filter((v) => /^deck:/.test(v || '')).map((v) => v.slice(5)); };
  async function bring(ids) { await sync(); for (const k of new Set(ids)) { const v = V.fehlt?.has(k) && deckVoices().find((x) => x.id === k); if (!v) continue; const x = await rpc({ m: 'POST', p: '/calls/voices', b: { id: v.id, name: v.name, sex: v.sex, note: v.note || '', text: v.text || '', data: fs.readFileSync(v.at).toString('base64') } }); if (x.error) return { error: `Die Stimme ${v.name} ließ sich nicht übertragen. ${x.error}` }; V.fehlt.delete(k); } return {}; }
  const ask = async (m, path, b, q) => {
    const haus = cfg?.mode === 'server'; if (haus && m !== 'GET' && /^\/calls\/(jobs|preferences|profiles)/.test(path)) { const w = wahl(b); if (w.length) { const e = await bring(w); if (e.error) return e; } }
    const r = await rpc({ m, p: path, b, q }); if (haus && path === '/calls/overview' && !r.error) { const s = r.body.preferences || {}; V.kann = 'deck_voices' in s; if (V.kann) bring([s, ...(r.body.profiles || []).map((x) => x.profile || x.document || x)].flatMap(wahl)).catch(() => {}); } return r;
  }, setup = async (c) => { const r = await rpc({ setup: c }); if (!r.error) far = r.body.cfg; return r; };
  async function rpc(o) {
    try { await start(); } catch (e) { return { error: e.message, off: true }; }
    rest(); const id = ++n;
    return new Promise((r) => { const t = setTimeout(() => { open.delete(id); r({ error: cfg?.mode === 'lokal' ? 'Der Telefondienst antwortet nicht.' : 'Der Server antwortet nicht.' }); }, 25000); open.set(id, (x) => { clearTimeout(t); r(x.error ? { error: x.error, status: x.status, off: !x.id } : { body: x.body }); }); put({ id, ...o }); });
  }
  const calling = async () => !!talk || (always() && !!p && !!(await ask('GET', '/calls/overview')).body?.calls.some((c) => ['queued', 'dialing', 'ringing', 'connected'].includes(c.status)));
  // Zugang ändern: leeres Passwort behält das alte, aber nie für eine andere Adresse
  function local(c) {
    const o = cfg?.mode === 'lokal' ? cfg : { mode: 'lokal', land: '49', sip: null, ki: null }, r = { ...o }; if (c.land) { if (!/^[1-9]\d{0,2}$/.test(c.land)) return { error: 'Die Ländervorwahl besteht aus ein bis drei Ziffern, zum Beispiel 49.' }; r.land = c.land; }
    if (c.sip === null) r.sip = null; else if (c.sip) { const s = { host: String(c.sip.host || '').trim(), port: +c.sip.port || 5060, user: String(c.sip.user || '').trim(), auth: String(c.sip.auth || '').trim() }, w = String(c.sip.password || ''); if (!NAME.test(s.host) || !/^[A-Za-z0-9_.+-]{1,64}$/.test(s.user) || (s.auth && !/^[A-Za-z0-9_.@+-]{1,64}$/.test(s.auth)) || s.port < 1 || s.port > 65535) return { error: 'Bitte Adresse und Benutzername der Telefonanlage prüfen.' }; if (/[\x00-\x1f\x7f]/.test(w)) return { error: 'Das Passwort enthält ungültige Zeichen.' }; if (!w && !(o.sip?.pass && o.sip.host === s.host && o.sip.user === s.user)) return { error: 'Bitte das Passwort des Telefons eingeben.' }; s.pass = w ? seal(w) : o.sip.pass; r.sip = s; }
    if (c.ki === null) r.ki = null; else if (c.ki) { const k = String(c.ki).trim(); if (!/^[\x21-\x7e]{20,400}$/.test(k)) return { error: 'Der Schlüssel ist unvollständig.' }; r.ki = seal(k); } return { cfg: r };
  }
  // Beim Umzug kommen Kontakte, Anrufprofile und der Name mit, sonst nichts. Was am neuen Ort schon steht, bleibt und wird nicht verdoppelt
  async function carry(from, to) {
    const id = (d) => `${String(d.name || [d.first_name, d.last_name].filter(Boolean).join(' ') || d.company || '').toLowerCase()}|${String(d.phone || d.phones?.[0]?.number || '').replace(/\D/g, '')}`, seen = new Set((to.contacts || []).map((k) => id(k.document))), has = new Set((to.profiles || []).map((x) => (x.profile || x.document || x).name)); let n = 0;
    for (const k of from.contacts || []) if (!seen.has(id(k.document)) && !(await ask('POST', '/calls/contacts', k.document)).error) { seen.add(id(k.document)); n++; }
    for (const k of from.profiles || []) { const d = k.profile || k.document || k; if (!has.has(d.name)) await ask('POST', '/calls/profiles', { ...d, is_default: false }); }
    if (from.preferences?.name && !to.preferences?.name) { const o = (await ask('GET', '/calls/overview')).body; if (o) await ask('PUT', '/calls/preferences', { revision: o.revision, preferences: { ...o.preferences, name: from.preferences.name } }); } return n;
  }
  // Früher benutzte Server, damit der Weg zurück ein Klick ist. Hier stehen nur Adressen, nie Passwörter
  const WAYS = path.join(dir, 'telefon-orte.json'); let ways = {}; try { const w = JSON.parse(fs.readFileSync(WAYS, 'utf8')); ways = { awake: !!w.awake }; for (const k of ['server', 'dienst']) if (HOST.test(w[k] || '')) ways[k] = w[k]; } catch {}
  const saveWays = () => { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(WAYS, JSON.stringify(ways), { mode: 0o600 }); };
  // Schläft der Rechner ein, klingelt nichts. Auf Wunsch bleibt er wach, solange TARVI den Anschluss selbst bedient
  const care = () => wake(!!(ways.awake && cfg?.mode === 'lokal' && !off));
  ipcMain.handle('phone:get', () => { tidy(); care(); return { cfg: view() }; });
  ipcMain.handle('phone:place', (_e, o) => { try { if (typeof o?.awake === 'boolean') { ways.awake = o.awake; saveWays(); care(); } if (typeof o?.start === 'boolean') boot.set(o.start); return { ways: { ...ways }, start: boot.get() }; } catch (e) { return { error: e.message }; } });
  ipcMain.handle('phone:set', async (_e, c) => {
    if (c?.mode === 'leer') { if (await calling()) return { error: 'Während eines Anrufs geht das nicht.' }; await swap(null); try { fs.unlinkSync(FILE); } catch {} care(); return { cfg: null }; }
    if (c?.mode === 'lokal') {
      const r = local(c); if (r.error) return r; if (await calling()) return { error: 'Während eines Anrufs geht das nicht.' }; const before = cfg, away = before && before.mode !== 'lokal', from = away ? (await ask('GET', '/calls/overview')).body || null : null;
      await swap(r.cfg); const x = await ask('GET', '/calls/overview'); if (x.error) { if (away) { await swap(before); if (always()) start().catch(() => {}); } else store(); return x; } store(); const moved = from ? await carry(from, x.body) : undefined; return { cfg: view(), moved, lost: away && !from || undefined, twice: !!from?.inbound?.settings?.enabled || undefined }; }
    if (cfg?.mode === 'dienst' && c?.mode === 'dienst' && !c.ssh) { const { mode, fish, ...o } = c, x = await setup({ ...o, ...(fish === 'mein' ? { fish: fishKey() } : fish !== undefined ? { fish } : {}) }); if (x.error) return x; V.mark = ''; sync(); return { cfg: view() }; }
    if (await calling()) return { error: 'Während eines Anrufs geht das nicht.' };
    // Eigener Dienst zuerst; nur wenn es ihn dort nicht gibt, ein TARVI-Server. Beim Umzug kommen Kontakte und Profile mit, sonst nichts
    const h = house(c), before = cfg; if (!h) return { error: 'Bitte den Zugang in der Form name@server eingeben.' };
    const from = before && before.mode !== 'dienst' && c.mode === 'dienst' ? (await ask('GET', '/calls/overview')).body : null; let y = { error: '-' };
    if (!c.only) { trying = true; far = null; await swap(h); y = await ask('GET', '/calls/overview'); trying = false; if (!y.error) { store(); return { cfg: view(), moved: from ? await carry(from, y.body) : undefined, twice: (before?.mode === 'server' && !!from?.inbound?.settings?.enabled) || undefined }; } }
    await swap(before); if (c.mode === 'dienst') { if (always()) start().catch(() => {}); return { error: /gerade nicht|beendet/.test(y.error) ? 'Auf diesem Server ist der Telefondienst von TARVI noch nicht eingerichtet.' : y.error }; }
    const r = server(c); await swap(r); const x = await ask('GET', '/whatsapp/status'); if (x.error) { await swap(before); return x; } store(); return { cfg: view() };
  });
  ipcMain.handle('phone:wa-install', () => { // nur auf Klick: feste Fassungen, ohne Installationsskripte
    if (busy) return { error: 'Die Installation läuft schon.' }; busy = true; fs.mkdirSync(lib, { recursive: true }); if (!fs.existsSync(path.join(lib, 'package.json'))) fs.writeFileSync(path.join(lib, 'package.json'), '{"private":true}');
    return new Promise((r) => { const np = path.win ? (() => { const W = require('./win.js'), [b, a] = W.direkt(W.which('npm')); return [b || 'npm', a]; })() : ['npm', []], q = spawn(np[0], [...np[1], 'install', '--ignore-scripts', '--no-audit', '--no-fund', '--legacy-peer-deps', '--save-exact', ...PACKS], { cwd: lib, stdio: ['ignore', 'ignore', 'pipe'] }), t = setTimeout(() => q.kill(), 300e3); let e = ''; q.stderr.on('data', (d) => { e = (e + d).slice(-1500); }); q.on('error', () => { e = 'npm fehlt'; }); q.on('close', async (c) => { clearTimeout(t); busy = false; if (c !== 0) return r({ error: /npm fehlt/.test(e) ? 'Dafür wird npm gebraucht. Installiere Node.js und versuche es erneut.' : 'Die Installation hat nicht geklappt. Prüfe die Internetverbindung.' }); if (cfg?.mode === 'lokal' && !(await calling())) { await stop(); start().catch(() => {}); } r({ ok: true }); }); });
  });
  ipcMain.handle('phone:ask', async (_e, a) => { const r = await ask(String(a?.m || 'GET'), String(a?.p || ''), a?.b, a?.q); if (a?.p === '/calls/overview' && !r.error) sync(); { const d = !r.error && a?.m === 'DELETE' && /^\/calls\/jobs\/([\w-]+)$/.exec(String(a.p)); if (d) { orders.forget(d[1]); forgot(d[1]); } } return r; });
  ipcMain.handle('phone:voices', async () => { await sync(); return cfg?.mode === 'server' ? { state: V.kann && V.state === 'da' ? 'da' : 'haus', voices: V.kann && V.state === 'da' ? [...HOUSE, ...V.list] : HOUSE } : { state: 'lokal', voices: V.list }; });
  ipcMain.handle('phone:pdf', async (_e, o) => { try { return await savePdf(String(o?.md || '').slice(0, 60000), String(o?.name || 'Gesprächsprotokoll').replace(/[\x00-\x1f/\\:*?"<>|]/g, ' ').trim().slice(0, 120), o?.kicker === 'Tagesbericht' ? 'Chronik' : 'Gesprächsprotokoll'); } catch { return { error: 'Das PDF konnte nicht erstellt werden.' }; } });
  ipcMain.on('phone:audio', (_e, a) => {
    if (a?.a === 'open') { talk = String(a.k); start().then(() => put({ a: 'open', k: talk, listen: !!a.listen }), (e) => { send({ a: 'end', k: talk, error: e.message }); talk = ''; }); }
    else if (a?.a === 'close') { talk = ''; put({ a: 'close' }); }
    else if (a?.d) { if ((p?.stdin.writableLength || 0) < 16000) put({ a: 'send', d: Buffer.from(a.d).toString('base64') }); }
    else if (a?.t) put({ a: 'send', t: a.t });
  });
  const names = async () => { if (cfg?.mode === 'server') { if (V.kann) await sync(); return V.kann && V.state === 'da' ? [...HOUSE, ...V.list] : HOUSE; } if (cfg?.mode === 'lokal') return fishKey() ? deckVoices() : []; await sync(); return V.state === 'da' && (cfg?.mode !== 'dienst' || far?.fish) ? V.list : []; }, orders = require('./telefon/auftrag.js')({ ask, send, voices: names, dir, back, own, strict: () => cfg?.mode === 'server', melde: () => (cfg && !off ? melde() : null), sign: () => (cfg?.mode === 'server' ? SIGN : '') });
  ipcMain.handle('phone:do', async (_e, o) => (cfg ? orders.run(o) : { error: 'Telefon und WhatsApp sind noch nicht eingerichtet. Das geht oben unter „Telefon“.' }));
  const live = { kann: () => cfg?.mode === 'server', zugang: async (b) => { const r = await rpc({ live: { zugang: b } }); return r.error ? { error: r.error } : r.body; }, verbrauch: (v) => { rpc({ live: { verbrauch: v } }).catch(() => {}); } };
  return { live, ask, view, agent: (who, q) => (cfg ? orders.agent(who, q) : { error: 'Telefon und WhatsApp sind noch nicht eingerichtet.' }), brief: (t) => (cfg ? orders.brief(t) : Promise.resolve(null)), renamed: (key, name) => orders.renamed(key, name), forget: (id) => orders.forget(id), set: () => !!cfg, begin() { if (always()) start().catch(() => {}); }, stop() { off = true; return stop(); } };
};
