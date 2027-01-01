// TARVI – Fragen an das Betriebssystem über laufende Prozesse. Linux liest /proc, macOS den kleinen Helfer mac/proz.c, Windows fragt seine eigene Schnittstelle.
const fs = require('fs'), path = require('./pfad.js');
const MAC = process.platform === 'darwin';
const read = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } };

// ---------- Linux ----------
const statOf = (pid) => { const s = read(`/proc/${pid}/stat`), r = s.lastIndexOf(')'); return s ? { comm: s.slice(s.indexOf('(') + 1, r), f: s.slice(r + 2).split(' ') } : null; };
const btime = MAC || process.platform === 'win32' ? 0 : +(/btime (\d+)/.exec(read('/proc/stat')) || [])[1] * 1000 || 0;
const linux = {
  list() { const out = []; for (const d of fs.readdirSync('/proc')) { if (!/^\d+$/.test(d)) continue; const s = statOf(d); if (s) out.push({ pid: +d, ppid: +s.f[1], comm: s.comm, born: s.f[19], start: btime + +s.f[19] * 10, dead: s.f[0] === 'Z' }); } return out; },
  cwd: (pid) => { try { return fs.readlinkSync(`/proc/${pid}/cwd`); } catch { return null; } },
  raw: (pid) => read(`/proc/${pid}/cmdline`),
  born: (pid) => statOf(pid)?.f[19] || null,
  startMs: (pid) => { try { return fs.statSync(`/proc/${pid}`).ctimeMs; } catch { return 0; } },
  ppid: (pid) => +(statOf(pid)?.f[1] || 0),
  kids: (pid) => read(`/proc/${pid}/task/${pid}/children`).trim().split(' ').filter(Boolean).map(Number),
  alive: (pid) => fs.existsSync(`/proc/${pid}`),
  running: (pid) => { const s = statOf(pid); return !!s && s.f[0] !== 'Z'; },
  files: (pid) => { let l = []; try { l = fs.readdirSync(`/proc/${pid}/fd`); } catch {} return l.flatMap((f) => { try { return [[+f, fs.readlinkSync(`/proc/${pid}/fd/${f}`)]]; } catch { return []; } }); },
  output: (pid) => [1, 2].flatMap((fd) => { try { return [fs.readlinkSync(`/proc/${pid}/fd/${fd}`)]; } catch { return []; } }),
  kb: (pid) => +(/^Pss:\s+(\d+)/m.exec(read(`/proc/${pid}/smaps_rollup`)) || [])[1] || 0,
  session: (pid) => { const e = read(`/proc/${pid}/environ`); return { sid: (/(?:^|\0)CLAUDE_CODE_SESSION_ID=([^\0]+)/.exec(e) || [])[1] || null, cpid: +(/(?:^|\0)CLAUDE_PID=(\d+)/.exec(e) || [])[1] || 0 }; },
  // Offene Ports: erst alle lauschenden Buchsen, dann je Prozess, welche davon er hält
  ports() {
    const m = new Map(); for (const f of ['tcp', 'tcp6']) for (const l of read('/proc/net/' + f).split('\n').slice(1)) { const p = l.trim().split(/\s+/); if (p[3] !== '0A') continue; const [h, port] = p[1].split(':'); m.set(p[9], { host: addr(h), port: parseInt(port, 16) }); }
    return (pid) => linux.files(pid).flatMap(([, l]) => { const n = l.startsWith('socket:[') && l.slice(8, -1); return n && m.has(n) ? [[n, m.get(n)]] : []; });
  },
  tight: () => { const m = read('/proc/meminfo'), v = (n) => +(new RegExp(`${n}:\\s+(\\d+)`).exec(m) || [])[1]; return v('MemAvailable') < v('MemTotal') * 0.15; },
};
const ip4 = (h) => h.match(/../g).reverse().map((x) => parseInt(x, 16)).join('.');
function addr(hex) { if (hex.length === 8) return ip4(hex); if (/^0{32}$/.test(hex)) return '::'; if (hex === '00000000000000000000000001000000') return '::1'; return hex.startsWith('0000000000000000FFFF0000') ? ip4(hex.slice(24)) : 'ipv6'; }

// ---------- macOS ----------
const HELP = path.join(__dirname, 'mac', 'bin', 'termdeck-proz');
let snap = { at: 0, by: new Map(), kids: new Map(), free: 100 };
// Name wie unter Linux: „claude“ auch dann, wenn die Programmdatei nach ihrer Version heißt oder ein Skript ist
function nameOf(x) {
  const b = path.basename(x.path || ''), a = x.argv || []; if (/\/claude\/versions\//.test(x.path)) return 'claude';
  if (/^(python[\d.]*|node|bun|ruby|perl|(ba|z|da)?sh)$/i.test(b)) for (const y of a.slice(1, 3)) { const n = path.basename(y).replace(/\.(js|mjs|py)$/, ''); if (/^(claude|codex|opencode)$/.test(n)) return n; if (!y.startsWith('-')) break; }
  return /^(claude|codex|opencode)/.exec(b)?.[1] || b;
}
function parse(txt) {
  const d = JSON.parse(txt), by = new Map(), kids = new Map();
  for (const x of d.list) { x.comm = nameOf(x); by.set(x.pid, x); if (!kids.has(x.ppid)) kids.set(x.ppid, []); kids.get(x.ppid).push(x.pid); }
  return { at: Date.now(), by, kids, free: d.frei };
}
function look(max = 700) {
  if (Date.now() - snap.at <= max) return snap;
  try { snap = parse(require('child_process').execFileSync(HELP, { encoding: 'utf8', maxBuffer: 6e7, timeout: 4000 })); } catch (e) { if (!look.said) { look.said = true; console.error('Prozess-Helfer fehlt:', e.message); } snap = { ...snap, at: Date.now() }; }
  return snap;
}
const one = (pid) => { const x = look().by.get(+pid); return x || (Date.now() - snap.at > 60 ? look(0).by.get(+pid) : null) || null; };
const bornOf = (x) => `${x.start}.${x.us}`, msOf = (x) => x.start * 1000 + Math.floor(x.us / 1000);
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const mac = {
  list: () => [...look().by.values()].map((x) => ({ pid: x.pid, ppid: x.ppid, comm: x.comm, born: bornOf(x), start: msOf(x), dead: !!x.z })),
  cwd: (pid) => { const x = alive(pid) && (Date.now() - snap.at > 250 ? look(250).by.get(+pid) : one(pid)); return (x && x.cwd) || null; },
  raw: (pid) => { const a = one(pid)?.argv; return a?.length ? a.join('\0') + '\0' : ''; },
  born: (pid) => { const x = alive(pid) && one(pid); return x ? bornOf(x) : null; },
  startMs: (pid) => { const x = one(pid); return x ? msOf(x) : 0; },
  ppid: (pid) => one(pid)?.ppid || 0,
  kids: (pid) => [...(look().kids.get(+pid) || [])],
  alive,
  running: (pid) => { if (!alive(pid)) return false; const x = look(150).by.get(+pid); return !!x && !x.z; },
  files: (pid) => one(pid)?.files || [],
  output: (pid) => (one(pid)?.files || []).filter(([n]) => n === 1 || n === 2).map(([, f]) => f),
  kb: (pid) => one(pid)?.kb || 0,
  session: (pid) => { const x = one(pid); return { sid: x?.sid || null, cpid: x?.cpid || 0 }; },
  ports: () => (pid) => (one(pid)?.ports || []).map(([id, host, port]) => [id, { host: /^::ffff:/.test(host) ? host.slice(7) : host === '::' || host === '::1' || !host.includes(':') ? host : 'ipv6', port }]),
  tight: () => look(5000).free < 15,
};
const WIN = process.platform === 'win32';
module.exports = { MAC, WIN, ...(WIN ? require('./proz-win.js') : MAC ? mac : linux), _parse: parse };
