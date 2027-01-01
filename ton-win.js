// TARVI – Tonaufnahme unter Windows: Ein unsichtbares Fenster nimmt Mikrofon oder Lautsprecher auf und liefert denselben Datenstrom wie die Helfer auf den anderen Systemen.
const { BrowserWindow, ipcMain, session, desktopCapturer } = require('electron'), { EventEmitter } = require('events'), path = require('./pfad.js');
let n = 0;
function record(system) {
  const p = new EventEmitter(), id = `ton-${process.pid}-${++n}`, ch = `ton:${id}`; p.stdout = new EventEmitter(); p.why = ''; p.exitCode = null; let w = null, zu = false;
  const ende = (why) => { if (zu) return; zu = true; p.why = why || p.why; p.exitCode = why ? 1 : 0; ipcMain.removeAllListeners(ch); try { if (w && !w.isDestroyed()) w.destroy(); } catch {} setImmediate(() => { p.emit('exit', p.exitCode); p.emit('close', p.exitCode); }); };
  p.kill = () => { ende(''); return true; };
  (async () => {
    const s = session.fromPartition(id); s.setPermissionRequestHandler((_w, perm, cb) => cb(perm === 'media' || perm === 'display-capture')); s.setPermissionCheckHandler((_w, perm) => perm === 'media' || perm === 'display-capture');
    if (system) s.setDisplayMediaRequestHandler((_r, cb) => { desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 1, height: 1 } }).then((l) => cb({ video: l[0], audio: 'loopback' }), () => cb({})); });
    w = new BrowserWindow({ show: false, width: 200, height: 120, webPreferences: { session: s, preload: path.join(__dirname, 'ton-win-preload.js'), backgroundThrottling: false } });
    ipcMain.on(ch, (e, a, d) => { if (w.isDestroyed() || e.sender !== w.webContents) return; if (a === 'pcm') p.stdout.emit('data', Buffer.from(d)); else ende(String(d || 'Die Aufnahme ist ausgefallen.').slice(0, 300)); });
    w.on('closed', () => ende('Die Aufnahme ist ausgefallen.')); await w.loadFile(path.join(__dirname, 'ton-win.html')); if (!zu) await w.webContents.executeJavaScript(`aufnehmen(${JSON.stringify(ch)}, ${!!system})`, true);
  })().catch((e) => ende(/denied|NotAllowed/i.test(e.message) ? 'Windows gibt das Mikrofon nicht frei. Erlaube es unter Einstellungen, Datenschutz und Sicherheit, Mikrofon.' : /NotFound|device/i.test(e.message) ? 'Es ist kein Mikrofon angeschlossen.' : e.message));
  return p;
}
module.exports = { record };
