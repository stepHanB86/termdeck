// termdeck – Handy im Hauptfenster: koppeln, freigeben, sperren. Dazu die Leitung, über die das Handy die Zentrale und die Karten bedient
'use strict';
(() => {
  const ui = () => window.teamUi, esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); let S = { list: [] }, form = null, got = null, timer = 0, last = '', lastLive = '';
  // Nur solange ein Handy verbunden ist und zusieht, wird überhaupt etwas zusammengestellt
  const push = () => { const d = ui().far.desk(); if (!d) return; const { live, ...rest } = d, j = JSON.stringify(rest); if (j !== last) { last = j; lastLive = live; deck.handyDesk(d); } else if (live !== lastLive) { lastLive = live; deck.handyDesk({ live }); } };
  const watch = () => { const want = S.list.some((x) => x.ready); if (want && !timer) { last = ''; timer = setInterval(push, 200); } else if (!want && timer) { clearInterval(timer); timer = 0; } };
  deck.onHandyDo(async ({ n, op, a }) => { let r; try { if (op === 'an') { last = ''; push(); r = { ok: true }; } else if (op === 'aus') r = { ok: true }; else r = await ui().far[op](a || {}); push(); } catch (e) { console.warn('Handy', op, e); r = { error: 'Das hat am Rechner nicht geklappt.' }; } deck.handyDone(n, r); });
  const ago = (t) => { const m = Math.round((Date.now() - t) / 60000); return !t ? 'noch nie' : m < 2 ? 'gerade eben' : m < 60 ? `vor ${m} Minuten` : m < 1440 ? `vor ${Math.round(m / 60)} Stunden` : `am ${new Date(t).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })}`; };
  const rows = () => S.list.filter((x) => x.ready).map((x) => `<div class="ln${x.on ? ' on' : ''}"><i></i><div><b>${esc(x.name)}</b><em>${x.on ? 'Gerade offen' : `Zuletzt ${ago(x.seen)}`}. ${x.safe ? 'Mit Face ID oder Fingerabdruck gesichert' : 'Noch ohne Face ID'}${x.push ? ', Mitteilungen an' : ''}</em></div><button type="button" data-weg="${x.id}">Sperren</button></div>`).join('');
  const asks = () => S.list.flatMap((x) => x.asks.map((p) => `<div class="hy-ask" role="alert"><div><b>${esc(p.name)} möchte sich verbinden</b><span>Steht auf dem Handy dieselbe Zahl?</span></div><strong>${p.code}</strong><div class="hy-b"><button type="button" class="pri" data-ja="${x.id}" data-mid="${esc(p.mid)}">Ja, das ist mein Handy</button><button type="button" data-nein="${x.id}" data-mid="${esc(p.mid)}">Nein</button></div></div>`)).join('');
  function body() {
    if (!S.can) return `<p class="hint">Dafür braucht TermDeck einen Raum-Server, über den sich Handy und Rechner treffen. Trag ihn unter „Räume“ ein oder verbinde dich mit jemandem, der einen hat (Team → Verbinden), dann geht es hier weiter.</p>`;
    const l = rows(), q = asks(), open = got && S.list.some((x) => x.id === got.id && !x.ready);
    return `${q}${l ? `<div class="lns">${l}</div>` : ''}${open && !q ? `<div class="hy-qr"><div class="hy-c">${got.qr}</div><ol><li>Öffne die Kamera deines Handys und halte sie auf den Code.</li><li>Leg die Seite auf den Startbildschirm und öffne TermDeck von dort. Das Handy zeigt dir, wie.</li><li>Vergleiche die Zahl, die dann hier und auf dem Handy steht.</li></ol></div><p class="hint">Der Code gilt 15 Minuten und nur für ein Handy. Zeig ihn niemandem. <button type="button" class="lnk" data-cp="1">Link kopieren</button></p>` : !q ? `${l ? '' : '<p class="hint">Steuere dein Team vom Handy: sprechen, schreiben, Fragen beantworten. Die Agenten laufen weiter auf diesem Rechner, er muss also an sein. Alles dazwischen ist Ende-zu-Ende verschlüsselt.</p>'}${S.ueber && !l ? `<p class="hint">Der Weg läuft über den Raum-Server von ${esc(S.ueber)}. Mitlesen kann dort niemand.</p>` : ''}` : ''}`;
  }
  const foot = () => `<button type="button" data-a="modal-x">Schließen</button>${S.can && !(got && S.list.some((x) => x.id === got.id && !x.ready)) ? `<button type="button" class="${rows() ? '' : 'pri'}" data-neu="1">${rows() ? 'Weiteres Handy verbinden' : 'Handy verbinden'}</button>` : ''}`;
  const fresh = () => { if (!form?.isConnected) return; const h = body(); if (form._h !== h) { form._h = h; form.querySelector('.hy').innerHTML = h; form.querySelector('footer').innerHTML = foot(); } };
  async function open() {
    S = await deck.handy('list'); watch();
    form = ui().modal(`${ui().mHead('TermDeck am Handy')}<div class="hy"></div><footer></footer>`, { focus: 'button.pri', onSubmit: () => false, onClick: async (e) => {
      const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
      if (d.neu) { b.disabled = true; const r = await deck.handy('neu'); b.disabled = false; if (r.error) return void flash(r.error); got = r; form._h = null; S = await deck.handy('list'); return fresh(); }
      if (d.cp) { deck.clipWrite(got.link); return void flash('Link kopiert. Er öffnet deine TermDeck-Kopplung, gib ihn nicht weiter.'); }
      if (d.ja || d.nein) { b.disabled = true; const r = await deck.handy(d.ja ? 'ja' : 'nein', { id: d.ja || d.nein, mid: d.mid }); if (r.error) flash(r.error); else if (d.ja) { got = null; flash(`${r.name} ist verbunden.`); } return; }
      if (d.weg) { if (!b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = 'Wirklich sperren?'; return; } b.disabled = true; await deck.handy('weg', { id: d.weg }); flash('Dieses Handy hat keinen Zugang mehr.'); }
    } }); form.classList.add('hy-f'); form._h = null; fresh(); return form;
  }
  deck.onHandyList((l) => { S = l; watch(); fresh(); });
  deck.onHandyAsk((x) => { if (form?.isConnected) return; const f = flash(`${x.name} möchte sich mit TermDeck verbinden.`, true); f.append(Object.assign(document.createElement('button'), { className: 'undo', textContent: 'Ansehen', onclick: () => { f.remove(); open(); } })); });
  deck.handy('list').then((l) => { S = l; watch(); }, () => {});
  window.handyUi = { open, _push: push };
})();
