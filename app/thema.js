// termdeck – gewähltes Design. Läuft vor dem ersten Bild, damit beim Start nichts umspringt.
// Die Farben kommen fertig umgefärbt aus themen.js; „Graphit“ sind die Stilvorlagen, wie sie sind
'use strict';
window.thema = (() => {
  const LIST = deck.themes(), KEY = 'termdeck.design', H = document.documentElement, find = (id) => LIST.find((t) => t.id === id) || LIST[0]; let now = LIST[0];
  function apply(id) {
    now = find(id); const l = deck.themeCss(now.id), old = document.querySelectorAll('style[data-thema]'), links = [...document.querySelectorAll('link[rel=stylesheet]')].filter((x) => !/xterm/.test(x.href));
    for (const x of l) { const s = document.createElement('style'); s.dataset.thema = now.id; s.textContent = x; document.head.append(s); }
    for (const x of links) if (x.sheet) x.sheet.disabled = l.length > 0; old.forEach((s) => s.remove()); H.dataset.thema = now.id;
  }
  if (localStorage.getItem(KEY)) apply(localStorage.getItem(KEY)); else H.dataset.thema = now.id;
  addEventListener('storage', (e) => { if (e.key === KEY) apply(e.newValue); }); // gelöste Fenster ziehen mit
  return { LIST, get now() { return now; }, find, set(id) { localStorage.setItem(KEY, find(id).id); apply(id); } };
})();
