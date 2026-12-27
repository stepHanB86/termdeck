// Sprachkette mit künstlichem Mikrofon: gesprochener Satz (Piper) → lokale Erkennung → Vorschlag → „Ja“ → Zustellung
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const { lab, sleep } = require('./lab.js');
const say = async (text, f) => { const s = require('../speech.js')({ tmpDir: path.dirname(f) }); const w = await s.say(text); s.stop(); fs.writeFileSync(f + '.roh.wav', w); execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', f + '.roh.wav', '-af', 'adelay=500,apad=pad_dur=25', '-ar', '48000', f]); };
// Gesprächsmodus: Mikrofon und Systemton getrennt; ein „Ja“ des Gegenübers führt nichts aus
const talkTest = async (other) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'termdeck-test-')), mic = path.join(dir, 'mikro.wav'), sys = path.join(dir, 'system.wav');
  await say(other ? 'Ja, mach das.' : 'Das Protokoll soll bitte noch am Freitag verschickt werden.', sys); execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', sys, '-af', `adelay=${other ? 500 : 2600}`, '-t', '14', '-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le', sys + '16.wav']);
  if (other) execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=mono', '-t', '20', mic]); else await say('Was hältst du von dem Vorschlag?', mic);
  const L = await lab({ dir, w: 1500, h: 900, fakeAudio: mic, extra: { TEST_LOOP: sys + '16.wav' }, session: { tree: { type: 'leaf', cwd: os.tmpdir() } } });
  try {
    await L.click('#view-team'); await L.click('.cmd-duo'); await L.until(`document.querySelector('.cmd-duo').classList.contains('on')`); await L.ev(`meetState={recording:true,processing:[],level:{me:0,other:0},lines:0,startedAt:Date.now()}`); // auch während einer laufenden Aufnahme
    if (other) await L.ev(`window.teamUi._T.steps=[{op:'task',title:'Darf nicht entstehen'}]`);
    await L.ev('window.teamUi.V().talk()'); await L.until(`!document.querySelector('.meters').hidden`); console.log('  ✓ hört auf beiden Kanälen, auch während der Meeting-Aufnahme');
    if (other) { await L.until(`/Bestätigen kannst nur du/.test(document.getElementById('flashes').textContent)`, 40000); assert.equal(await L.ev('return window.teamUi._T.state.tasks.length'), 0); assert.equal(await L.ev('return window.teamUi._T.steps.length'), 1); console.log('  ✓ „Ja“ vom Gegenüber bestätigt nichts'); }
    else { await L.until(`window.teamUi._T.chat.some(m=>m.who==='me')`, 45000); const m = await L.ev(`return window.teamUi._T.chat.find(m=>m.who==='me')`); console.log('  ✓ Ich:', m.text, '| Gegenüber:', m.other); assert.match(m.text, /Vorschlag/); assert.match(m.other, /Freitag/); assert.doesNotMatch(m.text, /Freitag/); await sleep(1500); assert.notEqual(await L.ev(`return document.getElementById('team').dataset.voice`), 'speak'); console.log('  ✓ antwortet während der Aufnahme nur schriftlich'); }
    assert.deepEqual(L.errors, []); console.log(`Gespräch „${other ? 'fremdes Ja' : 'zu zweit'}“: alles in Ordnung`);
  } catch (e) { console.error('Gespräch FEHLER:', e.message, await L.ev(`return [document.getElementById('team').dataset.voice,document.getElementById('flashes')?.textContent,window.teamUi._T.chat]`)); process.exitCode = 1; } finally { await L.close(); }
};
// Diktat in das Eingabefeld einer Kraft: lange Denkpause, Ansage und Kartenwechsel dazwischen, Senden mitten in der Aufnahme
const dictTest = async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'termdeck-test-')), a = path.join(dir, 'a.wav'), b = path.join(dir, 'b.wav'), wav = path.join(dir, 'mikro.wav');
  await say('Bitte prüfe zuerst die Rechnungen.', a); await say('Danach kommt der Kalender an die Reihe.', b); execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', a + '.roh.wav', '-i', b + '.roh.wav', '-filter_complex', '[0]adelay=600,apad=pad_dur=5[x];[x][1]concat=n=2:v=0:a=1,apad=pad_dur=40', '-ar', '48000', wav]);
  const L = await lab({ dir, w: 1500, h: 900, fakeAudio: wav, session: { tree: { type: 'leaf', cwd: os.tmpdir() } } }), V = 'window.teamUi.V()', val = `document.querySelector('.sd-compose textarea')?.value`;
  try {
    await L.ev(`deck.write([...byPty.keys()][0],'claude\\r')`); await L.until('window.teamUi._T.state.agents.length===1'); const k = await L.ev('return window.teamUi._T.state.agents[0].key'); await L.click('#view-team'); await L.click('.card[data-key]'); await L.until(`document.querySelector('.sd-compose [data-a=dictate]')`);
    await L.ev(`document.querySelector('.sd-compose [data-a=dictate]').click()`); await L.until(`/Nimmt auf/.test(document.querySelector('.dict-st')?.textContent||'')`); if (process.env.BILD) { await sleep(1500); await L.shot(process.env.BILD); }
    await sleep(6500); assert.ok(await L.ev(`return ${V}.dictating('${k}')`), 'Aufnahme endete in der Denkpause'); console.log('  ✓ Denkpause von fünf Sekunden beendet das Diktat nicht');
    await sleep(4500); await L.ev(`document.querySelector('.sd-compose').requestSubmit();${V}.speak('Eine Ansage dazwischen');${V}.hush()`); await L.until(`/Wird erkannt/.test(document.querySelector('.dict-st')?.textContent||'')`, 3000); await L.ev(`${V}.speak('Noch eine Ansage');${V}.hush()`);
    const e = Date.now() + 40000; while (Date.now() < e && !L.inbox().length) await sleep(150); const t = L.inbox()[0]?.text || ''; console.log('  ✓ angekommen:', t); assert.match(t, /Rechnung[\s\S]*Kalender/); assert.equal(L.inbox().length, 1); console.log('  ✓ „Senden“ während der Aufnahme schickt das ganze Diktat ab, Ansagen verwerfen es nicht');
    // Karte schließen, während erkannt wird: der Text wartet im Feld dieser Kraft
    await L.until(`!${V}.active()`); await L.ev(`document.querySelector('.sd-compose [data-a=dictate]').click()`); await L.until(`/Nimmt auf/.test(document.querySelector('.dict-st')?.textContent||'')`); await sleep(4500); await L.ev(`document.querySelector('[data-a=back]').click()`); await sleep(300); await L.ev(`${V}.stopAll(true)`); await L.until(`/Dein Diktat steht im Eingabefeld/.test(document.getElementById('flashes')?.textContent||'')`, 40000); await L.click('.card[data-key]'); await L.until(`/Rechnung/.test(${val}||'')`); assert.equal(L.inbox().length, 1); console.log('  ✓ Karte verlassen: Der Text steht danach im Eingabefeld, abgeschickt ist nichts');
    // Erkennung fällt aus: Aufnahme bleibt, ein Klick versucht es noch einmal
    for (let n = 0; n < 3; n++) {
    await L.ev(`const t=document.querySelector('.sd-compose textarea');t.value='';t.dispatchEvent(new Event('input'));document.querySelector('.sd-compose [data-a=dictate]').click()`); await L.until(`/Nimmt auf/.test(document.querySelector('.dict-st')?.textContent||'')`); await sleep(4000); const pid = execFileSync('pgrep', ['-P', String(L.pid), '-f', 'stt_server.py']).toString().trim().split('\n'); process.kill(+pid[0], 'SIGSTOP'); await L.ev(`document.querySelector('.dict-st button:last-child').click()`); await sleep(700); process.kill(+pid[0], 'SIGKILL'); await L.until(`/Rechnung/.test(${val}||'')`, 45000);
    }
    console.log('  ✓ Stürzt die Erkennung ab, wird die Aufnahme von selbst noch einmal erkannt');
    assert.deepEqual(L.errors, []); console.log('Diktat: alles in Ordnung');
  } catch (e) { console.error('Diktat FEHLER:', e.message, await L.ev(`return [document.getElementById('team').dataset.voice,document.getElementById('flashes')?.textContent,document.querySelector('.dict-st')?.textContent,${val}]`)); process.exitCode = 1; } finally { await L.close(); }
};
if (process.argv[2] === 'diktat') return void dictTest();
if (process.argv[2] === 'gespraech' || process.argv[2] === 'fremd') return void talkTest(process.argv[2] === 'fremd');
(async () => {
  const yes = process.argv[2] === 'ja', dir = fs.mkdtempSync(path.join(os.tmpdir(), 'termdeck-test-')), wav = path.join(dir, 'mikro.wav');
  await say(yes ? 'Ja, mach das.' : 'Sag Clara, die Tests sollen heute noch laufen.', wav);
  const L = await lab({ dir, w: 1500, h: 900, fakeAudio: wav, session: { tree: { type: 'leaf', cwd: os.tmpdir() } } });
  try {
    await L.ev(`deck.write([...byPty.keys()][0],'claude\\r')`); await L.until('window.teamUi._T.state.agents.length===1'); const k = await L.ev('return window.teamUi._T.state.agents[0].key');
    await deckName(L, k); await L.click('#view-team'); await sleep(300);
    if (yes) await L.ev(`window.teamUi._T.steps=[{op:'send',to:'Clara',text:'Bitte loslegen',when:'idle'}]`);
    await L.ev('window.teamUi.V().talk()'); await L.until(`document.getElementById('team').dataset.voice==='listen'`); console.log('  ✓ hört zu');
    if (yes) { const e = Date.now() + 40000; while (Date.now() < e && !L.inbox().length) await sleep(150); assert.equal(L.inbox()[0]?.text, 'Bitte loslegen'); console.log('  ✓ „Ja“ führt den Vorschlag aus'); }
    else {
      const t0 = Date.now(); while (Date.now() - t0 < 45000 && !L.inbox().length) await sleep(150); assert.match(L.inbox()[0]?.text || '', /Tests/); console.log(`  ✓ verstanden und ohne Rückfrage zugestellt nach ${((Date.now() - t0) / 1000).toFixed(1)} s:`, L.inbox()[0].text);
      await L.until(`document.getElementById('team').dataset.voice==='speak'`, 15000); console.log('  ✓ Antwort wird gesprochen'); await L.key('Escape', 'Escape'); await sleep(500); assert.equal(await L.ev(`return document.getElementById('team').dataset.voice`), 'idle'); console.log('  ✓ Esc beendet das Gespräch');
    }
    assert.deepEqual(L.errors, []); console.log(`Sprache „${yes ? 'ja' : 'auftrag'}“: alles in Ordnung`);
  } catch (e) { console.error('Sprache FEHLER:', e.message, await L.ev(`return [document.getElementById('team').dataset.voice,document.getElementById('flashes')?.textContent,window.teamUi._T.chat]`)); process.exitCode = 1; } finally { await L.close(); }
})();
const deckName = (L, k) => L.ev(`return deck.team('rename',{key:'${k}',name:'Clara'})`);
