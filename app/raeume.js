// TARVI – Räume im Hauptfenster: Knopf in der Leiste, Meldungen im Chat der Zentrale, Schritte der Zentrale. Der Raum selbst läuft abgetrennt (raeume.js)
'use strict';
(() => {
  const $ = (s) => document.querySelector(s), btn = $('#view-raum'), badge = $('#raum-badge'), bar = $('#bar'); let S = { rooms: [], live: { on: false } }, on = false;
  const T = () => window.teamUi._T, V = () => window.teamUi.V();
  const top = () => Math.round(bar.getBoundingClientRect().bottom);
  async function show(want, go) {
    if (want) { window.phoneUi?.show(false); window.socialUi?.show(false); window.chronikUi?.show(false); window.bueroUi?.show(false); window.aufgabenUi?.show(false); } on = want; const team = document.body.classList.contains('team-mode'); btn.classList.toggle('on', on); btn.setAttribute('aria-pressed', on);
    if (on) for (const k of ['#view-team', '#view-tiles', '#view-phone', '#view-social', '#view-buero', '#view-chronik', '#view-aufgaben']) $(k).classList.remove('on'); else if (!window.phoneUi?.isOn() && !window.socialUi?.isOn() && !window.chronikUi?.isOn() && !window.bueroUi?.isOn() && !window.aufgabenUi?.isOn()) { $('#view-team').classList.toggle('on', team); $('#view-tiles').classList.toggle('on', !team); }
    for (const k of ['root', 'team']) document.getElementById(k).inert = on || (k === 'root' && team); if (on) { document.activeElement?.blur?.(); if (typeof setFocus === 'function') setFocus(null); }
    await deck.raum('show', { on, y: top() }); if (go) await deck.raum('go', go); return { ok: true };
  }
  // Derselbe Anstrich wie im übrigen Fenster, auch beim Umschalten
  const look = () => deck.raum('look', { id: window.thema.now.id, light: document.body.classList.contains('light') }).catch(() => {});
  new MutationObserver(look).observe(document.body, { attributes: true, attributeFilter: ['class'] }); new MutationObserver(look).observe(document.documentElement, { attributes: true, attributeFilter: ['data-thema'] }); look();
  function draw() {
    const n = S.rooms.reduce((a, r) => a + r.unread + r.wait, 0), run = S.rooms.some((r) => r.meet); badge.hidden = !n && !S.live.on && !run; badge.textContent = S.live.on || run ? '' : n > 99 ? '99+' : n; badge.classList.toggle('live', S.live.on || run); btn.title = S.live.on ? `Du bist im Meeting „${S.live.title}“` : run ? 'Ein Meeting läuft' : 'Meeting: mit Kollegen und Kunden sprechen und arbeiten';
  }
  // Hört das Meeting die Agenten, gelten dieselben Regeln wie bei Meetings in anderen Programmen: nichts Privates vorlesen
  const waited = new Set();
  deck.onRaum((d) => { S = d;
    // Wartet jemand nicht mehr, verschwinden die Knöpfe zum Hereinlassen in der Zentrale
    const still = new Set(d.rooms.flatMap((r) => (r.waits || []).map((m) => r.id + ' ' + m))); let less = false; for (const m of T()?.chat || []) if (m.go?.some((g) => g.mid && g.raum && waited.has(g.raum + ' ' + g.mid) && !still.has(g.raum + ' ' + g.mid))) { m.go = m.go.filter((g) => !(g.mid && g.raum)); less = true; } waited.clear(); for (const k of still) waited.add(k); if (less) window.teamUi.redraw();
    const m = T()?.meet; if (m) { const was = m.room; m.room = !!(d.live.on && d.live.hear); if (was && !m.room) m.keys.clear(); } draw(); });
  deck.onRaumEvent((e) => {
    if (e.kind === 'runde-say') { const a = T()?.state?.agents.find((x) => x.key === e.key), z = e.key === 'zentrale', said = () => deck.raum('runde-said', { id: e.id }); if (!V()?.can || !a && !z) return void said(); return void V().announce(e.text, { who: a?.key || null, voice: a?.voice, runde: true, keep: true, done: said }); }
    if (e.kind === 'back') return void show(false); if (e.kind === 'open') return void show(true, { a: 'open', id: e.id }); const t = T(); if (!t?.chat) return;
    if (e.kind === 'say' && on) return; const go = e.kind === 'runde-fertig' ? [{ link: 1, runde: e.id, label: e.fail ? 'Noch einmal auswerten' : e.n ? 'Aufgaben verteilen' : 'Zusammenfassung ansehen' }] : e.kind === 'wait' ? [{ raum: e.id, mid: e.mid, label: 'Hereinlassen' }, { raum: e.id, mid: e.mid, fest: 1, label: 'Dauerhaft Zutritt geben' }, { raum: e.id, label: 'Raum öffnen' }] : e.kind === 'ready' ? [{ raum: e.id, task: e.task, label: 'Ergebnis senden' }, { raum: e.id, label: 'Erst ansehen' }] : [{ raum: e.id, label: e.kind === 'meet' ? 'Zum Meeting' : 'Raum öffnen', meet: e.kind === 'meet' }];
    t.chat.push({ who: 'z', text: e.text, t: Date.now(), go }); window.teamUi.redraw(); if (S.live.on || t.meet.hear) return; // im Gespräch wird niemand unterbrochen
    V().announce(e.kind === 'say' ? `${e.who} hat in „${e.room}“ geschrieben.` : e.text, { who: null, ...(e.kind === 'say' ? { last: 1 } : {}) });
  });
  // Agenten, die gerade im Meeting sitzen. Die übrigen melden sich so lange nur schriftlich, wenn du das willst
  deck.onRunde((d) => { const m = T()?.meet; if (m) { if (m.still !== d.still && d.still) V()?.hush?.(true); m.still = d.still; m.seats = d.seats; } R = d; window.teamUi?.redraw?.(); });
  let R = { on: false, seats: [], pend: [] }; deck.raum('runde', { op: 'view' }).then((v) => { if (v?.pend) R = { ...R, pend: v.pend }; }).catch(() => {});
  // Nach dem Meeting: was besprochen wurde und wer was übernimmt. Es startet nur, was du hier freigibst
  async function danach(id) {
    let r = await deck.raum('runde-get', { id }); if (r.error) return r.error; const U = window.teamUi, esc = U.esc, S = T().state;
    if (!r.out) { U.flash('Das Meeting wird noch einmal ausgewertet. Das dauert einen Moment.'); const x = await deck.raum('runde-again', { id }); if (x.error) return x.error; r = await deck.raum('runde-get', { id }); if (r.error || !r.out) return r.error || 'Das hat nicht geklappt.'; }
    const o = r.out, in_ = r.seats.filter((s) => s.key !== 'zentrale' && S.agents.some((a) => a.key === s.key)), men = Object.values(r.people || {}), opt = (k) => `<option value="">Nur auf die Liste</option>${S.agents.filter((a) => a.state !== 'gone').map((a) => `<option value="${esc(a.key)}"${a.key === k ? ' selected' : ''}>${esc(a.name)}${a.human ? ', Mensch' : ''}</option>`).join('')}`;
    const list = (l) => `<ul>${l.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`, f = U.modal(`${U.mHead(`Nach dem Meeting „${esc(r.title)}“`)}<div class="fr-b nm"><section>${o.kurz.length ? list(o.kurz) : '<p>Es gibt keine Zusammenfassung.</p>'}${o.entscheidungen.length ? `<h4>Entschieden</h4>${list(o.entscheidungen)}` : ''}</section>
      ${o.aufgaben.length ? `<h4>${o.aufgaben.length === 1 ? 'Eine Aufgabe' : `${o.aufgaben.length} Aufgaben`}</h4>${o.aufgaben.map((a, i) => { const mensch = !a.fuer && men.includes(a.name); return `<article class="nm-t" data-i="${i}"><label class="nm-k"><input type="checkbox" name="an${i}"${mensch ? '' : ' checked'} aria-label="Aufgabe übernehmen"><input name="t${i}" value="${esc(a.titel)}" maxlength="300" aria-label="Aufgabe"></label><textarea name="x${i}" rows="3" maxlength="6000" aria-label="Einzelheiten">${esc(a.text)}</textarea><div class="grid2"><label>Wer übernimmt das?<select name="w${i}">${opt(a.fuer)}</select></label><label>Wann?<select name="s${i}"><option value="">Vorbereiten, ich starte selbst</option><option value="free">Sobald frei</option><option value="now">Sofort</option></select></label></div>${mensch ? `<p class="hint">${esc(a.name)} hat das im Meeting übernommen. Hake sie an, wenn du sie trotzdem auf deiner Liste möchtest.</p>` : a.name && !a.fuer ? `<p class="hint">Im Gespräch genannt: ${esc(a.name)}</p>` : ''}</article>`; }).join('')}` : ''}
      ${in_.length ? `<label class="chk"><input type="checkbox" name="memo" checked><span>${esc(in_.map((s) => s.name).join(', '))} ${in_.length === 1 ? 'kennt' : 'kennen'} die Zusammenfassung ab dem nächsten Auftrag</span></label>` : ''}<details><summary>Mitschrieb ansehen</summary><div class="nm-m">${r.lines.map((l) => `<p><b>${esc(l.who)}</b> ${esc(l.text)}</p>`).join('')}</div></details></div><footer><button type="button" data-spaeter>Später</button><button class="pri">${o.aufgaben.length ? 'Verteilen' : 'Fertig'}</button></footer>`, { focus: 'footer .pri',
      onClick: (e) => { if (e.target.closest('[data-spaeter]')) U.closeModal(); }, onSubmit: async () => {
        const g = (n) => f.elements.namedItem(n), jobs = o.aufgaben.map((a, i) => ({ i, a })).filter(({ i }) => g(`an${i}`).checked && !f._ok?.has(i)); f._ok ||= new Set();
        if (g('memo')?.checked && !f._memo) { await deck.team('memo', { keys: in_.map((s) => s.key), text: r.memo }); f._memo = true; }
        for (const { i, a } of jobs) { const x = await deck.team('task-add', { title: g(`t${i}`).value.trim() || a.titel, note: `${g(`x${i}`).value.trim()}\n\nAus dem Meeting „${r.title}“ vom ${new Date(r.start).toLocaleDateString('de-DE')}.`, due: a.bis, who: g(`w${i}`).value, start: g(`w${i}`).value ? g(`s${i}`).value : '' }); if (x.error) { U.flash(x.error); return false; } f._ok.add(i); f.querySelector(`[data-i="${i}"]`).inert = true; }
        await deck.raum('runde-shut', { id }); U.flash(f._ok.size ? `${f._ok.size === 1 ? 'Eine Aufgabe steht' : `${f._ok.size} Aufgaben stehen`} auf deiner Liste.` : 'Erledigt.');
      } }); f.classList.add('fr', 'wide');
  }
  deck.onRaumRecord(async (d) => { const r = d.on ? await deck.meetingStart({ title: d.title }) : await deck.meetingStop(); return r?.ok ? { ok: true, id: r.id } : { error: r?.error || 'Es läuft keine Aufnahme.' }; });
  // Schritte der Zentrale
  const LOOK = ['room-agent', 'room-show', 'room-meet', 'room-link'], OPS = ['room-new', 'room-say', 'room-task', 'room-share', 'room-admit', 'room-invite', 'room-revoke', ...LOOK];
  async function step(s) {
    if (s.op === 'room-new') { const r = await deck.raum('create', { title: s.title || s.to }); if (!r.ok) return r; await deck.raum('link', { room: s.title || s.to, meet: false }); show(true, { a: 'open', id: r.id }); return { ok: true, text: `Der Raum „${s.title || s.to}“ ist da. Der Einladungslink liegt in der Zwischenablage.` }; }
    if (s.op === 'room-agent') { // Agenten per Sprache dazuholen: nur ins laufende Meeting
      const l = [].concat(s.to || []).map((n) => (/zentrale/i.test(n) || String(n).toLowerCase() === String(T().state.settings.name || '').toLowerCase() ? { key: 'zentrale', name: T().state.settings.name || 'Zentrale' } : TeamIntent.findAgent(String(n), T().state.agents))).filter((a) => a && !a.human); if (!l.length) return { error: 'Wen soll ich ins Meeting holen?' }; const na = l.map((a) => a.name).join(' und ');
      if (s.mode === 'raus') { for (const a of l) await deck.raum('runde', { op: 'leave', key: a.key }); return { ok: true, text: `${na} ${l.length === 1 ? 'ist' : 'sind'} nicht mehr im Meeting.` }; }
      const v = await deck.raum('runde', { op: 'seat', keys: l.map((a) => a.key), mode: s.mode === 'spricht' ? 'spricht' : 'hoert', stand: false, still: true }); return v.error ? v : { ok: true, text: `${na} ${l.length === 1 ? 'ist' : 'sind'} jetzt im Meeting und ${s.mode === 'spricht' ? (l.length === 1 ? 'spricht' : 'sprechen') + ' mit' : (l.length === 1 ? 'hört' : 'hören') + ' still zu'}.` }; }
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
    if (d.runde) return danach(d.runde);
    if (d.mid) { const r = await deck.raum('admit', { id: d.raum, mid: d.mid, fest: !!d.fest }); return r.error || (d.fest ? 'Eingelassen, ab jetzt dauerhaft.' : 'Eingelassen.'); }
    if (d.task) { const r = await deck.raum('result', { id: d.raum, task: d.task }); return r.error || r.text; }
    await show(true, { a: 'open', id: d.raum, meet: !!d.meet });
  }
  btn.onclick = () => show(true); for (const k of ['view-tiles', 'view-team', 'view-phone', 'view-social', 'view-buero', 'view-chronik', 'btn-new', 'btn-take', 'btn-meet', 'btn-meetings', 'btn-help', 'limits']) document.getElementById(k)?.addEventListener('click', () => on && show(false), true);
  new ResizeObserver(() => on && deck.raum('show', { on: true, y: top() })).observe(bar); deck.raum('list').then((d) => { if (d.rooms) { S = d; draw(); } });
  window.raumUi = { danach, get runde() { return R; }, show, step, click, isOn: () => on, OPS, LOOK, get state() { return S; } };
})();
