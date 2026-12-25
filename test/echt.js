// Zustellung an das echte Claude Code (eigene Testsitzung mit Haiku; andere Sitzungen werden nur gelesen)
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'); const { lab, sleep } = require('./lab.js');
(async () => {
  const cwd = path.join(__dirname, '..'), L = await lab({ w: 1500, h: 900, claudeDir: path.join(os.homedir(), '.claude'), session: { tree: { type: 'split', dir: 'row', ratio: 0.5, a: { type: 'leaf', cwd }, b: { type: 'leaf', cwd } } } });
  const own = `window.teamUi._T.state.agents.filter(a=>a.ptyId)`, st = (k) => `window.teamUi._T.state.agents.find(a=>a.key==='${k}')`, send = async (a) => { const r = await L.ev(`return deck.team('send',${JSON.stringify(a)})`); assert.ok(r.ok, r.error); };
  try {
    await L.ev(`for(const id of byPty.keys())deck.write(id,'cd ${cwd}; ${os.homedir()}/.local/bin/claude --model haiku --permission-mode default\\r')`); await L.until(`${own}.length===2`, 20000); const [a, b] = await L.ev(`return ${own}.map(x=>x.key)`); await sleep(1200);
    console.log('  Eingabefeld:', JSON.stringify(await L.ev(`const s=await deck.team('screen',{key:'${a}'});return {p:s.prompt,d:s.draft}`)));
    await send({ to: a, text: 'Antworte ohne Werkzeuge mit genau zwei Zeilen:\nErgebnis: Seestern\nEnde “ü”' }); await L.until(`/Seestern/.test(${st(a)}?.last||'')&&${st(a)}.state==='done'`, 25000); console.log('  ✓ mehrzeiliger Auftrag, Bericht erkannt');
    await send({ from: a, to: b, text: 'Antworte ohne Werkzeuge nur mit dem Wort, das hinter „Ergebnis:“ steht.' }); await L.until(`${st(b)}.state!=='idle'`, 9000); await L.until(`${st(b)}.state==='done'`, 25000); assert.match(await L.ev(`return ${st(b)}.last`), /Seestern/); console.log('  ✓ Übergabe von einer echten Sitzung zur anderen');
    await send({ to: a, text: 'Führe genau diesen Bash-Befehl aus: mkfifo ./probe-fifo' }); await L.until(`${st(a)}.state==='waiting'`, 20000); await send({ to: a, text: 'Antworte nur mit: Anker', when: 'now' }); await sleep(1500);
    const s = await L.ev(`return deck.team('screen',{key:'${a}'})`); console.log('  Auswahl:', JSON.stringify(s.options)); assert.ok(s.options.length >= 2); assert.ok(!fs.existsSync(path.join(cwd, 'probe-fifo'))); console.log('  ✓ Rückfrage erkannt, nichts blind bestätigt');
    await L.ev(`return deck.team('answer',{key:'${a}',choice:'esc'})`); await L.until(`/Anker/.test(${st(a)}.last||'')`, 25000); assert.ok(!fs.existsSync(path.join(cwd, 'probe-fifo'))); console.log('  ✓ abgelehnt, danach wartender Auftrag zugestellt'); console.log('Fehler:', L.errors);
  } catch (e) { console.error('ECHT FEHLER:', e.message, JSON.stringify(await L.ev(`return [${own},window.teamUi._T.state.jobs]`))); for (const k of await L.ev(`return ${own}.map(x=>x.key)`)) console.log(await L.ev(`return (await deck.team('screen',{key:'${k}'})).text`)); process.exitCode = 1; } finally { await L.close(); }
})();
