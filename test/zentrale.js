// Zentrale mit echtem Claude (kostet ein wenig Abo-Kontingent): node test/zentrale.js <Bildordner>
const fs = require('fs'), os = require('os'), path = require('path'); const { lab, sleep } = require('./lab.js');
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'termdeck-szene-')); fs.mkdirSync(path.join(dir, 'claude'), { recursive: true });
  const s = require('./scene.js')(dir), L = await lab({ dir, ...s, real: path.join(os.homedir(), '.local/bin/claude') });
  try {
    await L.ev(`localStorage.setItem('termdeck.name.me','Robin')`); await L.until('window.teamUi._T.state.agents.length===6'); await L.click('#view-team'); await sleep(2500);
    for (const q of ['Wie ist der Stand in den Abteilungen?', 'Jonas soll prüfen, was Mia gemacht hat, sobald sie fertig ist. Und für das Titelbild brauche ich jemanden, der gleich anfängt.']) {
      const t = Date.now(); await L.ev(`window.teamUi.ask(${JSON.stringify(q)});return 1`); await L.until('window.teamUi._T.live.length>0||!window.teamUi._T.busy', 40000); const a = Date.now() - t; await L.until('!window.teamUi._T.busy', 60000);
      console.log(`\n» ${q}\n[erste Worte ${(a / 1000).toFixed(1)} s, fertig ${((Date.now() - t) / 1000).toFixed(1)} s]\n${await L.ev('return window.teamUi._T.chat.at(-1).text')}\n`, JSON.stringify(await L.ev('return window.teamUi._T.steps'), null, 1)); }
    await sleep(400); if (process.argv[2]) await L.shot(path.join(process.argv[2], '9-gespraech.png')); console.log('Fehler:', L.errors);
  } finally { await L.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
