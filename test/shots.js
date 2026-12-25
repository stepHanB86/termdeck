// Bilder der Vorführ-Szene: node test/shots.js <Zielordner>
const fs = require('fs'), os = require('os'), path = require('path');
const { lab } = require('./lab.js');
(async () => {
  const out = process.argv[2]; fs.mkdirSync(out, { recursive: true });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'termdeck-szene-')); fs.mkdirSync(path.join(dir, 'claude'), { recursive: true });
  const s = require('./scene.js')(dir), L = await lab({ dir, ...s, w: +process.argv[3] || 2280, h: +process.argv[4] || 1110 });
  try {
    await L.ev(`localStorage.setItem('termdeck.name.me','Robin')`);
    await L.until(`window.teamUi._T.state?.agents.length===6`); for (const f of fs.readdirSync(path.join(dir, 'claude'), { recursive: true })) if (/agent-as[01]\.jsonl$/.test(f)) fs.appendFileSync(path.join(dir, 'claude', f), '\n'); await L.click('#view-team'); await L.sleep(2200);
    await L.shot(`${out}/1-zentrale.png`); if (process.env.KURZ) { await L.ev(`document.querySelector('.side-x').click()`); await L.sleep(900); await L.shot(out + '/2-ohne-chat.png'); await L.ev(`document.querySelector('.card[data-key="${s.id(5)}"] .c-edit').click()`); await L.sleep(500); await L.shot(out + '/3-bearbeiten.png'); await L.ev(`document.querySelector('[data-t=ico]').click()`); await L.sleep(200); await L.shot(out + '/4-symbole.png'); await L.key('Escape', 'Escape');
      await L.ev(`teamUi.V()._mode('listen');for(let i=0;i<40;i++){teamUi.V()._level(.35+.3*Math.sin(i));teamUi.V()._frames(1,i==39)}`); await L.sleep(120); await L.shot(out + '/5-hoeren.png'); await L.ev(`teamUi.V()._mode('speak');teamUi.V()._frames(40,true)`); await L.sleep(120); await L.shot(out + '/6-denken.png'); await L.ev(`teamUi.V()._mode('idle');teamUi.V()._frames(60)`);
      await L.ev(`teamUi.V().flow('${s.id(1)}',true);teamUi.V().flow('${s.id(6)}',false);teamUi.V()._frames(22,true)`); await L.sleep(60); await L.shot(out + '/7-strom.png'); await L.ev(`teamUi.show(false);teamUi.show(true);teamUi.V()._frames(14,true)`); await L.sleep(500); await L.shot(out + '/8-start.png');
      console.log(L.errors); return; }
    await L.ev(`document.querySelector('.card[data-key="${s.id(3)}"]').click()`); await L.sleep(2300); await L.shot(`${out}/2-rueckfrage.png`);
    await L.ev(`document.querySelector('.card[data-key="${s.id(5)}"]').click()`); await L.sleep(1900); await L.shot(`${out}/3-mitarbeiter.png`);
    await L.ev(`document.querySelector('[data-a=back]').click();document.querySelector('.sd-tabs [data-tab=aufgaben]').click()`); await L.sleep(500); await L.shot(`${out}/4-aufgaben.png`);
    const drop = await L.drag(`.card[data-key="${s.id(1)}"]`, `.card[data-key="${s.id(4)}"]`); await L.sleep(150); await L.shot(`${out}/5-ziehen.png`); await drop(); await L.sleep(350); await L.shot(`${out}/6-uebergabe.png`);
    await L.ev(`document.querySelector('.tm-modal [data-a=modal-x]').click();document.querySelector('.d-add').click()`); await L.sleep(350); await L.shot(`${out}/7-einstellen.png`);
    await L.key('Escape', 'Escape'); await L.ev(`document.querySelector('.card[data-key="${s.id(4)}"]').click()`); await L.sleep(300); await L.ev(`document.querySelector('.sd-head [data-a=a-more]').click();document.querySelector('.tm-menu [data-a=term]').click()`); await L.sleep(700); await L.shot(`${out}/8-terminal.png`);
    await L.ev(`document.querySelector('.tm-term:not([hidden]) [data-a=term-x]')?.click();const t=(o,a)=>deck.team(o,a);await t('name-zentrale',{name:'Aurora'});const d=window.teamUi._T.state.depts;await t('know-add',{scope:'*',text:'Wir duzen Kunden und schreiben ohne Anglizismen.'});await t('know-add',{scope:d[0].id,text:'Rechnungen gehen immer als PDF und XRechnung raus, Zahlungsziel 14 Tage.'});await t('know-add',{scope:d[0].id,text:'Webseiten bekommen keine Einblend-Effekte.'});await t('know-add',{scope:d[1].id,text:'Protokolle nie im Original ändern.'});await t('link-prog',{name:'Aider',cmd:'aider --model lokal'});teamUi.show(true);document.querySelector('[data-a=back]')?.click()`); await L.sleep(400);
    await L.ev(`document.querySelector('.sd-tabs [data-tab=wissen]').click()`); await L.sleep(700); await L.shot(`${out}/9-wissen.png`);
    await L.ev(`document.querySelector('[data-a=links]').click()`); await L.until(`document.querySelector('.lns')`); await L.ev(`document.querySelector('.mo-box details').open=true`); await L.sleep(300); await L.shot(`${out}/10-anschluesse.png`);
    await L.key('Escape', 'Escape'); await L.ev(`document.querySelector('[data-a=rest]').click()`); await L.sleep(500); await L.shot(`${out}/11-ruhezeiten.png`);
    console.log('Fehler:', L.errors);
  } finally { await L.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
