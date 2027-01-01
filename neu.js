// TARVI – merkt, wenn die eigenen Dateien neuer sind als das laufende Programm: Dann liegt eine neue Fassung bereit.
const fs = require('fs'), path = require('./pfad.js');
module.exports = function neu(root, since = Date.now()) {
  const list = () => { const o = []; for (const d of ['', 'app', 'voice']) try { for (const f of fs.readdirSync(path.join(root, d))) if (/\.(js|css|html|py)$/.test(f)) o.push(path.join(root, d, f)); } catch {} return o; };
  let ready = false; const body = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } }, was = new Map(list().map((f) => [f, body(f)]));
  function check(now = Date.now()) { // erst melden, wenn zehn Sekunden lang nichts mehr geschrieben wurde, und nur bei echten Änderungen
    let top = 0; const l = list(), ch = []; for (const f of l) try { const m = Math.max(fs.statSync(f).mtimeMs, fs.statSync(f).ctimeMs); if (m > since) { top = Math.max(top, m); ch.push(f); } } catch {}
    ready = now - top > 10000 && (ch.some((f) => body(f) !== (was.get(f) ?? '')) || [...was.keys()].some((f) => !l.includes(f))); return ready;
  }
  return { check, ready: () => ready };
};
