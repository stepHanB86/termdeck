// TARVI – Einführung beim ersten Start: eine Bühne, auf der Kugel, Team und Ball die App vorführen. Auftrag geben, weiterreichen und erlauben probiert man gleich selbst.
// Steht vor team.js, damit die Tasten hier zuerst ankommen
const Tour = (() => {
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), calm = matchMedia('(prefers-reduced-motion: reduce)'), wait = (ms) => new Promise((r) => setTimeout(r, calm.matches ? Math.min(ms, 120) : ms));
  let O = null; // laufende Einführung
  const TASKS = [
    { say: 'Gestalte mir eine Startseite', who: 0, done: 'Die Startseite steht. Zwei Entwürfe liegen bereit.' },
    { say: 'Schneide das neue Video', who: 1, done: 'Das Video ist geschnitten und wartet auf deinen Blick.' },
    { say: 'Was ist heute an E‑Mails wichtig?', who: 2, done: 'Drei Mails brauchen dich. Die Antworten sind vorbereitet.' },
  ];
  const STEPS = [
    { id: 'hallo', t: 'Willkommen. Das ist dein Team.', p: 'TARVI bringt dir KI-Kräfte, die wirklich arbeiten: an Webseiten, Videos, E‑Mails und Programmen. In der Mitte sitzt die Zentrale. Mit ihr sprichst du, sie verteilt die Arbeit.' },
    { id: 'auftrag', t: 'Sag einfach, was du brauchst.', p: 'Drück die Leertaste und sprich, oder schreib. Die Zentrale findet die passende Kraft. Probier es aus:' },
    { id: 'weiter', t: 'Einer fängt an, der Nächste macht weiter.', p: 'Zieh eine Karte auf eine andere, und das Ergebnis wandert mit. Zieh jetzt {0} auf {1}.' },
    { id: 'ja', t: 'Ohne dein Ja geht nichts hinaus.', p: 'Aufgaben laufen auch nach Uhrzeit, solange TARVI offen ist. Will eine Kraft etwas senden oder braucht sie dich, steht das oben rechts. Entscheide selbst:' },
    { id: 'netz', t: 'Hol echte Kollegen dazu.', p: 'Hat jemand auch TARVI, verbindet ihr euch mit einem Code. Ihr gebt euch Aufträge und Ergebnisse direkt weiter, verschlüsselt. Du findest das unter „Verbinden“.' },
    { id: 'ki', t: 'Gib deinem Team einen Kopf.', p: 'Dein Team denkt mit der KI, für die du ein Konto hast. Such dir eine aus. TARVI lädt alles Nötige und führt dich durch die Anmeldung.' },
    { id: 'bereit', t: 'Noch ein kurzer Blick, dann geht es los.', p: 'Das hier ist auf deinem Rechner eingerichtet. Danach stellst du dein Team zusammen, und TARVI legt für jede Abteilung und jedes Projekt einen eigenen Ordner an.' },
  ];
  // Plätze auf der Bühne in Hundertsteln, dazu die Größe der Kugel
  const PLACE = {
    hallo: { orb: [50, 50, 1], who: [[50, 9], [85, 29], [85, 71], [50, 91], [15, 71], [15, 29]] },
    auftrag: { orb: [50, 24, .8], who: [[17, 68], [50, 68], [83, 68]] },
    weiter: { orb: [50, 17, .5], who: [[24, 62], [76, 62]] },
    ja: { orb: [23, 50, .72], who: [null, null, [70, 15]] },
    netz: { orb: [24, 50, .72], who: [] },
    ki: { orb: [50, 11, .4], who: [] },
    bereit: { orb: [50, 13, .42], who: [] },
  };
  const ICON = { ok: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>', go: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>', play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10-6.5z"/></svg>' };
  function open(o) {
    close(); const { host, crew, done } = o, el = document.createElement('section'); el.className = 'tour'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Einführung');
    el.innerHTML = `<div class="tr-in"><div class="tr-txt"><div class="tr-say" aria-live="polite"></div><footer><button type="button" class="tr-back">Zurück</button><button type="button" class="pri tr-next"></button></footer></div><div class="tr-stage"><svg class="tr-wires" aria-hidden="true"></svg><div class="tr-orb" aria-hidden="true"><i class="r1"></i><i class="r2"></i><b></b></div>${crew.slice(0, 6).map((a, i) => `<div class="tr-p" data-i="${i}" style="--c:${esc(a.color)}"><span>${a.pic ? `<img src="${a.pic}" alt="" draggable="false">` : `<i>${esc(a.name[0])}</i>`}<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="48" pathLength="100"/></svg></span><b>${esc(a.name)}</b><em></em></div>`).join('')}<div class="tr-more"></div><i class="tr-ball" aria-hidden="true"></i></div></div><nav class="tr-nav" aria-label="Schritte">${STEPS.map((s, i) => `<button type="button" data-n="${i}" aria-label="Schritt ${i + 1}: ${esc(s.t)}"><i></i></button>`).join('')}</nav><button type="button" class="tr-skip">Überspringen</button>`;
    host.append(el); const $ = (q) => el.querySelector(q), st = $('.tr-stage'), more = $('.tr-more'), P = [...el.querySelectorAll('.tr-p')], orb = $('.tr-orb'), ball = $('.tr-ball'), wires = $('.tr-wires');
    let n = 0, run = 0, timer = 0, gone = false, kv = null; const id = () => STEPS[n].id, live = (r) => !gone && r === run;
    const size = () => [st.clientWidth, st.clientHeight], at = (i) => { const pl = PLACE[id()], q = i === 'orb' ? pl.orb : i === 'lea' ? [76, 50] : pl.who[i], [w, h] = size(); return [(q[0] * w) / 100, (q[1] * h) / 100]; };
    const link = (a, b) => { const [x, y] = at(a), [u, v] = at(b); return id() === 'hallo' ? `M${x} ${y}L${u} ${v}` : Math.abs(v - y) > Math.abs(u - x) * .6 ? `M${x} ${y}C${x} ${(y + v) / 2} ${u} ${(y + v) / 2} ${u} ${v}` : `M${x} ${y}C${(x + u) / 2} ${y - 46} ${(x + u) / 2} ${v - 46} ${u} ${v}`; };
    const LINKS = { hallo: () => P.map((_, i) => ['orb', i]), auftrag: () => [0, 1, 2].map((i) => ['orb', i]), weiter: () => [[0, 1]], ja: () => [['orb', 2]], netz: () => [['orb', 'lea']], ki: () => [], bereit: () => [] };
    function place(first) {
      const pl = PLACE[id()], [w, h] = size(); if (!w) return; const s = Math.min(1, w / 620, h / 520); st.style.setProperty('--s', s.toFixed(3)); const [x, y] = at('orb'); orb.style.translate = `${x}px ${y}px`; orb.style.scale = pl.orb[2] * s;
      P.forEach((p, i) => { const on = !!pl.who[i]; p.classList.toggle('on', on); p.style.transitionDelay = first ? `${160 + i * 90}ms` : `${i * 35}ms`; if (on) { const [u, v] = at(i); p.style.translate = `${u}px ${v}px`; } else p.style.translate = `${x}px ${y}px`; });
      wires.setAttribute('viewBox', `0 0 ${w} ${h}`); wires.innerHTML = LINKS[id()]().filter(([, b]) => b === 'lea' || P[b]).map(([a, b], i) => `<path d="${link(a, b)}" pathLength="1" style="animation-delay:${(first ? 700 : 260) + i * 70}ms" data-l="${a}-${b}"/>`).join('');
      for (const x of more.querySelectorAll('[data-at]')) { const [u, v] = x.dataset.at.split(',').map(Number); x.style.translate = `${(u * w) / 100}px ${(v * h) / 100}px`; }
    }
    // Der Ball fährt genau auf der Leitung
    async function fly(a, b, ms = 760) {
      const back = !wires.querySelector(`[data-l="${a}-${b}"]`), p = wires.querySelector(back ? `[data-l="${b}-${a}"]` : `[data-l="${a}-${b}"]`); if (!p || calm.matches) return; const L = p.getTotalLength(), k = Array.from({ length: 25 }, (_, i) => { const q = p.getPointAtLength((L * (back ? 24 - i : i)) / 24); return { translate: `${q.x}px ${q.y}px`, scale: i === 0 || i === 24 ? .4 : 1, opacity: i === 0 || i === 24 ? 0 : 1 }; });
      p.classList.add('hot'); await ball.animate(k, { duration: ms, easing: 'cubic-bezier(.5,0,.25,1)' }).finished.catch(() => {}); p.classList.remove('hot');
    }
    const mark = (i, s, t) => { const p = P[i]; if (!p) return; p.dataset.s = s; p.querySelector('em').textContent = t; }, pulse = (e) => { if (!calm.matches) e.animate([{ scale: e.style.scale || 1 }, { scale: (+e.style.scale || 1) * 1.07 }, { scale: e.style.scale || 1 }], { duration: 520, easing: 'ease-out' }); };
    const note = (t) => { const x = $('.tr-note'); if (x) { x.textContent = t; if (!calm.matches) x.animate([{ opacity: 0, translate: '0 6px' }, { opacity: 1, translate: '0 0' }], { duration: 320, easing: 'ease-out' }); } };
    async function task(i) {
      const r = ++run, x = TASKS[i]; P.forEach((_, k) => mark(k, '', crew[k]?.title || '')); el.querySelectorAll('.tr-ask button').forEach((b, k) => b.classList.toggle('on', k === i)); note(''); pulse(orb); await fly('orb', x.who); if (!live(r)) return; mark(x.who, 'work', 'arbeitet'); await wait(1900); if (!live(r)) return; mark(x.who, 'done', 'fertig'); await fly(x.who, 'orb'); if (!live(r)) return; pulse(orb); note(`${crew[x.who].name}: ${x.done}`);
    }
    async function hand() {
      const r = ++run; el.classList.add('given'); mark(0, 'done', 'fertig'); await fly(0, 1); if (!live(r)) return; mark(1, 'work', `arbeitet mit dem Ergebnis von ${crew[0].name}`); note('So einfach. In TARVI geht das mit jeder Karte.'); await wait(2200); if (live(r)) mark(1, 'done', 'fertig');
    }
    async function answer(yes) { const r = ++run, c = $('.tr-card'); c.dataset.s = yes ? 'ja' : 'nein'; c.querySelector('.tr-yn').hidden = true; c.querySelector('em').textContent = yes ? 'Erlaubt. Die Antwort ist unterwegs.' : 'Abgelehnt. Es bleibt beim Entwurf.'; note('Genau so fragt dich TARVI, bevor etwas dein Haus verlässt.'); if (yes) { await fly('orb', 2); if (live(r)) mark(2, 'done', 'gesendet'); } else mark(2, '', 'wartet auf dich'); }
    async function net() { const r = ++run; await wait(900); while (live(r) && id() === 'netz') { await fly('orb', 'lea', 1300); if (!live(r)) return; await wait(900); if (!live(r)) return; await fly('lea', 'orb', 1300); if (calm.matches) return; await wait(1500); } }
    async function check() { const l = await o.status(); if (gone || id() !== 'bereit') return; const box = $('.tr-check'); if (!box) return; const h = l.map((x) => `<li class="${x.ok ? 'ok' : ''}"><i>${x.ok ? ICON.ok : ''}</i><div><b>${esc(x.name)}</b><em>${esc(x.text)}</em></div>${(x.act || []).map(([k, t, c]) => `<button type="button" data-do="${esc(k)}"${c ? ' class="soft"' : ''}>${k === 'hear' ? ICON.play : ''}${esc(t)}</button>`).join('')}</li>`).join(''); if (box._h !== h) { const f = document.activeElement?.dataset?.do; box._h = h; box.innerHTML = h; box.querySelector(`[data-do="${f}"]`)?.focus(); } }
    // Die Kugel lebt mit: Solange geladen und angemeldet wird, kreisen die Bögen schneller, mit dem ersten Satz leuchtet sie auf
    function ki() { kv = Anschluss.zeige($('.tr-ki'), { satz: o.satz, andere: o.andere, neu: (a) => { if (gone || id() !== 'ki') return; const war = el.dataset.ki; el.dataset.ki = a; const b = $('.tr-next'), da = a === 'da' || a === 'fertig'; b.classList.toggle('pri', da); b.innerHTML = `${da ? 'Weiter' : 'Später verbinden'}${da ? ICON.go : ''}`; if (a === 'fertig' && war !== 'fertig') { pulse(orb); $('.tr-say h2').textContent = 'Dein Team ist wach.'; $('.tr-say p').textContent = 'Ab jetzt denkt es mit. Als Nächstes stellst du zusammen, wer dabei ist.'; } } }); }
    function show(to, first) {
      n = Math.max(0, Math.min(STEPS.length - 1, to)); run++; clearInterval(timer); kv?.end(); kv = null; delete el.dataset.ki; el.dataset.step = id(); el.classList.remove('given'); const s = STEPS[n]; ball.getAnimations().forEach((a) => a.cancel());
      $('.tr-say').innerHTML = `<h2>${esc(s.t)}</h2><p>${esc(s.p.replace(/\{(\d)\}/g, (_, i) => crew[i]?.name || ''))}</p>${s.id === 'auftrag' ? `<div class="tr-ask">${TASKS.map((x, i) => `<button type="button" data-t="${i}">${esc(x.say)}</button>`).join('')}</div>` : ''}${s.id === 'weiter' ? '<button type="button" class="tr-lnk" data-hand="1">Mach es für mich</button>' : ''}${s.id === 'bereit' || s.id === 'ki' ? '' : '<p class="tr-note" role="status"></p>'}`;
      P.forEach((p, i) => { mark(i, '', s.id === 'auftrag' || s.id === 'weiter' ? crew[i]?.title || '' : ''); p.style.removeProperty('--dx'); p.style.removeProperty('--dy'); }); if (s.id === 'weiter') mark(0, 'done', 'fertig'); if (s.id === 'ja') mark(2, '', 'wartet auf dich');
      more.innerHTML = s.id === 'ja' ? `<div class="tr-box" data-at="70,64"><div class="tr-card"><b>${esc(crew[2]?.name || 'Eine Kraft')} möchte eine E‑Mail senden</b><em>„Gern am Dienstag um 10 Uhr. Viele Grüße“</em><div class="tr-yn"><button type="button" class="pri" data-ja="1">Erlauben</button><button type="button" data-ja="">Ablehnen</button></div></div><div class="tr-plan"><i></i><span>Montag bis Freitag, 8 Uhr: Postfach durchsehen</span></div></div>`
        : s.id === 'netz' ? '<div class="tr-lea" data-at="76,50"><i class="r1"></i><b></b></div><div class="tr-tag" data-at="24,80">Du</div><div class="tr-tag" data-at="76,80">Dein Kollege</div>' : s.id === 'ki' ? '<div class="tr-ki" data-at="50,23"></div>' : s.id === 'bereit' ? '<div class="tr-list" data-at="50,28"><ul class="tr-check"></ul></div>' : '';
      $('.tr-back').hidden = !n; $('.tr-next').classList.add('pri'); $('.tr-next').innerHTML = `${n === STEPS.length - 1 ? esc(o.last || 'Team zusammenstellen') : 'Weiter'}${ICON.go}`; $('.tr-skip').hidden = n >= STEPS.length - 2; el.querySelectorAll('.tr-nav button').forEach((b, i) => { b.classList.toggle('was', i < n); b.toggleAttribute('aria-current', i === n); });
      place(first); if (!calm.matches) $('.tr-say').animate([{ opacity: 0, translate: '0 14px' }, { opacity: 1, translate: '0 0' }], { duration: 460, easing: 'cubic-bezier(.2,.8,.2,1)' }); if (s.id === 'netz') net(); if (s.id === 'ki') ki(); if (s.id === 'bereit') { check(); timer = setInterval(check, 3000); }
    }
    const ueber = () => { const k = STEPS.findIndex((s) => s.id === 'ki'); if (n < k && !Anschluss.verbunden()) show(k); else finish(); }; // Überspringen führt höchstens bis zu dem einen Schritt, ohne den nichts arbeitet
    const next = () => (n === STEPS.length - 1 ? finish() : show(n + 1)), finish = () => { close(); done(); };
    el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; const d = b.dataset; if (b.matches('.tr-next')) next(); else if (b.matches('.tr-back')) show(n - 1); else if (b.matches('.tr-skip')) ueber(); else if (d.n) show(+d.n); else if (d.t) task(+d.t); else if (d.hand) hand(); else if ('ja' in d) answer(!!d.ja); else if (d.do === 'ki') show(STEPS.findIndex((s) => s.id === 'ki')); else if (d.do) Promise.resolve(o.act(d.do)).then(() => !gone && check()); });
    // Ziehen: die Karte hängt am Zeiger und federt zurück
    P[0]?.addEventListener('pointerdown', (e) => {
      if (id() !== 'weiter' || e.button) return; e.preventDefault(); const p = P[0]; p.setPointerCapture(e.pointerId); p.classList.add('drag'); const x = e.clientX, y = e.clientY, over = (m) => { const r = P[1].querySelector('span').getBoundingClientRect(), a = p.querySelector('span').getBoundingClientRect(); return Math.hypot(m.clientX - r.x - r.width / 2, m.clientY - r.y - r.height / 2) < r.width * .75 || Math.hypot(a.x + a.width / 2 - r.x - r.width / 2, a.y + a.height / 2 - r.y - r.height / 2) < r.width * .75; };
      const mv = (m) => { p.style.setProperty('--dx', `${m.clientX - x}px`); p.style.setProperty('--dy', `${m.clientY - y}px`); P[1].classList.toggle('aim', over(m)); }, up = (m) => { p.removeEventListener('pointermove', mv); p.removeEventListener('pointerup', up); p.removeEventListener('pointercancel', up); const hit = m.type === 'pointerup' && over(m); p.classList.remove('drag'); P[1].classList.remove('aim'); p.style.setProperty('--dx', '0px'); p.style.setProperty('--dy', '0px'); if (hit) hand(); };
      p.addEventListener('pointermove', mv); p.addEventListener('pointerup', up); p.addEventListener('pointercancel', up);
    });
    const ro = new ResizeObserver(() => { el.classList.add('still'); place(); clearTimeout(ro.t); ro.t = setTimeout(() => el.classList.remove('still'), 120); }); O = { el, next, back: () => n && show(n - 1), finish, ueber, show, step: () => id(), check, end: () => { gone = true; run++; clearInterval(timer); kv?.end(); ro.disconnect(); el.remove(); } };
    show(0, true); requestAnimationFrame(() => requestAnimationFrame(() => { if (!gone) { el.classList.add('da'); ro.observe(st); } })); $('.tr-next').focus({ focusVisible: false }); return O;
  }
  function close() { O?.end(); O = null; }
  const covered = () => !!document.querySelector('#team .tm-modal:not([hidden]), #team .tm-term:not([hidden])');
  addEventListener('keydown', (e) => {
    if (!O || covered()) return; if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA)$/.test(e.target?.tagName)) return; e.stopImmediatePropagation(); if (e.key === 'ArrowRight') O.next(); else if (e.key === 'ArrowLeft') O.back(); else if (e.key === 'Escape') O.ueber(); else return; e.preventDefault();
  }, true);
  return { open, close, get now() { return O; } };
})();
