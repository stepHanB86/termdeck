// termdeck – Rückblick: liest einmal die vorhandenen Sitzungsverläufe von Claude Code und gibt Aufträge und Ergebnisse als Zeilen aus.
// Claude Code löscht Verläufe nach 30 Tagen; was hier herauskommt, bleibt in der Chronik. Eigener Prozess, damit termdeck flüssig bleibt. Nur lesen.
const fs = require('fs'), path = require('path'), rl = require('readline');
const { cleanPrompt } = require('./transcript.js'), { parse } = require('./merk.js');
const SKIP = /^-tmp-|-termdeck-(team|meetings)|-termdeck--?probe/;
async function one(file, key, from, out) {
  let run = null, res = null; const files = new Set(); let cwd = '';
  const end = () => { if (run && res) { out({ id: `rb-${key.slice(0, 8)}-${run.t}-e`, t: res.t, kind: 'ergebnis', key, run: `rb-${key.slice(0, 8)}-${run.t}`, text: parse(res.text).text.slice(0, 40000), files: [...files].slice(0, 200), cwd }); } run = res = null; files.clear(); };
  for await (const l of rl.createInterface({ input: fs.createReadStream(file, { highWaterMark: 1 << 20 }), crlfDelay: Infinity })) {
    if (l.length > 6e6 || !l.includes('"type":"user"') && !l.includes('"type":"assistant"')) continue; if (l.includes('"isSidechain":true')) continue;
    if (l.includes('"type":"user"')) {
      if (l.includes('"tool_result"')) continue; let d; try { d = JSON.parse(l); } catch { continue; } if (d.type !== 'user' || d.isMeta || d.isSidechain || d.origin?.kind && d.origin.kind !== 'human') continue;
      const c = d.message?.content, raw = typeof c === 'string' ? c : Array.isArray(c) ? c.filter((x) => x.type === 'text').map((x) => x.text).join('\n') : ''; if (/^\[Request interrupted/.test(raw.trim())) continue; const p = cleanPrompt(raw), t = Date.parse(d.timestamp); if (!p || !t) continue; end(); cwd = d.cwd || cwd; if (t < from) { run = null; continue; }
      run = { t }; out({ id: `rb-${key.slice(0, 8)}-${t}`, t, kind: 'auftrag', key, run: `rb-${key.slice(0, 8)}-${t}`, text: p.slice(0, 40000), cwd });
    } else if (run && (l.includes('"type":"text"') || l.includes('"file_path"'))) {
      let d; try { d = JSON.parse(l); } catch { continue; } const c = d.message?.content; if (d.type !== 'assistant' || !Array.isArray(c)) continue; const t = Date.parse(d.timestamp);
      for (const x of c) if (x.type === 'text' && x.text.trim()) res = res && res.id === d.message.id ? { ...res, t, text: `${res.text}\n${x.text}` } : { id: d.message.id, t, text: x.text }; else if (x.type === 'tool_use' && /^(Edit|Write|MultiEdit|NotebookEdit)$/.test(x.name) && x.input?.file_path) files.add(x.input.file_path);
    }
  }
  end();
}
async function main(root, from) {
  const out = (o) => process.stdout.write(JSON.stringify(o) + '\n'), l = []; let ds = []; try { ds = fs.readdirSync(root); } catch {}
  for (const d of ds) if (!SKIP.test(d)) { let fsn = []; try { fsn = fs.readdirSync(path.join(root, d)); } catch { continue; } for (const f of fsn) if (/^[0-9a-f-]{36}\.jsonl$/.test(f)) { const p = path.join(root, d, f), s = fs.statSync(p); if (s.mtimeMs > from) l.push([p, f.slice(0, -6)]); } }
  for (const [p, k] of l) await one(p, k, from, out).catch(() => {});
}
if (require.main === module) { try { require('os').setPriority(15); } catch {} main(process.argv[2], +process.argv[3] || 0).then(() => process.exit(0)); }
module.exports = { main, one };
