// termdeck – Büro am Rechner: verbindet die gemeinsame Oberfläche (raum/web/buero.js) mit dem Hauptprozess
'use strict';
(() => {
  if (typeof SINGLE !== 'undefined' && SINGLE) return;
  const $ = (s) => document.querySelector(s), btn = $('#view-buero'), badge = $('#buero-badge'), root = document.createElement('section'); root.id = 'buero'; root.hidden = true; root.setAttribute('aria-label', 'Büro'); document.body.append(root);
  const agents = () => window.teamUi?._T.state?.agents || [], isOn = () => !root.hidden; let S = null;
  const ui = window.Buero(root, { desk: true, fonts: 'fonts/', op: (n, a) => deck.buero(n, a), state: () => deck.buero('state'), name: (k) => agents().find((a) => a.key === k)?.name, sagen: (to, text) => deck.team('send', { to, text }), ausgabe: (n, a) => deck.buero(n, a), oeffnen: async (b, id, xml) => { const r = await deck.buero(`${b === 'firma' ? 'f' : 'p'}.${xml ? 'speichern' : 'oeffnen'}`, { id }); if (r?.error) alert_(r.error); } });
  const alert_ = (t) => { const e = root.querySelector('.bu-sag'); e.textContent = t; e.hidden = false; e.classList.add('bad'); setTimeout(() => { e.hidden = true; }, 8000); };
  const need = () => (S?.ausgaben || []).map((a) => ({ id: 'privat', title: `${(a.cents / 100).toFixed(2).replace('.', ',')} € für ${a.text}: privat oder geschäftlich?`, text: 'Büro, mit einem Klick zuordnen', bu: 1 })).concat((S?.freigaben || []).map((f) => ({ id: f.bereich, title: `${f.who}: ${f.title}`, text: 'Büro, braucht dein Ja', bu: 1 }))).concat((S?.demo ? [] : S?.anstehend || []).filter((f) => f.tage <= 3).slice(0, 4).map((f) => ({ id: f.bereich, title: f.title, text: f.art === 'liste' ? 'Büro, unter Einkauf annehmen oder ablehnen' : `Büro, ${f.tage < 0 ? `überfällig seit ${-f.tage} ${f.tage === -1 ? 'Tag' : 'Tagen'}` : f.tage ? `fällig in ${f.tage} ${f.tage === 1 ? 'Tag' : 'Tagen'}` : 'heute fällig'}`, bu: 1 })));
  const mark = () => { const n = (S?.freigaben?.length || 0) + (S?.ausgaben?.length || 0); badge.hidden = !n; badge.textContent = n || ''; window.teamUi?.need?.(); };
  async function show(on, tab, bereich) {
    const neu = on !== isOn(); if (neu && on) { window.phoneUi?.show(false); window.socialUi?.show(false); window.chronikUi?.show(false); window.aufgabenUi?.show(false); if (window.raumUi?.isOn()) await window.raumUi.show(false); }
    if (neu) { root.hidden = !on; document.body.classList.toggle('buero-on', on); btn.classList.toggle('on', on); btn.setAttribute('aria-pressed', on); const team = document.body.classList.contains('team-mode'); $('#view-team').classList.toggle('on', !on && team); $('#view-tiles').classList.toggle('on', !on && !team); for (const k of ['root', 'team']) document.getElementById(k).inert = on || (k === 'root' && team); if (on) { document.activeElement?.blur?.(); if (typeof setFocus === 'function') setFocus(null); } }
    if (neu || tab) await ui.zeig(on, tab, bereich);
  }
  btn.onclick = () => show(true); for (const k of ['view-tiles', 'view-team', 'view-phone', 'view-raum', 'view-social', 'view-chronik', 'btn-new', 'btn-take', 'btn-you', 'btn-meet', 'btn-meetings', 'btn-help']) document.getElementById(k)?.addEventListener('click', () => isOn() && show(false), true);
  deck.onBuero((s) => { S = s; mark(); ui.stand(s); }); deck.buero('state').then((s) => { if (s?.v !== undefined) { S = s; mark(); } });
  window.bueroUi = { show, isOn, need, open: (b) => show(true, 'home', b), get state() { return S; }, ui };
})();
