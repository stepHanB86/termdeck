// TARVI – welche Server und Befehle haben die Agenten gestartet?
// Claude vererbt jedem gestarteten Prozess seine Sitzungsnummer. Darum bleibt die Herkunft auch dann bekannt,
// wenn sich ein Server vom Terminal gelöst hat oder sein Agent schon beendet ist.
const os = require('os'), path = require('./pfad.js');
const { execFile } = require('child_process');
const HOME = path.home();
const SHELL = /^((ba|z|da|fi)?sh|powershell|pwsh|cmd)(\.exe)?$/i, WRAP = /shell-snapshots\/snapshot-/;
const LAUNCH = /^(npm|npx|pnpm|yarn|bun|bunx|nodemon|uv|uvx|timeout|nohup|setsid|env|sudo)$/;
const proz = require('./proz.js');
const hide = (s) => s.replace(/((?:pass(?:word|wd)?|token|secret|api[-_]?key|key)[=\s:]+)\S+/gi, '$1•••').replace(/(:\/\/[^\s:/@]+:)[^\s@]+@/g, '$1•••@');

function pretty(argv) {
  const a = [...argv]; if (!a.length) return '';
  a[0] = path.basename(a[0]);
  if (/^(node|python[\d.]*)$/i.test(a[0]) && a[1]?.includes('/')) a[1] = /\.bin\//.test(a[1]) ? path.basename(a[1]) : a[1].replace(/^.*\/((?:[^/]+\/)?[^/]+)$/, '$1');
  return hide(a.join(' ').replaceAll(HOME, '~').replace(/\s+/g, ' ').trim()).slice(0, 240);
}
// Einordnung nach dem Startbefehl; im Zweifel nur „Server“
function kindOf(cmd, cwd) {
  const c = cmd.toLowerCase();
  if (/\b(postgres|mysqld|mariadbd|redis-server|mongod|clickhouse)\b/.test(c)) return ['db', 'Datenbank'];
  if (/remote-debugging-port|chromedriver|playwright|geckodriver/.test(c)) return /electron/.test(c) ? ['app', 'Test-App'] : ['app', 'Testbrowser'];
  if (/\b(ollama|llama-server|vllm|comfyui)\b/.test(c)) return ['ai', 'KI-Modell'];
  if (/http\.server|\bvite\b|next(-server| dev)|webpack|nodemon|live-server|\bserve\b|ng serve|--reload|flask|runserver|php -s|storybook|astro dev|nuxt|expo start|--watch|\bdev\b|\btest|demo/.test(c) || /^\/tmp\/|scratchpad/.test(cwd || '')) return ['test', 'Testserver'];
  return ['server', 'Server'];
}
module.exports = function servers({ docker: withDocker = true } = {}) {
  let cache = new Map(); // pid:start -> unveränderliche Angaben
  let table = new Map(), last = new Map();
  function processes() {
    const next = new Map(); table = new Map();
    for (const q of proz.list()) {
      const pid = q.pid, id = `${pid}:${q.born}`;
      if (q.dead) continue;
      let c = cache.get(id); const raw = c && Date.now() - c.at > 5000 && c.settled ? null : proz.raw(pid);
      if (!c || (raw !== null && raw !== c.raw)) { // neu, oder das Programm wurde per exec ersetzt
        let argv = raw.split('\0').filter(Boolean); if (argv.length === 1 && / /.test(argv[0])) argv = argv[0].split(/ +/); // Electron und Chrome schreiben alles in ein Feld
        c = { raw, at: Date.now(), argv, name: proz.MAC && /^(claude|codex|opencode)$/.test(q.comm) ? q.comm : path.basename((argv[0] || '').split(' ')[0]) || q.comm, ...proz.session(pid) };
      } else if (Date.now() - c.at > 5000) c.settled = true;
      next.set(id, c); table.set(pid, { pid, ppid: q.ppid, id, start: q.start, c });
    }
    cache = next;
  }
  // agents: [{key, pid}], shells: pids der eigenen Terminals
  function scan(agents, shells) {
    processes();
    const byPid = new Map(agents.map((a) => [a.pid, a.key])), own = new Set(shells), memo = new Map(), keys = new Set(byPid.values()); // nach /clear hat dieselbe Sitzung eine neue Nummer, aber denselben Prozess
    const owner = (pid) => {
      if (memo.has(pid)) return memo.get(pid);
      memo.set(pid, null); const p = table.get(pid); if (!p || pid === process.pid) return null;
      const r = p.c.sid && !byPid.has(p.ppid) && p.c.name !== 'claude' ? { key: keys.has(p.c.sid) ? p.c.sid : byPid.get(p.c.cpid) || p.c.sid } : byPid.has(p.ppid) ? { key: byPid.get(p.ppid) } : own.has(p.ppid) ? { mine: true } : owner(p.ppid);
      // Ein bekannter Agent weiter oben ist sicherer als die geerbte Nummer
      if (r?.key && !byPid.has(p.ppid)) { let q = p.ppid; for (let i = 0; i < 40 && table.has(q) && q !== process.pid; i++) { if (byPid.has(q)) { memo.set(pid, { key: byPid.get(q) }); return memo.get(pid); } q = table.get(q).ppid; } }
      memo.set(pid, r); return r;
    };
    const kids = new Map(); for (const p of table.values()) { if (!kids.has(p.ppid)) kids.set(p.ppid, []); kids.get(p.ppid).push(p); }
    const launcher = (p) => p && !byPid.has(p.pid) && !WRAP.test(p.c.raw) && (LAUNCH.test(p.c.name) || (SHELL.test(p.c.name) && p.c.argv[1] === '-c') || (p.c.name === 'node' && /\.bin\//.test(p.c.argv[1] || '')));
    const socks = proz.ports(), found = new Map(), busy = new Set();
    // Kindprozesse erben offene Ports: jeder Port gehört nur dem ältesten Prozess, der ihn hält
    const holder = new Map(), held = [];
    for (const p of [...table.values()].sort((x, y) => x.start - y.start || x.pid - y.pid)) {
      const skip = byPid.has(p.pid) || /^(claude|codex|opencode)$/.test(p.c.name) /* eigene Ports der Agentenprogramme sind keine Server */ || p.pid === process.pid;
      if (!skip && !owner(p.pid)) continue;
      const ports = []; for (const [n, x] of socks(p.pid)) if (!holder.has(n)) { holder.set(n, p.pid); ports.push(x); }
      if (ports.length && !skip) held.push([p, ports]);
    }
    for (const [p, ports] of held) {
      let top = p; while (launcher(table.get(top.ppid)) || (table.get(top.ppid) && found.has(top.ppid))) top = table.get(top.ppid);
      let q = p; for (let i = 0; i < 40 && q && !byPid.has(q.pid); i++) { busy.add(q.pid); q = table.get(q.ppid); }
      const e = found.get(top.pid) || { p, top, ports: [] }; e.ports.push(...ports); found.set(top.pid, e);
    }
    const out = { agents: {}, orphans: [], mine: [] }, now = new Map(), alive = new Set(byPid.values());
    const slot = (k) => (out.agents[k] ||= { servers: [], cmds: [] });
    for (const { p, top, ports } of found.values()) {
      const o = owner(p.pid); const cwd = proz.cwd(p.pid) || '';
      const cmd = pretty(p.c.argv), [kind, label] = kindOf(cmd + ' ' + pretty(top.c.argv), cwd), dbg = /remote-debugging-port[= ](\d+)/.exec(p.c.raw.replaceAll('\0', ' '))?.[1];
      const seen = new Map(); for (const x of ports) { const y = seen.get(x.port); if (!y || /^(127\.|::1)/.test(y.host)) seen.set(x.port, x); }
      const list = [...seen.values()].sort((x, y) => (y.port === +dbg) - (x.port === +dbg) || (x.port >= 32768) - (y.port >= 32768) || x.port - y.port), f = list[0];
      const local = list.every((x) => /^(127\.|::1)/.test(x.host)), host = /^(127\.|0\.0\.0\.0|::|ipv6)/.test(f.host) ? 'localhost' : f.host;
      const s = { id: top.id, kind, label, port: f.port, ports: list.map((x) => x.port).slice(0, 6), lan: !local, url: kind === 'db' ? null : `${/(^|\D)(443|8443)$/.test(String(f.port)) ? 'https' : 'http'}://${host}:${f.port}${dbg && +dbg === f.port ? '/json' : ''}`, cmd, cwd: cwd.replace(HOME, '~'), start: top.start };
      now.set(s.id, { s, top: top.pid, pid: p.pid, key: o.key || null });
      if (o.mine) out.mine.push(s); else if (alive.has(o.key)) slot(o.key).servers.push(s); else out.orphans.push({ ...s, key: o.key });
    }
    // Befehle: was unter der Befehlszeile des Agenten gerade läuft (ohne die Server)
    for (const w of table.values()) {
      if (!WRAP.test(w.c.raw) || !SHELL.test(w.c.name)) continue;
      const o = owner(w.pid); if (!o?.key || !alive.has(o.key)) continue;
      const walk = (p) => (kids.get(p.pid) || []).flatMap((k) => (busy.has(k.pid) ? [] : SHELL.test(k.c.name) && kids.get(k.pid)?.length ? walk(k) : [k]));
      if (WRAP.test(table.get(w.ppid)?.c.raw || '')) continue;
      for (const k of walk(w).filter((k) => !WRAP.test(k.c.raw)).slice(0, 4)) { const s = { id: k.id, cmd: pretty(k.c.argv), start: k.start, label: 'Befehl', pid: k.pid }; slot(o.key).cmds.push(s); now.set(k.id, { s, top: k.pid, pid: k.pid, key: o.key }); }
    }
    for (const a of Object.values(out.agents)) { a.servers.sort((x, y) => x.start - y.start); a.cmds.sort((x, y) => x.start - y.start); a.cmds = a.cmds.slice(0, 6); }
    last = now; return out;
  }
  const get = (id) => last.get(id)?.s || null;
  // Beendet nur, was der letzte Durchlauf gefunden hat und noch derselbe Prozess ist
  async function stop(id) {
    const e = last.get(id); if (!e) return { error: 'Der Server läuft nicht mehr.' };
    processes(); if (table.get(e.top)?.id !== id) return { error: 'Der Server läuft nicht mehr.' };
    const list = []; const add = (pid) => { list.push(table.get(pid)); for (const p of table.values()) if (p.ppid === pid) add(p.pid); }; add(e.top);
    for (const p of list) try { process.kill(p.pid, 'SIGTERM'); } catch {}
    for (let i = 0; i < 25; i++) { await new Promise((r) => setTimeout(r, 200)); if (!proz.running(e.pid)) return { ok: true }; }
    return { error: 'Der Server reagiert nicht auf das Beenden.' };
  }
  let dock = [];
  function docker() {
    if (!withDocker) return;
    execFile('docker', ['ps', '--format', '{{.Names}}\t{{.Ports}}\t{{.Image}}'], { timeout: 5000 }, (err, txt) => {
      if (err) { dock = []; return; }
      dock = txt.trim().split('\n').filter(Boolean).map((l) => { const [name, ports, image] = l.split('\t'); return { name, image, ports: [...new Set([...(ports || '').matchAll(/:(\d+)->/g)].map((m) => +m[1]))], lan: /0\.0\.0\.0:|\[::\]:/.test(ports || '') }; }).filter((x) => x.ports.length);
    });
  }
  return { scan, stop, get, docker, containers: () => dock };
};
module.exports.kindOf = kindOf; module.exports.pretty = pretty;
