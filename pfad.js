// TARVI – Wege auf dem Rechner. Linux und macOS: das gewohnte path von Node. Windows kennt zwei Schreibweisen für denselben Ordner;
// TARVI rechnet dort überall mit „C:/Users/…“, das versteht Windows genauso. So gelten alle Vergleiche mit „/“ auf jedem System.
const p = require('path'), os = require('os'), WIN = process.platform === 'win32';
function slash(x) { const t = String(x ?? ''); return t.replace(/\\/g, '/').replace(/^([a-z]):/, (_, c) => c.toUpperCase() + ':'); }
function bauen(win, q = win ? p.win32 : p, heim = os.homedir()) {
  if (!win) return { ...q, win: false, slash: (x) => x, home: () => heim, ganz: (x) => /^[~/]/.test(String(x || '')), wurzel: (x) => x === '/' };
  const s = (f) => (...a) => slash(f(...a)), home = slash(heim);
  return { ...q, sep: '/', join: s(q.join), resolve: s(q.resolve), dirname: s(q.dirname), normalize: s(q.normalize), relative: s(q.relative),
    win: true, slash, home: () => home, ganz: (x) => /^(?:[~/]|[a-z]:[\\/])/i.test(String(x || '')), wurzel: (x) => /^(?:\/|[a-z]:\/?)$/i.test(slash(x)) };
}
// Lokale Verbindung zwischen TARVI und seinen Werkzeugen: überall eine Datei, unter Windows ein benannter Kanal, den nur dieses TARVI kennt
const kanal = (f) => (WIN ? `\\\\.\\pipe\\tarvi-${require('crypto').createHash('sha256').update(slash(f).toLowerCase()).digest('hex').slice(0, 24)}` : f);
module.exports = { ...bauen(WIN), kanal }; module.exports.bauen = bauen;
