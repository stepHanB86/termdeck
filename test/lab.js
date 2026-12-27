// Prüfstand: startet termdeck unsichtbar mit eigenen Verzeichnissen und bedient es über das DevTools-Protokoll
const { spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function lab({ dir, scenes, team, meetings, session, w = 2280, h = 1110, real, fakeAudio, keep, settings, extra = {}, args = [], claudeDir, xdg } = {}) {
  dir = dir || fs.mkdtempSync(path.join(os.tmpdir(), 'termdeck-test-'));
  const C = path.join(dir, 'claude'), B = path.join(dir, 'base'), U = path.join(dir, 'user');
  for (const d of [C, path.join(B, 'team'), U, path.join(dir, 'werk')]) fs.mkdirSync(d, { recursive: true });
  if (scenes) fs.writeFileSync(path.join(C, 'szenen.json'), JSON.stringify(scenes));
  if (team) fs.writeFileSync(path.join(B, 'team', 'team.json'), JSON.stringify(team));
  for (const m of meetings || []) { const d = path.join(B, 'meetings', m.id); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, 'meta.json'), JSON.stringify(m)); fs.writeFileSync(path.join(d, 'protokoll.md'), m.md); }
  if (session) fs.writeFileSync(path.join(dir, 'session.json'), JSON.stringify(session));
  if (settings) fs.writeFileSync(path.join(U, 'settings.json'), JSON.stringify(settings));
  const env = { TERMDECK_JETZT: '2026-12-28T12:00:00', ...process.env, TERMDECK_STIMMEN: path.join(dir, 'stimmen'), TERMDECK_HIDDEN: '1', TERMDECK_DUCK_ONLY: 'termdeck-pruefton-aus', TERMDECK_DESK: path.join(dir, 'zentrale'), TERMDECK_W: String(w), TERMDECK_H: String(h), TERMDECK_CLAUDE_DIR: claudeDir || C, TERMDECK_CODEX_DIR: path.join(dir, 'codex'), ...(!xdg ? {} : Object.fromEntries([['CONFIG', 'c'], ['DATA', 'd'], ['STATE', 's'], ['CACHE', 'k']].map(([k, v]) => [`XDG_${k}_HOME`, path.join(dir, 'oc', v)]))), TERMDECK_MEETINGS_BASE: B, TERMDECK_SESSION: path.join(dir, 'session.json'), TERMDECK_ACCOUNTS: path.join(dir, 'accounts.json'),
    SHELL: path.join(__dirname, 'shell.sh'), PATH: `${path.join(__dirname, 'bin')}:/usr/bin:/bin:${path.dirname(process.execPath)}`, ...(real ? { TEST_REAL_CLAUDE: real } : {}), ...(fakeAudio ? { TERMDECK_FAKE_AUDIO: fakeAudio } : {}), ...extra };
  const app = path.join(__dirname, '..');
  const fertig = process.env.TEST_APP; // gebautes Programm statt Quelltext prüfen
  const p = spawn(fertig || (process.platform === 'darwin' ? require('electron') : path.join(app, 'node_modules/electron/dist/electron')), [...(fertig ? [] : [app]), `--user-data-dir=${U}`, `--remote-debugging-port=0`, ...(fakeAudio && process.platform === 'darwin' ? ['--disable-features=AudioServiceSandbox'] : []), ...(process.platform === 'darwin' ? ['--use-mock-keychain'] : []), ...args, ...(process.env.TEST_GPU ? [] : ['--disable-gpu']), ...(process.env.TEST_TON ? [] : ['--mute-audio'])], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; });
  // Port vom System vergeben lassen: gewürfelte Ports können bei parallelen Läufen zusammenfallen
  let page, port; for (let i = 0; i < 80 && !page; i++) { await sleep(150); port = /DevTools listening on ws:\/\/[^:]+:(\d+)/.exec(out)?.[1]; if (port) try { page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((x) => x.type === 'page' && x.url.includes('index.html')); } catch {} }
  if (!page) { p.kill(); throw new Error('Start fehlgeschlagen: ' + out.slice(-1500)); }
  const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; });
  let n = 0; const wait = new Map(), errors = [];
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { wait.get(m.id)?.(m); wait.delete(m.id); } else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map((a) => a.value || a.description).join(' ')); };
  let gone = ''; ws.onclose = () => { gone = 'Verbindung zum Fenster beendet'; }; p.on('exit', (c, sig) => { gone = `termdeck beendet (${c ?? sig})`; });
  const cdp = (method, params = {}) => new Promise((r, no) => { const id = ++n, t = setTimeout(() => no(new Error(`Keine Antwort auf ${method} ${params.type || (params.expression || '').slice(0, 90)} ${gone}`)), 12000); wait.set(id, (m) => { clearTimeout(t); r(m); }); ws.send(JSON.stringify({ id, method, params })); });
  await cdp('Runtime.enable'); await cdp('Page.enable');
  const ev = async (js) => { const r = await cdp('Runtime.evaluate', { expression: `(async()=>{${js}})()`, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description); return r.result?.result?.value; };
  const until = async (js, ms = 15000, what) => { const e = Date.now() + ms; let v; while (Date.now() < e) { v = await ev(`return ${js}`); if (v) return v; await sleep(120); } if (process.env.TEST_STAND) await shot(`/tmp/td/stand-${process.argv[2]}.png`), console.log('STAND', await ev("return (document.querySelector('.tm-modal:not([hidden])')?.textContent||'').slice(-300)+' # '+(document.querySelector('.tm-flash,.flash,#toast')?.textContent||'')+' # '+(document.querySelector('.wa-write')?.outerHTML||'').slice(0,300)"), JSON.stringify((await ev('return window.teamUi?._T.state')||{}).agents?.map((x) => [x.name, x.key, x.kind, x.state, x.ptyId, x.modelSoon, x.asleep, x.title])), '\n', out.slice(-2500)); throw new Error('Zeitüberschreitung: ' + (what || js)); };
  await until(`document.readyState==='complete'&&!!window.teamUi?._T.state`, 15000, 'Oberfläche bereit'); // vorher sind die Knöpfe zu sehen, aber noch nicht verdrahtet
  if (extra.TERMDECK_FIRST && !extra.TEST_TOUR) { await until(`Tour.now||localStorage.getItem('termdeck.einfuehrung')||document.querySelector('.tm-modal form')`, 9000, 'Einführung').catch(() => {}); await ev(`Tour.now?.finish()`); }
  const shot = async (f) => { const r = await cdp('Page.captureScreenshot', { format: 'png' }); if (r.result?.data) fs.writeFileSync(f, Buffer.from(r.result.data, 'base64')); };
  const mouse = (type, x, y, buttons = 1) => cdp('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons, clickCount: 1 });
  const center = (sel) => ev(`const r=document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect();return [r.x+Math.min(r.width/2,90),r.y+Math.min(r.height/2,24)]`);
  const drag = async (a, b) => { const [x, y] = await center(a), [u, v] = await center(b); await mouse('mousePressed', x, y); const mv = []; for (let i = 1; i <= 6; i++) { mv.push(mouse('mouseMoved', x + ((u - x) * i) / 6, y + ((v - y) * i) / 6)); await sleep(16); } await Promise.all(mv); /* unsichtbare Fenster verarbeiten nur etwa eine Bewegung je Sekunde */ return () => mouse('mouseReleased', u, v, 0); };
  const click = async (sel) => { await until(`(e=>{if(!e)return;const r=e.getBoundingClientRect(),x=r.x+Math.min(r.width/2,90),y=r.y+Math.min(r.height/2,24);if(y<0||y>innerHeight){if(e._ran)return true;e._ran=1;return void e.scrollIntoView({block:'center'})}const t=document.elementFromPoint(x,y);if(e.contains(t)||t?.contains(e)&&t.closest('button,a'))return true;e.scrollIntoView({block:'center'})})(document.querySelector(${JSON.stringify(sel)}))`, 6000, 'Klickfläche verdeckt: ' + sel); /* wie ein Mensch: erst klicken, wenn die Einblendung steht */ const [x, y] = await center(sel); await mouse('mousePressed', x, y); await mouse('mouseReleased', x, y, 0); };
  const key = async (k, code, mod = 0, text) => { await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, modifiers: mod, text, windowsVirtualKeyCode: k.length === 1 ? k.toUpperCase().charCodeAt(0) : { Escape: 27, Enter: 13 }[k] || 0 }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, modifiers: mod }); };
  const inbox = () => { try { return fs.readFileSync(path.join(C, 'eingang.log'), 'utf8').trim().split('\n').map(JSON.parse); } catch { return []; } };
  const saved = () => JSON.parse(fs.readFileSync(path.join(B, 'team', 'team.json'), 'utf8'));
  const close = async () => { try { ws.close(); } catch {} p.kill('SIGTERM'); for (let i = 0; i < 40 && p.exitCode === null && p.signalCode === null; i++) await sleep(100); if (p.exitCode === null && p.signalCode === null) p.kill('SIGKILL'); if (!keep) fs.rmSync(dir, { recursive: true, force: true }); };
  return { dir, C, B, ev, until, shot, drag, click, key, mouse, cdp, inbox, saved, errors, close, sleep, log: () => out, pid: p.pid, port };
}
module.exports = { lab, sleep };
