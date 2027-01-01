// TARVI – tägliche Sicherung von Chronik, Wissen, Entscheidungen und Nachrichten. Verschlüsselt, nur auf diesem Rechner, getrennt vom Original.
// Unveränderte Dateien liegen nur einmal da: Jeder Tagesstand ist ein verschlüsseltes Verzeichnis, das auf Inhalte zeigt. Nach jedem Lauf wird alles probeweise zurückgelesen.
// 30 Tagesstände; was gelöscht wurde, ist danach auch hier weg. Schützt vor versehentlichem Löschen, nicht vor einem Festplattenschaden.
const fs = require('fs'), path = require('./pfad.js'), crypto = require('crypto'), zlib = require('zlib');
const KEEP = 30, WAS = ['chronik', 'nachrichten', 'wissen', 'notizen.json', 'wissen.json'], TAG = /^\d{4}-\d\d-\d\d$/;
const dayOf = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
module.exports = function sicherung({ dir, to, vault = null, now = () => Date.now() }) {
  const IN = path.join(to, 'inhalte'), DAYS = path.join(to, 'tage'), KEY = path.join(to, 'schluessel'), open_ = () => { for (const d of [to, IN, DAYS]) fs.mkdirSync(d, { recursive: true, mode: 0o700 }); };
  const list = () => { try { return fs.readdirSync(DAYS).filter((d) => TAG.test(d)).sort(); } catch { return []; } };
  let key = null; function k() { if (key) return key; try { const x = JSON.parse(fs.readFileSync(KEY, 'utf8')), b = Buffer.from(x.v, 'base64'); key = Buffer.from(x.enc === 'safe' ? vault.decryptString(b) : b.toString('utf8'), 'hex'); } catch (e) { if (fs.existsSync(KEY) || list().length) throw new Error('Der Schlüssel der Sicherung fehlt.'); key = crypto.randomBytes(32); keep(); } return key; }
  function keep() { const safe = (() => { try { return !!vault?.isEncryptionAvailable(); } catch { return false; } })(), h = key.toString('hex'); fs.writeFileSync(KEY, JSON.stringify(safe ? { enc: 'safe', v: vault.encryptString(h).toString('base64') } : { enc: 'b64', v: Buffer.from(h).toString('base64') }), { mode: 0o600 }); }
  const need = () => { if (!list().length) return false; try { k(); return false; } catch { return true; } };
  // Zum Aufschreiben: 64 Zeichen in Vierergruppen. Ohne diesen Schlüssel ist jede Kopie der Sicherung wertlos
  const show = () => { try { open_(); return { ok: true, key: k().toString('hex').toUpperCase().match(/.{4}/g).join(' ') }; } catch (e) { return { error: e.message }; } };
  const setKey = (s) => { const h = String(s || '').replace(/[\s-]/g, '').toLowerCase(), alt = key; if (!/^[0-9a-f]{64}$/.test(h)) return { error: 'Der Schlüssel hat 64 Zeichen, Ziffern und die Buchstaben A bis F.' }; key = Buffer.from(h, 'hex'); try { read(list().at(-1)); } catch { key = alt; return { error: 'Dieser Schlüssel passt nicht zu dieser Sicherung.' }; } keep(); last = null; return { ok: true }; };
  const zu = (b) => { const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', k(), iv), x = Buffer.concat([c.update(zlib.gzipSync(b)), c.final()]); return Buffer.concat([iv, c.getAuthTag(), x]); }, auf = (b) => { const d = crypto.createDecipheriv('aes-256-gcm', k(), b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return zlib.gunzipSync(Buffer.concat([d.update(b.subarray(28)), d.final()])); };
  const name = (b) => crypto.createHmac('sha256', k()).update(b).digest('hex').slice(0, 40), put = (f, b) => { fs.writeFileSync(f + '.neu', b, { mode: 0o600 }); fs.renameSync(f + '.neu', f); };
  const files = () => { const o = [], go = (r) => { const f = path.join(dir, r); let s; try { s = fs.lstatSync(f); } catch { return; } if (s.isDirectory()) for (const n of fs.readdirSync(f)) go(path.join(r, n)); else if (s.isFile() && !f.endsWith('.neu')) o.push(r); }; WAS.forEach(go); return o; };
  const read = (d) => JSON.parse(auf(fs.readFileSync(path.join(DAYS, d))).toString('utf8'));
  let last = null; const status = () => ({ days: list().length, last: list().at(-1) || '', need: need(), at: last?.at || 0, error: last?.error || '', dir: to });
  const nap = () => new Promise((r) => setImmediate(r));
  async function run() {
    try {
      open_(); const d = dayOf(now()), M = { at: now(), files: {} }; for (const r of files()) { let b; try { b = fs.readFileSync(path.join(dir, r)); } catch { continue; } const n = name(b), f = path.join(IN, n); if (!fs.existsSync(f)) put(f, zu(b)); M.files[r] = n; await nap(); }
      if (!Object.keys(M.files).length) return { ok: true, n: 0 }; put(path.join(DAYS, d), zu(Buffer.from(JSON.stringify(M)))); const V = read(d); for (const n of new Set(Object.values(V.files))) { if (name(auf(fs.readFileSync(path.join(IN, n)))) !== n) throw new Error('Eine gesicherte Datei ist beschädigt.'); await nap(); }
      const end = dayOf(now() - KEEP * 864e5), used = new Set(); for (const x of list()) { if (x <= end) { fs.rmSync(path.join(DAYS, x)); continue; } for (const n of Object.values(read(x).files)) used.add(n); } for (const n of fs.readdirSync(IN)) if (!used.has(n)) fs.rmSync(path.join(IN, n)); last = { at: now() }; return { ok: true, n: Object.keys(M.files).length };
    } catch (e) { last = { at: 0, error: e.message }; console.error('Sicherung:', e.message); return { error: `Die Sicherung ist gescheitert: ${e.message}` }; }
  }
  // Auspacken immer in einen neuen Ordner, nie über das Original
  function restore({ day, out }) { try { if (!TAG.test(day || '') || !list().includes(day)) return { error: 'Diesen Stand gibt es nicht.' }; const z = `${path.join(out || to, `Wiederhergestellt ${day}`)}${fs.existsSync(path.join(out || to, `Wiederhergestellt ${day}`)) ? ` ${Date.now()}` : ''}`, M = read(day); for (const [r, n] of Object.entries(M.files)) { const f = path.join(z, r); if (!f.startsWith(z + path.sep)) continue; fs.mkdirSync(path.dirname(f), { recursive: true, mode: 0o700 }); fs.writeFileSync(f, auf(fs.readFileSync(path.join(IN, n))), { mode: 0o600 }); } return { ok: true, dir: z, n: Object.keys(M.files).length }; } catch (e) { return { error: `Das Auspacken ist gescheitert: ${e.message}` }; } }
  return { run, show, setKey, restore, list, status, due: () => list().at(-1) !== dayOf(now()) };
};
