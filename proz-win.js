// TARVI – laufende Prozesse unter Windows. Eine einzige Abfrage liefert alle auf einmal; Befehlszeile, Ordner und Umgebung stehen im Speicher des jeweiligen Prozesses.
const path = require('./pfad.js');
let K = null; try { K = laden(); } catch (e) { console.error('Prozess-Schnittstelle fehlt:', e.message); }
function laden() {
  const k = require('koffi'), nt = k.load('ntdll.dll'), ke = k.load('kernel32.dll'), ip = k.load('iphlpapi.dll'), us = k.load('user32.dll'), ad = k.load('advapi32.dll'), P = 'void *';
  return { k,
    alle: nt.func('__stdcall', 'NtQuerySystemInformation', 'int32', ['int32', P, 'uint32', P]), info: nt.func('__stdcall', 'NtQueryInformationProcess', 'int32', ['uintptr', 'int32', P, 'uint32', P]),
    auf: ke.func('__stdcall', 'OpenProcess', 'uintptr', ['uint32', 'int32', 'uint32']), zu: ke.func('__stdcall', 'CloseHandle', 'int32', ['uintptr']), lies: ke.func('__stdcall', 'ReadProcessMemory', 'int32', ['uintptr', 'uintptr', P, 'uintptr', P]),
    tcp: ip.func('__stdcall', 'GetExtendedTcpTable', 'uint32', [P, P, 'int32', 'uint32', 'int32', 'uint32']), mem: ke.func('__stdcall', 'GlobalMemoryStatusEx', 'int32', [P]), reg: ad.func('__stdcall', 'RegGetValueW', 'int32', ['intptr', 'str16', 'str16', 'uint32', P, P, P]), taste: us.func('__stdcall', 'keybd_event', 'void', ['uint8', 'uint8', 'uint32', 'uintptr']) };
}
// ---------- Alle Prozesse ----------
let buf = Buffer.alloc(1 << 20), snap = { at: 0, by: new Map(), kids: new Map() };
function name(s) { const n = s.replace(/\.exe$/i, ''); return /^(claude|codex|opencode|node|powershell|cmd|git|bash|python\d*)$/i.test(n) ? n.toLowerCase() : n; }
function look(max = 400) {
  if (!K || Date.now() - snap.at <= max) return snap;
  const n = Buffer.alloc(4); for (let i = 0; i < 6; i++) { const r = K.alle(5, buf, buf.length, n); if (r === 0) break; if (i === 5) return snap; buf = Buffer.alloc(Math.max(buf.length * 2, n.readUInt32LE(0) + 65536)); }
  const base = K.k.address(buf), by = new Map(), kids = new Map();
  for (let o = 0; ;) {
    const pid = Number(buf.readBigUInt64LE(o + 0x50)), len = buf.readUInt16LE(o + 0x38), ptr = buf.readBigUInt64LE(o + 0x40), at = ptr ? Number(ptr - BigInt(base)) : -1, t = buf.readBigUInt64LE(o + 0x20);
    if (pid) by.set(pid, { pid, ppid: Number(buf.readBigUInt64LE(o + 0x58)), comm: at >= 0 && at + len <= buf.length ? name(buf.toString('utf16le', at, at + len)) : '', born: String(t), start: Number(t / 10000n) - 11644473600000, kb: Math.round(Number(buf.readBigUInt64LE(o + 0x08)) / 1024) });
    const next = buf.readUInt32LE(o); if (!next) break; o += next;
  }
  // Windows vergibt Nummern schnell neu: Ein „Elternprozess“, der jünger ist als sein Kind, ist keiner
  for (const x of by.values()) { const p = by.get(x.ppid); if (!p || p.start > x.start + 50) x.ppid = 0; if (!kids.has(x.ppid)) kids.set(x.ppid, []); kids.get(x.ppid).push(x.pid); }
  for (const k of ein.keys()) { const x = by.get(+k.split(':')[0]); if (!x || `${x.pid}:${x.born}` !== k) ein.delete(k); }
  return (snap = { at: Date.now(), by, kids });
}
const one = (pid) => look().by.get(+pid) || (Date.now() - snap.at > 60 ? look(0).by.get(+pid) : null) || null;
// ---------- Was im Prozess selbst steht ----------
const ein = new Map(); // pid:start -> { raw, env }
function innen(pid, was) { // was: ordner | befehl | umgebung
  if (!K) return null; const h = K.auf(0x0410, 0, +pid); if (!h) return null;
  try {
    const b = Buffer.alloc(48), ptr = (a) => { const x = Buffer.alloc(8); return K.lies(h, a, x, 8, null) ? x.readBigUInt64LE(0) : 0n; }, str = (a) => { const u = Buffer.alloc(16); if (!K.lies(h, a, u, 16, null)) return null; const n = u.readUInt16LE(0); if (!n) return ''; const s = Buffer.alloc(n); return K.lies(h, u.readBigUInt64LE(8), s, n, null) ? s.toString('utf16le') : null; };
    if (K.info(h, 0, b, 48, null) !== 0) return null; const peb = b.readBigUInt64LE(8); if (!peb) return null; const pp = ptr(peb + 0x20n); if (!pp) return null;
    if (was === 'ordner') return str(pp + 0x38n); if (was === 'befehl') return str(pp + 0x70n);
    const env = ptr(pp + 0x80n), n = Number(ptr(pp + 0x3f0n)); if (!env || !(n > 0) || n > 4e6) return null; const e = Buffer.alloc(n); return K.lies(h, env, e, n, null) ? e.toString('utf16le') : null;
  } catch { return null; } finally { K.zu(h); }
}
// Befehlszeile zerlegen, wie Windows-Programme es tun
function argv(s) {
  const o = []; let i = 0; s = String(s || ''); if (!s) return o;
  if (s[0] === '"') { const e = s.indexOf('"', 1); o.push(s.slice(1, e < 0 ? undefined : e)); i = e < 0 ? s.length : e + 1; } else { const m = /^\S*/.exec(s)[0]; o.push(m); i = m.length; }
  while (i < s.length) {
    while (/[ \t]/.test(s[i] || '')) i++; if (i >= s.length) break; let w = '', q = false;
    for (; i < s.length && (q || !/[ \t]/.test(s[i])); i++) { if (s[i] === '\\') { let n = 0; while (s[i] === '\\') { n++; i++; } if (s[i] === '"') { w += '\\'.repeat(n >> 1); if (n % 2) w += '"'; else i--; } else { w += '\\'.repeat(n); i--; } } else if (s[i] === '"') { if (q && s[i + 1] === '"') { w += '"'; i++; } else q = !q; } else w += s[i]; }
    o.push(w);
  }
  return o;
}
function merk(pid, k, f) { const x = one(pid); if (!x) return null; const id = `${x.pid}:${x.born}`, e = ein.get(id) || {}; if (!(k in e)) { const v = f(); if (v === null && Date.now() - x.start < 3000) return null; e[k] = v; ein.set(id, e); } return e[k]; }
const alive = (pid) => { try { process.kill(+pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
function tabelle(v6) { const n = Buffer.alloc(4); K.tcp(null, n, 0, v6 ? 23 : 2, 3, 0); for (let i = 0; i < 4; i++) { const b = Buffer.alloc(n.readUInt32LE(0) + 2048); n.writeUInt32LE(b.length, 0); if (K.tcp(b, n, 0, v6 ? 23 : 2, 3, 0) === 0) return b; } return null; }
function ports() {
  const m = new Map(), add = (pid, host, port) => { if (!m.has(pid)) m.set(pid, []); m.get(pid).push([`${pid}:${host}:${port}`, { host, port }]); }; if (!K) return () => [];
  try { const b = tabelle(false); if (b) for (let i = 0, n = b.readUInt32LE(0); i < n; i++) { const o = 4 + i * 24; add(b.readUInt32LE(o + 20), [...b.subarray(o + 4, o + 8)].join('.'), b.readUInt16BE(o + 8)); }
    const c = tabelle(true); if (c) for (let i = 0, n = c.readUInt32LE(0); i < n; i++) { const o = 4 + i * 56, a = c.subarray(o, o + 16), z = a.subarray(0, 15).every((x) => !x); add(c.readUInt32LE(o + 52), z && !a[15] ? '::' : z && a[15] === 1 ? '::1' : 'ipv6', c.readUInt16BE(o + 20)); } } catch (e) { console.error('Ports', e.message); }
  return (pid) => m.get(+pid) || [];
}
module.exports = {
  list: () => [...look().by.values()].map((x) => ({ pid: x.pid, ppid: x.ppid, comm: x.comm, born: x.born, start: x.start, dead: false })),
  cwd: (pid) => { const d = alive(pid) ? innen(pid, 'ordner') : null; if (!d) return null; const s = path.slash(d); return s.length > 3 ? s.replace(/\/$/, '') : s; },
  raw: (pid) => { const l = argv(merk(pid, 'raw', () => innen(pid, 'befehl'))); return l.length ? l.join('\0') + '\0' : ''; },
  born: (pid) => (alive(pid) ? one(pid)?.born || null : null), startMs: (pid) => one(pid)?.start || 0, ppid: (pid) => one(pid)?.ppid || 0, kids: (pid) => [...(look().kids.get(+pid) || [])],
  alive, running: (pid) => alive(pid) && !!look(150).by.get(+pid), files: () => [], output: () => [], kb: (pid) => one(pid)?.kb || 0,
  session: (pid) => { const e = merk(pid, 'env', () => innen(pid, 'umgebung')) || ''; return { sid: (/(?:^|\0)CLAUDE_CODE_SESSION_ID=([^\0]+)/.exec(e) || [])[1] || null, cpid: +(/(?:^|\0)CLAUDE_PID=(\d+)/.exec(e) || [])[1] || 0 }; },
  ports, tight: () => { if (!K) return false; const b = Buffer.alloc(64); b.writeUInt32LE(64, 0); return K.mem(b) ? Number(b.readBigUInt64LE(16)) < Number(b.readBigUInt64LE(8)) * 0.1 : false; },
  // Ein Wert aus den Einstellungen von Windows; „%…%“ darin löst Windows gleich auf
  einstellung: (wo, key, name) => { if (!K) return null; const n = Buffer.alloc(4), b = Buffer.alloc(65536); n.writeUInt32LE(b.length, 0); return K.reg(wo === 'HKLM' ? -2147483646 : -2147483647, key, name, 2, null, b, n) === 0 ? b.toString('utf16le', 0, Math.max(0, n.readUInt32LE(0) - 2)) : null; },
  taste: (c) => { if (K) { K.taste(c, 0, 0, 0); K.taste(c, 0, 2, 0); } }, argv, da: () => !!K,
};
