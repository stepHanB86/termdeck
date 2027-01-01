// TARVI – die Designs. Eine Quelle für Rechner und Handy: Neutrale Farben bekommen den Ton der Richtung,
// Zustands- und Abteilungsfarben bleiben unangetastet. „Graphit“ ist das Ausgangsdesign und ändert nichts.
// Nach Änderungen hier „node themen.js“ ausführen: Das schreibt die Farben für die Handy-App neu (test/unit.js achtet darauf)
'use strict';
const fs = require('fs'), path = require('./pfad.js');
const lin = (x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4), gam = (x) => (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055);
function toLch(h) { const [r, g, b] = [1, 3, 5].map((i) => lin(parseInt(h.slice(i, i + 2), 16) / 255)), l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b), a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, q = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s; return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(a, q)]; }
function toHex([L, C, H]) { const a = C * Math.cos(H * Math.PI / 180), b = C * Math.sin(H * Math.PI / 180), l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3; return '#' + [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map((x) => Math.round(255 * Math.min(1, Math.max(0, gam(Math.max(0, x))))).toString(16).padStart(2, '0')).join(''); }

// Farbpaare immer [hell, dunkel]. grund: Verlauf der Fläche von oben nach unten, metall: Material der Zentrale, streif: Randlicht darauf
// kern: womit die Zentrale beginnt, solange nichts anderes gewählt ist. plasma: die beiden Farben für Plasma und Partikel, innen und außen
const KERNE = [
  { id: 'flach', name: 'Flach', note: 'ein ruhiger Kreis' },
  { id: 'klassisch', name: 'Klassisch', note: 'passend zu *' },
  { id: 'plasma', name: 'Plasma', note: 'Lichtbögen im Glas' },
  { id: 'schwarm', name: 'Partikel', note: 'Teilchen in Strömung' },
];
const LIST = [
  { id: 'graphit', kern: 'klassisch', plasma: [[0.84, 0.90, 1], [0.50, 0.57, 0.70]], form: 'kreisel', name: 'Graphit', note: 'neutral und ruhig', grund: [['#caced5', '#caced5', '#caced5'], ['#1a1d22', '#1a1d22', '#1a1d22']], karte: ['#dfe2e7', '#262a31'], dim: ['#414954', '#a9b0bb'], metall: [[0.93, 0.81, 0.63], [0.60, 0.62, 0.66]], kugel: ['#99a2b1', '#6d7686'] },
  { id: 'petrol', kern: 'klassisch', plasma: [[1, 0.66, 0.38], [0.93, 0.33, 0.22]], form: 'kupfer', name: 'Petrol', note: 'mit warmem Kupfer', ton: [150, 205], satt: [0.008, 0.019], auf: 0.018, ab: 0, grund: [['#dfe1da', '#dadcd5', '#cdd1cb'], ['#2c3c40', '#223033', '#182427']], karte: ['#e8e9e3', '#2c3b3e'], dim: ['#33403f', '#b4c0c0'], metall: [[0.80, 0.40, 0.27], [0.76, 0.36, 0.24]], streif: 0.12, kugel: ['#b5623f', '#a95532'] },
  { id: 'instrument', kern: 'schwarm', plasma: [[0.72, 0.9, 1], [0.38, 0.62, 0.95]], form: 'gitter', name: 'Instrument', note: 'kühl und präzise', ton: [250, 250], satt: [0.004, 0.004], auf: 0.004, ab: 0.008, grund: [['#dfe2e6', '#d3d7dc', '#c6cad0'], ['#30343a', '#25282d', '#1c1e22']], karte: ['#e2e5e9', '#2c2f35'], feld: '#c5cbd4', dim: ['#3a3f47', '#adb1b8'], metall: [[0.80, 0.82, 0.86], [0.66, 0.67, 0.70]], kugel: ['#a9adb5', '#868a92'] },
  { id: 'werkbank', kern: 'klassisch', plasma: [[1, 0.7, 0.34], [1, 0.3, 0.1]], form: 'iris', name: 'Werkbank', note: 'warm, dunkler Stahl', ton: [82, 70], satt: [0.013, 0.010], auf: 0.012, ab: 0.006, grund: [['#e2dcd0', '#d9d3c7', '#cbc4b6'], ['#3a342d', '#2d2924', '#231f1b']], karte: ['#e6e1d7', '#37322c'], dim: ['#3f3a31', '#bab3a8'], metall: [[0.50, 0.52, 0.56], [0.42, 0.45, 0.50]], kugel: ['#747b87', '#59616e'] },
  { id: 'klarglas', kern: 'plasma', plasma: [[0.45, 0.8, 1], [0.48, 0.45, 1]], form: 'glas', name: 'Klarglas', note: 'blau und leicht', ton: [262, 268], satt: [0.012, 0.026], auf: 0.02, ab: 0, grund: [['#e3e7f2', '#d3d9e8', '#c1c8da'], ['#3a4468', '#252c43', '#1a1f31']], karte: ['#e9edf7', '#2e3650'], feld: '#c9d1e6', glas: ['#ffffff80', '#ffffff14'], dim: ['#363d52', '#bcc3d8'], metall: [[0.88, 0.90, 0.96], [0.74, 0.77, 0.84]], kugel: ['#b3bbd0', '#8e97b0'] },
  { id: 'schlicht', kern: 'flach', plasma: [[0.8, 0.86, 0.95], [0.5, 0.6, 0.8]], form: 'schlicht', name: 'Schlicht', note: 'nur das Nötigste, ohne Bilder', ton: [260, 260], satt: [0.002, 0.003], auf: 0, ab: 0, flach: true, grund: [['#fbfbfc', '#fbfbfc', '#fbfbfc'], ['#121315', '#121315', '#121315']], karte: ['#ffffff', '#1a1b1e'], feld: '#eceef1', dim: ['#4a4f58', '#adb2bb'], metall: [[0.9, 0.9, 0.9], [0.6, 0.6, 0.6]], kugel: ['#ffffff', '#1c1d20'] },
];
const get = (id) => LIST.find((t) => t.id === id) || LIST[0];
function tint(t, hex) {
  const x = hex.toLowerCase(), alpha = x.slice(7); if (!t.ton) return hex; const [L, C] = toLch(x.slice(0, 7)); if (C > 0.03 || L > 0.985 || L < 0.12) return hex;
  if (t.flach) return toHex([L > 0.74 && L < 0.93 ? 1 - (1 - L) * 0.42 : L < 0.36 ? L * 0.84 : L, Math.min(C, 0.004), 260]) + alpha; // Schlicht: Hell fast weiß, Dunkel fast schwarz
  const n = L < 0.55 ? 1 : 0, l = L + (n && L > 0.2 && L < 0.42 ? t.auf : 0) - (n && L <= 0.2 ? t.ab : 0); return toHex([l, Math.max(t.id === 'instrument' ? C * 0.35 : 0, t.satt[n] * (L > 0.88 ? 0.45 : 1)), t.ton[n]]) + alpha;
}
const ld = ([a, b]) => `light-dark(${a}, ${b})`;

// ---------- Rechner ----------
const GRAIN = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2'/%3E%3CfeColorMatrix values='0 0 0 0 .5 0 0 0 0 .5 0 0 0 0 .5 0 0 0 .05 0'/%3E%3C/filter%3E%3Crect width='160' height='160' filter='url(%23n)'/%3E%3C/svg%3E")`; // feines Korn, damit Verläufe keine Streifen zeigen
function extra(t) {
  const g = (i) => ld([t.grund[0][i], t.grund[1][i]]), k = ld(t.glas || t.karte), dim = ld(t.dim), T = '#team#team', TT = '#team#team#team', both = (s) => `${T}${s}, body.light ${T}${s}`;
  let c = `:root { --u-dim: ${dim}; } ${TT} { --dim: ${dim}; }
${both('')} { background: ${g(2)}; }
${both(' .tm-stage')} { background: ${GRAIN}, radial-gradient(1150px 700px at 50% 60px, ${g(0)} 0, ${g(1)} 46%, ${g(2)} 100%) ${g(2)}; }
${TT} .card, ${TT} .need { background-image: none; background-color: ${k}; }
${TT} .card { border-color: light-dark(#0000001a, #ffffff12); box-shadow: inset 0 1px 0 light-dark(#ffffffa0, #ffffff1c), 0 1px 2px light-dark(#0000001f, #00000040), 0 14px 30px -18px light-dark(#0000004d, #000000b0); }
${TT} .card.s-waiting { background-color: light-dark(color-mix(in srgb, #e6bf6a 24%, ${t.karte[0]}), ${(t.glas || t.karte)[1]}); border-color: color-mix(in srgb, light-dark(#a8751d, #e0af68) 62%, transparent); }
${TT} .card.sel { border-color: light-dark(#00000059, #ffffff66); box-shadow: inset 0 1px 0 light-dark(#fff, #ffffff8c), 0 18px 38px -18px light-dark(#00000059, #000000cc); }
${TT} .tools button:not([data-a*=stop], [data-a*=halt]), ${TT} .nd-h i, ${TT} .orb-box :is(i, span, small, p, em):not(.tm-orb *) { color: ${dim}; }
${both(' .tm-side')} { border-left: 1px solid light-dark(#0000001a, #ffffff12); }
`;
  if (t.id === 'petrol') c += `${both(' .tm-side')} { background: light-dark(#d2d6d0, #1f2b2e); }\n`;
  if (t.id === 'werkbank') c += `${both(' .tm-stage')} { background: ${GRAIN}, linear-gradient(104deg, light-dark(#efe5d2, #403830) 0, ${g(1)} 42%, ${g(2)} 100%); } \n`;
  if (t.id === 'instrument') c += `${TT} .card { box-shadow: inset 0 1px 0 light-dark(#fff, #ffffff26), 0 0 0 .5px light-dark(#0003, #0008); }
${T} .tm-orb { position: relative; } ${T} .tm-orb::before, ${T} .tm-orb::after { content: ''; position: absolute; inset: -9px; border-radius: 50%; pointer-events: none; background: repeating-conic-gradient(light-dark(#14181eb0, #eceef2a8) 0 .32deg, transparent .32deg 3deg); -webkit-mask: radial-gradient(closest-side, transparent 95.5%, #000 96%); } ${T} .tm-orb::before { background: repeating-conic-gradient(light-dark(#14181e, #eceef2) 0 .6deg, transparent .6deg 30deg); -webkit-mask: radial-gradient(closest-side, transparent 92%, #000 92.5%); }
${T} .orb-st { margin-bottom: 22px; } body.light ${T} .tm-side { background: #cbd0d7; }\n`; // die Skala steht 9 Pixel über, der Text braucht Abstand dazu
  if (t.id === 'klarglas') c += `${both('')} { background: radial-gradient(900px 620px at 18% 8%, light-dark(#cfd8f2, #3c4a7c) 0, transparent 70%), radial-gradient(1000px 700px at 88% 92%, light-dark(#cdd3ec, #333c69) 0, transparent 70%), ${g(2)}; }
${both(' .tm-stage')} { background: ${GRAIN}; } ${T} .tm-side.tm-side { background: light-dark(#ffffff66, #ffffff0d); } ${TT} .card { border-color: light-dark(#ffffffb0, #ffffff1f); }
body.light.team-mode #bar#bar { background: #b9c3dc; } body.light ${T} .cmd-row { background: #dfe5f4f7; }\n`;
  if (t.flach) c = c.replaceAll(GRAIN + ', ', '');
  return c;
}
const FORMEN = () => fs.readFileSync(path.join(__dirname, 'app', 'formen.css'), 'utf8'), done = new Map();
// Die Stilvorlagen des Rechners, umgefärbt. Es gibt sie nur einmal: Jede Änderung an app/*.css gilt sofort für alle Designs
function css(id) {
  const t = get(id); if (!t.ton) return []; if (!done.has(id)) done.set(id, [...['style', 'team', 'ui', 'start', 'phone', 'social', 'social-bild', 'chronik', 'aufgaben', 'buero', 'buero-app'].map((f) => fs.readFileSync(path.join(__dirname, ...(/^(phone|social|buero$)/.test(f) ? ['raum', 'web'] : ['app']), f + '.css'), 'utf8').replace(/#(?:[0-9a-f]{8}|[0-9a-f]{6})\b/gi, (m) => tint(t, m))), extra(t), FORMEN()]); return done.get(id);
}
// Der Bereich „Meeting“ ist eine eigene Seite: dieselben Farben, und hell oder dunkel wie im übrigen Fenster statt nach dem System
function raum(id, hell, src) {
  const t = get(id), g = (i) => ld([t.grund[0][i], t.grund[1][i]]), k = 'room ' + t.id; if (!done.has(k)) done.set(k, src.replace(/#(?:[0-9a-f]{8}|[0-9a-f]{6})\b/gi, (m) => tint(t, m)));
  return `${done.get(k)}\n:root { color-scheme: ${hell ? 'light' : 'dark'}; --bg: ${g(2)}; --panel: ${ld(t.karte)}; --dim: ${ld(t.dim)}; }\n${t.ton && !t.flach ? `body:not(.in-meet) { background: ${GRAIN}, radial-gradient(1150px 700px at 50% 60px, ${g(0)} 0, ${g(1)} 46%, ${g(2)} 100%) ${g(2)}; }\n` : ''}`;
}
const grundton = (id, hell) => get(id).grund[hell ? 0 : 1][2];
const list = () => LIST.map(({ id, kern, plasma, form, name, note, grund, karte, dim, metall, streif, kugel }) => ({ id, kern, plasma, form, name, note, grund, karte, dim, metall, streif, kugel }));

// ---------- Handy ----------
const BASE = { btn: ['#eceef1', '#373b43'], press: ['#d3d7dd', '#444952'], well: ['#bbc0c8', '#15171b'], full: ['#20252d', '#e6e8ec'], ink: ['#12151a', '#f3f5f7'] };
function phoneVars(t) { const v = Object.fromEntries(Object.entries(BASE).map(([k, p]) => [k, p.map((x, i) => (!i && k === 'well' && t.feld) || tint(t, x))])), g = t.grund; return { bg: [g[0][2], g[1][2]], oben: t.ton ? [g[0][1], g[1][1]] : [g[0][2], g[1][2]], panel: t.karte, ...v, dim: t.dim, m: t.kugel }; }
const phone = () => ({
  'themen.css': `/* Aus themen.js erzeugt, nicht von Hand ändern */\n${LIST.map((t) => `${t.ton ? '' : ':root, '}[data-thema=${t.id}] { ${Object.entries(phoneVars(t)).map(([k, p]) => `--${k}: ${ld(p)};`).join(' ')} }`).join('\n')}\n`,
  'themen.js': `// Aus themen.js erzeugt, nicht von Hand ändern\nwindow.THEMEN = ${JSON.stringify(LIST.map((t) => ({ id: t.id, kern: t.kern, plasma: t.plasma, form: t.form, name: t.name, note: t.note, oben: phoneVars(t).oben, metall: t.metall, streif: t.streif })))};\nwindow.KERNE = ${JSON.stringify(KERNE)};\n`,
});
module.exports = { list, css, raum, grundton, tint, phone, phoneVars, LIST, KERNE };
if (require.main === module) for (const [f, t] of Object.entries(phone())) fs.writeFileSync(path.join(__dirname, 'raum', 'web', 'handy', f), t);
