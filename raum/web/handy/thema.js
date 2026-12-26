// TermDeck am Handy – Design. Läuft vor dem ersten Bild. Ohne eigene Wahl folgt das Design dem Rechner, hell und dunkel dem Gerät
'use strict';
window.Thema = (() => {
  const H = document.documentElement, dark = matchMedia('(prefers-color-scheme: dark)'), get = (k) => { try { return JSON.parse(localStorage.getItem('td-' + k)); } catch { return null; } }, keep = (k, v) => { try { v ? localStorage.setItem('td-' + k, JSON.stringify(v)) : localStorage.removeItem('td-' + k); } catch {} }, subs = [];
  const T = { get now() { return THEMEN.find((t) => t.id === (get('design') || get('rechner'))) || THEMEN[0]; }, get own() { return !!get('design'); }, get mode() { const m = get('modus'); return m === 'hell' || m === 'dunkel' ? m : ''; }, get day() { return T.mode ? T.mode === 'hell' : !dark.matches; }, design(id) { keep('design', id); apply(); }, folge(id) { if (id && id !== get('rechner')) { keep('rechner', id); if (!get('design')) apply(); } }, modus(m) { keep('modus', m); apply(); }, on: (f) => subs.push(f) };
  // Die Statusleiste des Handys bekommt die Farbe der Kopfzeile
  function apply() { H.dataset.thema = T.now.id; H.style.colorScheme = T.mode === 'hell' ? 'light' : T.mode === 'dunkel' ? 'dark' : ''; document.querySelectorAll('meta[name=theme-color]').forEach((m) => { m.content = T.now.oben[T.mode ? (T.day ? 0 : 1) : /dark/.test(m.media) ? 1 : 0]; }); const c = document.querySelector('meta[name=color-scheme]'); if (c) c.content = T.mode ? (T.day ? 'light' : 'dark') : 'light dark'; subs.forEach((f) => f()); }
  dark.addEventListener('change', () => subs.forEach((f) => f())); apply(); return T;
})();
