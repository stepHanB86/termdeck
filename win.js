// TARVI – was unter Windows anders ist: Programme finden, Startbefehle für PowerShell, Stimme, Lautstärke und Medientasten
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('./pfad.js');
const WIN = process.platform === 'win32', PS = path.slash(path.join(process.env.SystemRoot || 'C:/Windows', 'System32/WindowsPowerShell/v1.0/powershell.exe'));
const ORDNER = path.join(__dirname, 'win');

// ---------- Programme finden ----------
// Wer Claude Code oder Codex gerade erst installiert hat, steht im Suchpfad des laufenden TARVI noch nicht. Deshalb auch an den festen Plätzen und in den
// aktuellen Einstellungen von Windows nachsehen.
const HEIM = path.home(), LOKAL = path.slash(process.env.LOCALAPPDATA || path.join(HEIM, 'AppData/Local')), ROAM = path.slash(process.env.APPDATA || path.join(HEIM, 'AppData/Roaming'));
const PLAETZE = () => [path.join(HEIM, '.local/bin'), path.join(LOKAL, 'Programs/OpenAI/Codex/bin'), path.join(HEIM, '.opencode/bin'), path.join(ROAM, 'npm'), path.join(LOKAL, 'Microsoft/WinGet/Links'), 'C:/Program Files/Git/cmd', path.join(LOKAL, 'Programs/Git/cmd'), 'C:/Program Files/nodejs'];
let reg = { at: 0, l: [] };
function registry() {
  if (Date.now() - reg.at < 3000) return reg.l; const l = [];
  const lies = require('./proz-win.js').einstellung; for (const [w, k] of [['HKCU', 'Environment'], ['HKLM', 'SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Environment']]) l.push(...String(lies(w, k, 'Path') || '').split(';').map((x) => x.trim()).filter(Boolean));
  reg = { at: Date.now(), l }; return l;
}
// Ein Ordner dauerhaft in den Suchpfad dieses Nutzers, damit „claude“ auch in anderen Fenstern gefunden wird. Der Installer von Claude Code macht das nicht selbst
function merkePfad(d) {
  const c = `$d='${String(d).replace(/\//g, '\\').replace(/'/g, "''")}'; $k=[Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('Environment',$true); $v=[string]$k.GetValue('Path','',[Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames); if (@($v.Split(';') | ForEach-Object { [Environment]::ExpandEnvironmentVariables($_).TrimEnd('\') }) -notcontains $d) { $k.SetValue('Path',(@($v.TrimEnd(';'),$d) | Where-Object { $_ }) -join ';',[Microsoft.Win32.RegistryValueKind]::ExpandString); [Environment]::SetEnvironmentVariable('TARVI_PFAD',$null,'User') }`;
  return new Promise((ok) => { const p = spawn(PS, ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', c], { windowsHide: true, stdio: 'ignore' }); p.on('error', () => ok(false)); p.on('close', (x) => ok(x === 0)); });
}
const gleich = (x) => path.slash(x).replace(/\/+$/, '').toLowerCase();
function paths(env = process.env) { // alles, was TARVI startet, findet damit auch gerade erst Installiertes
  const key = Object.keys(env).find((k) => /^path$/i.test(k)) || 'Path', da = new Set(), l = [];
  for (const d of [...String(env[key] || '').split(';'), ...registry(), ...PLAETZE()]) { const g = gleich(d); if (d && !da.has(g)) { da.add(g); l.push(d.replace(/\//g, '\\')); } }
  env[key] = l.join(';'); return l;
}
const ENDEN = ['.exe', '.cmd', '.bat'];
function which(cmd, dirs) {
  if (/[\\/]/.test(cmd)) return fs.existsSync(cmd) ? path.slash(cmd) : null;
  const l = [...new Set([...(dirs || []), ...PLAETZE(), ...String(process.env.Path || process.env.PATH || '').split(';'), ...(dirs ? [] : registry())].filter(Boolean).map(path.slash))].filter((d) => !/\/WindowsApps\/?$/i.test(d) || !/^(python3?|claude)$/i.test(cmd)); // dort liegen nur Verweise auf den Store und die Claude-App
  const namen = path.extname(cmd) ? [cmd] : ENDEN.map((e) => cmd + e);
  for (const n of namen) for (const d of l) { const f = path.join(d, n); try { if (fs.statSync(f).isFile()) return f; } catch {} }
  return null;
}

// ---------- Startbefehle ----------
// TARVI baut alle Startbefehle in der Schreibweise von Linux und macOS. Für PowerShell werden sie hier Wort für Wort übersetzt, in eine eigene kleine Datei gelegt
// und im Terminal nur kurz aufgerufen. So gehen Umlaute, Anführungszeichen und mehrzeilige Aufträge nie beim Tippen verloren.
function worte(cmd) {
  const out = []; let w = null; const s = String(cmd); for (let i = 0; i < s.length; i++) {
    const c = s[i]; if (/\s/.test(c)) { if (w !== null) { out.push(w); w = null; } continue; } w ??= '';
    if (c === "'") { const e = s.indexOf("'", i + 1); if (e < 0) { w += s.slice(i + 1); break; } w += s.slice(i + 1, e); i = e; }
    else if (c === '"') { for (i++; i < s.length && s[i] !== '"'; i++) { if (s[i] === '\\' && /["\\$`]/.test(s[i + 1] || '')) i++; w += s[i]; } }
    else if (c === '\\' && /[^\w]/.test(s[i + 1] || '')) w += s[++i]; else w += c;
  }
  if (w !== null) out.push(w); return out;
}
const text = (x) => `'${String(x).replace(/['\u2018\u2019\u201a\u201b]/g, (c) => c + c)}'`; // PowerShell hält auch ’ und ‚ für Anführungszeichen
// PowerShell 5 reicht Anführungszeichen nicht von selbst richtig weiter
const wort = (x) => { let t = String(x); if (t === '') return `'""'`; t = t.replace(/(\\*)"/g, '$1$1\\"'); if (/\s/.test(t)) t = t.replace(/(\\+)$/, '$1$1'); return text(t); };
function befehl(cmd, find = which) {
  const l = worte(cmd), env = []; while (l.length && /^[A-Za-z_]\w*=/.test(l[0])) { const [, k, v] = /^(\w+)=([\s\S]*)$/.exec(l.shift()); env.push(`$env:${k} = ${text(v)}`); }
  if (!l.length) return env.join('\n'); const f = find(l[0]); return [...env, `& ${text(f || l[0])}${l.slice(1).map((x) => ' ' + wort(x)).join('')}`].join('\n');
}
let lauf = 0; const MARKE = `${process.pid}-`;
function startdatei(dir, code) { // liefert, was im Terminal getippt wird
  fs.mkdirSync(dir, { recursive: true }); if (!lauf) for (const f of fs.readdirSync(dir)) try { if (Date.now() - fs.statSync(path.join(dir, f)).mtimeMs > 864e5) fs.rmSync(path.join(dir, f)); } catch {}
  const n = MARKE + ++lauf; fs.writeFileSync(path.join(dir, `${n}.ps1`), `\ufeff${code}\n`); return `tarvi ${n}`;
}
// Die Shell in den Terminals: Windows PowerShell gehört zu jedem Windows, zusätzlich ist nichts nötig
function shell(dir) { return { file: PS.replace(/\//g, '\\'), args: ['-NoLogo', '-NoProfile', '-ExecutionPolicy', 'RemoteSigned', '-NoExit', '-File', path.join(ORDNER, 'shell.ps1').replace(/\//g, '\\'), dir.replace(/\//g, '\\')] }; }
// .cmd-Dateien (npm) startet Windows nur über eine Shell. Deren Regeln für Sonderzeichen sind tückisch, deshalb geht es dann direkt zum Programm dahinter
function direkt(bin) {
  if (!bin || !/\.(cmd|bat)$/i.test(bin)) return [bin, []]; try { const t = fs.readFileSync(bin, 'utf8'), m = /"%(?:~dp0|dp0%)\\?([^"]+\.(?:js|mjs|cjs|exe))"/i.exec(t); if (m) { const f = path.join(path.dirname(bin), m[1]); if (/\.exe$/i.test(f)) return [f, []]; const n = which('node'); if (n) return [n, [f]]; } } catch {} return [bin, []];
}

// ---------- Hintergrundhelfer in PowerShell: eine Zeile hinein, eine Zeile heraus ----------
function helfer(datei, args = []) {
  let p = null, buf = '', rast = null; const wartet = []; const ende = () => { const l = wartet.splice(0); p = null; buf = ''; for (const f of l) f(null); };
  function an() {
    if (p) return p; const q = p = spawn(PS, ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'RemoteSigned', '-File', path.join(ORDNER, datei).replace(/\//g, '\\'), ...args], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
    q.stdout.setEncoding('utf8'); q.stdout.on('data', (d) => { if (p !== q) return; buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (l[0] !== '{') continue; let m = null; try { m = JSON.parse(l); } catch {} wartet.shift()?.(m); } });
    q.stdin.on('error', () => {}); q.on('error', () => p === q && ende()); q.on('exit', () => p === q && ende()); return q;
  }
  const stop = () => { clearTimeout(rast); const q = p; if (q) { ende(); try { q.kill(); } catch {} } };
  return { stop, frage(o, ms = 30000) { clearTimeout(rast); rast = setTimeout(stop, 180000); rast.unref?.(); return new Promise((ok) => { let t; const f = (m) => { clearTimeout(t); ok(m); }; t = setTimeout(() => { stop(); ok(null); }, ms); an(); wartet.push(f); p.stdin.write(Buffer.from(JSON.stringify(o), 'utf8').toString('base64') + '\n'); }); } };
}

// ---------- Rechner auf Zuruf ----------
const TASTE = { pause: 0xb3, play: 0xb3, next: 0xb0, previous: 0xb1, louder: 0xaf, quieter: 0xae };
function control(what, druck = require('./proz.js').taste) {
  const k = TASTE[what]; if (!k) return { error: 'Das kann ich nicht steuern.' };
  for (let i = 0; i < (/louder|quieter/.test(what) ? 5 : 1); i++) druck(k);
  return { ok: true, text: { pause: 'Wiedergabe umgeschaltet.', play: 'Wiedergabe umgeschaltet.', next: 'Nächster Titel.', previous: 'Voriger Titel.', louder: 'Lauter.', quieter: 'Leiser.' }[what] };
}
function apps(norm) { // alles, was im Startmenü steht
  const o = new Map(), lies = (d, tief) => { let l = []; try { l = fs.readdirSync(d, { withFileTypes: true }); } catch {} for (const x of l) { const f = path.join(d, x.name); if (x.isDirectory()) { if (tief) lies(f, tief - 1); } else if (/\.(lnk|url|appref-ms)$/i.test(x.name)) { const n = x.name.replace(/\.[^.]+$/, ''); if (!/uninstall|deinstall|readme|hilfe$/i.test(n) && !o.has(n.toLowerCase())) o.set(n.toLowerCase(), { id: f, name: n, names: [norm(n)] }); } } };
  for (const d of [path.join(ROAM, 'Microsoft/Windows/Start Menu/Programs'), path.join(path.slash(process.env.ProgramData || 'C:/ProgramData'), 'Microsoft/Windows/Start Menu/Programs')]) lies(d, 3);
  return [...o.values()];
}
// Andere Programme leiser stellen kann TARVI unter Windows noch nicht; die Funktion tut dann ehrlich nichts
const leiser = () => ({ on: () => Promise.resolve(false), off: () => Promise.resolve(), level: () => 1, stop() {}, heal: async () => {} });
const oeffne = (ziel) => require('electron').shell.openPath(String(ziel).replace(/\//g, '\\'));
module.exports = { WIN, PS, ORDNER, paths, merkePfad, which, direkt, worte, befehl, startdatei, shell, helfer, control, apps, leiser, oeffne, registry };
