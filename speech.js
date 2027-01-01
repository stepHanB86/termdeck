// TARVI – Sprachausgabe: mit eingerichteten Stimmen über Fish Audio, sonst lokal mit Piper (Hintergrundprozess, kein Netz)
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('./pfad.js');
const os = require('os');
const { isProse } = require('./app/markdown.js');

// Text so aufbereiten, dass er sich gut anhört: kein Markdown, keine Pfade und Adressen
function speakable(t) {
  return String(t || '')
    .replace(/^[ \t]*```([\w+#-]*)[^\n`]*\n([\s\S]*?)(?:^[ \t]*```|(?![\s\S]))/gm, (m, l, b) => (isProse(l, b) ? '\n\nDen Text dazu siehst du im Chat.\n\n' : ' ')).replace(/```[\s\S]*?(```|$)/g, ' ').replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/https?:\/\/\S+/g, 'ein Link')
    .replace(/(~|\.{0,2})?(\/[\w.@+-]+){2,}\/?/g, (m) => m.split('/').filter(Boolean).pop() || '')
    .replace(/^\s*\|.*$/gm, ' ').replace(/^\s*(#{1,6}|[-*•]|\d+\.)\s+/gm, '').replace(/[*_#>|~✓✔→]/g, ' ')
    .replace(/\p{Extended_Pictographic}/gu, '').replace(/&/g, ' und ').replace(/\s*\n+\s*/g, '. ').replace(/([.!?:])\s*\./g, '$1').replace(/\s+/g, ' ').replace(/ ([,.:;!?])/g, '$1').trim();
}

module.exports = function speech({ tmpDir, config = () => ({}) }) {
  const fish = require('./fish.js')({ config, usageFile: path.join(tmpDir, 'sprachverbrauch.json') });
  const dir = process.env.TERMDECK_PIPER || path.join(path.home(), '.local', 'share', 'termdeck', 'piper');
  const bin = path.join(dir, 'piper', 'piper');
  const voice = () => { try { return path.join(dir, fs.readdirSync(dir).find((f) => f.endsWith('.onnx'))); } catch { return null; } };
  const MAC = process.platform === 'darwin', WIN = process.platform === 'win32', local = () => MAC || WIN || (fs.existsSync(bin) && !!voice()), available = () => local() || fish.ready();
  let proc = null, idle = null;
  const waiting = []; // Antworten kommen in der Reihenfolge der Aufträge
  function start() {
    if (proc) return proc;
    const out = path.join(tmpDir, 'sprache');
    fs.mkdirSync(out, { recursive: true });
    for (const f of fs.readdirSync(out)) if (f.endsWith('.wav')) try { fs.unlinkSync(path.join(out, f)); } catch {}
    const p = proc = spawn(bin, ['--json-input', '-q', '-m', voice(), '-d', out, '--length_scale', '0.94', '--sentence_silence', '0.18'],
      { cwd: path.dirname(bin), env: { ...process.env, LD_LIBRARY_PATH: path.dirname(bin) }, stdio: ['pipe', 'pipe', 'ignore'] });
    let buf = '';
    p.stdout.on('data', (d) => {
      buf += d; let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const f = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        if (!f.endsWith('.wav')) continue;
        const w = waiting.shift(); let wav = null;
        try { wav = fs.readFileSync(f); fs.unlinkSync(f); } catch {}
        w?.(wav);
      }
    });
    const end = () => { if (proc === p) proc = null; for (const w of waiting.splice(0)) w(null); };
    p.stdin.on('error', () => {}); p.on('error', end); p.on('exit', end);
    return p;
  }
  const short = new Map();
  async function say(text, id) {
    const t = speakable(text).slice(0, 1500); if (!t) return null;
    // Kurze Bestätigungen kommen immer wieder: einmal erzeugen, danach sofort da
    if (t.length <= 40 && fish.ready()) { const k = `${id || ''}|${t}`; if (!short.has(k)) { const w = await fish.say(t, id); if (!w?.byteLength) return w; if (short.size > 200) short.delete(short.keys().next().value); short.set(k, w); } return short.get(k); }
    return fish.ready() ? fish.say(t, id) : piper(t); // Eigene Stimmen werden nie durch eine fremde ersetzt: lieber still, der Text steht im Chat
  }
  // Der Mac bringt eine deutsche Stimme mit: nichts einzurichten
  let anna = null, line = Promise.resolve();
  function mac(t) {
    const { execFile } = require('child_process'), out = path.join(tmpDir, 'sprache', 'mac.wav');
    const job = () => new Promise((ok) => {
      const go = () => { const p = execFile('/usr/bin/say', [...(anna ? ['-v', anna] : []), '-r', '185', '--file-format=WAVE', '--data-format=LEI16@22050', '-o', out, '-f', '-'], { timeout: 30000 }, (e) => { let w = null; if (!e) try { w = fs.readFileSync(out); } catch {} try { fs.unlinkSync(out); } catch {} ok(w); }); p.stdin.on('error', () => {}); p.stdin.end(t); };
      fs.mkdirSync(path.dirname(out), { recursive: true });
      if (anna !== null) return go(); execFile('/usr/bin/say', ['-v', '?'], { timeout: 8000 }, (_e, o) => { const l = String(o || '').split('\n').filter((x) => /\sde_DE\s/.test(x)).map((x) => x.split(/\s+de_DE\s/)[0].trim()); anna = l.find((x) => /^Anna \((Premium|Enhanced|Erweitert)/.test(x)) || l.find((x) => x === 'Anna') || l[0] || ''; go(); });
    });
    return (line = line.then(job, job));
  }
  // Auch Windows bringt eine deutsche Stimme mit; ein kleiner Helfer hält sie bereit, damit sie ohne Anlauf spricht
  let hedda = null;
  function windows(t) { const out = path.join(tmpDir, 'sprache', 'windows.wav'); fs.mkdirSync(path.dirname(out), { recursive: true }); hedda ||= require('./win.js').helfer('stimme.ps1'); const job = async () => { const r = await hedda.frage({ text: t, datei: out.replace(/\//g, '\\') }); let w = null; if (r?.ok) try { w = fs.readFileSync(out); } catch {} try { fs.rmSync(out, { force: true }); } catch {} return w; }; return (line = line.then(job, job)); }
  function piper(t) {
    if (!local()) return Promise.resolve(null); if (MAC) return mac(t); if (WIN) return windows(t);
    clearTimeout(idle); idle = setTimeout(stop, 10 * 60000); // Speicher freigeben, wenn lange nichts gesagt wurde
    return new Promise((resolve) => {
      let done = false; const fin = (w) => { if (!done) { done = true; clearTimeout(tm); resolve(w); } };
      const tm = setTimeout(() => { fin(null); stop(); }, 30000);
      const p = start(); waiting.push(fin);
      p.stdin.write(JSON.stringify({ text: t }) + '\n');
    });
  }
  function stop() { clearTimeout(idle); hedda?.stop(); const p = proc; proc = null; try { p?.kill(); } catch {} }
  return { say, stop, available, fishKey: fish.key, check: fish.check, voices: fish.voices, sample: fish.sample, leitung: fish.leitung, status: fish.status };
};
module.exports.speakable = speakable;
