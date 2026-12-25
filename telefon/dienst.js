// termdeck – Telefon und WhatsApp als eigener Dienst: läuft rund um die Uhr auf einem Rechner im Haus, auch wenn termdeck zu ist.
// Aufruf ohne Angabe startet den Dienst, „verbinden“ reicht Ein- und Ausgabe an ihn durch (so spricht termdeck per SSH mit ihm).
// Kein offener Netzwerkanschluss: Der Dienst hört nur auf eine Socket-Datei im eigenen Ordner.
const fs = require('fs'), path = require('path'), net = require('net'), DIR = process.env.DIENST_DATEN || '/daten', SOCK = path.join(DIR, 'dienst.sock'), CFG = path.join(DIR, 'dienst.json');
if (process.argv[2] === 'verbinden') {
  const s = net.connect(SOCK); s.on('error', () => { process.stderr.write('dienst laeuft nicht\n'); process.exit(3); }); process.stdin.pipe(s); s.pipe(process.stdout); s.on('close', () => process.exit(0)); process.stdout.on('error', () => process.exit(0));
} else {
  const core = require('./lokal.js'), clients = new Set(); let ear = null, S = null, cfg = {}, chain = Promise.resolve(); fs.mkdirSync(DIR, { recursive: true, mode: 0o700 }); process.umask(0o077); try { cfg = JSON.parse(fs.readFileSync(CFG, 'utf8')); } catch {}
  const put = (c, o) => { if (!c.destroyed && c.writableLength < 4e6) c.write(JSON.stringify(o) + '\n'); }, view = () => ({ land: cfg.land || '49', sip: cfg.sip ? { host: cfg.sip.host, port: cfg.sip.port, user: cfg.sip.user, auth: cfg.sip.auth, has: true } : null, ki: !!cfg.ki?.key, fish: !!cfg.fish?.key });
  core.route((o) => { if (['f', 'on', 'end'].includes(o.a) && ear) put(ear, o); else for (const c of clients) if (c.ok) put(c, o); });
  const begin = () => { S = core.service({ ...cfg, dir: path.join(DIR, 'telefon'), lib: process.env.DIENST_LIB || path.join(DIR, 'lib') }); };
  async function setup(c) {
    const r = core.check(c, cfg); if (r.error) throw new core.Fail(r.error); if (S?.busy()) throw new core.Fail('Während eines Anrufs geht das nicht.', 409); cfg = r.cfg; fs.writeFileSync(CFG + '.neu', JSON.stringify(cfg), { mode: 0o600 }); fs.renameSync(CFG + '.neu', CFG); await S?.stop(); begin(); return { cfg: view() };
  }
  try { fs.unlinkSync(SOCK); } catch {} begin();
  net.createServer((c) => {
    clients.add(c); let buf = ''; c.setEncoding('utf8'); c.on('error', () => {}); c.on('close', () => { clients.delete(c); if (ear === c) { ear = null; S.audio.close({}); } });
    c.on('data', (d) => { buf += d; if (buf.length > 24e6) return c.destroy(); let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); let m; try { m = JSON.parse(l); } catch { continue; }
      if (m.init) { c.ok = true; put(c, { ready: 1, cfg: view() }); continue; } if (!c.ok) continue;
      if (m.a) { if (m.a === 'open') { if (ear && ear !== c) { put(c, { a: 'end', k: m.k, error: 'An einem anderen Rechner wird gerade gesprochen.' }); continue; } ear = c; } else if (ear !== c) continue; S.audio[m.a]?.(m); if (m.a === 'close') ear = null; continue; }
      const go = m.setup ? (chain = chain.catch(() => {}).then(() => setup(m.setup))) : chain.catch(() => {}).then(() => S.ask(m)); go.then((body) => put(c, { id: m.id, body }), (e) => { if (!(e instanceof core.Fail)) console.error(e.stack); put(c, { id: m.id, error: e instanceof core.Fail ? e.message : 'Die Anfrage konnte nicht ausgeführt werden.', status: e.status }); }); } });
  }).listen(SOCK, () => { fs.chmodSync(SOCK, 0o600); console.log('Dienst bereit'); });
  const end = async () => { try { await S.stop(); } catch {} process.exit(0); }; process.on('SIGTERM', end); process.on('SIGINT', end); process.on('uncaughtException', (e) => console.error(e.stack || e)); process.on('unhandledRejection', (e) => console.error(e?.stack || e));
}
