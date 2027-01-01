// TARVI – KI verbinden ohne Terminal: laden, anmelden, erster Satz. TARVI benutzt dafür nur die offiziellen Wege der Anbieter.
// Angemeldet wird im Browser beim Anbieter selbst. Passwörter sieht TARVI nie, und den Zugang speichert das Programm des Anbieters.
const { spawn, execFile } = require('child_process'), fs = require('fs'), os = require('os'), path = require('./pfad.js');
const WIN = path.win, MAC = process.platform === 'darwin', HOME = path.home();
const KI = {
  claude: { name: 'Claude', prog: 'Claude Code', bin: 'claude', sh: 'curl -fsSL https://claude.ai/install.sh | bash', ps: 'https://claude.ai/install.ps1', konto: 'https://claude.com/pricing', seiten: /https:\/\/(?:claude\.ai|claude\.com|platform\.claude\.com|console\.anthropic\.com)\/[^\s\x07\x1b"]+/, login: ['auth', 'login'] },
  codex: { name: 'ChatGPT', prog: 'Codex', bin: 'codex', sh: 'curl -fsSL https://chatgpt.com/codex/install.sh | sh', ps: 'https://chatgpt.com/codex/install.ps1', konto: 'https://chatgpt.com/', seiten: /https:\/\/auth\.openai\.com\/[^\s\x07\x1b"]+/, login: ['login'] },
  voice: { name: 'Spracheingabe', prog: 'die Spracherkennung' },
};
const plain = (s) => String(s).replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, '').replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').replace(/\x1b[()][A-Z0-9]/g, '').replace(/\r/g, '\n');
// Angemeldet? Fragt das Programm selbst, aber sparsam: Es ist groß und startet auf langsamen Rechnern träge. Solange sich die Anmeldedatei nicht ändert, gilt die letzte Antwort eine Minute.
// Antwortet es nicht rechtzeitig, entscheidet die Datei. „Weiß nicht“ gibt es nur auf dem Mac, dort liegt der Zugang im Schlüsselbund
const gemerkt = {};
function loginStand(id, bin, ordner, { frisch = false, env = process.env } = {}) {
  if (!bin) return Promise.resolve(false); const f = path.join(ordner, id === 'claude' ? '.credentials.json' : 'auth.json'); let s = '', da = false; try { const x = fs.statSync(f); s = `${x.mtimeMs}:${x.size}`; da = x.size > 20; } catch {}
  const k = `${id}|${bin}|${ordner}`, g = gemerkt[k]; if (g?.lauf) return g.lauf; if (g && !frisch && g.s === s && Date.now() - g.t < (MAC ? 4000 : 60000)) return Promise.resolve(g.v);
  const [c, pre] = WIN ? require('./win.js').direkt(bin) : [bin, []], lauf = new Promise((ok) => { execFile(c, [...pre, ...(id === 'claude' ? ['auth', 'status'] : ['login', 'status'])], { timeout: 15000, cwd: HOME, env, windowsHide: true }, (e, o, err) => { if (id === 'claude') { try { return ok(JSON.parse(o).loggedIn === true); } catch {} } else if (!e) return ok(true); else if (/not logged in/i.test(o + err)) return ok(false); ok(da ? true : MAC ? null : false); }).stdin?.end(); }).then((v) => { gemerkt[k] = { s, v, t: Date.now() }; return v; });
  gemerkt[k] = { ...g, lauf }; return lauf;
}
// Was ist schiefgegangen, und was hilft? Die genaue Meldung bleibt zum Nachlesen dabei
function deute(t, k = {}) {
  const s = String(t || ''), e = (titel, hilfe, act) => ({ titel, hilfe, act, genau: plain(s).trim().split('\n').filter((x) => x.trim()).slice(-4).join('\n').slice(0, 600) });
  if (/ImportError|ModuleNotFoundError|Could not find module|DLL load failed/.test(s)) return e(k.fehl || `${k.prog} lässt sich nicht starten.`, 'Versuch es noch einmal. Bleibt es dabei, hilft die genaue Meldung weiter.'); // fehlende Bausteine, kein Netzproblem
  if (/could not resolve|ENOTFOUND|EAI_AGAIN|ENETUNREACH|unable to connect|remote name could not|Remotename konnte nicht|Verbindung mit dem Remoteserver|network is unreachable|no internet|Could not connect|Connection error|fetch failed/i.test(s)) return e('Keine Verbindung ins Internet.', 'Prüfe WLAN oder Kabel und versuch es noch einmal. In Firmennetzen kann auch eine Sperre der Grund sein.');
  if (/proxy|certificate|SSL|TLS/i.test(s)) return e('Die sichere Verbindung klappt nicht.', 'Das liegt meist an einem Firmennetz oder einem Virenschutz, der Verbindungen prüft. Versuch es in einem anderen Netz.');
  if (/region|not available in your/i.test(s)) return e(`${k.name} ist von hier aus nicht erreichbar.`, 'Der Anbieter lässt sich aus diesem Land oder Netz nicht laden.');
  if (/no space|ENOSPC|nicht genügend Speicher|not enough space/i.test(s)) return e('Die Festplatte ist voll.', 'Mach mindestens 2 GB frei und versuch es noch einmal.');
  if (/32-bit/i.test(s)) return e('Dieses Windows ist zu alt.', `${k.prog} braucht ein Windows mit 64 Bit.`);
  if (/virus|unwanted software|operation did not complete|unerwünschte Software/i.test(s)) return e('Der Virenschutz hat das Laden gestoppt.', `Erlaube ${k.prog} in deinem Virenschutz und versuch es noch einmal.`);
  if (/curl: not found|curl: command not found/i.test(s)) return e('Auf diesem Rechner fehlt „curl“.', 'Installiere es über deine Softwareverwaltung und versuch es noch einmal.');
  if (/being used by another process|access (is )?denied|EACCES|EPERM|permission denied|Zugriff verweigert/i.test(s)) return e('Eine Datei ist gesperrt.', `Schließ andere Fenster mit ${k.prog} und versuch es noch einmal.`);
  if (/(no|active|paid|valid) subscription|subscription (is )?required|upgrade (to|your)|does not (have access|include)|not have access to claude|free plan|credit balance|plan does not/i.test(s)) return e(k.bin === 'claude' ? 'Dieses Claude-Konto hat kein bezahltes Abo.' : 'Mit diesem ChatGPT-Konto geht es noch nicht.', k.bin === 'claude' ? 'Claude Code gehört zu Claude Pro, Max, Team und Enterprise. Hol dir ein Abo oder melde dich mit einem anderen Konto an.' : 'Hol dir ein Abo oder melde dich mit einem anderen Konto an.', 'konto');
  if (/usage limit|rate limit|limit reached|hit your limit|429|quota/i.test(s)) return e('Verbunden, aber dein Kontingent ist gerade aufgebraucht.', 'Sobald es sich erneuert, arbeitet dein Team. Du kannst schon weitermachen.', 'weiter');
  if (/401|unauthori[sz]ed|not logged in|please run \/login|invalid.{0,20}(token|credential)|expired|OAuth/i.test(s)) return e('Die Anmeldung gilt nicht mehr.', 'Melde dich noch einmal an.', 'login');
  return e(k.fehl || `Das hat mit ${k.name} nicht geklappt.`, 'Versuch es noch einmal. Bleibt es dabei, hilft die genaue Meldung weiter.');
}
module.exports = function anschluss({ ipcMain, broadcast, which, pty, openUrl, claudeDir, codexDir, hearing = () => false, dataDir, codeDir, tmp, attrappe = null, vorn = () => {}, log = () => {} }) {
  const Z = {}; for (const id of Object.keys(KI)) Z[id] = { id, name: KI[id].name, prog: KI[id].prog, phase: null, da: false, login: null };
  const lauf = {}; let zuletzt = 0, warte = null;
  const sicht = () => Object.fromEntries(Object.entries(Z).map(([k, z]) => [k, { ...z }]));
  const melde = (sofort) => { clearTimeout(warte); const f = () => { zuletzt = Date.now(); broadcast('ki:state', sicht()); }; if (sofort || Date.now() - zuletzt > 150) f(); else warte = setTimeout(f, 160); };
  const umgebung = () => { const e = { ...process.env, CODEX_NON_INTERACTIVE: '1' }; for (const k of Object.keys(e)) if (/^(ELECTRON_|CLAUDECODE$|CLAUDE_CODE_|ANTHROPIC_(API_KEY|AUTH_TOKEN)$|OPENAI_API_KEY$|CODEX_API_KEY$)/.test(k)) delete e[k]; return e; };
  const ende = (id) => { const l = lauf[id]; delete lauf[id]; if (!l) return; l.aus = true; clearInterval(l.uhr); clearTimeout(l.frist); for (const p of l.p) try { if (WIN && p.pid) execFile('taskkill', ['/pid', String(p.pid), '/t', '/f'], { windowsHide: true }, () => {}); else if (p.gruppe) process.kill(-p.pid, 'SIGTERM'); else p.kill(); } catch {} };
  const neu = (id) => { ende(id); return (lauf[id] = { p: [], aus: false }); };
  // ---------- Stand ----------
  const angemeldet = (id, frisch) => loginStand(id, which(KI[id].bin), id === 'claude' ? claudeDir : codexDir, { frisch, env: umgebung() });
  async function pruefe() {
    Z.voice.da = Z.voice.login = !!hearing(); await Promise.all(['claude', 'codex'].map(async (id) => { const z = Z[id]; if (z.phase) return; z.da = !!which(KI[id].bin); const l = z.da ? await angemeldet(id) : false; if (!z.phase) { z.login = l; z.ok = l === true; } })); melde(true); return sicht();
  }
  const fehler = (id, t, extra) => { const z = Z[id]; z.phase = 'fehler'; z.fehler = { ...deute(t, { ...KI[id], ...extra }), bei: z.bei }; log('ki', `${KI[id].name}: ${z.fehler.titel}`); melde(true); };
  // ---------- Laden ----------
  const zeile = (t) => plain(t).split('\n').map((x) => x.replace(/^[\s=>✔✓✅*-]+/, '').trim()).filter(Boolean).at(-1) || '';
  const ordnerGroesse = (d, tief = 9) => { let n = 0; try { for (const x of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, x.name); if (x.isDirectory()) { if (tief) n += ordnerGroesse(f, tief - 1); } else if (x.isFile()) n += fs.statSync(f).size; } } catch {} return n; };
  function befehl(id) {
    if (attrappe) return attrappe(id);
    if (id === 'voice') return WIN ? [require('./win.js').PS, ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(codeDir, 'win', 'sprache.ps1').replace(/\//g, '\\'), path.join(dataDir, 'sprache').replace(/\//g, '\\')]] : ['/bin/sh', [path.join(codeDir, 'install-voice.sh')]];
    if (WIN) return [require('./win.js').PS, ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', `$ErrorActionPreference='Stop'; $ProgressPreference='SilentlyContinue'; [Console]::OutputEncoding=[Text.Encoding]::UTF8; [Net.ServicePointManager]::SecurityProtocol=[Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12; Invoke-RestMethod ${KI[id].ps} | Invoke-Expression`]];
    return ['/bin/bash', ['-c', `set -o pipefail; ${KI[id].sh}`]];
  }
  async function laden(id, l) {
    const z = Z[id]; Object.assign(z, { phase: 'laden', bei: 'laden', pct: null, note: '', fehler: null }); melde(true);
    let ganz = 0; const claudeLad = path.join(HOME, '.claude', 'downloads'), start = id === 'voice' ? ordnerGroesse(path.join(dataDir, 'sprache')) + ordnerGroesse(path.join(HOME, '.cache', 'huggingface')) : 0;
    if (!attrappe) { if (id === 'voice') ganz = 760e6; else if (id === 'claude') (async () => { const b = 'https://downloads.claude.ai/claude-code-releases', o = () => ({ signal: AbortSignal.timeout(9000) }); const v = (await (await fetch(`${b}/latest`, o())).text()).trim(); ganz = (await (await fetch(`${b}/${v}/manifest.json`, o())).json()).platforms?.[`${process.platform}-${process.arch}`]?.size || 0; })().catch(() => {}); }
    const [c, a] = befehl(id), p = spawn(c, a, { cwd: HOME, env: umgebung(), windowsHide: true, detached: !WIN, stdio: ['ignore', 'pipe', 'pipe'] }); p.gruppe = !WIN; l.p.push(p); let aus = '', regung = Date.now(), letzte = 0;
    const lies = (d) => { aus = (aus + d).slice(-8000); regung = Date.now(); const n = zeile(String(d)); if (n && id === 'voice') z.note = n.slice(0, 90); melde(); }; p.stdout.setEncoding('utf8'); p.stderr.setEncoding('utf8'); p.stdout.on('data', lies); p.stderr.on('data', lies);
    l.uhr = setInterval(() => { // der echte Fortschritt: wie viel liegt schon auf der Platte?
      let n = 0; if (id === 'claude') try { n = Math.max(0, ...fs.readdirSync(claudeLad).map((f) => fs.statSync(path.join(claudeLad, f)).size)); } catch {} else if (id === 'voice') n = ordnerGroesse(path.join(dataDir, 'sprache')) + ordnerGroesse(path.join(HOME, '.cache', 'huggingface')) + (WIN ? 0 : ordnerGroesse(path.join(HOME, '.local', 'share', 'termdeck', 'voice-venv'))) - start;
      if (n !== letzte) { letzte = n; regung = Date.now(); } if (ganz && n > 0) { const q = Math.min(id === 'voice' ? 96 : 100, Math.round((n / ganz) * 100)); if (q > (z.pct || 0)) { z.pct = q; melde(); } if (q === 100 && id === 'claude' && z.note !== 'einrichten') { z.note = 'einrichten'; melde(); } }
      if (Date.now() - regung > 6 * 60000) { ende(id); fehler(id, 'timeout', { fehl: 'Das Laden ist stecken geblieben.' }); }
    }, id === 'voice' ? 1500 : 400);
    const code = await new Promise((ok) => { p.on('error', (e) => { aus += e.message; ok(-1); }); p.on('close', ok); }); clearInterval(l.uhr); l.p = l.p.filter((x) => x !== p); if (l.aus) return false;
    if (id === 'voice') { Z.voice.da = Z.voice.login = !!hearing(); if (code !== 0 || !Z.voice.da) { fehler(id, aus, { fehl: 'Die Spracherkennung ließ sich nicht einrichten.' }); return false; } return true; }
    if (WIN) { const W = require('./win.js'); if (id === 'claude' && !attrappe) await W.merkePfad(path.join(HOME, '.local', 'bin')); W.paths(); } else if (!attrappe) for (const d of [path.join(HOME, '.local', 'bin'), path.join(HOME, '.codex', 'bin')]) if (fs.existsSync(d) && !String(process.env.PATH).split(':').includes(d)) process.env.PATH = `${d}:${process.env.PATH}`;
    z.da = !!which(KI[id].bin); if (!z.da) { fehler(id, aus || `Ende ${code}`, { fehl: `${KI[id].prog} ließ sich nicht installieren.` }); return false; } return true;
  }
  // ---------- Anmelden ----------
  function anmelden(id, l, geraet) {
    const z = Z[id], k = KI[id]; Object.assign(z, { phase: 'anmelden', bei: 'anmelden', url: '', code: '', geraet: !!geraet, falsch: false, fehler: null, pct: null }); melde(true);
    return new Promise((ok) => {
      const b = which(k.bin); let fertig = false, buf = '', p = null; const aus = (r) => { if (fertig) return; fertig = true; clearInterval(l.uhr); clearTimeout(l.frist); l.code = null; l.p = l.p.filter((x) => x !== p); try { p?.kill(); } catch {} ok(r); };
      const schau = async () => { if (l.pruef || fertig || l.aus) return; l.pruef = true; try { if ((await angemeldet(id)) === true) aus(true); } finally { l.pruef = false; } };
      let [c, pre] = WIN ? require('./win.js').direkt(b) : [b, []];
      try { p = pty.spawn(WIN ? c.replace(/\//g, '\\') : c, [...pre, ...k.login, ...(geraet ? ['--device-auth'] : [])], { name: 'xterm-256color', cols: 2000, rows: 40, cwd: WIN ? HOME.replace(/\//g, '\\') : HOME, env: { ...umgebung(), ...(geraet ? { BROWSER: 'true' } : {}) }, ...(WIN ? { useConptyDll: true } : {}) }); } catch (e) { fehler(id, e.message); return ok(false); }
      l.p.push(p); l.abbruch = () => aus(false);
      p.onData((d) => { buf = (buf + d).slice(-20000); const t = plain(buf), u = k.seiten.exec(t)?.[0]; if (u && u !== z.url) { z.url = u; melde(true); if (geraet) openUrl(u); } const g = geraet && /\b([A-Z0-9]{4,5}-[A-Z0-9]{4,6})\b/.exec(t)?.[1]; if (g && g !== z.code) { z.code = g; melde(true); } if (l.code && /invalid|expired|failed|error/i.test(plain(d))) { z.falsch = true; l.code = null; melde(true); } });
      p.onExit(async ({ exitCode }) => { if (fertig || l.aus) return ok(false); for (let i = 0; i < 3 && !fertig; i++) { if ((await angemeldet(id, true)) === true) return aus(true); await new Promise((r) => setTimeout(r, 500)); } if (fertig || l.aus) return; fertig = true; clearInterval(l.uhr); clearTimeout(l.frist); fehler(id, plain(buf).split('\n').filter((x) => !/https:\/\//.test(x)).join('\n') || `Ende ${exitCode}`, { fehl: 'Die Anmeldung wurde nicht abgeschlossen.' }); ok(false); });
      l.uhr = setInterval(schau, 2500); l.frist = setTimeout(() => { if (fertig) return; aus(false); fehler(id, '', { fehl: 'Die Anmeldung hat zu lange gedauert.' }); }, 15 * 60000); l.schreib = (t) => { l.code = true; p.write(t + '\r'); };
    });
  }
  // ---------- Erster Satz: Nur eine echte Antwort beweist, dass alles zusammenspielt ----------
  const BITTE = 'Du bist die Zentrale von TARVI, einer App, in der ein Team aus KI-Kräften für einen Menschen arbeitet. Du bist gerade zum ersten Mal verbunden worden. Begrüße den Menschen mit einem einzigen freundlichen deutschen Satz per Du, höchstens 15 Wörter, und sag, dass du bereit bist. Kein Name, keine Anführungszeichen, keine Emojis, nur der Satz.';
  async function hallo(id, l) {
    const z = Z[id]; Object.assign(z, { phase: 'hallo', bei: 'hallo', satz: '', fehler: null }); melde(true); const b = which(KI[id].bin), out = path.join(tmp, `hallo-${process.pid}.txt`);
    const [c, pre] = WIN ? require('./win.js').direkt(b) : [b, []], args = id === 'claude' ? ['-p', '--output-format', 'json', '--tools', '', '--strict-mcp-config', '--setting-sources', '', '--no-session-persistence', '--model', 'haiku'] : ['exec', '--sandbox', 'read-only', '--skip-git-repo-check', '--ephemeral', '--disable', 'shell_tool', '--color', 'never', '-C', tmp, '-o', out, '-'];
    fs.mkdirSync(tmp, { recursive: true }); try { fs.rmSync(out, { force: true }); } catch {}
    const r = await new Promise((ok) => { let o = '', e = ''; const p = spawn(c, [...pre, ...args], { cwd: tmp, env: umgebung(), windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] }); l.p.push(p); const t = setTimeout(() => { e += ' timeout'; try { p.kill(); } catch {} }, 90000); p.stdout.on('data', (d) => { o += d; }); p.stderr.on('data', (d) => { e = (e + d).slice(-4000); }); p.stdin.on('error', () => {}); p.on('error', (x) => { e += x.message; }); p.on('close', (code) => { clearTimeout(t); l.p = l.p.filter((x) => x !== p); ok({ code, o, e }); }); p.stdin.end(BITTE); });
    if (l.aus) return false; let satz = '', schlecht = r.code !== 0; if (id === 'claude') { try { const j = JSON.parse(r.o.trim().split('\n').at(-1)); satz = String(j.result || ''); schlecht = schlecht || j.is_error === true; } catch { satz = r.o; } } else try { satz = fs.readFileSync(out, 'utf8'); fs.rmSync(out, { force: true }); } catch {}
    satz = satz.trim().split('\n')[0].replace(/^["„“]|["“”]$/g, '').slice(0, 220); if (schlecht || !satz) { const f = deute(`${satz}\n${r.e}`, KI[id]); if (f.act === 'weiter') { z.hinweis = `${f.titel} ${f.hilfe}`; return true; } if (/timeout/.test(r.e)) { fehler(id, r.e, { fehl: `${KI[id].name} antwortet gerade nicht.` }); return false; } fehler(id, `${satz}\n${r.e}`); return false; }
    z.satz = satz; return true;
  }
  // Claude Code fragt beim allerersten Start nach einem Farbschema. Das ist Geschmackssache und hält sonst jede Kraft auf; die Frage, ob einem Ordner zu trauen ist, bleibt beim Menschen
  function einstand() { try { const f = path.join(path.dirname(claudeDir), '.claude.json'); let j = {}; try { j = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { if (e.code !== 'ENOENT') return; } if (j.hasCompletedOnboarding) return; j.hasCompletedOnboarding = true; j.theme ||= 'dark'; fs.writeFileSync(`${f}.tarvi`, JSON.stringify(j, null, 2), { mode: 0o600 }); fs.renameSync(`${f}.tarvi`, f); } catch (e) { console.error('Claude-Einstand', e.message); } }
  async function verbinde(id, geraet) {
    if (!KI[id]) return { error: 'Das kenne ich nicht.' }; const l = neu(id), z = Z[id]; z.hinweis = ''; z.satz = ''; z.ok = false;
    try {
      if (id === 'voice') { if (!(await laden(id, l))) return sicht(); z.phase = null; z.ok = true; melde(true); return sicht(); }
      z.da = !!which(KI[id].bin); if (!z.da && !(await laden(id, l))) return sicht(); if (l.aus) return sicht();
      z.phase = 'anmelden'; z.bei = 'anmelden'; if ((geraet || (await angemeldet(id, true)) !== true) && !l.aus && !(await anmelden(id, l, geraet))) return sicht(); if (l.aus) return sicht(); if (!z.login) vorn(); z.login = true; if (id === 'claude') einstand();
      if (!(await hallo(id, l))) return sicht(); Object.assign(z, { phase: 'fertig', ok: true }); log('ki', `${KI[id].name} ist verbunden`); melde(true);
    } catch (e) { if (!l.aus) fehler(id, e.message); } finally { if (lauf[id] === l && Z[id].phase !== 'anmelden') ende(id); } return sicht();
  }
  ipcMain.handle('ki', async (_e, op, a = {}) => {
    const id = String(a.id || ''), z = Z[id]; if (op === 'stand') return pruefe(); if (!z) return { error: 'Das kenne ich nicht.' };
    if (op === 'schon') { if (id === 'claude' && which(KI.claude.bin) && (await angemeldet(id)) === true) einstand(); return { ok: true }; } // angemeldet, aber Claude Code wurde hier noch nie gestartet
    if (op === 'verbinden') { verbinde(id, a.geraet === true); return { ok: true }; }
    if (op === 'abbrechen') { lauf[id]?.abbruch?.(); ende(id); Object.assign(z, { phase: null, fehler: null, url: '', code: '' }); pruefe(); return { ok: true }; }
    if (op === 'browser') { if (z.url) openUrl(z.url); return { ok: !!z.url }; }
    if (op === 'konto') { openUrl(KI[id].konto); return { ok: true }; }
    if (op === 'code') { const c = String(a.code || '').trim(); if (!/^[\w#.~/+=-]{6,400}$/.test(c) || !lauf[id]?.schreib) return { error: 'Das sieht nicht nach dem Code aus.' }; z.falsch = false; lauf[id].schreib(c); return { ok: true }; }
    return { error: 'Unbekannt' };
  });
  return { pruefe, verbinde, sicht, stop: () => { for (const id of Object.keys(lauf)) ende(id); } };
};
module.exports.deute = deute; module.exports.loginStand = loginStand; module.exports.plain = plain; module.exports.KI = KI;
