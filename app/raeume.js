// termdeck – Räume im Hauptfenster: Knopf in der Leiste, Meldungen im Chat der Zentrale, Schritte der Zentrale. Der Raum selbst läuft abgetrennt (raeume.js)
'use strict';
(() => {
  const $ = (s) => document.querySelector(s), btn = $('#view-raum'), badge = $('#raum-badge'), bar = $('#bar'); let S = { rooms: [], live: { on: false } }, on = false;
  const T = () => window.teamUi._T, V = () => window.teamUi.V();
  const top = () => Math.round(bar.getBoundingClientRect().bottom);
  async function show(want, go) {
    if (want) { window.phoneUi?.show(false); window.socialUi?.show(false); window.chronikUi?.show(false); window.bueroUi?.show(false); } on = want; const team = document.body.classList.contains('team-mode'); btn.classList.toggle('on', on); btn.setAttribute('aria-pressed', on);
    if (on) for (const k of ['#view-team', '#view-tiles', '#view-phone', '#view-social', '#view-buero', '#view-chronik']) $(k).classList.remove('on'); else if (!window.phoneUi?.isOn() && !window.socialUi?.isOn() && !window.chronikUi?.isOn() && !window.bueroUi?.isOn()) { $('#view-team').classList.toggle('on', team); $('#view-tiles').classList.toggle('on', !team); }
    for (const k of ['root', 'team']) document.getElementById(k).inert = on || (k === 'root' && team); if (on) { document.activeElement?.blur?.(); if (typeof setFocus === 'function') setFocus(null); }
    await deck.raum('show', { on, y: top() }); if (go) await deck.raum('go', go); return { ok: true };
  }
  function draw() {
    const n = S.rooms.reduce((a, r) => a + r.unread + r.wait, 0), run = S.rooms.some((r) => r.meet); badge.hidden = !n && !S.live.on && !run; badge.textContent = S.live.on || run ? '' : n > 99 ? '99+' : n; badge.classList.toggle('live', S.live.on || run); btn.title = S.live.on ? `Du bist im Meeting „${S.live.title}“` : run ? 'Ein Meeting läuft' : 'Räume: mit Kollegen und Kunden arbeiten';
  }
  // Hört das Meeting die Agenten, gelten dieselben Regeln wie bei Meetings in anderen Programmen: nichts Privates vorlesen
  const waited = new Set();
  deck.onRaum((d) => { S = d;
    // Wartet jemand nicht mehr, verschwinden die Knöpfe zum Hereinlassen in der Zentrale
    const still = new Set(d.rooms.flatMap((r) => (r.waits || []).map((m) => r.id + ' ' + m))); let less = false; for (const m of T()?.chat || []) if (m.go?.some((g) => g.mid && g.raum && waited.has(g.raum + ' ' + g.mid) && !still.has(g.raum + ' ' + g.mid))) { m.go = m.go.filter((g) => !(g.mid && g.raum)); less = true; } waited.clear(); for (const k of still) waited.add(k); if (less) window.teamUi.redraw();
    const m = T()?.meet; if (m) { const was = m.room; m.room = !!(d.live.on && d.live.hear); if (was && !m.room) m.keys.clear(); } draw(); });
  deck.onRaumEvent((e) => {
    if (e.kind === 'back') return void show(false); if (e.kind === 'open') return void show(true, { a: 'open', id: e.id }); const t = T(); if (!t?.chat) return;
    if (e.kind === 'say' && on) return; const go = e.kind === 'wait' ? [{ raum: e.id, mid: e.mid, label: 'Hereinlassen' }, { raum: e.id, mid: e.mid, fest: 1, label: 'Dauerhaft Zutritt geben' }, { raum: e.id, label: 'Raum öffnen' }] : e.kind === 'ready' ? [{ raum: e.id, task: e.task, label: 'Ergebnis senden' }, { raum: e.id, label: 'Erst ansehen' }] : [{ raum: e.id, label: e.kind === 'meet' ? 'Zum Meeting' : 'Raum öffnen', meet: e.kind === 'meet' }];
    t.chat.push({ who: 'z', text: e.text, t: Date.now(), go }); window.teamUi.redraw(); if (S.live.on || t.meet.hear) return; // im Gespräch wird niemand unterbrochen
    V().announce(e.kind === 'say' ? `${e.who} hat in „${e.room}“ geschrieben.` : e.text, { who: null, ...(e.kind === 'say' ? { last: 1 } : {}) });
  });
  deck.onRaumRecord(async (d) => { const r = d.on ? await deck.meetingStart({ title: d.title }) : await deck.meetingStop(); return r?.ok ? { ok: true, id: r.id } : { error: r?.error || 'Es läuft keine Aufnahme.' }; });
  // Schritte der Zentrale
  const LOOK = ['room-show', 'room-meet', 'room-link'], OPS = ['room-new', 'room-say', 'room-task', 'room-share', 'room-admit', 'room-invite', 'room-revoke', ...LOOK];
  async function step(s) {
    if (s.op === 'room-new') { const r = await deck.raum('create', { title: s.title || s.to }); if (!r.ok) return r; await deck.raum('link', { room: s.title || s.to, meet: false }); show(true, { a: 'open', id: r.id }); return { ok: true, text: `Der Raum „${s.title || s.to}“ ist da. Der Einladungslink liegt in der Zwischenablage.` }; }
    if (s.op === 'room-link') return deck.raum('link', { room: s.to, meet: s.meet !== false });
    if (s.op === 'room-show' || s.op === 'room-meet') { if (s.op === 'room-show' && !s.to) return show(true).then(() => ({ ok: true, text: 'Hier sind deine Räume.' })); const f = await deck.raum('find', { room: s.to }); if (f.error) return f; await show(true, { a: 'open', id: f.id, meet: s.op === 'room-meet' }); return { ok: true, text: s.op === 'room-meet' ? `„${f.title}“ ist bereit. Prüf Bild und Ton, dann tritt bei.` : `Hier ist der Raum „${f.title}“.` }; }
    if (s.op === 'room-say') return deck.raum('say', { room: s.to, text: s.text });
    if (s.op === 'room-task') return deck.raum('task', { room: s.to, title: s.title, text: s.text, to: s.for, due: s.due });
    if (s.op === 'room-invite') return deck.raum('invite', { room: s.to, name: s.name }); if (s.op === 'room-revoke') return deck.raum('revoke', { room: s.to, name: s.name });
    if (s.op === 'room-share') { const a = TeamIntent.findAgent(s.from || '', T().state.agents); return a ? deck.raum('share', { room: s.to, key: a.key }) : { error: `${s.from || 'Diese Kraft'} ist nicht im Dienst.` }; }
    if (s.op === 'room-admit') { const n = String(s.name || '').toLowerCase(), r = await deck.raum('waiting'), l = r.list.filter((x) => !n || x.name.toLowerCase().includes(n)); if (l.length !== 1) return { error: l.length ? `Es warten mehrere: ${l.map((x) => x.name).join(', ')}. Wen soll ich einlassen?` : 'Gerade wartet niemand.' }; await deck.raum('admit', { id: l[0].id, mid: l[0].mid }); return { ok: true, text: `${l[0].name} ist drin.` }; }
    return { error: 'Unbekannter Schritt' };
  }
  async function click(d) {
    if (d.mid) { const r = await deck.raum('admit', { id: d.raum, mid: d.mid, fest: !!d.fest }); return r.error || (d.fest ? 'Eingelassen, ab jetzt dauerhaft.' : 'Eingelassen.'); }
    if (d.task) { const r = await deck.raum('result', { id: d.raum, task: d.task }); return r.error || r.text; }
    await show(true, { a: 'open', id: d.raum, meet: !!d.meet });
  }
  btn.onclick = () => show(true); for (const k of ['view-tiles', 'view-team', 'view-phone', 'view-social', 'view-buero', 'view-chronik', 'btn-new', 'btn-take', 'btn-meet', 'btn-meetings', 'btn-help', 'limits']) document.getElementById(k)?.addEventListener('click', () => on && show(false), true);
  new ResizeObserver(() => on && deck.raum('show', { on: true, y: top() })).observe(bar); deck.raum('list').then((d) => { if (d.rooms) { S = d; draw(); } });
  window.raumUi = { show, step, click, isOn: () => on, OPS, LOOK, get state() { return S; } };
})();
