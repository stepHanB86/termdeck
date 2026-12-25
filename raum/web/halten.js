// Gedrückt halten statt Nachfrage: für alles, was sich nicht zurückholen lässt. Am Knopf genügt data-hold="Beschriftung".
// Maus, Finger, Leertaste und Enter halten gleich; loslassen bricht ab. Hilfstechnik löst nur einen Klick aus, dort wird einmal nachgefragt.
(() => {
  const MS = 800, of = (e) => e.target.closest?.('[data-hold]:not(:disabled)'), key = (e) => e.key === ' ' || e.key === 'Enter'; let b = null, timer = 0, real = 0;
  const say = (x, t, ms) => { x.style.minWidth = x.offsetWidth + 'px'; clearTimeout(x._w); x._t ??= x.textContent; x.textContent = t; x._w = setTimeout(() => { x.textContent = x._t; x._t = undefined; x._sure = false; x.style.minWidth = ''; }, ms); };
  const start = (x) => { stop(); b = x; real = Date.now(); x.classList.add('halt-on'); timer = setTimeout(() => { timer = 0; b = null; x.classList.remove('halt-on'); if (x.isConnected) { x._go = true; x.click(); } }, MS); };
  function stop(hint) { if (!timer) return; clearTimeout(timer); timer = 0; const x = b; b = null; real = Date.now(); x.classList.remove('halt-on'); if (hint && x.isConnected) say(x, 'Gedrückt halten', 1800); }
  addEventListener('pointerdown', (e) => { const x = of(e); if (x && e.button === 0) start(x); }, true);
  addEventListener('pointerup', () => { if (timer) stop(true); else if (b === null) real = Date.now(); }, true); addEventListener('pointercancel', () => stop(), true); addEventListener('blur', (e) => { if (e.target === window || e.target === b) stop(); }, true);
  addEventListener('pointermove', (e) => { if (timer && e.pointerType !== 'touch' && of(e) !== b) stop(); }, true); addEventListener('contextmenu', (e) => { if (of(e)) e.preventDefault(); }, true);
  addEventListener('keydown', (e) => { const x = of(e); if (!x || !key(e)) return; e.preventDefault(); if (!e.repeat) start(x); }, true); addEventListener('keyup', (e) => { if (!of(e) || !key(e)) return; e.preventDefault(); stop(true); }, true);
  addEventListener('click', (e) => { const x = of(e); if (!x) return; if (x._go) { x._go = false; return; } if (e.detail === 0 && Date.now() - real > 400 && x._sure) { x._sure = false; return; } e.preventDefault(); e.stopImmediatePropagation(); if (e.detail === 0 && Date.now() - real > 400) { x._sure = true; say(x, 'Zum Bestätigen noch einmal', 6000); } }, true);
})();
