// TARVI – Meeting hört mit: Ein virtuelles Mikrofon mischt dein Mikrofon mit den Stimmen der Agenten (PipeWire).
// Es besteht nur, solange es eingeschaltet ist. Die Aufnahme der Meeting-Programme wird darauf umgeleitet und danach zurückgestellt.
const { spawn, execFile } = require('child_process');
const SINK = 'termdeck_mix', MIC = 'termdeck_mikrofon', LABEL = 'TARVI-Mischung', NAME = 'TARVI-Mikrofon';
const APPS = /chrom|firefox|brave|edge|vivaldi|opera|zoom|teams|slack|discord|webex|skype|jitsi|element|signal|librewolf|epiphany/i;
const run = (c, a) => new Promise((ok) => execFile(c, a, { maxBuffer: 3e7, timeout: 6000 }, (e, o) => ok(e ? null : String(o))));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
module.exports = function teilen({ broadcast, ownPids = () => [] }) {
  let on = false, procs = [], timer = 0, moved = new Map(), seq = 0;
  const nodes = async () => { try { return JSON.parse(await run('pw-dump', [])).filter((x) => x.type === 'PipeWire:Interface:Node').map((x) => ({ id: x.id, p: x.info?.props || {} })); } catch { return []; } };
  const status = () => ({ on, apps: [...new Set([...moved.values()])], label: LABEL, mic: NAME });
  function launch(args) { const p = spawn('pw-loopback', args, { stdio: 'ignore' }); p.on('error', () => {}); procs.push(p); return p; }
  async function route() { // laufende Aufnahmen der Meeting-Programme auf das gemischte Mikrofon legen
    const n = await nodes(); if (!on) return; const mic = n.find((x) => x.p['node.name'] === MIC); if (!mic) return; const own = new Set(ownPids().map(String)); let change = false; const live = new Set();
    for (const x of n) { if (x.p['media.class'] !== 'Stream/Input/Audio' || x.p['stream.capture.sink'] || x.p['stream.monitor'] || own.has(String(x.p['application.process.id']))) continue; const app = `${x.p['application.process.binary'] || ''} ${x.p['application.name'] || ''}`; if (!APPS.test(app) || /termdeck|electron/i.test(app)) continue; live.add(x.id); if (moved.has(x.id)) continue; if (await run('pw-metadata', [String(x.id), 'target.object', String(mic.p['object.serial']), 'Spa:Id']) === null) continue; moved.set(x.id, x.p['application.name']?.replace(/ input$/i, '') || 'Meeting'); change = true; }
    for (const id of moved.keys()) if (!live.has(id)) { moved.delete(id); change = true; } if (change) broadcast('team:share', status());
  }
  async function start() {
    if (process.platform === 'win32') return { error: 'Unter Windows kann TARVI kein eigenes Mikrofon anlegen. Triff dich in einem Raum in TARVI: Dort hören alle deine Agenten.' };
    if (process.platform === 'darwin') return { error: 'Auf dem Mac kann TARVI kein eigenes Mikrofon anlegen. Triff dich in einem Raum in TARVI: Dort hören alle deine Agenten.' };
    if (on) return { ok: true, ...status() }; const g = ++seq; on = true;
    const def = /"name":\s*"([^"]+)"/.exec((await run('pw-metadata', ['0', 'default.audio.source'])) || '')?.[1]; if (g !== seq) return { error: 'abgebrochen' };
    if (!def) { on = false; return { error: 'Dafür braucht es PipeWire und ein angeschlossenes Mikrofon.' }; }
    const a = launch(['-n', SINK, '-c', '1', '-m', '[ MONO ]', '-i', `{ media.class=Audio/Sink node.name=${SINK} node.description="${LABEL}" priority.session=1 priority.driver=1 }`, '-o', `{ media.class=Audio/Source node.name=${MIC} node.description="${NAME}" priority.session=1 priority.driver=1 }`]);
    let ok = false; for (let i = 0; i < 25 && !ok; i++) { await sleep(120); if (g !== seq) return { error: 'abgebrochen' }; const n = await nodes(); ok = n.some((x) => x.p['node.name'] === MIC) && n.some((x) => x.p['node.name'] === SINK); }
    if (!ok) { stop(); return { error: 'Das gemischte Mikrofon ließ sich nicht anlegen.' }; }
    launch(['-n', 'termdeck_meinmikrofon', '-c', '1', '-m', '[ MONO ]', '-C', def, '-P', SINK]);
    a.on('exit', () => { if (on && g === seq) { stop(); broadcast('team:share', { ...status(), error: 'Der Ton fürs Meeting ist ausgefallen.' }); } });
    await route(); timer = setInterval(route, 2500); return { ok: true, ...status() };
  }
  function stop() { // zurück aufs normale Mikrofon; mit den Prozessen verschwinden auch die Geräte
    seq++; on = false; clearInterval(timer); for (const id of moved.keys()) run('pw-metadata', ['-d', String(id), 'target.object']); moved.clear(); for (const p of procs) try { p.kill(); } catch {} procs = []; return { ok: true, ...status() };
  }
  return { start, stop, status };
};
