// Der Bereich „Meeting“ trägt dasselbe Design wie das übrige Fenster, hell wie dunkel, und Texte bleiben lesbar
'use strict';
const assert = require('assert/strict'), { LIST, grundton } = require('../themen.js'), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Kleinster Kontrast aller sichtbaren Texte auf ihrer Fläche. Farben rechnet die Leinwand um
const MESSEN = `document.getAnimations().forEach((a)=>{try{a.finish()}catch{}});const c=document.createElement('canvas').getContext('2d',{willReadFrequently:true}),rgb=(s)=>{c.clearRect(0,0,1,1);c.fillStyle=s;c.fillRect(0,0,1,1);return [...c.getImageData(0,0,1,1).data]},lum=(p)=>p.slice(0,3).map((x)=>(x/=255)<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((a,x,i)=>a+x*[.2126,.7152,.0722][i],0),
 over=(a,b)=>{const k=a[3]/255;return [0,1,2].map((i)=>a[i]*k+b[i]*(1-k)).concat(255)},root=rgb(getComputedStyle(document.body).backgroundColor),bad=[];
 const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);while(w.nextNode()){const t=w.currentNode.textContent.trim(),e=w.currentNode.parentElement;if(!t||!e.checkVisibility({opacityProperty:true,visibilityProperty:true})||e.closest('script,noscript,:disabled,.mg,.fa'))continue;const ch=[];let img=false;for(let x=e;x&&x!==document.body;x=x.parentElement){const s=getComputedStyle(x);if(s.backgroundImage!=='none')img=true;ch.push(rgb(s.backgroundColor))}if(img)continue;const f=ch.reverse().reduce((b,a)=>over(a,b),root),v=over(rgb(getComputedStyle(e).color),f),[h,d]=[lum(f),lum(v)].sort((a,b)=>b-a),k=(h+.05)/(d+.05);if(k<4.5)bad.push(t.slice(0,30)+' '+k.toFixed(2))}
 return {schema:getComputedStyle(document.documentElement).colorScheme,bg:rgb(getComputedStyle(document.body).backgroundColor).slice(0,3),links:document.querySelectorAll('link[rel=stylesheet]').length,bad:[...new Set(bad)]}`;
module.exports = async ({ lab, mk }) => {
  const RW = require('./raum-web.js'), W = await RW.welt(), L = await lab({ ...mk({ n: 2 }), w: 1400, h: 860 }); let S = null;
  try {
    await L.until('window.teamUi._T.state?.agents.length===2'); await L.ev(`return deck.raum('set',${JSON.stringify({ base: W.base, key: 'k', name: 'Alex Muster', org: 'Studio Nord' })})`); assert.ok((await L.ev(`return deck.raum('create',{title:'Neue Webseite, Musterfirma'})`)).ok);
    await L.ev(`window.thema.set('petrol')`); await L.click('#view-raum'); S = await RW.page(L.port, 'raum://'); await S.text('Neue Webseite, Musterfirma'); const fehler = [];
    for (const system of ['light', 'dark']) for (const t of LIST) for (const hell of [false, true]) {
      if (system === 'dark' && t.id !== 'graphit') continue; /* das System darf nichts ändern, ein Design genügt als Probe */
      await S.cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: system }] }); await L.ev(`window.thema.set('${t.id}');document.body.classList.toggle('light',${hell})`);
      const soll = [1, 3, 5].map((i) => parseInt(grundton(t.id, hell).slice(i, i + 2), 16)), wo = `${t.name} ${hell ? 'hell' : 'dunkel'}, System ${system}`; let m; for (let i = 0; i < 40; i++) { m = await S.ev(MESSEN); if (m.links === 1 && m.schema === (hell ? 'light' : 'dark') && m.bg.every((x, j) => Math.abs(x - soll[j]) < 3)) break; await sleep(100); }
      if (m.links !== 1 || m.schema !== (hell ? 'light' : 'dark') || !m.bg.every((x, j) => Math.abs(x - soll[j]) < 3)) fehler.push(`${wo}: ${JSON.stringify(m)} statt ${soll}`); if (m.bad.length) fehler.push(`${wo}: zu schwach: ${m.bad.join(', ')}`);
      if (process.env.BILD && system === 'light') { await sleep(150); await S.shot(`${process.env.BILD}${t.id}-${hell ? 'hell' : 'dunkel'}.png`); }
    }
    if (process.env.BILD) { await S.cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 760, deviceScaleFactor: 2, mobile: false }); await sleep(600); await S.shot(process.env.BILD + '390.png'); }
    assert.deepEqual(fehler, []); console.log(`  ✓ Meeting trägt alle ${LIST.length} Designs, hell und dunkel, unabhängig vom System`);
  } finally { S?.end(); await L.close(); await W.close(); }
};
