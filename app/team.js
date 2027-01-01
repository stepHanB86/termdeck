// TARVI – Team-Ansicht: Zentrale, Abteilungen, Mitarbeiter, Aufgaben, Sprache
'use strict';
(() => {
  if (SINGLE) return;
  const root = document.getElementById('team');
  const $ = (s, el = root) => el.querySelector(s);
  const T = { state: null, sel: null, tab: 'zentrale', chat: [], files: {}, brief: null, steps: null, open: [], busy: false, live: '', detail: null, screen: null, filter: null, reportOpen: null, mt: null, showDone: false };
  const me = () => (localStorage.getItem('termdeck.name.me') || '').trim();
  const call = async (op, args) => { const r = await deck.team(op, args); if (r?.error) flash(r.error); return r; };
  const agent = (k) => T.state?.agents.find((a) => a.key === k);
  const ALL = TeamIntent.ALL, nowIn = (name, id) => (id === ALL.id ? `${name} ist jetzt für alle Abteilungen da` : `${name} gehört jetzt zu ${label(deptOf(id))}`); // für alle da, keiner Abteilung zugeordnet
  const deptOf = (id) => (id === ALL.id ? ALL : T.state?.depts.find((d) => d.id === id));
  const topDepts = () => T.state.depts.filter((d) => !d.parent || !deptOf(d.parent)), kidsOf = (id) => T.state.depts.filter((d) => d.parent === id);
  // Der ganze Baum in Reihenfolge, n = Ebene. In Auswahllisten stehen Bereiche eingerückt unter ihrer Abteilung
  const tree = (id = null, n = 0) => (id ? kidsOf(id) : topDepts()).flatMap((d) => [{ d, n }, ...tree(d.id, n + 1)]), upOf = (id) => TeamIntent.chain(deptOf(id), T.state.depts), label = (d) => TeamIntent.deptLabel(d, T.state.depts), inside = (id, root) => upOf(id).some((x) => x.id === root), LEVELS = 4;
  const folded = new Set(JSON.parse(localStorage.getItem('termdeck.fold') || '[]')); // eingeklappte Bereiche
  const deptOpts = (cur) => tree().map(({ d, n }) => `<option value="${esc(d.id)}"${d.id === cur ? ' selected' : ''}>${'\u2003'.repeat(n)}${esc(d.name)}</option>`).join('');
  const homeOpts = (cur) => `<option value="*"${cur === ALL.id ? ' selected' : ''}>${ALL.name}</option>${deptOpts(cur)}`;
  const cut = (s, n) => { s = String(s || ''); return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s; };
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  let drag = null;
  // ---------- Bausteine ----------
  const P = { more: 'M5 12h.01M12 12h.01M19 12h.01', up: 'M12 19V6M6 11l6-6 6 6', chev: 'M6 9.5l6 6 6-6', next: 'M9.5 6l6 6-6 6', down: 'M12 5v13M6 13l6 6 6-6', phone: 'M6 3h3l2 5-2.500 1.500a11 11 0 0 0 6 6L16 13l5 2v3a3 3 0 0 1-3 3A15 15 0 0 1 3 6a3 3 0 0 1 3-3z', hide: 'M5 5l7 7-7 7M12 5l7 7-7 7', move: 'M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3', book: 'M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 19V5M19 19v2H6M8.5 7.5h6.5', moon: 'M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z', sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2.500M12 19.500V22M2 12h2.500M19.500 12H22M5 5l1.700 1.700M17.300 17.300L19 19M19 5l-1.700 1.700M6.700 17.300L5 19',
    edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4', dir: 'M3.5 6.5h6l2 2.5h9v9.5h-17z', read: 'M5 4h9l5 5v11H5zM14 4v5h5M8 13h8M8 17h5', run: 'M5 7l5 5-5 5M12 18h7', search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l4 4',
    web: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18', team: 'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2.5 19c0-4 11-4 11 0M16 11a2.5 2.5 0 1 0 0-5M16 14.5c3 0 5.5 1.5 5.5 4.5',
    ask: 'M9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 2M12 17.5v.5M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', plan: 'M5 6l1.5 1.5L9 5M5 12l1.5 1.5L9 11M5 18l1.5 1.5L9 17M12 6h7M12 12h7M12 18h7', say: 'M4 5h16v11H10l-5 4v-4H4z',
    think: 'M6 12h.01M12 12h.01M18 12h.01', done: 'M5 12.5l4.5 4.5L19 7', stop: 'M7 7h10v10H7z', user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 20c0-5 16-5 16 0', tool: 'M14 6a4 4 0 0 0-5 5l-5 5 3 3 5-5a4 4 0 0 0 5-5l-2.5 2.5-2.5-.5-.5-2.5z',
    micoff: 'M9 9v2a3 3 0 0 0 4.6 2.5M15 11V5a3 3 0 0 0-5.7-1.3M5.5 11a6.5 6.5 0 0 0 10.4 5.2M18.5 11a6.5 6.5 0 0 1-.6 2.7M12 17.5V21M9 21h6M4 4l16 16', dots: 'M6 12h.01M12 12h.01M18 12h.01',
    call: 'M6.5 3.5h3l1.5 4-2 1.6a12 12 0 0 0 5.9 5.9l1.6-2 4 1.5v3a2 2 0 0 1-2.2 2A17 17 0 0 1 4.5 5.700a2 2 0 0 1 2-2.200z', chat: 'M4 20l1.300-4A8 8 0 1 1 8.500 19z',
    mic: 'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M9 21h6', send: 'M5 12h14M13 6l6 6-6 6', plus: 'M12 5v14M5 12h14', x: 'M6 6l12 12M18 6L6 18', back: 'M14 6l-6 6 6 6', term: 'M3 5h18v14H3zM7 10l3 2.5L7 15M12.5 15h4',
    server: 'M4 5h16v6H4zM4 13h16v6H4zM8 8h.01M8 16h.01M12 8h5M12 16h5', open: 'M13 5h6v6M19 5l-9 9M10 6H5v13h13v-5',
    give: 'M4 8h12l-3-3M20 16H8l3 3', live: 'M4 10v4M8 7v10M12 4v16M16 7v10M20 10v4', micoff: 'M9 5a3 3 0 0 1 6 0v5M15 13.500A3 3 0 0 1 9 12V9M5.500 11.500a6.500 6.500 0 0 0 10.500 5M18.500 11.500a6.500 6.500 0 0 1-.5 2.500M12 18v3M4 4l16 16', vol: 'M4 10v4h4l5 4V6L8 10zM16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11', mute: 'M4 10v4h4l5 4V6L8 10zM16.5 9a4 4 0 0 1 .7 5M19 6.5a8 8 0 0 1 .6 10M4 4l16 16', gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5', home: 'M4 11l8-7 8 7v9H4z', pen: 'M4 20h4L19 9l-4-4L4 16z', copy: 'M9 9h10v11H9zM5 15V4h10', clip: 'M8 12.5l6-6a3 3 0 0 1 4.3 4.3l-8 8a5 5 0 0 1-7-7l7.5-7.5', duo: 'M4 13a8 8 0 0 1 16 0M4 13v4a2 2 0 0 0 4 0v-3a2 2 0 0 0-4 0M20 13v4a2 2 0 0 1-4 0v-3a2 2 0 0 1 4 0', voice: 'M4 10v4M8 6v12M12 9v6M16 4v16M20 10v4', play: 'M8 5.5v13l10-6.5z', wide: 'M9 6l-6 6 6 6M15 6l6 6-6 6', clock: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8v4.5l3 1.5', out: 'M10 5H5v14h5M14 8l4 4-4 4M18 12H9', trash: 'M5 7h14M9 7V4.5h6V7M7 7l1 13h8l1-13',
  };
  const ic = (n, c = '') => `<svg class="i ${c}" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n] || P.tool}"/></svg>`;
  const hash = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
  // Gesicht: aus dem Namen abgeleitet, Augen zeigen den Zustand
  function robot(name) {
    const h = hash(name), r = [15, 11, 18, 13][h % 4], ear = (h >>> 3) % 4, eye = (h >>> 6) % 3, tilt = ((h >>> 9) % 5) - 2;
    const ears = ['<path d="M24 7V3M24 3.5h.01" class="f-line"/><circle cx="24" cy="3" r="2" class="f-acc"/>', '<rect x="2.5" y="20" width="4" height="10" rx="2" class="f-acc"/><rect x="41.5" y="20" width="4" height="10" rx="2" class="f-acc"/>', '<path d="M12 9l-4-5M36 9l4-5" class="f-line"/>', '<path d="M14 7.5h20" class="f-line" stroke-width="3"/>'][ear];
    const e = (x) => [`<rect x="${x - 2.4}" y="20.5" width="4.8" height="7.5" rx="2.4"/>`, `<circle cx="${x}" cy="24.2" r="3.2"/>`, `<rect x="${x - 3.4}" y="21.7" width="6.8" height="5" rx="2.5"/>`][eye];
    return `<svg viewBox="0 0 48 48">${ears}<rect x="6" y="7" width="36" height="35" rx="${r}" class="f-head"/><rect x="11" y="15" width="26" height="18" rx="${Math.min(9, r)}" class="f-visor" transform="rotate(${tilt} 24 24)"/><g class="f-eyes">${e(18.5)}${e(29.5)}</g></svg>`;
  }
  // Symbole zur Auswahl
  const SYM = { rakete: 'M12 3c4 2.500 5 7 4 12H8C7 10 8 5.500 12 3zM12 8.500v.01M8 12l-3 4 3 .5M16 12l3 4-3 .5M10 18l2 3 2-3', blitz: 'M13 3L5 14h6l-1 7 9-12h-6z', stern: 'M12 3.500l2.600 5.500 6 .8-4.400 4.200 1.100 6L12 17l-5.300 3 1.100-6L3.400 9.800l6-.8z', herz: 'M12 20C5 15.500 3.500 12 3.500 9a4.300 4.300 0 0 1 8.500-1.500A4.300 4.300 0 0 1 20.500 9c0 3-1.500 6.500-8.500 11z', kreuz: 'M9 4h6v5h5v6h-5v5H9v-5H4V9h5z', film: 'M4 5h16v14H4zM8 5v14M16 5v14M4 10h4M4 14h4M16 10h4M16 14h4', kamera: 'M4 8h4l2-3h4l2 3h4v11H4zM12 10a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7z', musik: 'M9 18V5l10-2v13M6.500 15.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5zM16.500 13.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z', code: 'M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16', schild: 'M12 3l8 3v6c0 5-3.500 7.500-8 9-4.500-1.500-8-4-8-9V6zM8.500 12l2.500 2.500 4.500-5', diagramm: 'M4 20h16M6 16v-4M11 16V6M16 16V9', welt: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18', atom: 'M12 11v2M12 7.500c5.500 0 9 2 9 4.500s-3.500 4.500-9 4.500-9-2-9-4.500 3.500-4.500 9-4.500zM8 9.800C10.800 5 14.200 2.800 16.400 4s1.700 5.400-1 10.200c-2.800 4.800-6.200 7-8.400 5.700s-1.700-5.300 1-10.100z', pinsel: 'M14 4l6 6-8 8c-2 2-7 2-8 2 0-1 0-6 2-8zM11 7l6 6', rechner: 'M6 3h12v18H6zM9 7h6M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01', buch: 'M4 5c3-1.500 6-1 8 1 2-2 5-2.500 8-1v14c-3-1.500-6-1-8 1-2-2-5-2.500-8-1zM12 6v14', brief: 'M3 6h18v12H3zM3 7l9 7 9-7', lupe: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l5 5', krone: 'M4 18h16M4 15L3 6l5 4 4-6 4 6 5-4-1 9z', auge: 'M2 12c5-8 15-8 20 0-5 8-15 8-20 0zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z', blatt: 'M5 19C4 9 10 4 20 4c0 10-5 16-15 15zM5 19l8-8', wuerfel: 'M12 3l8 4.500v9L12 21l-8-4.500v-9zM12 12l8-4.500M12 12v9M12 12L4 7.500', mikro: 'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5.500 11a6.500 6.500 0 0 0 13 0M12 17.500V21', werkzeug: 'M14 6a4 4 0 0 0-5 5l-5 5 3 3 5-5a4 4 0 0 0 5-5l-2.500 2.500-2.500-.5-.5-2.500z' };
  // Nach einer Umbenennung: was mitgezogen ist und welche Stellen einen Blick brauchen
  const renamedSay = (r) => { if (r?.ok && r.was) { if (r.open?.length) { T.chat.push({ who: 'z', t: Date.now(), text: `${r.was} heißt jetzt ${r.name}. ${r.n ? `${r.n} ${r.n === 1 ? 'Stelle ist' : 'Stellen sind'} angepasst. ` : ''}Hier war ich nicht sicher, ob dieselbe Kraft gemeint ist, und habe nichts geändert:\n\n${r.open.map((x) => `- **${x.where}:** ${x.text}`).join('\n')}` }); drawSide(); } else flash(`${r.was} heißt jetzt ${r.name}. ${r.n ? `${r.n} ${r.n === 1 ? 'Stelle' : 'Stellen'} angepasst.` : 'Kein Text war betroffen.'}`); } return r; };
  const aColor = (a) => a?.look?.color || deptOf(a?.dept)?.color || '#7aa2f7';
  let pics = {}, picsAsk = '';
  // Bilder einmal holen, nicht mit jedem Stand mitschicken
  function wantPic(id) { if (picsAsk === id) return; picsAsk = id; deck.team('pics').then((m) => { pics = m || {}; if (pics[id]) { for (const c of cards.values()) c.card._h = null; E.side._mode = null; E.need._h = null; draw(); } }); }
  // Avatar: Bild, Symbol oder Roboter (sein Gesicht kommt aus dem Namen, die Augen zeigen den Zustand)
  // Dasselbe Bild auch dann erkennen, wenn es neu gespeichert wurde: verglichen wird ein winziges Abbild, nicht die Datei
  const sigs = new Map(); async function bildSig(src) { if (sigs.has(src)) return sigs.get(src); let l = null; try { const i = new Image(); i.src = src; await i.decode(); const c = document.createElement('canvas'); c.width = c.height = 12; const x = c.getContext('2d', { willReadFrequently: true }), s = Math.min(i.naturalWidth, i.naturalHeight); x.imageSmoothingQuality = 'high'; x.drawImage(i, (i.naturalWidth - s) / 2, (i.naturalHeight - s) / 2, s, s, 0, 0, 12, 12); l = [...x.getImageData(0, 0, 12, 12).data].filter((_, k) => k % 4 < 3); } catch {} sigs.set(src, l); return l; }
  const alike = (a, b) => a === b || (!!a && !!b && a.reduce((n, v, i) => n + Math.abs(v - b[i]), 0) / a.length < 7);
  function face(a, state) {
    const l = a.look || {}, src = l.pic && (l.src || pics[l.pic]); if (l.pic && !src) wantPic(l.pic);
    return `<span class="face s-${state} ${src ? 'k-pic' : (l.icon && SYM[l.icon]) || (a.human && !l.robot) ? 'k-ico' : 'k-bot'}" style="--c:${aColor(a)}" aria-hidden="true">${src ? `<img src="${src}" alt="" draggable="false">` : l.icon && SYM[l.icon] ? `<svg viewBox="0 0 24 24" class="sym"><path d="${SYM[l.icon]}"/></svg>` : a.human && !l.robot ? `<b class="ini">${esc(a.name.split(/[\s-]+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase())}</b>` : robot(l.robot || a.name)}</span>`;
  }
  // Ring um den Avatar: Fortschritt im Plan oder laufende Arbeit
  const ring = (a) => { const p = a.todos ? Math.max(3, (a.todos.done / a.todos.all) * 100) : 0, run = a.state === 'working' || a.state === 'background'; return `<svg class="ring" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="30" class="r-base"/>${p ? `<circle cx="32" cy="32" r="30" pathLength="100" class="r-plan" stroke-dasharray="${p} 100"/>` : ''}${run ? '<circle cx="32" cy="32" r="30" pathLength="100" class="r-run" stroke-dasharray="16 84"/>' : ''}</svg>`; };
  const here = (a) => !!a && (!!a.ptyId || a.asleep || !!a.human || a.kind === 'claude'); // im TARVI, wach oder schlafend
  const NEU = 'Diese Nummer ist nicht gespeichert. Bitte vergleiche sie. Nach deinem Ja wird sie als Kontakt angelegt.';
  const hail = () => T.state?.settings.hail ?? 'Hey Boss'; // Anrede; leer = ohne
  const zn = () => T.state?.settings.name || '', die = () => zn() || 'Die Zentrale', der = () => zn() || 'der Zentrale';
  const STATE = { working: 'arbeitet', waiting: 'braucht dich', background: 'im Hintergrund', done: 'fertig', idle: 'frei', asleep: 'schläft' };
  // Bei Menschen heißt derselbe Zustand anders: Sie arbeiten nicht, sie sind dran
  const ago = (t) => { const d = new Date(t), n = Date.now(), m = Math.round((n - t) / 60000); return !t ? '' : m < 2 ? 'gerade eben' : m < 60 ? `vor ${m} min` : d.toDateString() === new Date(n).toDateString() ? `um ${hhmm(t)}` : d.toDateString() === new Date(n - 864e5).toDateString() ? `gestern ${hhmm(t)}` : `am ${d.toLocaleDateString('de-DE', { day: 'numeric', month: 'short' })}`; };
  // Anwesenheit statt Arbeitszustand: [Art, Text]. da = sitzt am Rechner, an = TARVI läuft, aber niemand davor, aus = nicht erreichbar
  const presence = (a) => { const d = a.human?.deck, n = a.human?.items?.length || 0; return !d ? ['', n ? (n === 1 ? '1 Auftrag offen' : `${n} Aufträge offen`) : ''] : !d.up ? ['aus', 'Keine Verbindung'] : !d.on ? ['aus', d.seen ? `Zuletzt da ${ago(d.seen)}` : 'Nicht erreichbar'] : d.away ? ['an', 'Nicht am Rechner'] : d.v >= 2 && !d.quiet ? ['da', 'Am Rechner'] : ['da', 'Online']; };
  const TICK = { wait: 'Wird geschickt, sobald die Verbindung steht', sent: 'Geschickt', got: 'Angekommen', read: 'Gelesen', fail: 'Nicht geschickt' };
  const stateText = (a) => (a.human ? { waiting: 'fragt dich', done: 'hat geantwortet' }[a.state] || presence(a)[1] : a.waking ? 'startet' : a.fresh && !['waiting', 'working', 'background'].includes(a.state) ? 'auf Abruf' : STATE[a.state]);
  const unsent = (a) => (a.human?.items || []).filter((x) => !x.sent).length;
  const TASK = { open: 'offen', queued: 'eingeplant', running: 'in Arbeit', review: 'Ergebnis da', done: 'erledigt' };
  const dur = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return s < 60 ? `${s} s` : s < 3600 ? `${Math.floor(s / 60)} min` : s < 86400 ? `${Math.floor(s / 3600)} h ${Math.floor(s / 60) % 60} min` : `${Math.floor(s / 86400)} T`; };
  const since = (t, pre = '') => (t ? `<time data-t="${t}" data-pre="${pre}"></time>` : ''); // Text füllt tickTimes(), damit sich das HTML nicht jede Sekunde ändert
  const tickTimes = () => { for (const el of root.querySelectorAll('time[data-t]')) { const v = el.dataset.pre + dur(Date.now() - el.dataset.t); if (el.textContent !== v) el.textContent = v; } };
  // Nur neu zeichnen, was sich geändert hat (Eingaben und Animationen bleiben erhalten)
  const put = (el, html) => { if (el && el._h !== html) { el._h = html; el.innerHTML = html; if (html.includes('<time')) tickTimes(); if (html.includes('class="qa')) fillQa(el); return true; } return false; };

  root.innerHTML = `
    <div class="tm-stage"><canvas class="tm-space" aria-hidden="true"></canvas>
      <div class="tm-scroll"><div class="tm-canvas">
        <svg class="tm-wires" aria-hidden="true"><g class="w-base"></g><g class="w-plan"></g><path class="w-cable" hidden/></svg>
        <header class="tm-top">
          <div class="tm-hello"></div>
          <div class="orb-box"><button class="orb-name" data-a="z-name" title="Namen ändern"><b>Zentrale</b>${ic('pen')}</button><span class="orb-st" role="status"><b></b><i></i></span><button class="tm-orb" data-a="talk" title="Mit der Zentrale sprechen (Leertaste)"><span class="orb-core" aria-hidden="true"><i></i><i></i><i></i></span><span class="lamps"></span><span class="orb-ic">${ic('mic')}</span></button></div>
          <div class="tm-need" aria-live="polite"></div>
        </header>
        <section class="tm-cross dept" data-dept="*" hidden><header class="all-head"></header><div class="d-body"></div></section><div class="tm-depts"></div><button class="d-new" data-a="dept-new">${ic('plus')}Neue Abteilung anlegen</button>
      </div></div>
      <form class="tm-cmd" autocomplete="off">
        <div class="cmd-top"><span class="cmd-state" role="status"></span><span class="meters" hidden><span>Du<i></i></span><span>Gegenüber<i></i></span></span></div>
        <div class="tm-cap" hidden></div><div class="chips"></div>
        <div class="live-bar" role="status" hidden></div><div class="meet-bar" hidden></div><div class="cmd-row"><button type="button" class="cmd-mic" data-a="talk" title="Einmal sprechen (Leertaste)">${ic('mic')}</button><button type="button" class="cmd-mic cmd-live" data-a="live" title="Live-Gespräch mit der Zentrale beginnen">${ic('live')}<span>Live</span></button><button type="button" class="cmd-mic cmd-duo" data-a="meeting">${ic('duo')}</button><button type="button" class="cmd-mic" data-a="attach" title="Datei anhängen">${ic('clip')}</button><textarea rows="1" class="cmd-in" placeholder="Sprich mit der Zentrale oder schreib ihr …" aria-label="Nachricht an die Zentrale"></textarea><button class="cmd-send" title="Senden (Enter)">${ic('send')}</button></div>
      </form>
    </div>
    <button class="side-show" data-a="side" title="Chat einblenden (Taste C)">${ic('say')}<span>Chat</span></button><aside class="tm-side"></aside>
    <section class="tm-you" role="dialog" aria-label="Für dich" hidden></section>
    <div class="tm-menu" role="menu" hidden></div>
    <div class="tm-modal" hidden></div>
    <div class="tm-term" hidden><div class="tt-box"><div class="tt-head"></div><div class="tt-body"></div></div></div>`;
  const E = { scroll: $('.tm-scroll'), canvas: $('.tm-canvas'), svg: $('.tm-wires'), hello: $('.tm-hello'), orb: $('.tm-orb'), need: $('.tm-need'), you: $('.tm-you'), depts: $('.tm-depts'), cross: $('.tm-cross'), cmd: $('.tm-cmd'), input: $('.cmd-in'), cmdState: $('.cmd-state'), meters: $('.meters'), lamps: $('.lamps'), side: $('.tm-side'), stage: $('.tm-stage'), space: $('.tm-space'), cap: $('.tm-cap'), menu: $('.tm-menu'), modal: $('.tm-modal'), term: $('.tm-term') };
  const btnTeam = document.getElementById('view-team'), btnTiles = document.getElementById('view-tiles'), badge = document.getElementById('team-badge');
  const isOn = () => document.body.classList.contains('team-mode');

  // ---------- Ansicht wechseln ----------
  function show(on) {
    if (on === isOn()) return;
    if (!on) closeTerm();
    document.body.classList.toggle('team-mode', on);
    root.hidden = !on; rootEl.inert = on; root.classList.toggle('opening', on); if (on) setTimeout(() => { root.classList.remove('opening'); wires(); }, 2300); if (on) V.boot(); // Tasten dürfen nie in ein unsichtbares Terminal gehen
    btnTeam.classList.toggle('on', on); btnTiles.classList.toggle('on', !on);
    localStorage.setItem('termdeck.view', on ? 'team' : 'tiles');
    if (on) { if (rec) stopVoice(false); setFocus(null); document.activeElement?.blur?.(); draw(); deck.zentraleWarm(me()); if (T.state?.settings.announce) deck.voicePrepare(); }
    else { V.stopAll(true); const p = panes.get(lastFocusedId) || panes.values().next().value; if (p) setFocus(p.id); }
  }
  btnTeam.onclick = () => show(true); btnTiles.onclick = () => show(false);
  for (const id of ['btn-balance']) document.getElementById(id).addEventListener('click', () => show(false));

  // ---------- Organigramm ----------
  const cards = new Map(), lanes = new Map();
  const order = (a, b) => ((a.ord ?? 1e6) - (b.ord ?? 1e6)) || (a.asleep - b.asleep) || ((a.ptyId || 1e9) - (b.ptyId || 1e9)) || a.key.localeCompare(b.key);
  const awake = (a) => a.state !== 'idle' && a.state !== 'asleep' || !!a.talk || !!a.human?.unread || !!a.human?.deck || a.subs.some((x) => x.status === 'working'), live = (a) => (a.human ? a.state === 'waiting' || a.state === 'done' || !!a.human.unread : awake(a)), busyFirst = (a, b) => live(b) - live(a) || order(a, b);
  // ---------- Oben rechts: alles, was auf dich wartet, mit den passenden Knöpfen ----------
  const optText = (o, perm) => { const l = o.label.replace(/\s*\((esc|shift\+tab|tab)\)\s*$/i, ''); if (!perm) return [l, '']; if (TeamIntent.noLike(l)) return ['Ablehnen', '']; if (/switch to auto/i.test(l)) return ['Erlauben und Automatik einschalten', 'Claude prüft Erlaubnisse ab dann selbst']; if (TeamIntent.always(l)) { const x = l.replace(/^(yes|ja),?\s*(and|und)?\s*/i, ''), m = /^don.?t ask again for (.+?)(?: commands?)?(?: in (\S+))?$/i.exec(x); return ['Immer erlauben', m ? `Nicht mehr fragen bei: ${m[1]}${m[2] ? ` in ${m[2].split('/').pop()}` : ''}` : /accept edits|all edits/i.test(x) ? 'Dateiänderungen in dieser Sitzung nicht mehr abfragen' : x.length > 14 ? x : '']; } return TeamIntent.yesLike(l) ? ['Erlauben', ''] : [l, '']; };
  const waitsNow = () => (T.state?.agents || []).filter((a) => !a.human && (a.waiting || a.question || a.trouble)).map((a) => { const w = a.waiting; return !w && !a.question ? { key: a.key, name: a.name, id: a.trouble.id, trouble: a.trouble, options: a.trouble.login ? [] : [{ n: 1, label: 'Ja, weitermachen' }, { n: 2, label: 'Nein' }], text: a.trouble.text } : w ? { key: a.key, name: a.name, id: w.id, perm: w.why === 'permission prompt', dlg: w.dlg, multi: (w.questions?.length || 0) > 1 || !!w.questions?.some((q) => q.multi), options: w.dlg?.review ? [{ n: 1, label: 'Ja, abschicken' }, { n: 2, label: 'Nein, abbrechen' }] : w.options || [], text: w.questions?.[0]?.q || w.text } : { key: a.key, name: a.name, id: 'f' + a.question.at, q: a.question, options: a.question.yes ? [{ n: 1, label: 'Ja' }, { n: 2, label: 'Nein' }] : a.question.need ? [{ n: 1, label: 'Ja, erledigt' }, { n: 2, label: 'Nein' }] : (a.question.opts || []).map((label, i) => ({ n: i + 1, label })), text: a.question.text }; }).concat((T.state?.holds || []).filter((h, i, l) => l.findIndex((x) => x.key === h.key) === i && !T.state.agents.some((a) => a.key === h.key && (a.waiting || a.question || a.trouble))).map((h) => ({ key: h.key, name: h.by, id: h.id, hold: h, options: [{ n: 1, label: 'Ja, weitergeben' }, { n: 2, label: 'Nein' }], text: `${h.by} möchte ${h.name} ${h.kind === 'order' ? 'einen Auftrag geben' : 'etwas fragen'}: ${h.text}` })));
  // Antwort auf eine Frage: überall dieselben Knöpfe. Nein und Ja nebeneinander, alles andere klein darunter
  // Kurze Bestätigung mit „Rückgängig“, solange noch nichts hinausging
  function undoable(text, d, ms = 8000) { const o = { key: d.key, at: +d.at }; T.undo = { ...o, t: Date.now() }; const f = flash(text, true), t = setTimeout(() => f.remove(), ms), b = Object.assign(document.createElement('button'), { className: 'undo', textContent: 'Rückgängig', onclick: async () => { clearTimeout(t); f.remove(); const r = await call('ask-undo', o); if (r?.ok) flash('Die Frage ist wieder offen.'); E.need._h = E.you._h = null; draw(); } }); f.append(b); }
  // Claude Code bietet nicht bei jedem Befehl „nicht mehr fragen“ an. Dann merkt sich TARVI die Regel auf deinen Klick
  const everBtn = (a) => (a.waiting?.ever?.length ? `<button class="ever" data-a="free-ever" data-key="${esc(a.key)}" data-id="${esc(a.waiting.id)}">${a.waiting.lift ? `Bei „${esc(a.waiting.ever.join('“, „'))}“ nie mehr fragen …` : `„${esc(a.waiting.ever.join('“, „'))}“ immer erlauben …`}</button>` : '');
  const everAsk = (a, q) => (q.yes && !q.need && !TeamIntent.risky(q.text) ? `<button class="ever" data-a="say-ever" data-key="${esc(a.key)}" data-at="${q.at}" title="Ja sagen und dauerhaft merken">Ja, und künftig immer</button>` : '');
  const lks = (l) => `<div class="lks">${l}</div>`, bareQ = (q) => q.ask || q.text;
  // Vorgeschlagene Antworten, ein Feld für eigene Worte und die leisen Auswege. Im Chat fehlt das Feld: Dort steht schon das große Eingabefeld
  const YOU = 'Entscheide du das. Nimm, was du für richtig hältst, und mach damit weiter.';
  const ansBtns = (a, q, main, { chat, off, late }) => { const k = `data-key="${esc(a.key)}" data-at="${q.at}"`, say = (t, l, c = '') => `<button class="${c}" data-a="q-opt" ${k} data-say="${esc(t)}">${esc(l)}</button>`, free = !q.need && !TeamIntent.risky(q.text), opts = q.yes || q.need ? '' : (q.opts || []).map((o) => say(o, o, 'opt')).join('');
    const own = chat ? '' : `<div class="qa own" data-qa="q${esc(a.key)}${q.at}" ${k}><input data-qi="0" maxlength="2000" enterkeyhint="send" placeholder="${main || opts ? 'Oder in eigenen Worten' : 'Deine Antwort'}" aria-label="Eigene Antwort an ${esc(a.name)}"><button type="button" class="qa-s" data-a="q-own" ${k} title="Antwort senden" aria-label="Antwort senden">${ic('send')}</button></div>`;
    return `${main}${opts}${own}${everAsk(a, q)}${lks((free ? say(YOU, 'Entscheide du') : '') + (chat ? chat : '') + (late || '') + off)}`; };
  const qBtns = (a, chat) => { const q = a.question, k = `data-key="${esc(a.key)}"`, id = `${k} data-id="f${q.at}"`; return ansBtns(a, q, q.need ? `<button class="pri" data-a="q-say" data-n="1" ${id}>Habe ich gemacht</button>` : q.yes ? `<button data-a="q-say" data-n="2" ${id}>Nein</button><button class="pri yes" data-a="q-say" data-n="1" ${id}>Ja</button>` : '', { chat: chat && `<button data-a="q-reply" ${k}>Selbst schreiben</button>`, late: `<button data-a="q-late" ${k} data-at="${q.at}">${q.need ? 'Später erledigen' : 'Später beantworten'}</button>`, off: `<button data-a="q-off" ${k} data-at="${q.at}">${q.need ? 'Mache ich nicht' : 'Nicht beantworten'}</button>` }); };
  const oldBtns = (a, q, chat) => { const k = `data-key="${esc(a.key)}" data-at="${q.at}"`, b = (say, l, c = '') => `<button class="${c}" data-a="ask-old" ${k} data-say="${say}">${l}</button>`; return ansBtns(a, q, q.need ? b('Habe ich gemacht', 'Habe ich gemacht', 'pri') : q.yes ? b('Nein', 'Nein') + b('Ja', 'Ja', 'pri yes') : '', { chat: chat && `<button data-a="old-reply" ${k}>Selbst schreiben</button>`, off: `<button data-a="q-off" ${k}>${q.need ? 'Mache ich nicht' : 'Nicht beantworten'}</button>` }); };
  // Worum es geht, direkt bei der Frage; die ganze Nachricht auf Klick. Aufgeklapptes bleibt beim Neuzeichnen offen
  const stepN = (q) => { const l = String(q.near).replace(/```[^]*?(```|$)/g, '').split('\n'), n = l.filter((x) => /^\d+[.)]\s/.test(x)).length || l.filter((x) => /^[-*]\s/.test(x)).length || 1; return n === 1 ? '1 Schritt' : `${n} Schritte`; };
  const about = (a, q) => { const id = a.key + q.at; return q.near || q.all ? `${q.near ? `<div class="q-near" tabindex="0">${mdToHtml(q.near, { chat: true })}</div>` : ''}${q.all ? `<details class="q-all" data-keep="${esc(id)}"${T.keep?.has(id) ? ' open' : ''}><summary>Ganze Nachricht lesen</summary><div class="q-near" tabindex="0">${mdToHtml(q.all, { chat: true })}</div></details>` : ''}` : ''; };
  const stamp = (t) => (new Date(t).toDateString() === new Date().toDateString() ? '' : new Date(t).toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' }) + ' ') + hhmm(t);
  const sinceOf = (x) => x.q?.at || (x.kind === 'frage' ? x.a.question.at : 0) || x.d?.at || x.h?.at || x.it?.at || x.n?.at || x.o?.at || (x.a && !x.a.human ? x.a.lastAt : 0) || 0;
  // Hat jemand eine fertige Auflistung hinterlegt, steht sie anstelle der Kurzfassung da: jeder Schritt mit Link und Text zum Kopieren
  const todo = (a, q, h, all) => { if (!q.steps && !all) return h; const o = q.steps ? h.replace(/(<\/button>)<p>[^<]*<\/p>/, '$1') : h; return o.replace('<div class="nd-a">', () => about(a, q) + '<div class="nd-a">'); };
  function needCard(x, open) {
    const a = x.a, k = `data-key="${esc(a?.key || '')}"`, head = (t, sub) => `<button class="nd-h" data-a="${open ? 'sel' : 'need-open'}" ${k} data-id="${esc(x.id)}" title="${open ? 'Gespräch öffnen' : 'Aufklappen'}">${a ? face(a, a.state) : `<span class="nd-z">${ic('ask')}</span>`}<span><b>${esc(t)}</b><i>${esc(sub)}</i></span>${sinceOf(x) ? `<em class="nd-t">${stamp(sinceOf(x))}</em>` : ''}${open && a ? `<em class="nd-go">${ic('next')}</em>` : ''}</button>`;
    // Nein links, Ja rechts und grün, überall gleich. Ohne ein Nein bleibt die Reihenfolge, wie sie ist
    const yn = (h) => { const l = h.match(/<button[\s\S]*?<\/button>/g) || [], no = l.filter((b) => />(Ablehnen|Verwerfen|Nein|Nicht jetzt)[^<]*</.test(b)); if (!/^<button class="pri\b/.test(h) || !no.length || l.join('') !== h) return h; const ever = l.filter((b) => /^<button class="[^"]*\bever"/.test(b)); return [...no, ...l.slice(1).filter((b) => !no.includes(b) && !ever.includes(b)), l[0].replace('class="pri', 'class="pri yes'), ...ever].join(''); };
    const box = (t, q, detail, acts) => `<div class="need waiting${open ? ' open' : ''}" style="--c:${(a && deptOf(a.dept)?.color) || '#c9d6ff'}">${head(t, open ? (a ? a.title : '') : cut(q, 90))}${open ? `${q ? `<p>${esc(q)}</p>` : ''}${detail ? `<pre tabindex="0">${esc(detail)}</pre>` : ''}<div class="nd-a">${yn(acts)}</div>` : ''}</div>`;
    if (x.kind === 'steps') return box(`${zn() || 'Die Zentrale'} hat einen Vorschlag`, T.steps.map((s) => s.text || s.title || s.name || '').filter(Boolean).join(' · ') || `${T.steps.length} Schritte`, '', `<button class="pri" data-a="steps-go">${goWord()}</button><button data-a="steps-no">Verwerfen</button><button data-a="tab" data-tab="zentrale">Ansehen</button>`);
    if (x.kind === 'offen') return box('Noch nicht ausgeführt', openText(x.o.steps), '', `<button class="pri" data-a="open-go" data-id="${esc(x.o.id)}">Wieder vorlegen</button><button data-a="open-no" data-id="${esc(x.o.id)}">Verwerfen</button>`);
    if (x.kind === 'wa') { const d = x.d, i = `data-id="${esc(d.id)}"${d.busy ? ' disabled' : ''}`; return box(`${d.by} hat eine WhatsApp an ${d.to} vorbereitet`, cut(d.text, 90), `${d.text}${d.sign ? `\n\n${d.sign}` : ''}`, `<button class="pri" data-a="draft-go" ${i}>${d.busy ? 'Wird gesendet …' : 'Senden'}</button><button data-a="draft-no" ${i}>Verwerfen</button><button data-a="draft-ed">Ändern</button>`).replace('<pre ', '<pre class="txt" '); }
    if (x.kind === 'call') { const d = x.d, i = `data-id="${esc(d.id)}"${d.busy ? ' disabled' : ''}`; return box(`${d.by} möchte ${d.to} anrufen`, d.goal, `${d.phone}${d.neu ? `\n${NEU}` : ''}\n\n${d.text}`, `<button class="pri" data-a="callp-go" ${i}>${d.busy ? 'Startet …' : 'Jetzt anrufen'}</button><button data-a="draft-no" ${i}>Ablehnen</button><button data-a="tab" data-tab="zentrale">Ändern</button>`).replace('<pre ', '<pre class="txt" '); }
    if (x.kind === 'hold') { const h = x.h, i = `data-id="${esc(h.id)}"`; return box(h.kind === 'msg' ? `Nachricht an ${h.name}` : h.kind === 'order' ? `${h.by} möchte ${h.name} einen Auftrag geben` : `${h.by} möchte ${h.name} etwas fragen`, h.kind === 'msg' ? `${h.by} hat sie vorbereitet. Sie geht in deinem Namen in den Chat.` : h.kind === 'order' ? 'Er kommt aus deinem Telefonat.' : `${h.by} arbeitet auch mit Nachrichten von außen, deshalb brauche ich dein Ja.`, h.text, `<button class="pri" data-a="hold-go" ${i}>${h.kind === 'msg' ? 'Senden' : h.kind === 'order' ? 'Weitergeben' : 'Fragen lassen'}</button><button data-a="hold-no" ${i}>${h.kind === 'msg' ? 'Verwerfen' : 'Ablehnen'}</button>${h.kind === 'msg' ? `<button data-a="msg-edit" ${i}>Ändern</button>` : ''}${h.kind === 'ask' || h.kind === 'back' ? `<button class="ever" data-a="hold-go" data-ever="1" ${i}>${esc(h.by)} darf ${esc(h.name)} künftig immer fragen</button>` : ''}`).replace('<pre ', '<pre class="txt" '); }
    if (x.kind === 'alt') return todo(a, x.q, box(x.q.steps ? `${a.name} hat etwas für dich vorbereitet` : `${a.name} fragt dich`, bareQ(x.q), '', oldBtns(a, x.q)).replace('need waiting', 'need alt waiting'), true);
    if (x.kind === 'lock') return box(`${a.name} braucht einen Ordner`, `${a.locked[0].name} ist noch nicht freigegeben.`, a.locked[0].path, `<button class="pri" data-a="trust" data-path="${esc(a.locked[0].path)}">Freigeben</button>`);
    if (x.kind === 'human') return box(`${a.name} hat eine Rückfrage`, x.it?.thread?.filter((y) => !y.me).at(-1)?.text || x.it?.text || 'Rückfrage', '', `${x.it ? `<button class="pri" data-a="h-reply" ${k} data-id="${esc(x.it.id)}">Antworten</button>` : ''}<button data-a="sel" ${k}>Ansehen</button>`);
    if (x.kind === 'stuck') { const t = a.trouble, bt = (act, l, c = '') => `<button class="${c}" data-a="${act}" ${k} data-id="${esc(t.id)}">${l}</button>`; if (t.gate) { const tr = t.gate === 'trust', no = bt('gate-no', 'Nicht jetzt'), go = !t.pty ? bt('unstick', 'Noch einmal fragen', 'pri') + no : tr ? bt('gate-yes', 'Ordner vertrauen', 'pri') + no + `<button data-a="term" data-pty="${t.pty}">Im Terminal ansehen</button>` : t.gate === 'setup' ? `<button class="pri" data-a="ki-claude">Claude verbinden</button>${no}<button data-a="term" data-pty="${t.pty}">Im Terminal einrichten</button>` : `<button class="pri" data-a="term" data-pty="${t.pty}">Im Terminal ansehen</button>${no}`;
      return box(tr ? `${a.name} braucht Zugriff auf einen Ordner` : t.gate === 'setup' ? 'Claude ist noch nicht verbunden' : `${a.name} wartet auf dich`, tr ? 'Darf Claude Code in diesem Ordner Dateien lesen, ändern und Programme starten?' : t.text, t.dir || '', go).replace(/(<button class="nd-h"[\s\S]*?<i>)[^<]*/, open ? '$1Wartet auf dich' : '$&').replace('<pre ', '<pre class="pf" ').replace('<div class="nd-a">', tr ? `<p class="nd-n">Das gilt auch für Unterordner und andere Kräfte, die dort arbeiten. Stimme nur zu, wenn du den Inhalt kennst. Danach startet ${esc(a.name)} von selbst.</p><div class="nd-a">` : '$&'); } return box(`${a.name} kommt nicht weiter`, t.text, '', `${t.login ? '' : t.resume ? bt('unstick-later', t.planned ? 'Doch nicht von selbst' : `Um ${t.clock} weitermachen`, t.planned ? '' : 'pri') : bt('unstick', t.kind === 'job' ? 'Noch einmal zustellen' : t.kind === 'mail' ? 'Noch einmal nachsehen' : 'Weitermachen', 'pri')}${a.ptyId ? `<button class="${t.login ? 'pri' : ''}" data-a="term" data-pty="${a.ptyId}">Im Terminal ansehen</button>` : ''}<button class="nd-x" data-a="stuck-off" ${k} data-id="${esc(t.id)}" title="Weglegen">${ic('x')}</button>`); }
    if (x.kind === 'frage' && a.question.need) return todo(a, a.question, box(a.question.steps ? `${a.name} hat etwas für dich vorbereitet` : `${a.name} braucht etwas von dir`, a.question.text, '', qBtns(a)));
    if (x.kind === 'neu') { const s = open ? ptyPeek(x.n.ptyId, x.n.name) : {}; return box(`${x.n.name} wartet beim Start auf dich`, s.q || 'Beim Start steht dort noch eine Abfrage.', s.text, s.acts); }
    if (x.kind === 'frage') return box(`${a.name} ${a.question.need ? 'braucht etwas von dir' : 'fragt dich'}`, bareQ(a.question), '', qBtns(a)).replace('<div class="nd-a">', () => about(a, a.question) + '<div class="nd-a">');
    const w = a.waiting || {}, perm = w.why === 'permission prompt', multi = (w.questions?.length || 0) > 1 || w.questions?.some((q) => q.multi), opts = (w.options || []).filter((o) => !TeamIntent.freeText(o.label)), no = opts.some((o) => TeamIntent.noLike(o.label));
    const btn = (o, i) => { const [t, sub] = optText(o, perm), d = w.questions?.[0]?.options?.[o.n - 1]?.d || sub, deny = perm && TeamIntent.noLike(o.label); return `<button class="${i ? '' : 'pri'}${d ? ' two' : ''}${perm && TeamIntent.always(o.label) ? ' ever' : ''}" data-a="grant" ${k} data-id="${esc(w.id)}" data-n="${deny ? 'esc' : o.n}" data-label="${deny ? '' : esc(o.label)}" title="${esc(o.label)}">${esc(t)}${d ? `<i>${esc(d)}</i>` : ''}</button>`; };
    const acts = !a.ptyId && a.kind !== 'opencode' ? '<span class="hint">Läuft außerhalb von TARVI, bitte dort antworten.</span>' : canForm(a) ? (open ? askForm(a) : '') : multi || !opts.length ? `${open && a.ptyId ? ptyPeek(a.ptyId, a.name).acts : ''}${perm ? `<button data-a="grant" ${k} data-id="${esc(w.id)}" data-n="esc" data-label="">Ablehnen</button>` : ''}` : opts.map(btn).join('') + (perm && !no ? `<button data-a="grant" ${k} data-id="${esc(w.id)}" data-n="esc" data-label="">Ablehnen</button>` : '') + everBtn(a) + (perm ? '' : `<button data-a="term" data-pty="${a.ptyId}">Anders antworten</button>`);
    const what = perm && TermDialog.title(w.dlg); return box(`${a.name} ${what ? `möchte ${what}` : perm ? 'bittet um Erlaubnis' : 'fragt dich'}`, canForm(a) ? (open ? '' : `${w.dlg.tabs?.length > 1 ? `${w.dlg.tabs.length} Fragen: ` : ''}${w.text}`) : multi ? w.questions.map((q) => q.q).join(' ') : w.questions?.[0]?.q || w.text || 'Rückfrage', w.detail || (open && !w.questions && !opts.length && a.ptyId ? ptyPeek(a.ptyId, a.name).text : ''), acts);
  }
  const busyNow = () => (T.state?.agents || []).filter((a) => a.ptyId && (a.state === 'working' || a.state === 'background')), list3 = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} und ${l.at(-1)}`);
  // Zurück am Platz: was in der Zwischenzeit geschah
  function backCard() { const b = T.state.back; if (!b || Date.now() - b.id > 20 * 60000) return ''; return `<div class="need open back"><div class="nd-h"><span class="nd-z">${ic('clock')}</span><span><b>Während du weg warst</b><i>seit ${hhmm(b.since)}: ${((f, w) => [f && `${f} fertig`, w && `${w} ${w > 1 ? 'warten' : 'wartet'} auf dich`].filter(Boolean).join(', '))(b.items.filter((x) => x.kind === 'fertig').length, b.items.filter((x) => x.kind !== 'fertig').length)}</i></span></div><div class="nd-l">${b.items.filter((x) => x.kind === 'fertig' || !agent(x.key)).slice(0, 4).map((x) => `<button data-a="sel" data-key="${esc(x.key)}"><b>${esc(x.name)}</b><span>${esc(cut(x.text, 90))}</span></button>`).join('')}</div><div class="nd-a"><button data-a="back-say">Anhören</button><button data-a="back-off">Gelesen</button></div></div>`; }
  // Neue Fassung von TARVI liegt bereit
  function updCard(alone) { if (!T.state.update || T.updOff) return ''; const w = busyNow(), names = list3(w.slice(0, 3).map((a) => a.name)) + (w.length > 3 ? ` und ${w.length - 3} weitere` : ''); return `<div class="need open upd"><div class="nd-h"><span class="nd-z">${ic('done')}</span><span><b>Neue Version bereit</b><i>${T.later ? `Startet neu, sobald ${w.length ? names + ' fertig ' + (w.length > 1 ? 'sind' : 'ist') : 'alles ruhig ist'}` : w.length ? `${names} ${w.length > 1 ? 'arbeiten' : 'arbeitet'} gerade noch` : 'Gerade arbeitet niemand, ein guter Moment'}</i></span></div><div class="nd-a"><button class="${w.length ? '' : 'pri'}" data-a="restart">Jetzt neu starten</button>${w.length ? `<button class="${T.later ? '' : 'pri'}" data-a="restart-later">${T.later ? 'Doch nicht' : 'Sobald alle fertig sind'}</button>` : ''}<button class="nd-x" data-a="update-off" title="Später">${ic('x')}</button></div></div>`; }
  let laterT = 0; function restartLater() { // erst nach einer halben Minute Ruhe, und nie mitten im Sprechen oder Schreiben
    const ok = () => T.later && T.state.update && !busyNow().length && !T.busy && !V.active() && !T.steps && !document.activeElement?.value && E.modal.hidden; if (!ok()) { clearTimeout(laterT); laterT = 0; return; } if (!laterT) laterT = setTimeout(() => { laterT = 0; if (ok()) deck.restart(); else restartLater(); }, 30000); }
  // Alles, was wartet. all: auch, was gerade schon im offenen Chat der Zentrale steht (für das Handy)
  function needList(all, need = T.state.agents.filter((a) => a.state === 'waiting')) {
    const s = T.state, inChat = (a) => !all && T.sel === a.key && !T.saTab && !root.classList.contains('side-off'), asks = s.agents.filter((a) => a.question && a.state !== 'waiting' && !inChat(a)), zOpen = !all && !T.sel && (T.tab || 'zentrale') === 'zentrale' && !root.classList.contains('side-off');
    return [...(T.steps && !zOpen ? [{ id: 'z', kind: 'steps' }] : []), ...(zOpen ? [] : T.open.map((o) => ({ id: 'w' + o.id, kind: 'offen', o }))), ...(T.drafts || []).map((d) => ({ id: 'c' + d.id, kind: d.kind === 'call' ? 'call' : 'wa', d, a: agent(d.key) || T.state.agents.find((y) => y.name === d.by) })), ...(s.holds || []).map((h) => ({ id: 'g' + h.id, kind: 'hold', h, a: agent(h.key) })), ...need.map((a) => (a.human ? { id: 'h' + a.key, kind: 'human', a, it: a.human.items.find((y) => y.ask) } : { id: a.waiting?.id || a.key, kind: 'wait', a })), ...asks.map((a) => ({ id: 'f' + a.question.at, kind: 'frage', a })), ...s.agents.filter((a) => a.trouble && a.state !== 'waiting' && !a.question).map((a) => ({ id: a.trouble.id, kind: 'stuck', a })), ...s.arrivals.filter((x) => Date.now() - x.at > 40000).map((x) => ({ id: 'n' + x.ptyId, kind: 'neu', n: x })), ...s.agents.filter((a) => a.locked?.length && !a.asleep && a.state !== 'waiting' && !a.question).map((a) => ({ id: 'o' + a.key + a.locked[0].path, kind: 'lock', a })), ...s.agents.flatMap((a) => (inChat(a) ? [] : a.openQs || []).map((q) => ({ id: 'q' + a.key.slice(-8) + q.at, kind: 'alt', a, q })))];
  }
  // ---------- „Für dich“: alles, was auf dich wartet, an einer Stelle und zum Anklicken ----------
  function youParts() {
    const s = T.state, l = needList(true), rest = [], row = (icon, t, sub, act, more = '') => `<div class="yo-r"><button ${act}>${ic(icon)}<span><b>${esc(t)}</b><i>${esc(cut(sub || '', 120))}</i></span><em class="nd-go">${ic('next')}</em></button>${more}</div>`;
    for (const j of s.jobs.filter((x) => x.status === 'failed')) rest.push(row('send', `Auftrag an ${agent(j.to)?.name || 'jemanden'} kam nicht an`, j.note || j.text, `data-a="sel" data-key="${esc(j.to)}"`, `<button data-a="job-x" data-id="${j.id}">Verwerfen</button><button class="pri" data-a="job-now" data-id="${j.id}">Noch einmal</button>`));
    for (const x of s.links?.list?.filter((y) => y.ask) || []) rest.push(row('person', `${x.name || 'Jemand'} möchte sich verbinden`, 'Ansehen und entscheiden', 'data-a="connect"'));
    for (const a of s.agents.filter((y) => y.human?.inbox?.length)) rest.push(row('say', `${a.name} hat dir etwas geschickt`, a.human.inbox.at(-1).text || a.human.inbox.at(-1).title || '', `data-a="sel" data-key="${esc(a.key)}"`));
    for (const t of s.tasks.filter((y) => y.status === 'review')) rest.push(row('plan', t.title, `${agent(t.assignee)?.name ? `Von ${agent(t.assignee).name} erledigt, ` : ''}bitte abnehmen`, `data-a="auf-go" data-id="${t.id}"`));
    for (const r of window.raumUi?.runde.pend || []) if (!r.wait) rest.push(row('person', `Nach dem Meeting „${r.title}“`, r.fail || (r.n ? `${r.n === 1 ? 'Eine Aufgabe' : `${r.n} Aufgaben`} zum Verteilen` : 'Zusammenfassung ansehen'), `data-a="runde-go" data-id="${esc(r.id)}"`));
    for (const t of s.tasks.filter((y) => y.status === 'open' && y.plan?.miss)) rest.push(row('plan', t.title, `Nicht gestartet: ${t.plan.miss}`, `data-a="auf-go" data-id="${t.id}"`));
    { const d = new Date(), h = new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10), l = s.tasks.filter((y) => y.status === 'open' && y.end && y.end <= h && !y.plan?.miss); if (l.length) rest.push(row('plan', l.length === 1 ? l[0].title : `${l.length} Aufgaben sind fällig`, l.length === 1 ? (l[0].end < h ? 'Überfällig' : 'Heute fällig') : l.map((y) => y.title).join(', '), `data-a="auf-go" data-id="${l.length === 1 ? l[0].id : ''}"`)); }
    const open = s.tasks.filter((y) => y.status === 'open').length;
    return { now: l.filter((x) => x.kind !== 'alt'), old: l.filter((x) => x.kind === 'alt'), rest, open, gone: s.agents.flatMap((a) => (a.goneQs || []).map((q) => ({ a, q }))).sort((x, y) => y.q.gone - x.q.gone).slice(0, 8), done: s.agents.filter((a) => a.state === 'done' && !a.question && !a.trouble) };
  }
  const bYou = document.getElementById('btn-you');
  function drawYou() {
    if (!T.state) return; const p = youParts(), soc = [...(window.bueroUi?.need() || []), ...(window.socialUi?.need() || []), ...(T.state.mem?.asks || []).map((x) => ({ id: x.id, title: x.gone ? 'Gilt das noch?' : x.art === 'e' ? 'Zwei Fassungen einer Entscheidung' : 'Zwei Fassungen im Wissen', text: x.text, chr: x.art }))], n = p.now.length + soc.length, m = p.old.length + p.rest.length, bar = `${n}|${m}|${p.done.length}`;
    if (bYou && bYou._n !== bar) { bYou._n = bar; const c = $('.yo-n', bYou); c.textContent = n || m; c.hidden = !(n || m); bYou.classList.toggle('now', !!n); bYou.title = n || m ? `${n ? `${n} ${n === 1 ? 'Entscheidung wartet' : 'Entscheidungen warten'} auf dich` : ''}${n && m ? ', ' : ''}${m ? `${m} ${m === 1 ? 'hat' : 'haben'} Zeit` : ''}` : 'Nichts wartet auf dich'; bYou.setAttribute('aria-label', `Für dich: ${bYou.title}`); }
    bYou?.setAttribute('aria-expanded', !!T.you); E.you.hidden = !T.you; root.classList.toggle('you-on', !!T.you); if (!T.you) { E.you._h = null; return; }
    const sec = (t, c, h, k) => `<section class="yo-${k}"><h3>${t}<em>${c}</em></h3>${h}</section>`, none = !n && !m;
    const at = $('.yo-b', E.you)?.scrollTop || 0;
    if (put(E.you, `<header><h2>Für dich</h2><button class="ib" data-a="you" title="Schließen (Esc)" aria-label="Schließen">${ic('x')}</button></header><div class="yo-b">${none ? `<p class="yo-none">${ic('done')}Nichts mehr offen.</p>` : ''}${n ? sec('Wartet auf dich', n, p.now.map((x) => needCard(x, true)).join('') + soc.slice(0, 6).map((x) => `<div class="yo-r"><button data-a="${x.bu ? 'buero-go' : x.chr ? 'chr-go' : 'social-go'}" data-art="${x.chr || ''}" data-id="${esc(x.id)}"><span><b>${esc(x.title)}</b><i>${esc(x.text)}</i></span><em class="nd-go">${ic('next')}</em></button></div>`).join(''), 'now') : ''}${m ? sec('Hat Zeit', m, p.old.map((x) => needCard(x, true)).join('') + p.rest.join(''), 'rest') : ''}${p.done.length ? sec('Fertig, noch nicht angesehen', p.done.length, p.done.map((a) => `<div class="yo-r"><button data-a="sel" data-key="${esc(a.key)}">${face(a, a.state)}<span><b>${esc(a.name)}</b><i>${esc(cut(a.brief || a.title, 110))}</i></span>${a.lastAt ? `<em class="nd-t">${stamp(a.lastAt)}</em>` : ''}<em class="nd-go">${ic('next')}</em></button></div>`).join(''), 'done') : ''}${p.gone.length ? `<details class="yo-gone"${T.goneOpen ? ' open' : ''}><summary>${p.gone.length === 1 ? 'Eine Frage hat' : `${p.gone.length} Fragen haben`} sich von selbst erledigt</summary>${p.gone.map(({ a, q }) => `<div class="yo-g"><p><b>${esc(a.name)}</b> ${esc(cut(q.text, 160))}</p><i>${esc(q.why || 'Inzwischen überholt')}</i><button data-a="gone-back" data-key="${esc(a.key)}" data-at="${q.at}">Wieder öffnen</button></div>`).join('')}</details>` : ''}${p.open ? `<button class="lnk yo-l" data-a="tab" data-tab="aufgaben" data-filter="">${p.open === 1 ? 'Eine Aufgabe ist noch nicht vergeben' : `${p.open} Aufgaben sind noch nicht vergeben`}</button>` : ''}</div>`)) $('.yo-b', E.you).scrollTop = at;
  }
  function you(on = !T.you) { if (on && !isOn()) show(true); T.you = on; draw(); if (on) $('header .ib', E.you)?.focus({ preventScroll: true }); else bYou?.focus({ preventScroll: true }); }
  document.addEventListener('toggle', (e) => { const k = e.target.dataset?.keep; if (k) (T.keep ||= new Set())[e.target.open ? 'add' : 'delete'](k); }, true);
  E.you.addEventListener('toggle', (e) => { if (e.target.matches?.('.yo-gone')) T.goneOpen = e.target.open; }, true);
  // Liegengebliebene Vorschläge: Ist dasselbe inzwischen auf anderem Weg geschehen, verschwinden sie
  let openAt = 0, openBusy = false; async function sortOpen() {
    if (openBusy || !T.open.length || Date.now() - openAt < 20000) return; openBusy = true; openAt = Date.now();
    try { for (const x of [...T.open]) { const r = await deck.team('still-open', { text: `Soll ich das ausführen? ${openText(x.steps)}`, at: x.at, seen: x.seen }); if (!r?.ok || !T.open.includes(x)) continue; x.seen = r.mark; if (r.done) { T.open = T.open.filter((y) => y !== x); flash(`Hat sich erledigt: ${cut(openText(x.steps), 90)}`); } keepOpen(); if (r.done) { draw(); drawSide(); } } } catch {} finally { openBusy = false; }
  }
  if (bYou) bYou.onclick = () => you(isOn() ? !T.you : true);
  document.addEventListener('mousedown', (e) => { if (T.you && !e.target.closest?.('.tm-you, #btn-you, .tm-modal, #flashes, #tip')) { T.you = false; drawYou(); draw(); } });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && T.you && E.modal.hidden) { e.preventDefault(); e.stopImmediatePropagation(); you(false); } }, true);
  function drawNeed(need, fresh) {
    drawYou(); if (T.you) return void put(E.need, ''); const s = T.state, l = needList(false, need);
    const open = l.find((x) => x.id === T.needOpen) || l[0], done = fresh.filter((a) => !a.question && !a.trouble && !(s.back && Date.now() - s.back.id < 20 * 60000 && s.back.items.some((y) => y.key === a.key))), max = T.needAll ? 99 : 3, dn = done.slice(0, Math.max(0, max - l.length)), shown = T.needAll || l.length <= max ? l : [...new Set([open, ...l])].slice(0, max).sort((a, b) => l.indexOf(a) - l.indexOf(b)), more = l.length - shown.length + done.length - dn.length;
    restartLater(); { const b = T.state.back; if (b && localStorage.getItem('termdeck.back') !== String(b.id)) { localStorage.setItem('termdeck.back', b.id); if (Date.now() - b.id < 60000) V.announce(b.text, { who: null }); } }
    put(E.need, (l.length > 1 || l.length && done.length ? `<button class="nd-sum" data-a="you"><b>${l.length === 1 ? 'Eine Entscheidung' : `${l.length} Entscheidungen`} für dich</b><span>Alle ansehen</span></button>` : '') + backCard() + shown.map((x) => needCard(x, x === open && !(x.kind === 'wait' && x.a.key === T.sel && (!root.classList.contains('side-off') || root.classList.contains('side-peek'))))).join('') + dn.map((a) => `<div class="need done" style="--c:${deptOf(a.dept)?.color}"><button class="nd-h" data-a="sel" data-key="${esc(a.key)}">${face(a, a.state)}<span><b>${esc(a.name)} ist fertig</b><i>${esc(cut(a.title, 80))}</i></span></button></div>`).join('') + (more || (T.needAll && l.length + done.length > 3) ? `<button class="need-more" data-a="need-all">${more ? `${more} weitere anzeigen` : 'Weniger anzeigen'}</button>` : '') + updCard() || `<span class="need-none">${needList(true).length ? 'Die Frage steht rechts im Chat.' : 'Niemand wartet auf dich.'}</span>`);
    E.need.classList.toggle('all', !!T.needAll);
    dispatchEvent(new Event('termdeck-drafts'));
  }
  // Eine Antwort geben, per Klick oder Sprache. Liefert, was dazu zu sagen ist
  // ---------- Fragen vollständig im Chat beantworten: immer genau die, die im Terminal gerade offen ist ----------
  const qaSt = new Map(); let qaAt = null; const qaOf = (w) => { let s = qaSt.get(w.id); if (!s) { if (qaSt.size > 30) qaSt.clear(); qaSt.set(w.id, s = { set: [...(w.dlg.on || [])], other: '' }); } return s; };
  const canForm = (a) => !!a.ptyId && (a.waiting?.dlg?.kind === 'ask' || a.waiting?.dlg?.kind === 'list');
  const ANSW = [[/^Submit answers$/i, 'Abschicken'], [/^Cancel$/i, 'Abbrechen'], [/^No, exit$/i, 'Nein, beenden'], [/^Yes, I trust this folder$/i, 'Ja, diesem Ordner vertrauen'], [/^Not answered$/i, 'Noch offen']], de = (t) => ANSW.find(([r]) => r.test(t))?.[1] || t;
  function askForm(a) {
    const w = a.waiting, d = w.dlg, s = qaOf(w), k = `data-key="${esc(a.key)}"`, off = s.busy ? ' disabled' : '', tabs = d.tabs?.length > 1 ? `<div class="qa-t">${d.tabs.map((x) => `<span${x.done ? ' class="ok"' : !d.review && w.questions?.[0] && x === d.tabs.find((y) => !y.done) ? ' class="on"' : ''}>${x.done ? ic('done') : ''}${esc(x.h)}</span>`).join('')}</div>` : '', back = d.tabs?.length > 1 && (d.review || d.tabs.some((x) => x.done)) ? `<button type="button" data-a="qa-back" ${k}${off}>Zurück</button>` : '', foot = (x) => `${s.error ? `<p class="qa-e" role="alert">${esc(s.error)}</p>` : ''}<div class="qa-f">${x}<button type="button" class="lk" data-a="term" data-pty="${a.ptyId}">Terminal</button></div>`;
    const wrap = (x) => `<div class="qa${s.busy ? ' busy' : ''}" data-qa="${esc(w.id)}" ${k}>${tabs}${x}</div>`;
    if (d.review) return wrap(`<dl>${d.review.map((x) => `<dt>${esc(x.h)}</dt><dd>${esc(de(x.a))}</dd>`).join('')}</dl>${foot(`<button type="button" class="pri" data-a="qa-pick" ${k} data-n="1"${off}>${s.busy ? 'Wird übermittelt …' : 'Abschicken'}</button>${back}<button type="button" data-a="qa-no" ${k}${off}>Abbrechen</button>`)}`);
    const many = d.multi, need = many ? !s.set.length && !s.other.trim() : !s.other.trim();
    return wrap(`<fieldset${off}><legend>${esc(de(w.text))}${many ? '<small>Mehrere möglich</small>' : ''}</legend>${w.detail ? `<pre>${esc(w.detail)}</pre>` : ''}${w.options.map((o) => `<button type="button"${many ? ` role="checkbox" aria-checked="${s.set.includes(o.n)}" class="mu"` : ''} data-a="qa-pick" ${k} data-n="${o.n}">${many ? '<u></u>' : `<b>${o.n}</b>`}<span>${esc(de(o.label))}${o.d ? `<i>${esc(o.d)}</i>` : ''}</span></button>`).join('')}${d.free ? `<input data-qi="0" maxlength="2000" placeholder="${many ? 'Zusätzlich in eigenen Worten' : 'Oder in eigenen Worten'}" aria-label="Eigene Antwort">` : ''}</fieldset>${foot(`${many || d.free && !need || s.busy ? `<button type="button" class="pri" data-a="qa-go" ${k}${need || s.busy ? ' disabled' : ''}>${s.busy ? 'Wird übermittelt …' : d.tabs?.length > 1 ? 'Weiter' : 'Antworten'}</button>` : ''}${back}${d.kind === 'ask' ? `<button type="button" data-a="qa-no" ${k}${off} title="Frage nicht beantworten">Abbrechen</button>` : ''}`)}`);
  }
  function fillQa(el) { for (const b of el.querySelectorAll('.qa')) { const s = qaSt.get(b.dataset.qa), x = b.querySelector('[data-qi]'); if (!s || !x) continue; x.value = s.other; if (qaAt && qaAt.id === b.dataset.qa && qaAt.side === E.side.contains(b)) { x.focus({ preventScroll: true }); x.setSelectionRange(qaAt.at, qaAt.at); } } }
  const qaDraw = () => { E.need._h = null; draw(); for (const x of E.side.querySelectorAll('.sa-top, .sa-ask')) x._h = null; if (T.sel) drawSide(); };
  document.addEventListener('focusin', (e) => { if (e.target.dataset?.qi === undefined) { if (e.target !== document.body) qaAt = null; } else qaAt = { id: e.target.closest('.qa').dataset.qa, side: E.side.contains(e.target), at: e.target.value.length }; });
  root.addEventListener('input', (e) => { if (e.target.dataset?.qi === undefined) return; const b = e.target.closest('.qa'), own = b.classList.contains('own'); if (own && !qaSt.has(b.dataset.qa)) qaOf({ id: b.dataset.qa, dlg: {} }); const s = qaSt.get(b.dataset.qa); if (!s) return; const was = !!s.other.trim(); s.other = e.target.value; if (qaAt) qaAt.at = e.target.selectionStart; if (!own && was !== !!s.other.trim()) qaDraw(); });
  root.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.dataset?.qi !== undefined && !e.isComposing) { e.preventDefault(); const b = e.target.closest('.qa').querySelector('[data-a=qa-go], [data-a=q-own]'); if (b && !b.disabled) b.click(); } });
  async function sendQa(a, act) {
    const w = a?.waiting; if (!w?.dlg) return; const s = qaOf(w); if (s.busy) return; s.busy = true; s.error = ''; qaAt = null; qaDraw();
    const r = await deck.team('dlg-do', { key: a.key, id: w.id, act }).catch((e) => ({ error: String(e.message || e) })); s.busy = false;
    if (r.ok) { qaSt.delete(w.id); if (r.next) { T.needOpen = r.next.id; a.waiting = r.next; } else flash(act.cancel ? `${a.name} macht ohne deine Antwort weiter.` : `${a.name} hat deine Antwort.`); if (T.sel === a.key) setTimeout(loadDetail, 500); } else s.error = r.error; qaDraw(); return r;
  }
  // Was im Terminal steht, solange es noch keine Sitzung gibt
  const seenPty = new Map(); function ptyPeek(id, name) {
    const s = seenPty.get(id); if (!s || Date.now() - s.at > 2500) { seenPty.set(id, { ...s, at: Date.now() }); deck.team('pty-look', { ptyId: id }).then((r) => { const o = seenPty.get(id); if (r.sig !== o.sig || r.text !== o.text) { seenPty.set(id, { ...r, at: Date.now() }); E.need._h = null; draw(); } }, () => {}); }
    const d = s?.dialog, l = d?.options || []; return { q: d ? de(d.kind === 'list' && TermDialog.title(d) ? `Darf ich ${TermDialog.title(d)}?` : d.q || d.title) : '', text: d ? d.detail || '' : s?.text || '', acts: l.map((o, i) => `<button data-a="pty-pick" data-pty="${id}" data-n="${o.n}" data-label="${esc(o.label)}">${esc(de(o.label))}</button>`).join('') + `<button class="${l.length ? '' : 'pri'}" data-a="term" data-pty="${id}">Terminal öffnen</button>${l.length ? '' : `<span class="hint">Das lässt sich nur dort beantworten: Terminal von ${esc(name)} öffnen, mit den Pfeiltasten auswählen und Enter drücken.</span>`}` };
  }
  // Worauf sich ein Satz bezieht: „Ja, mach das“ meint das zuletzt im Gespräch Gesagte
  const spokenOf = (text) => [text, ...T.chat.slice(0, -1).filter((m) => m.who === 'me' || m.who === 'z').slice(-3).map((m) => m.text || '')].join(' ');
  async function giveAnswer(w, n, label, how = {}) {
    if (w.hold) { const no = how.no || n === 'esc' || +n === 2, r = await deck.team(no ? 'hold-no' : 'hold-go', { id: w.hold.id }); return r.error || (no ? `Gut, ${w.hold.name} bekommt das nicht.` : `Geht an ${w.hold.name}.`); }
    if (w.trouble) { const r = how.no ? await deck.team('stuck-off', { key: w.key, id: w.id }) : await deck.team('unstick', { key: w.key, id: w.id, later: !!w.trouble.resume }); return r.error || r.text || 'Gut, ich lasse es liegen.'; }
    if (w.q) { const q = w.q.text.length > 300 ? '…' + w.q.text.slice(-300) : w.q.text, r = await deck.team('send', { to: w.key, text: `${label}.\n\n(Antwort auf deine Frage: „${q}“)`, when: 'now' }); return r.error || `${label} geht an ${w.name}.`; }
    if (w.dlg?.kind === 'ask') { // nach jeder Antwort kommt die nächste Frage, bis alles abgeschickt ist
      const a = agent(w.key), r = await sendQa(a, how.no && w.dlg.review ? { cancel: true } : how.set ? { set: how.set } : { pick: +n }); if (!r?.ok) return r?.error || `Deine Antwort an ${w.name} ist noch nicht angekommen, die letzte wird gerade übermittelt. Sag es gleich noch einmal.`; const x = r.next; if (!x) return `${w.name} hat deine Antwort.`; T.heard?.set(w.key, x.id); how.more = true;
      return x.dlg?.review ? `Das waren alle Fragen. ${x.dlg.review.map((y) => `${y.h}: ${y.a}`).join('. ')}. Abschicken?` : `Notiert. ${x.text} Zur Wahl: ${x.options.map((o) => o.label).join(', ')}.`;
    }
    const r = await deck.team('answer', { key: w.key, choice: String(n), id: w.id, label: label || undefined }); if (r.error) return r.error;
    if (T.sel === w.key) setTimeout(loadDetail, 500); return w.perm ? (n === 'esc' ? `Abgelehnt. ${w.name} macht das nicht.` : how.ever ? `${w.name} darf das ab jetzt immer.` : `${w.name} darf.`) : `${w.name} bekommt die Antwort${label ? `: ${label}` : ''}.`;
  }
  // Was sich nicht zurücknehmen lässt oder nach außen geht, bestätigt das Handy zusätzlich mit Face ID
  const HART = /\b(?:rm|rmdir|unlink|shred|dd|mkfs\S*|truncate|sudo|scp|rsync|sendmail|mail|systemctl|shutdown|reboot|git (?:push|reset|clean|checkout --|branch -D)|gh |npm publish|docker .*?(?:rm|down|prune|stop)|kubectl|drop (?:table|database)|delete from|curl .*?(?:-X|--data|-d ))\b/i;
  const grave = (w, label = '') => !!w.hold || (w.perm && (TeamIntent.always(label) || /./.test(label || 'x') && (HART.test(w.detail || agent(w.key)?.waiting?.detail || '') || TeamIntent.risky(`${w.text} ${agent(w.key)?.waiting?.detail || ''}`)))) || (!w.perm && TeamIntent.risky(`${w.text} ${label}`));
  const graveStep = (s) => ['call', 'wa', 'room-say', 'room-share', 'room-invite', 'room-task', 'deliver', 'share', 'forget'].includes(s.op) || (s.op === 'flow-do' && s.do === 'delete') || ['text', 'title', 'goal'].some((k) => TeamIntent.risky(s[k])), sigOf = (l) => (l ? l.map((s) => JSON.stringify(s)).join('|') : '');
  let places = ''; // Reihenfolge beim letzten Zeichnen: Ändert sie sich, gleiten die Kacheln an ihren neuen Platz
  function draw() {
    T.talkLive?.();
    if (drag?.on) { drag.late = true; return; } // beim Ziehen darf nichts unter der Maus verrutschen
    const s = T.state; if (!s) return;
    const need = s.agents.filter((a) => a.state === 'waiting'), fresh = s.agents.filter((a) => a.state === 'done'), work = s.agents.filter((a) => a.state === 'working'), back = s.agents.filter((a) => a.state === 'background');
    const asks = s.agents.filter((a) => (a.question || a.trouble) && a.state !== 'waiting'), n = need.length + new Set([...fresh, ...asks]).size;
    badge.hidden = !n; badge.textContent = n; badge.classList.toggle('warn', !!(need.length + asks.length));
    if (!isOn()) return drawYou();
    const review = s.tasks.filter((t) => t.status === 'review').length, open = s.tasks.filter((t) => t.status === 'open').length;
    const nsrv = s.agents.reduce((n, a) => n + a.servers.length, 0) + s.servers.orphans.length;
    const nsub = s.agents.reduce((n, a) => n + (a.subsNow || 0), 0);
    const napping = s.agents.filter((x) => x.asleep && !x.fresh), ready = s.agents.filter((x) => x.fresh).length;
const fig = (n, l, act, cls = '') => `<button class="fig ${cls}" ${act}><b>${n}</b><span>${l}</span></button>`, idle = s.agents.filter((a) => a.state === 'idle' && !a.human).length + napping.length + ready;
    put(E.hello, s.agents.length ? `<p class="sl"><span>${[`${work.length + back.length} ${work.length + back.length === 1 ? 'arbeitet' : 'arbeiten'}`, need.length ? `<b>${need.length} ${need.length === 1 ? 'braucht' : 'brauchen'} dich</b>` : '', `${idle} frei`].filter(Boolean).join(', ')}</span><button data-a="tools">Mehr</button></p><div class="figs">${fig(work.length + back.length, work.length + back.length === 1 ? 'Agent arbeitet' : 'Agenten arbeiten', 'data-a="subs" title="Zeigen, wer gerade arbeitet"')}${fig(nsub, nsub === 1 ? 'Subagent' : 'Subagenten', 'data-a="subs" title="Zeigen, welche Subagenten gerade eingesetzt werden"', nsub ? 'live' : '')}${fig(idle, 'frei', 'data-a="rest" title="Ruhezeiten einstellen"')}${fig(open, open === 1 ? 'Aufgabe offen' : 'Aufgaben offen', 'data-a="tab" data-tab="aufgaben"')}${review ? fig(review, 'zur Abnahme', 'data-a="tab" data-tab="aufgaben"') : ''}${nsrv ? fig(nsrv, 'Server', 'data-a="tab" data-tab="server"') : ''}</div>
      <div class="tools"><button data-a="brief">Lagebericht</button><button data-a="projects" title="Sehen und festlegen, wer für welches Projekt zuständig ist">Projekte</button><button data-a="rest">Ruhezeiten</button><button data-a="free" title="Festlegen, wobei deine Kräfte um Erlaubnis fragen">Freigaben</button><button data-a="voices" title="Stimmen verteilen und festlegen, was vorgelesen wird">Stimmen</button><button data-a="packs" title="Fertige Abteilungen und Kräfte auswählen und anpassen">Vorlagen</button><button data-a="links">Anschlüsse</button><button data-a="connect" title="Mit dem TARVI eines Kollegen verbinden: Er steht dann in deinem Team">Verbinden${s.links?.list.some((x) => x.ask) ? '<i class="tl-n">1</i>' : ''}</button><button data-a="handy" title="TARVI auf dem Handy benutzen">Handy</button><button data-a="theme" title="Farben und Hell oder Dunkel auswählen">Design</button>${s.paused ? `<button class="halt go" data-a="go-on">${ic('play')}Weitermachen</button>` : work.length + back.length ? `<button class="halt" data-a="halt">${ic('stop')}Alles anhalten</button>` : ''}</div>${s.paused ? '<span class="paused">Alles angehalten</span>' : ''}` : '<p>Noch niemand im Dienst. Such dir fertige Kräfte aus oder stell selbst jemanden ein.</p><div class="tools"><button class="go-pack" data-a="packs">Vorlage auswählen</button></div>');
    { const nm = zn() || 'Zentrale', b = $('.orb-name b', root); if (b.textContent !== nm) { b.textContent = nm; $('.orb-name', root).classList.toggle('own', !!zn()); E.orb.title = `Mit ${der()} sprechen (Leertaste)`; hintIn(); E.input.setAttribute('aria-label', `Nachricht an ${zn() || 'die Zentrale'}`); const tb = $('.sd-tabs [data-tab=zentrale]', E.side); if (tb) tb.textContent = nm; } }
    drawNeed(need, fresh);

    // Abteilungen
    const tops = topDepts(), glide = [], lively = (id) => s.agents.some((a) => inside(a.dept, id) && !a.desk && awake(a)), kidsNow = (id) => [...kidsOf(id)].sort((a, b) => lively(b.id) - lively(a.id));
    const now = JSON.stringify([ALL, ...tops].flatMap(function all(d) { return [d, ...kidsNow(d.id).flatMap(all)]; }).map((d) => [d.id, s.agents.filter((a) => a.dept === d.id && !a.desk).sort(busyFirst).map((a) => a.key + awake(a))])), was = places && now !== places && !reduced.matches ? new Map([...[...lanes.values()].filter((l) => l.el.classList.contains('sub-dept')).map((l) => l.el), ...[...cards.values()].map((c) => c.el)].map((x) => [x, x.getBoundingClientRect()])) : null; places = now;
    for (const [id, l] of lanes) if (!deptOf(id)) { l.el.remove(); lanes.delete(id); }
    // Setzt Karten der Reihe nach in eine Abteilung oder in die Reihe „für alle“
    const placer = (l, id, i) => { let at = 0; const keep = new Set(); return { keep, get n() { return at; }, place(key, make) { let c = cards.get(key); if (c && c.lane !== id && !reduced.matches) glide.push([c, c.el.getBoundingClientRect()]); if (!c) { const el = document.createElement('div'); el.className = 'unit enter'; el.innerHTML = '<article class="card" tabindex="0" role="button"></article><div class="subs"></div>'; c = { el, card: el.firstChild, subs: el.lastChild }; cards.set(key, c); setTimeout(() => { el.classList.remove('enter'); wires(); }, 1150); } keep.add(key); c.lane = id; c.el.style.setProperty('--n', at + i * 2); if (l.body.children[at] !== c.el) l.body.insertBefore(c.el, l.body.children[at] || null); at++; make(c); } }; };
    const coming = (id, place) => { for (const x of s.arrivals.filter((x) => x.dept === id)) place('neu:' + x.ptyId, (c) => { c.card.dataset.pty = x.ptyId; c.card.className = 'card arriving'; put(c.card, `${face(x, 'idle')}<div class="c-main"><div class="c-top"><b>${esc(x.name)}</b><span class="chip">fängt an</span></div><div class="c-title">${esc(x.title)}</div>${Date.now() - x.at > 12000 ? `<div class="c-act">${esc(x.kind || 'Claude')} startet noch. Eventuell ist eine Bestätigung nötig: anklicken, um das Terminal zu öffnen.</div>` : ''}</div>`); }); };
    { // Für alle da: eine schmale Reihe zwischen Zentrale und Abteilungen. Leer bleibt nur ein kleiner Knopf
      const l = lanes.get(ALL.id) || { el: E.cross, head: $('.all-head', E.cross), body: $('.d-body', E.cross) }, p = placer(l, ALL.id, 0); lanes.set(ALL.id, l); E.cross.style.setProperty('--c', ALL.color);
      for (const a of s.agents.filter((a) => a.dept === ALL.id && !a.desk).sort(busyFirst)) p.place(a.key, (c) => card(c, a)); coming(ALL.id, p.place); l.keep = p.keep;
      E.cross.classList.toggle('leer', !p.n); E.cross.hidden = !p.n && !s.agents.length;
      put(l.head, p.n ? `<b>${ALL.name}</b><button class="d-add" data-a="hire" data-dept="*" title="Jemanden einstellen, der für alle Abteilungen da ist">${ic('plus')}</button>` : `<button class="all-new" data-a="hire" data-dept="*" title="Agent oder Mensch ohne feste Abteilung, zum Beispiel ein Anwalt. Oder eine Karte hierher ziehen">${ic('plus')}${ALL.name}</button>`);
    }
    const lane = (d, box, i) => {
      const sub = box !== E.depts;
      let l = lanes.get(d.id);
      if (!l) { const el = document.createElement('section'); el.dataset.dept = d.id; el.innerHTML = '<header class="d-head"></header><div class="d-faces" hidden></div><div class="d-body"></div><div class="d-subs"></div>'; l = { el, head: el.children[0], faces: el.children[1], body: el.children[2], subs: el.children[3] }; lanes.set(d.id, l); }
      if (box.children[i] !== l.el) box.insertBefore(l.el, box.children[i] || null);
      l.el.style.setProperty('--c', d.color); l.el.style.setProperty('--n', i);
      const mine = s.agents.filter((a) => a.dept === d.id && !a.desk), kids = kidsNow(d.id), team = [...mine, ...s.agents.filter((a) => a.dept !== d.id && !a.desk && inside(a.dept, d.id))], act = team.filter((a) => a.state === 'working').length, fold = sub && (mine.length > 0 || kids.length > 0) && folded.has(d.id), tk = s.tasks.filter((t) => t.dept === d.id && t.status !== 'done').length;
      l.el.className = `dept${sub ? ' sub-dept' : ''}${fold ? ' fold' : ''}${act || team.some((x) => x.state === 'background') ? ' active' : ''}${l.el.classList.contains('drop') ? ' drop' : ''}`;
      l.faces.hidden = !fold || !team.length; put(l.faces, fold ? [...team].sort(busyFirst).map((a) => `<button class="d-face s-${a.state}${T.sel === a.key ? ' on' : ''}" style="--c:${aColor(a)}" data-a="sel" data-key="${esc(a.key)}" title="${esc(`${a.name}: ${stateText(a)}`)}">${face(a, a.state)}<span>${esc(a.name)}</span></button>`).join('') : '');
      put(l.head, `<span class="d-l">${sub && (mine.length || kids.length) ? `<button class="d-fold" data-a="fold" data-id="${esc(d.id)}" aria-expanded="${!fold}" title="${fold ? 'Aufklappen' : 'Einklappen'}">${ic('chev')}</button>` : ''}${team.length ? `<span class="d-cells" title="${act} von ${team.length} arbeiten">${[...team].sort(order).slice(0, 14).map((a) => `<i class="s-${a.state}" style="--c:${aColor(a)}"></i>`).join('')}</span>` : ''}${tk ? `<button class="d-tasks" data-a="tab" data-tab="aufgaben" data-filter="${esc(d.id)}" title="Aufgaben für ${esc(d.name)}">${ic('plan')}${tk}</button>` : ''}</span><button class="d-name" data-a="dept" data-id="${esc(d.id)}" title="Umbenennen und bearbeiten"><b>${esc(d.name)}</b>${d.slogan ? `<i>${esc(d.slogan)}</i>` : ''}</button><span class="d-r"><button class="d-all" data-a="d-all" data-id="${esc(d.id)}" title="Mehr zu ${esc(d.name)}">${ic('more')}</button><button class="d-edit" data-a="dept" data-id="${esc(d.id)}" title="${esc(d.name)} umbenennen und bearbeiten">${ic('pen')}</button><button class="d-add" data-a="${sub && upOf(d.id).length < LEVELS ? 'd-plus' : 'hire'}" data-dept="${esc(d.id)}" title="${sub && upOf(d.id).length < LEVELS ? `Kraft oder Bereich in ${esc(d.name)} anlegen` : `Neue Kraft in ${esc(d.name)} einstellen`}">${ic('plus')}</button></span>`);
      const list = mine.sort(busyFirst), { keep, place } = placer(l, d.id, i);
      for (const a of list) place(a.key, (c) => card(c, a)); coming(d.id, place);
      let empty = l.body.querySelector(':scope > .d-empty:not(.d-tpl)');
      const bare = !keep.size && !kids.length; // mit Bereichen sitzt das Team dort
      if (bare && !empty) { empty = document.createElement('button'); empty.className = 'd-empty'; empty.dataset.dept = empty.dataset.id = d.id; l.body.append(empty); }
      if (bare) { empty.dataset.a = sub ? 'hire' : 'dept-sub'; put(empty, `${ic('plus')}${sub ? 'Erste Kraft einstellen' : 'Ersten Bereich anlegen'}`); let tp = l.body.querySelector(':scope > .d-tpl'); if (!tp) { tp = document.createElement('button'); tp.className = 'd-empty d-tpl'; tp.dataset.a = 'packs'; tp.dataset.dept = d.id; tp.innerHTML = `${ic('team')}Passende Kräfte aus einer Vorlage`; empty.before(tp); } } else if (!bare && empty) { empty.remove(); l.body.querySelector(':scope > .d-tpl')?.remove(); }
      l.keep = keep;
      kids.forEach((k, n) => lane(k, l.subs, n)); if (sub) return;
      let more = l.subs.querySelector(':scope > .d-more');
      if (!more) { more = document.createElement('button'); more.className = 'd-more'; more.dataset.dept = more.dataset.id = d.id; }
      more.dataset.a = bare ? 'hire' : 'dept-sub'; put(more, `${ic('plus')}${bare ? 'Kraft direkt hier einstellen' : 'Bereich'}`);
      l.subs.append(more);
    };
    tops.forEach((d, i) => lane(d, E.depts, i));
    const all = new Set([...lanes.values()].flatMap((l) => [...l.keep]));
    for (const [k, c] of cards) if (!all.has(k)) { c.el.remove(); cards.delete(k); }
    if (T.sel && !agent(T.sel)) select(T.sel.startsWith('codex:neu-') ? s.agents.find((a) => a.ptyId === T.selPty)?.key || null : null);
    if (T.sel) T.selPty = agent(T.sel)?.ptyId;
    for (const [c, r0] of glide) { const r1 = c.el.getBoundingClientRect(); c.el.style.zIndex = 5; c.el.animate([{ transform: `translate(${r0.left - r1.left}px,${r0.top - r1.top}px) scale(1.02)` }, { transform: 'none' }], { duration: 1050, easing: SPRING }).onfinish = () => { c.el.style.zIndex = ''; wires(); }; }
    if (was) for (const [x, r0] of was) { // nur echte Ortswechsel zeigen, ohne den Weg des Bereichs, in dem sie liegen
      if (!x.isConnected || !r0.width || glide.some(([c]) => c.el === x)) continue; const r1 = x.getBoundingClientRect(), p = x.parentElement?.closest('.sub-dept'), p0 = p && was.get(p), p1 = p0 && p.getBoundingClientRect(), dx = r0.left - r1.left - (p0 ? p0.left - p1.left : 0), dy = r0.top - r1.top - (p0 ? p0.top - p1.top : 0);
      if (r1.width && Math.abs(dx) + Math.abs(dy) > 2) x.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: 700, easing: 'cubic-bezier(.2,.8,.2,1)' }).onfinish = wires;
    }
    drawSide(); wires(); settle();
  }
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const span = (ms) => { const m = ms / 60000; return m < 1.5 ? 'gut eine Minute' : m < 55 ? `${Math.round(m)} Minuten` : m < 90 ? 'eine Stunde' : m < 36 * 60 ? `${Math.round(m / 60)} Stunden` : `${Math.round(m / 1440)} Tage`; };
  const progText = (p) => `${p.pc ? `${Math.round(p.n)} %` : `${p.n.toLocaleString('de-DE')} von ${p.m.toLocaleString('de-DE')}`}${p.left ? `, noch etwa ${span(p.left)}` : ''}`;
  // Abgelieferte Dateien und Webseiten: Vorschau direkt an der Karte, ein Klick öffnet sie
  const thumbs = new Map(); let thumbT = 0;
  function thumbOf(x) { if (!/^(bild|pdf|video)$/.test(x.kind)) return ''; const k = x.id + (x.m || ''); if (!thumbs.has(k)) { thumbs.set(k, ''); deck.outThumb(x.id).then((u) => { if (!u) return; thumbs.set(k, u); clearTimeout(thumbT); thumbT = setTimeout(draw, 60); }, () => {}); } return thumbs.get(k); }
  // Lange Namen in der Mitte kürzen: Ende und Dateiart unterscheiden sie. Ordner vorne kürzen, dort steht das Unwichtige
  const midCut = (t) => (t.length <= 18 ? `<span>${esc(t)}</span>` : `<span class="mid"><i>${esc(t.slice(0, -12))}</i><i>${esc(t.slice(-12))}</i></span>`), fileDir = (f) => { const d = f.replace(/\/[^/]*$/, '').replace(/^\/(?:home|Users)\/[^/]+/, '~') || '/', l = d.split('/'); let o = d; while (o.length > 26 && l.length > 1) { l.shift(); o = '…/' + l.join('/'); } return o; };
  const fileDay = (t) => { const d = new Date(t), n = new Date(), y = new Date(n); y.setDate(n.getDate() - 1); const u = d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }); return d.toDateString() === n.toDateString() ? u : d.toDateString() === y.toDateString() ? `Gestern, ${u}` : d.toLocaleDateString('de-DE', { day: 'numeric', month: 'short', ...(d.getFullYear() === n.getFullYear() ? {} : { year: 'numeric' }) }); };
  // Alles, was jemand übergeben hat, neueste zuerst
  async function filesDialog(key) {
    const a = agent(key), r = await call('files', { key }); if (!a || !r?.list) return;
    const show = (l) => modal(`${mHead(`Dateien von ${esc(a.name)}`)}${l.length ? `<ul class="fi">${l.map((x) => { const u = thumbs.get(x.id + (x.m || '')) || ''; return `<li><button type="button" class="fi-o" data-f="${esc(x.id)}" title="${esc(x.path)}">${u ? `<img src="${u}" alt="">` : `<i>${ic(x.kind === 'ton' ? 'vol' : 'read')}</i>`}<span><b>${esc(x.name)}</b><em>${fileDay(x.t)} · ${esc(fileDir(x.path))}</em></span>${x.neu ? '<b class="neu">geändert</b>' : ''}</button><button type="button" class="ib" data-d="${esc(x.id)}" title="Ordner zeigen" aria-label="Ordner zeigen: ${esc(x.name)}">${ic('dir')}</button></li>`; }).join('')}</ul>` : '<p class="hint">Hier liegt gerade keine Datei.</p>'}`, { focus: '.fi-o', onClick: async (e) => { const b = e.target.closest('[data-f],[data-d]'); if (!b) return; const q = await deck.outOpen(b.dataset.f || b.dataset.d, !!b.dataset.d); if (q.error) { if (/nicht mehr/.test(q.error)) b.closest('li').remove(); return flash(q.error); } if (b.dataset.f) b.querySelector('.neu')?.remove(); } });
    show(r.list); modalDone = () => setTimeout(() => $(`.card[data-key="${CSS.escape(key)}"] .out-all`)?.focus(), 0); let n = 0; for (const x of r.list.slice(0, 16)) if (/^(bild|pdf|video)$/.test(x.kind) && !thumbs.get(x.id + (x.m || ''))) { const u = await deck.outThumb(x.id).catch(() => null); if (u) { thumbs.set(x.id + (x.m || ''), u); n++; const i = [...E.modal.querySelectorAll('.fi-o')].find((y) => y.dataset.f === x.id)?.querySelector('i'); if (i) i.outerHTML = `<img src="${u}" alt="">`; } }
  }
  const outsOf = (a) => (a.out?.length ? `<div class="c-out">${a.out.slice(0, a.outC).map((x) => { const u = awake(a) ? thumbOf(x) : ''; return `<button class="out k-${x.kind}${u ? ' pic' : ''}" data-a="out-open" data-id="${esc(x.id)}" title="${esc(x.name)} öffnen${x.path ? ', mit Umschalt den Ordner zeigen' : ''}">${u ? `<img src="${u}" alt="">` : ic(x.kind === 'web' ? 'web' : x.kind === 'ton' ? 'vol' : 'read')}${midCut(x.name)}${x.neu ? '<b class="neu">geändert</b>' : ''}</button>`; }).join('')}${a.outN > a.out.slice(0, a.outC).filter((x) => x.path).length ? `<i class="brk"></i><button class="out-all" data-a="out-all" data-key="${esc(a.key)}">Alle ${a.outN} Dateien</button>` : ''}</div>` : '');
  // Ergebnis in einem Satz: der gesprochene Kurzbericht, sonst der Anfang der Antwort
  const outcome = (a) => (a.brief ? a.brief.replace(new RegExp(`^(?:Hier (?:ist|spricht)|Ich bin) ${a.name}[.,:!]?\\s*`, 'i'), '') : a.last).replace(/[*#`]/g, '').replace(/\s+/g, ' ').trim();
  const EQ = '<span class="eq" aria-hidden="true"><i></i><i></i><i></i><i></i></span>';
  // Spricht jemand, steht auf der Karte ein Lautsprecher zum Stummschalten. Wer stumm ist, behält dort den durchgestrichenen Lautsprecher zum Zurückholen
  const muteBtn = (a) => `<button class="c-mute${a.mute ? ' on' : ''}" data-a="mute-one" data-key="${esc(a.key)}" data-on="${a.mute ? 0 : 1}" title="${a.mute ? `${esc(a.name)} ist stumm. Klick: wieder sprechen lassen` : `${esc(a.name)} stumm schalten`}" aria-label="${a.mute ? `${esc(a.name)} wieder sprechen lassen` : `${esc(a.name)} stumm schalten`}">${ic(a.mute ? 'mute' : 'vol')}</button>`;
  const hearBtn = (a) => `<button class="hear${T.brief === a.key ? ' load' : ''}" data-a="hear" data-key="${esc(a.key)}" title="Bericht von ${esc(a.name)} anhören" aria-label="Bericht von ${esc(a.name)} anhören">${ic('vol')}<span class="eq"><i></i><i></i><i></i><i></i></span></button>`;
  // Was läuft weiter, obwohl gerade niemand tippt: Befehle, Unteragenten, Server
  const bgText = (a) => { const u = a.subs.filter((x) => x.status === 'working').length, l = [a.cmds.length ? (a.cmds.length === 1 ? 'Ein Befehl' : `${a.cmds.length} Befehle`) : '', u ? (u === 1 ? 'ein Unteragent' : `${u} Unteragenten`) : ''].filter(Boolean); return l.length ? `Wartet auf ${l.join(' und ').replace(/^Ein B/, 'einen B').replace('ein U', 'einen U')} und macht dann weiter` : 'Ein Befehl läuft noch, danach geht es weiter'; };
  const cmdRow = (a, c) => `<div class="sub-w"><button class="sub cmd" data-a="sel" data-key="${esc(a.key)}" title="${esc(c.cmd)}"><i class="gear"></i><span><b>${esc(cut(c.cmd, 60))}</b><em>${since(c.start, 'läuft seit ')}</em></span></button><button class="halt-1" data-a="halt-cmd" data-id="${esc(c.id)}" title="Diesen Befehl beenden" aria-label="Diesen Befehl beenden">${ic('stop')}</button></div>`;
  // Projekte auf der Karte: ein Klick darauf öffnet die Zuständigkeit
  const respRow = (a) => { if (a.human || a.desk) return ''; const l = a.projs || [], max = awake(a) ? 5 : 3, n = l.length > max ? max - 1 : max; return `<button class="c-resp" data-a="resp" data-key="${esc(a.key)}" title="${esc(l.length ? `Zuständig für ${l.map((x) => x.name).join(', ')}. Zum Ändern anklicken` : 'Projekte zuweisen')}">${l.slice(0, n).map((x) => `<span>${esc(x.name)}</span>`).join('')}${l.length > n ? `<span class="c-more">+${l.length - n}</span>` : ''}${l.length ? '' : `<span class="none">${ic('plus')}Projekt zuweisen</span>`}</button>`; };
  function card(c, a) {
    const was = c.state; c.state = a.state;
    if (was && was !== a.state && (a.state === 'done' || a.state === 'waiting')) { c.fx = a.state === 'done' ? ' burst' : ' alert'; clearTimeout(c.fxT); c.fxT = setTimeout(() => { c.fx = ''; c.card.classList.remove('burst', 'alert'); }, 1500); }
    c.card.className = `card s-${a.state}${awake(a) ? '' : ' mini'}${T.sel === a.key ? ' sel' : ''}${a.human ? ` human p-${presence(a)[0] || 'ohne'}` : a.asleep ? ' nap' : a.ptyId ? '' : ' ext'}${c.fx || ''}${V.who === a.key ? ' talking' : ''}`; c.card.dataset.key = a.key; c.card.style.setProperty('--c', aColor(a));
    c.card.setAttribute('aria-label', `${a.name}, ${STATE[a.state]}: ${a.title}`);
    const act = a.talk && a.state !== 'waiting' ? `<div class="c-act talk">${ic('say')}<span>${a.talk.dialog ? `<b>Im Gespräch mit ${esc(a.talk.with)}</b>${a.talk.asks ? ', überlegt gerade' : `: ${esc(cut(a.talk.q, 90))}`}` : a.talk.asks ? `Fragt ${esc(a.talk.with)}: ${esc(cut(a.talk.q, 100))}` : `Beantwortet eine Frage von ${esc(a.talk.with)}`}</span></div>`
      : T.ack?.key === a.key && Date.now() - T.ack.t < 4000 && a.state !== 'waiting' ? `<div class="c-act talk">${ic('say')}<span>${esc(T.ack.text)}</span></div>`
      : a.state === 'waiting' ? `<div class="c-act ask">${ic('ask')}<span>${esc(cut(a.waiting?.questions?.[0]?.q || (a.waiting?.why === 'permission prompt' ? `Darf ich? ${a.waiting?.text || ''}` : a.waiting?.text) || 'Rückfrage', 130))}</span></div>`
      : a.human ? humanLines(a)
      : a.activity && (a.state === 'working' || a.subs.some((x) => x.status === 'working')) ? `<div class="c-act">${ic(a.activity.icon)}<span>${a.human && unsent(a) ? '<b class="unsent">Noch nicht verschickt:</b> ' : ''}${esc(cut(a.activity.text, 110))}</span></div>`
      : a.state === 'background' ? `<div class="c-act">${ic('clock')}<span>${bgText(a)}</span></div><div class="c-run" aria-hidden="true"><i></i></div>`
      : a.last || a.brief ? `<div class="c-act quiet">${ic('done')}<span>${esc(cut(outcome(a), 150))}</span></div>` : '';
    const td = a.todos ? `<div class="c-plan" title="${esc(a.todos.now || 'Plan')}"><span>${Array.from({ length: Math.min(a.todos.all, 16) }, (_, i) => `<i class="${i < Math.round((a.todos.done / a.todos.all) * Math.min(a.todos.all, 16)) ? 'on' : ''}"></i>`).join('')}</span><em>${a.todos.done} von ${a.todos.all}</em></div>` : '';
    const pg = a.prog && !a.todos ? `<div class="c-prog"><span><i style="width:${Math.max(2, Math.min(100, (a.prog.n / a.prog.m) * 100)).toFixed(1)}%"></i></span><em>${progText(a.prog)}</em></div>` : a.prog ? `<div class="c-prog"><em>${progText(a.prog)}</em></div>` : '';
    put(c.card, `<span class="ava">${face(a, a.state)}${ring(a)}</span><div class="c-main"><div class="c-top"><b>${esc(a.name)}</b><span class="c-duty"${a.duty ? ` title="${esc(a.duty)}"` : ''}>${a.human ? esc(a.duty || 'Mensch') : esc(a.duty)}</span><span class="chip">${V.who === a.key ? `${EQ}Spricht` : `${here(a) ? '' : 'extern · '}${stateText(a)}`}${V.who === a.key ? '' : a.state === 'working' || a.state === 'waiting' || a.state === 'background' ? ' ' + since(a.state === 'background' ? Math.min(a.since, ...a.cmds.map((x) => x.start || a.since)) : a.since) : ''}</span>${a.ptyId && (a.state === 'working' || a.state === 'background') ? `<button class="halt-1" data-a="halt-one" data-key="${esc(a.key)}" title="${esc(a.name)} sofort anhalten" aria-label="${esc(a.name)} sofort anhalten">${ic('stop')}</button>` : ''}<button class="c-edit" data-a="agent-edit" data-key="${esc(a.key)}" title="${esc(a.name)} bearbeiten" aria-label="${esc(a.name)} bearbeiten">${ic('pen')}</button>${V.who === a.key || a.mute ? muteBtn(a) : a.hasReport ? hearBtn(a) : ''}</div>${respRow(a)}${a.fresh ? '' : `<div class="c-title"${a.human ? ' hidden' : ` data-l="${['working', 'waiting', 'background'].includes(a.state) ? 'Aktuell' : 'Zuletzt'}"`}>${esc(a.title)}</div>`}${act}${pg}${td}${outsOf(a)}</div>`);
    const srv = a.servers.slice(0, 3).map((s) => `<button class="sub srv" data-a="srv" data-key="${esc(a.key)}" title="${esc(s.cmd)}">${ic('server')}<span><b>${esc(s.label)} :${s.port}</b><em>${since(s.start, 'läuft ')}${s.lan ? ' · im Netzwerk erreichbar' : ''}</em></span></button>`).join('') + (a.servers.length > 3 ? `<button class="sub more" data-a="srv" data-key="${esc(a.key)}">und ${a.servers.length - 3} weitere Server</button>` : '');
    const run = a.subs, more = run.length > 4 ? run.length - 4 : 0;
    put(c.subs, run.slice(0, 4).map((x) => `<button class="sub s-${x.status}" data-a="sub" data-key="${esc(a.key)}" data-sub="${esc(x.id)}"><i class="s-dot"></i><span><b>${esc(x.title)}</b><em>${x.status === 'working' ? esc(cut(x.activity?.text || 'arbeitet', 70)) : x.status === 'done' ? (x.end - x.start > 1500 ? `fertig nach ${dur(x.end - x.start)}` : 'fertig') : 'beendet'}</em></span></button>`).join('') + (more ? `<button class="sub more" data-a="sel" data-key="${esc(a.key)}">und ${more} weitere</button>` : '') + a.cmds.slice(-3).map((x) => cmdRow(a, x)).join('') + srv);
  }

  // ---------- Leitungen: Zentrale → Abteilung → Mitarbeiter ----------
  // Alles liegt auf einer Mittelachse: Die Faser kommt mittig an der Abteilung an und läuft mittig hinter den Karten weiter
  // Hell oder dunkel: gilt für die Team-Ansicht, Terminals bleiben dunkel
  const light = () => document.body.classList.contains('light'), deep = (c) => { if (!light()) return c; const y = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2], k = Math.min(1, 0.46 / y), m = y * k; return c.map((x) => Math.max(0, Math.min(1, m + (x * k - m) * 1.35))); }; // auf Hell brauchen Farben Tiefe statt Leuchten
  function setTheme(v, keep) { document.body.classList.toggle('light', v === 'light'); if (keep !== false) localStorage.setItem('termdeck.theme', v); wireSig = ''; draw(); V.repaint(); }
  function setDesign(id) { if (window.thema.LIST.some((t) => t.id === id)) window.thema.set(id); wireSig = ''; draw(); V.repaint(); settle(); }
  // „Klassisch“ ist die eigene Form des Designs. „Schlicht“ hat keine, dort ist es der Ringkreisel
  const kernOf = (k = window.thema.kern()) => (k === 'klassisch' ? (window.thema.now.form === 'schlicht' ? 'kreisel' : window.thema.now.form) : k);
  function setKern(k) { window.thema.setKern(k); V.repaint(); settle(); }
  // Vorschau der Zentralen: alle aus einer unsichtbaren Leinwand, in echt und bewegt, solange das Fenster offen ist
  let vorschau = null;
  function kernBilder(f) {
    const orb = (vorschau ||= (() => { const c = document.createElement('canvas'), o = window.makeSpace(c); return { c, o }; })()), w = 76, r = Math.min(devicePixelRatio || 1, 2); let t = 20, last = 0, n = 0; if (!orb.o.ok()) return f.classList.add('ohne-gl');
    const bild = (dt, alle) => { t += dt; for (const e of f.querySelectorAll(alle ? 'canvas[data-kv], canvas[data-fo]' : 'canvas[data-kv]')) { const D = e.dataset.fo ? window.thema.LIST.find((x) => x.id === e.dataset.fo) : window.thema.now, k = e.dataset.fo ? D.form : kernOf(e.dataset.kv); /* oben die Designs, je ein Standbild */ orb.o.size(w, w, r); orb.o.paint({ low: w, t, dt, t0: t, x: w / 2, y: w / 2, calm: false, H: w / 2 - 1, amp: 0.3, lit: 1, on: 0.6, K: [0.75, 0.79, 0.86], st: { listen: 0, think: 0, speak: 0.35 }, form: 'schlicht', kern: k, plasma: D.plasma, metal: D.metall, rim: D.streif, day: light() ? 1 : 0, ox: 0, oy: 0 }); if (e.width !== orb.c.width) e.width = e.height = orb.c.width; const g = e.getContext('2d'); g.clearRect(0, 0, e.width, e.height); g.drawImage(orb.c, 0, 0); } };
    f.neu = () => bild(0.04, true); for (let i = 0; i < 12; i++) bild(0.04, i > 10); if (reduced.matches) return; const lauf = (now) => { if (!f.isConnected) return; requestAnimationFrame(lauf); if (now - last < 45 || document.hidden) return; const z = performance.now(); bild(Math.min(0.05, (now - last) / 1000)); last = now + Math.min(700, (performance.now() - z) * 4); /* auf langsamen Rechnern seltener */ }; requestAnimationFrame(lauf);
  }
  // Weicher Wechsel vom angeklickten Punkt aus
  function swap(b, f) { const q = b.getBoundingClientRect(), R = document.documentElement; if (!document.startViewTransition || reduced.matches || document.hidden) return f(); R.style.setProperty('--ix', `${q.x + q.width / 2}px`); R.style.setProperty('--iy', `${q.y + q.height / 2}px`); const v = document.startViewTransition(f); for (const p of [v.ready, v.finished]) p.catch(() => {}); } // schnell hintereinander: der neue Wechsel löst den alten ab
  // Auswahl der Designs: Jede Karte zeigt Fläche, Karte und Kugel in den echten Farben, im gerade gewählten Hell oder Dunkel
  function designDialog() {
    const tile = (t) => { const n = light() ? 0 : 1, g = t.grund[n]; return `<button type="button" class="th" role="radio" aria-checked="${t.id === window.thema.now.id}" data-th="${t.id}" style="--g0:${g[0]};--g1:${g[2]};--k:${t.karte[n]};--d:${t.dim[n]};--m:${t.kugel[n]}"><span class="th-p" data-form="${t.form}">${t.form === 'schlicht' ? '<i></i>' : `<canvas data-fo="${t.id}" width="76" height="76" aria-hidden="true"></canvas><i></i>`}<s></s><u></u><u></u></span><b>${esc(t.name)}</b><em>${esc(t.note)}</em></button>`; };
    const html = () => `${mHead('Design')}<div class="th-m" role="radiogroup" aria-label="Hell oder dunkel">${[['dark', 'Dunkel'], ['light', 'Hell']].map(([k, l]) => `<button type="button" role="radio" aria-checked="${(k === 'light') === light()}" data-tm="${k}">${l}</button>`).join('')}</div><div class="th-g" role="radiogroup" aria-label="Design">${window.thema.LIST.map(tile).join('')}</div><h3 class="kg-h" id="kg-h">Zentrale bei ${esc(window.thema.now.name)}</h3><div class="kg" role="radiogroup" aria-labelledby="kg-h">${window.thema.KERNE.map((k) => `<button type="button" class="th" role="radio" aria-checked="${k.id === window.thema.kern()}" data-kn="${k.id}"><span class="kg-p">${k.id === 'flach' ? '<i></i>' : `<canvas data-kv="${k.id}" width="76" height="76" aria-hidden="true"></canvas>`}</span><b>${esc(k.name)}</b><em>${esc(k.note.replace('*', window.thema.now.name))}</em></button>`).join('')}</div><p class="hint">Jedes Design merkt sich seine eigene Zentrale. Gilt für diesen Rechner. Am Handy wählst du das Design in den Einstellungen der App.</p><footer><button type="button" class="pri" data-a="modal-x">Fertig</button></footer>`;
    const f = modal(html(), { focus: '.th[aria-checked=true]', onClick: (e) => { const b = e.target.closest('[data-th], [data-tm], [data-kn]'); if (!b) return; if (b.dataset.kn) { setKern(b.dataset.kn); for (const x of f.querySelectorAll('[data-kn]')) x.setAttribute('aria-checked', x === b); return; } const { th, tm } = b.dataset; swap(b, () => { if (th) setDesign(th); else setTheme(tm); if (!f.isConnected) return; f.innerHTML = html(); f.neu?.(); $(th ? `[data-th=${th}]` : `[data-tm=${tm}]`, f)?.focus(); }); } });
    kernBilder(f); f.addEventListener('keydown', (e) => { const g = e.target.closest?.('[role=radiogroup]'), d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!g || !d) return; e.preventDefault(); const l = [...g.children]; l[(l.indexOf(e.target) + d + l.length) % l.length].focus(); });
    return f;
  }
  const soft = (h) => { const c = rgb(h), g = [0.7, 0.72, 0.76]; return '#' + c.map((x, i) => Math.round((light() ? x : x * 0.68 + g[i] * 0.32) * 255).toString(16).padStart(2, '0')).join(''); };
  let wireSig = '', wireT = 0, calmT = 0, calmN = 0;
  function wires() { if (!wireT) wireT = requestAnimationFrame(() => { wireT = 0; drawWires(); }); }
  // Nach jeder Änderung noch einmal messen, bis alles steht: Karten gleiten und wechseln die Höhe, ohne dass die Fläche ihre Größe ändert
  function settle() { calmN = 0; clearTimeout(calmT); const go = () => { wires(); if (++calmN < 4) calmT = setTimeout(go, 420); }; calmT = setTimeout(go, 420); }
  const local = (r, o) => ({ x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height });
  function drawWires() {
    if (!isOn() || !T.state) return;
    const o = E.canvas.getBoundingClientRect(), orb = local(E.orb.getBoundingClientRect(), o), cx0 = orb.x + orb.w / 2, cy0 = orb.y + orb.h / 2;
    const base = [], runs = [], at = new Map(), ports = [], row0 = E.depts.children[0]?.offsetTop || 0, tops = topDepts(), H = orb.w / 2, f = (n) => Math.round(n * 10) / 10;
    const busyIn = (id) => T.state.agents.some((x) => ['working', 'waiting', 'background'].includes(x.state) && inside(x.dept, id));
    // Vom Kopf der Abteilung führt eine Schiene links an den Kacheln vorbei, zu jeder Kachel geht ein eigener Abzweig.
    // Es leuchtet nur der Weg zu denen, die gerade etwas tun. So sieht man, wo die Arbeit wirklich ankommt.
    const crew = (d, h, trunk, arm) => {
      const x = f(h.x + h.w / 2), y0 = f(h.y + h.h), rx = f(h.x + 7), way = (y, to) => { const r = Math.max(2, Math.min(12, (y - y0) / 2)); return `M${x} ${y0}H${rx + r}Q${rx} ${y0} ${rx} ${f(y0 + r)}V${f(y - r)}Q${rx} ${y} ${rx + r} ${y}H${f(to)}`; };
      const dim = [], lit = [], end = (y, to) => dim.push([f(y), to]);
      const go = (l, own) => {
        for (const k of l.keep || []) {
          const c = cards.get(k); if (!c) continue; let r = local(c.card.getBoundingClientRect(), o), shut = false; if (!r.w) { for (const p of upOf(l.el.dataset.dept)) { const g = lanes.get(p.id)?.faces, b = g && !g.hidden && [...g.children].find((z) => z.dataset.key === k), q = b && b.getBoundingClientRect(); if (q?.width) { r = local(q, o); shut = g; break; } } if (!shut) continue; }
          const a = agent(k), bg = a?.state === 'background', on = !!a && (a.state === 'working' || a.state === 'waiting' || bg), col = a?.state === 'waiting' ? '#ffc24b' : a ? aColor(a) : d.color, y = f(r.y + Math.min(shut ? r.h / 2 : 46, r.h / 2)), to = shut ? local(shut.getBoundingClientRect(), o).x : r.x;
          if (shut) { const w = local(shut.getBoundingClientRect(), o); r = { ...r, x: w.x, w: w.w }; }
          at.set(k, { x: r.x + r.w, y: r.y + Math.min(34, r.h / 2), l: r.x, w: r.w }); if (own) end(y, to); if (on) lit.push({ k, y, to, col, bg, ask: a.state === 'waiting' });
        }
      };
      const l = lanes.get(d.id); go(l, true); for (const k of kidsOf(d.id)) { const q = lanes.get(k.id); if (!q) continue; const g = local(q.el.getBoundingClientRect(), o), e = local(q.head.getBoundingClientRect(), o); end(e.y + e.h / 2, g.x); for (const x of [{ d: k }, ...tree(k.id)]) if (lanes.has(x.d.id)) go(lanes.get(x.d.id), false); }
      const line = (z, col, cls, active) => { base.push(`<path d="${z}" pathLength="1" style="--c:${col}" class="${cls}"/>`); runs.push({ dept: d.id, still: true, d: [z], c: col, active }); };
      dim.sort((a, b) => b[0] - a[0]).forEach(([y, to], n) => line(n ? `M${rx} ${f(y - 8)}Q${rx} ${y} ${rx + 8} ${y}H${f(to)}` : way(y, to), d.color, '', false));
      for (const t of lit.sort((a, b) => b.y - a.y)) { const z = way(t.y, t.to); line(z, d.color, `on${t.bg ? ' bg' : ''}`, true); if (t.ask) line(`M${rx + 8} ${t.y}H${f(t.to)}`, t.col, 'on ask', true); runs.push({ run: true, key: t.k, dept: d.id, d: [trunk, z], c: t.col, active: true, bg: t.bg, ask: t.ask, leise: !!arm }); if (arm) runs.push({ run: true, key: '', dept: d.id, still: true, d: [arm, z], c: t.col, active: true, bg: t.bg, ask: t.ask }); }
    };
    // Führen mehrere Wege durch denselben Spalt, gehen sie dort als eine neutrale Sammelbahn. Farbe bekommt jeder erst am Abzweig
    const slot = new Map(), gap = (h, dx) => f(dx > 0 || (h.x < 60 && dx > -h.w / 2) ? h.x - 15 : h.x + h.w + 15); if (tops.length > 3) for (const d of tops) { const l = lanes.get(d.id); if (!l) continue; const h = local(l.head.getBoundingClientRect(), o), dx = h.x + h.w / 2 - cx0; if (l.el.offsetTop <= row0 + 20 || E.depts.offsetWidth <= h.w * 1.5) continue; const x = gap(h, dx), g = [...slot.values()].find((q) => Math.abs(q.x - x) < 26); if (g) { g.l.push(d.id); g.y = Math.max(g.y, h.y - 40); slot.set(d.id, g); } else slot.set(d.id, { x, l: [d.id], y: h.y - 40 }); }
    for (const g of new Set(slot.values())) if (g.l.length > 1) { const act = g.l.some(busyIn), dx = g.x - cx0, y = f(local(E.depts.children[0].getBoundingClientRect(), o).y + 4), ox = f(cx0 + (Math.abs(dx) < 40 ? 0 : Math.sign(dx) * H * 0.3)), oy = f(cy0 + Math.sqrt(H * H * 0.931 - (ox - cx0) ** 2)), c = '#8d949f'; g.way = `M${ox} ${oy}C${f(ox + (g.x - ox) * 0.46)} ${f(oy + (y - oy) * 0.42)} ${g.x} ${f(oy + (y - oy) * 0.22)} ${g.x} ${y}`; g.id = `*${g.l[0]}`; ports.push([ox - orb.x, oy - orb.y, { id: g.l.find(busyIn) || g.l[0], color: c }]); const d = `${g.way}V${f(g.y)}`; base.push(`<path d="${d}" pathLength="1" style="--c:${c}" class="${act ? 'on' : ''}"/>`); runs.push({ dept: g.id, d: [d], c, active: act }); if (act) runs.push({ run: true, key: g.id, dept: g.id, d: [d], c, active: true }); }
    for (const d of tops) {
      const l = lanes.get(d.id); if (!l) continue; const G = slot.get(d.id)?.way && slot.get(d.id), h = local(l.head.getBoundingClientRect(), o), tx = f(h.x + h.w / 2), ty = f(h.y), dx = tx - cx0, second = l.el.offsetTop > row0 + 20, wide = E.depts.offsetWidth > h.w * 1.5;
      const th = Math.PI / 2 - Math.max(-1, Math.min(1, dx / 620)) * 1.02 + (second ? 0.16 * (dx < 0 ? -1 : 1) : 0), ox = f(cx0 + Math.cos(th) * H * 0.965), oy = f(cy0 + Math.sin(th) * H * 0.965); const chain = second && !wide; if (!chain && !G) ports.push([ox - orb.x, oy - orb.y, d]);
      let trunk, arm = null; const curve = (x, y) => `M${ox} ${oy}C${f(ox + (x - ox) * 0.46)} ${f(oy + (y - oy) * 0.42)} ${x} ${f(oy + (y - oy) * 0.22)} ${x} ${y}`;
      if (chain) { const p = local(l.el.previousElementSibling.getBoundingClientRect(), o); trunk = `M${tx} ${f(p.y + p.h + 8)}V${ty}`; } // eine Spalte: Abteilungen hängen untereinander an derselben Achse
      else if (G) { const t = `C${G.x} ${f(ty - 14)} ${tx} ${f(ty - 34)} ${tx} ${ty}`; trunk = `${G.way}V${f(ty - 40)}${t}`; arm = `M${G.x} ${f(ty - 40)}${t}`; }
      else if (!second) trunk = Math.abs(dx) < 3 ? `M${tx} ${oy}V${ty}` : curve(tx, ty);
      else { const gx = f(dx > 0 || h.x < 60 && dx > -h.w / 2 ? h.x - 15 : h.x + h.w + 15), y = f(local(E.depts.children[0].getBoundingClientRect(), o).y + 4); trunk = `${curve(gx, y)}V${f(ty - 40)}C${gx} ${f(ty - 14)} ${tx} ${f(ty - 34)} ${tx} ${ty}`; } // zweite Reihe: durch den Spalt zwischen den Spalten
      const act = busyIn(d.id); base.push(`<path d="${arm || trunk}" pathLength="1" style="--c:${d.color}" class="${act ? 'on' : ''}"/>`); runs.push({ dept: d.id, still: !!arm, d: [arm || trunk], c: d.color, active: act });
      crew(d, h, trunk, arm);
    }
    { // Für alle da: eigene kurze Bahn von der Kugel zur Reihe, von dort ein Abzweig zu jeder Karte
      const l = lanes.get(ALL.id), ks = [...(l?.keep || [])].filter((k) => cards.has(k)); if (ks.length) {
        const h = local(l.head.getBoundingClientRect(), o), hx = f(h.x + h.w / 2), hy = f(h.y + h.h), act = busyIn(ALL.id), trunk = `M${f(cx0)} ${f(cy0 + H * 0.965)}V${f(h.y)}`; if (!ports.some(([x]) => Math.abs(x - H) < 9)) ports.push([H, H + H * 0.965, ALL]);
        base.push(`<path d="${trunk}" pathLength="1" style="--c:${ALL.color}" class="${act ? 'on' : ''}"/>`); runs.push({ dept: ALL.id, d: [trunk], c: ALL.color, active: act }); const top = Math.min(...ks.map((k) => local(cards.get(k).card.getBoundingClientRect(), o).y));
        for (const k of ks) {
          const r = local(cards.get(k).card.getBoundingClientRect(), o), a = agent(k), bg = a?.state === 'background', ask = a?.state === 'waiting', on = !!a && (a.state === 'working' || ask || bg), x = f(r.x + r.w / 2), y = f(r.y), m = f((hy + y) / 2), w = x > hx ? 1 : -1, q = f(Math.min(12, (y - hy) / 2, Math.abs(x - hx) / 2)); at.set(k, { x: r.x + r.w, y: r.y + Math.min(34, r.h / 2), l: r.x, w: r.w });
          const z = r.y > top + 8 ? `M${x} ${f(y - 14)}V${y}` : Math.abs(x - hx) < 3 ? `M${hx} ${hy}V${y}` : `M${hx} ${hy}V${f(m - q)}Q${hx} ${m} ${f(hx + q * w)} ${m}H${f(x - q * w)}Q${x} ${m} ${x} ${f(m + q)}V${y}`, col = ask ? '#ffc24b' : a ? aColor(a) : ALL.color;
          base.push(`<path d="${z}" pathLength="1" style="--c:${ask ? col : ALL.color}" class="${on ? `on${bg ? ' bg' : ''}${ask ? ' ask' : ''}` : ''}"/>`); runs.push({ dept: ALL.id, still: true, d: [z], c: ask ? col : ALL.color, active: on }); if (on) runs.push({ run: true, key: k, dept: ALL.id, d: [trunk, z], c: col, active: true, bg, ask });
        }
      }
    }
    put(E.lamps, ports.map(([x, y, d]) => `<i class="${busyIn(d.id) ? 'on' : ''}" style="--c:${d.color};left:${x}px;top:${y}px"></i>`).join(''));
    // Kollegen im Gespräch: eigene Bahn von Karte zu Karte
    const arc = (a, b) => { const same = Math.abs(a.x - b.x) < 20, [x1, x2] = same ? [a.x, b.x] : a.x < b.x ? [a.x, b.l] : [a.l, b.x], k = a.x < b.x || same ? 1 : -1, bend = same ? 34 : Math.min(90, Math.abs(x2 - x1) / 2 + 20); return `M${x1} ${a.y}C${x1 + k * bend} ${a.y} ${same ? x2 + bend : x2 - k * bend} ${b.y} ${x2} ${b.y}`; };
    for (const a of T.state.agents) if (a.talk?.asks && at.has(a.key)) for (const n of String(a.talk.with || '').split(', ')) { const b = T.state.agents.find((x) => x.name === n); if (!b || !at.has(b.key)) continue; const d = arc(at.get(a.key), at.get(b.key)); base.push(`<path d="${d}" pathLength="1" style="--c:${aColor(a)}" class="on"/>`); for (const run of [false, true]) runs.push({ run, key: a.key + b.key, dept: 'x' + a.key, d: [d], c: aColor(a), active: true, still: true }); }
    // Direkt geschriebene Nachrichten: dieselbe Bahn, solange sie frisch sind oder gerade bearbeitet werden
    for (const x of T.state.lines || []) { if (!at.has(x.from) || !at.has(x.to) || runs.some((q) => q.key === x.from + x.to || q.key === x.to + x.from)) continue; const d = arc(at.get(x.from), at.get(x.to)), c = aColor(agent(x.from)); base.push(`<path d="${d}" pathLength="1" style="--c:${c}" class="on post"/>`); for (const run of [false, true]) runs.push({ run, key: x.from + x.to, dept: 'x' + x.from, d: [d], c, active: true, still: true }); }
    const plan = [];
    for (const j of T.state.jobs) if (j.from && at.has(j.from) && at.has(j.to)) {
      const a = at.get(j.from), b = at.get(j.to), same = Math.abs(a.x - b.x) < 20, up = Math.max(30, Math.abs(a.y - b.y) * 0.4);
      const [x1, x2] = same ? [a.x, b.x] : a.x < b.x ? [a.x, b.l] : [a.l, b.x], k = a.x < b.x || same ? 1 : -1, bend = same ? 34 : Math.min(90, Math.abs(x2 - x1) / 2 + 20);
      plan.push(`<path d="M${x1} ${a.y}C${x1 + k * bend} ${a.y} ${same ? x2 + bend : x2 - k * bend} ${b.y} ${x2} ${b.y}"/><circle cx="${x2}" cy="${b.y}" r="4"/>`);
    }
    E.svg.setAttribute('width', E.canvas.offsetWidth); E.svg.setAttribute('height', E.canvas.offsetHeight);
    const act = base.filter((x) => /class="on/.test(x)), rest = base.filter((x) => !/class="on/.test(x)); put($('.w-base', E.svg), rest.join('') + act.join('')); put($('.w-plan', E.svg), plan.join('')); // sichtbar nur, wenn die Grafikkarte ausfällt
    const sig = JSON.stringify(runs); if (sig === wireSig) return; wireSig = sig; const seen = new Map();
    const pointsOf = (d) => { let r = seen.get(d); if (r) return r; const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d); const L = p.getTotalLength(), n = Math.max(1, Math.round(L / 6)); r = []; for (let q = 0; q <= n; q++) { const t = p.getPointAtLength((L * q) / n); r.push([t.x, t.y]); } seen.set(d, r = { L, r }); return r; };
    V.strands(runs.map((r, i) => ({ ...r, c: deep(rgb(r.run ? r.c : soft(r.c))), pts: r.d.flatMap((d) => pointsOf(d).r), trunk: r.still ? 0 : pointsOf(r.d[0]).L, off: i * 157 })));
  }
  // Feder als CSS-Kurve: schwingt einmal sanft über und kommt zur Ruhe
  const SPRING = 'linear(' + Array.from({ length: 41 }, (_, i) => { const x = i / 40, z = 0.58, o = 13, d = o * Math.sqrt(1 - z * z); return i === 40 ? 1 : (1 - Math.exp(-z * o * x) * (Math.cos(d * x) + ((z * o) / d) * Math.sin(d * x))).toFixed(4); }).join() + ')';
  // Ein Auftrag fliegt als Ball: von der Kugel zur Kraft (from leer) oder von Kraft zu Kraft. Echter Wurf: gleichmäßig zur Seite, Schwerkraft nach unten
  let lastBall = 0;
  function flight(from, to) {
    const face = (k) => { const c = cards.get(k)?.card; if (c?.offsetParent && c.getBoundingClientRect().height) return $('.ava', c) || c; for (let d = deptOf(agent(k)?.dept); d; d = deptOf(d.parent)) { const h = lanes.get(d.id)?.el.querySelector('.d-head'); if (h?.offsetParent) return h; } return null; }; // eingeklappt: zum Kopf des Bereichs
    let src = from ? face(from) : E.orb, dst = face(to); if (!src || !dst || !isOn() || document.hidden || reduced.matches) return;
    const wait = Math.max(0, lastBall + 170 - performance.now()); lastBall = performance.now() + wait; // mehrere Aufträge auf einmal: ein Ball nach dem anderen
    // Liegt das Profilbild außerhalb des sichtbaren Teils, verlässt der Ball dort das Bild, statt am Rand an der falschen Stelle zu landen
    const mid = (el) => { const r = el.getBoundingClientRect(), v = E.scroll.getBoundingClientRect(); return [r.left + r.width / 2, Math.max(v.top - 60, Math.min(v.bottom + 60, r.top + r.height / 2))]; };
    setTimeout(() => {
      if (!src.isConnected) src = face(from); if (!dst.isConnected) dst = face(to); if (!src || !dst) return; // inzwischen neu gezeichnet
      const [x1, y1] = mid(src), [x2, y2] = mid(dst), dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy), D = Math.min(1300, 720 + len * 0.42), up = Math.min(170, 60 + len * 0.17), col = from ? aColor(agent(from)) : aColor(agent(to)) || '#c9d6ff', N = 56;
      // Die ganze Flugbahn steht vorher fest und läuft auf der Grafikkarte: Sie ruckelt auch dann nicht, wenn nebenher die Karten neu gezeichnet werden.
      // Kurz ausholen, dann gleichmäßig zur Seite, senkrecht wirkt die Schwerkraft; im Flug streckt sich der Ball etwas in Flugrichtung
      const weg = (k) => (k < 0.16 ? (k * k) / 0.32 / 0.92 : (k - 0.08) / 0.92), at = (k) => { const e = weg(k); return [x1 + dx * e, y1 + dy * e - 4 * up * e * (1 - e), e]; };
      const path = (size, last) => Array.from({ length: N + 1 }, (_, i) => { const k = i / N, [x, y, e] = at(k), [u, v] = at(Math.min(1, k + 0.01)), [p, q] = at(Math.max(0, k - 0.01)), w = Math.atan2(v - q, u - p), sp = Math.min(1, Math.hypot(u - p, v - q) / 26), st = 0.16 * sp * Math.sin(Math.PI * e), z = size * (0.4 + 0.6 * Math.min(1, k * 6)) * (1 + 0.26 * Math.sin(Math.PI * e)); return { offset: k, transform: `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) rotate(${w.toFixed(4)}rad) scale(${(z * (1 + st)).toFixed(4)},${(z * (1 - st)).toFixed(4)}) rotate(${(-w).toFixed(4)}rad)`, opacity: last * Math.min(1, k * 9) }; });
      const rahmen = document.createElement('div'), box = document.createElement('div'); rahmen.className = box.className = 'ball'; rahmen.append(box); root.append(rahmen); let gone = false, raf = 0; const end = () => { if (gone) return; gone = true; cancelAnimationFrame(raf); clearTimeout(safe); rahmen.remove(); };
      const tail = 7, make = (n) => { const el = document.createElement('div'); el.className = n ? 'packet tail' : 'packet'; el.style.setProperty('--c', col); box.append(el); return el.animate(path(n ? 0.86 - n * 0.095 : 1, n ? 0.3 * (1 - n / (tail + 1)) : 1), { duration: D, delay: n * 17, easing: 'linear', fill: 'both' }); };
      for (let n = tail; n > 0; n--) make(n); const main = make(0);
      // Das Ziel wird in jedem Bild neu angepeilt, auch wenn die Karte rückt, gescrollt oder neu gezeichnet wird. Der Abwurf bleibt, wo er war, zum Ziel hin
      // wird die Bahn immer genauer nachgeführt. Gefangen wird deshalb immer auf dem Profilbild, und bis zum Schluss bleibt der Ball darauf liegen
      let ox = 0, oy = 0; const folge = (fertig) => {
        if (!dst.isConnected || !dst.getClientRects().length) dst = face(to) || dst; if (!dst.isConnected) return; const k = fertig ? 1 : Math.min(1, Math.max(0, (main.currentTime || 0) / D)), [u, v] = mid(dst), g = k >= 1 ? 1 : Math.max(0.16, k ** 4), s = E.scroll.getBoundingClientRect(), raus = v < s.top || v > s.bottom;
        ox += (u - x2 - ox) * g; oy += (v - y2 - oy) * g; const e = Math.min(1, weg(k)); box.style.transform = `translate3d(${(ox * e).toFixed(2)}px,${(oy * e).toFixed(2)}px,0)`; rahmen.style.clipPath = raus ? `inset(${v < s.top ? s.top : 0}px 0 ${v > s.bottom ? Math.max(0, innerHeight - s.bottom) : 0}px 0)` : '';
      }, safe = setTimeout(end, D + 4000), lauf = () => { if (gone) return; folge(main.playState === 'finished'); raf = requestAnimationFrame(lauf); }; raf = requestAnimationFrame(lauf);
      const push = from ? src.closest('.card') : null; push?.animate([{ transform: 'none' }, { transform: 'translateY(4px)', offset: 0.3 }, { transform: 'none' }], { duration: 420, easing: 'ease-out' });
      main.finished.then(() => {
        if (gone) return; folge(true); const b = dst.closest('.card') || dst; b.animate([{ transform: 'translateY(6px)' }, { transform: 'none' }], { duration: 900, easing: SPRING }); b.classList.add('got'); setTimeout(() => b.classList.remove('got'), 900);
        // Gefangen: Der Ball sinkt weich ein, ein feiner Ring läuft aus
        const ring = document.createElement('div'); ring.className = 'catch'; ring.style.setProperty('--c', col); ring.style.left = x2 + 'px'; ring.style.top = y2 + 'px'; box.append(ring); ring.animate([{ transform: 'scale(.5)', opacity: 0.75 }, { transform: 'scale(1.9)', opacity: 0 }], { duration: 620, easing: 'cubic-bezier(.16,.8,.3,1)', fill: 'both' });
        const el = main.effect.target; el.animate([{ scale: 1, opacity: 1 }, { scale: 0.25, opacity: 0 }], { duration: 240, easing: 'cubic-bezier(.3,0,.6,1)', fill: 'both' }); setTimeout(end, 640);
      }, end);
    }, wait);
  }
  { const ro = new ResizeObserver(() => { wires(); settle(); }); for (const x of [E.canvas, E.orb.parentNode, E.orb.closest('.tm-top'), E.hello, E.need]) if (x) ro.observe(x); }
  for (const x of [E.depts, E.cross]) new ResizeObserver(() => wires()).observe(x);

  // ---------- Seitenleiste ----------
  function select(key, tab) {
    if (T.sel !== key) { T.saTab = ''; T2.q = ''; T.toEnd = key; } T.sel = key; T.detail = null; T.screen = null;
    if (tab) T.tab = tab;
    for (const [k, c] of cards) c.card.classList.toggle('sel', k === key);
    E.side._mode = null; drawSide(); if (T.state?.agents.some((a) => a.state === 'waiting' || a.question || a.openQs?.length)) draw(); // Frage nur an einer Stelle zeigen
    if (key) loadDetail().then(() => deck.team('seen', { key }));
  }
  let detailBusy = false;
  async function loadDetail() {
    const key = T.sel; if (!key || detailBusy) return;
    detailBusy = true;
    try {
      const d = await deck.team('detail', { key });
      const scr = agent(key)?.state === 'waiting' && agent(key)?.ptyId ? await deck.team('screen', { key }) : null;
      if (T.sel === key) { T.detail = d; T.screen = scr; drawSide(); }
    } finally { detailBusy = false; }
  }
  setInterval(() => { if (isOn() && T.sel && !document.hidden) loadDetail(); }, 1500);

  const sideBtn = () => `<button class="ib side-x" data-a="side" title="Chat ausblenden (Taste C)">${ic('hide')}</button>`;
  function drawSide() {
    if (!isOn() || !T.state) return;
    const off = root.classList.contains('side-off'), peek = off && !!(T.sel || T.steps || T.peek); if (root.classList.toggle('side-peek', peek) !== E.side._peek) { E.side._peek = peek; setTimeout(wires, 260); }
    // Ohne Chat erscheint die Antwort der Zentrale kurz über der Eingabe
    const last = T.chat.at(-1), txt = T.busy ? T.live || '…' : last?.who === 'z' && last.t > (T.capX || 0) ? last.text : ''; E.cap.hidden = !(off && !peek && txt);
    if (!E.cap.hidden) put(E.cap, `<div class="md">${mdToHtml(txt, { chat: true })}</div><button type="button" class="ib" data-a="cap-open" title="Im Chat zeigen">${ic('say')}</button><button type="button" class="ib" data-a="cap-x" title="Schließen">${ic('x')}</button>`);
    const a = T.sel && agent(T.sel), mode = a ? 'agent:' + a.key : 'z';
    if (E.side._mode !== mode) {
      E.side._mode = mode;
      E.side.innerHTML = a ? '<div class="sd-head"></div><nav class="sa-tabs"><div class="t-row_"><button data-a="sa-tab" data-t="">Gespräch</button><button data-a="sa-tab" data-t="team">Kollegen</button><button data-a="sa-tab" data-t="details">Details</button></div></nav><div class="sd-body sa-body"><div class="sa-top"></div><div class="tlog" tabindex="0"></div><button class="to-end" data-a="to-end" hidden>' + ic('down') + 'Zum neuesten</button><div class="sa-rest"></div><div class="sa-ask"></div></div><form class="sd-compose"></form>' : `<nav class="sd-tabs"><div class="z-head"><b></b><em></em><button class="sd-voice sd-voices" data-a="voices" title="Stimmen verteilen">${ic('voice')}</button><button data-a="z-more" title="Mehr">${ic('more')}</button>${sideBtn()}</div><div class="t-row_">${[['zentrale', 'Chat'], ['aufgaben', 'Aufgaben'], ['wissen', 'Wissen'], ['server', 'Server'], ['verlauf', 'Verlauf']].map(([k, n]) => `<button data-a="tab" data-tab="${k}">${n}${k === 'wissen' ? '<i class="k-dot" hidden></i>' : ''}</button>`).join('')}</div></nav><div class="sd-body tab-${T.tab}"></div>`;
      glide($('.t-row_', E.side)); if (a) composer(a);
    }
    let body = $('.sd-body', E.side);
    if (a) return sideAgent(a, body);
    if (E.side._tab !== T.tab || !body._tab) { E.side._tab = T.tab; const n = Object.assign(document.createElement('div'), { className: `sd-body tab-${T.tab}`, _tab: true }); body.replaceWith(n); body = n; for (const b of E.side.querySelectorAll('[data-tab]')) b.classList.toggle('on', b.dataset.tab === T.tab); }
    put($('.z-head b', E.side), esc(zn() || 'Zentrale')); put($('.z-head em', E.side), restText());
    const kd = $('.k-dot', E.side); if (kd) kd.hidden = !T.state.know?.ideas;
    if (T.tab === 'zentrale') sideChat(body); else if (T.tab === 'aufgaben') sideTasks(body); else if (T.tab === 'server') sideServers(body); else if (T.tab === 'wissen') sideKnow(body); else sideLog(body);
  }

  // --- Kopieren ---
  const copyBtn = `<button class="ib cp" data-a="copy" title="Kopieren">${ic('copy')}</button>`;
  const selecting = (el) => { const s = getSelection(); const y = !!s?.toString() && el.contains(s.anchorNode); if (y) E.side._late = true; return y; };
  document.addEventListener('selectionchange', () => { if (E.side._late && !getSelection()?.toString()) { E.side._late = false; drawSide(); } });

  // --- Mitschrift: was im Terminal passiert, fortlaufend und kopierbar ---
  const toNext = (el, n) => { el.scrollTop += n.getBoundingClientRect().top - el.getBoundingClientRect().top - 4; };
  T.sent = {}; T.moreOpen = new Set(); T.nextSeen = new Set(); T.tech = localStorage.getItem('termdeck.tech') === '1';
  // Im Chat steht Klartext: Codeblöcke sind zugeklappt, aus Pfaden werden Namen. „Technische Einzelheiten“ im Menü zeigt alles
  // Links öffnen im Browser, Kästen kopieren genau ihren Text. Gilt überall, wo Antworten stehen
  document.addEventListener('click', (e) => { const l = e.target.closest?.('a.lk'), k = e.target.closest?.('[data-kopie]'); if (!l && !k) return; e.preventDefault(); e.stopPropagation(); if (l) return deck.openLink(l.href); deck.clipWrite(k.closest('.kopie').querySelector('div').textContent).then((ok) => flash(ok ? 'Kopiert' : 'Kopieren hat nicht geklappt. Markier den Text im Kasten und drück Strg+C.')); }, true);
  const plainText = (t) => String(t || '').replace(/```[\s\S]*?(```|$)/g, ' ').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/(\*\*|__|`|^#+\s*|^[-*]\s+)/gm, '').replace(/\s+/g, ' ').trim();
  const mdt = (raw, t = String(raw ?? '').replace(/^[ \t>*_]*GESAGT[ *_]*:[ *_]*/im, '')) => (T.tech ? mdToHtml(t, { chat: true }) : mdToHtml(t, { chat: true }).replace(/(?:<pre>[\s\S]*?<\/pre>\s*)+/g, (m) => `<details class="code"><summary>Technischer Teil</summary>${m}</details>`).replace(/<code>([^<]*)<\/code>/g, (m, x) => `<span class="fn" title="${x}">${/^https?:/.test(x) ? x.replace(/^https?:\/\//, '') : /^[^\s]*\/[^\s]+$/.test(x) ? x.replace(/\/+$/, '').split('/').pop() : x}</span>`));
  const CMD = [[/\bgit\b/, 'Verwaltet die Versionen'], [/\b(test|pytest|jest|vitest|playwright)\b/, 'Testet'], [/\b(build|compile|gradle|mvn|make|tsc)\b/, 'Baut das Programm'], [/\b(npm|pnpm|yarn|pip|apt)\b/, 'Richtet Bausteine ein'], [/\b(curl|wget)\b/, 'Prüft eine Adresse'], [/\b(ls|cat|grep|rg|find|head|tail|sed|wc|tree|stat|du)\b/, 'Sieht Dateien durch'], [/\b(python3?|node|php|java|bash)\b/, 'Führt ein Programm aus']];
  const plainStep = (e) => { const t = e.text || ''; if (e.icon === 'run' && !/^[A-ZÄÖÜ][a-zäöüß]+ /.test(t)) return (CMD.find(([x]) => x.test(t)) || [0, 'Führt einen Befehl aus'])[1]; return e.icon === 'search' ? 'Sucht in den Dateien' : e.icon === 'tool' && /: /.test(t) ? `Nutzt ${t.split(': ')[0]}` : t; };
  const doings = (run) => { const n = (i) => run.filter((e) => e.icon === i), u = (i) => new Set(n(i).map((e) => e.text)).size, c = (k, one, more) => (k ? k === 1 ? one : more.replace('#', k) : ''), l = [c(u('edit'), 'eine Datei bearbeitet', '# Dateien bearbeitet'), c(u('read'), 'eine Datei gelesen', '# Dateien gelesen'), n('search').length ? 'gesucht' : '', c(n('run').length, 'einen Befehl ausgeführt', '# Befehle ausgeführt'), n('web').length ? 'im Web nachgesehen' : '', c(n('team').length, 'einen Unteragenten beauftragt', '# Unteragenten beauftragt')].filter(Boolean).slice(0, 3), x = l.length > 1 ? `${l.slice(0, -1).join(', ')} und ${l.at(-1)}` : l[0] || `${run.length} Schritte erledigt`; return x[0].toUpperCase() + x.slice(1); };
  function tlog(a, d) {
    const el = $('.tlog', E.side); if (!el || selecting(el)) return;
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < 60 || !el._h || (el._end && el._sz !== `${el.clientWidth}|${el.clientHeight}`);
    const pre = (t, c = '') => (t ? `<pre class="${c}">${esc(t)}</pre>` : '');
    const diff = (t) => (t ? `<pre class="df">${t.split('\n').map((l) => `<span class="${l[0] === '+' ? 'a' : 'r'}">${esc(l)}</span>`).join('')}</pre>` : '');
    const quiet = (e) => e.icon === 'plan', list = (d.log || []).filter((e, i, l) => !(quiet(e) && quiet(l[i + 1] || {})));
    // Abgesendete Aufträge stehen sofort ganz unten und bleiben dort, bis sie im Verlauf der Kraft ankommen
    const flat = (t) => String(t || '').replace(/\s+/g, ' ').trim().slice(0, 60), jobs = T.state.jobs.filter((j) => j.to === a.key), sent = (T.sent[a.key] || []).filter((x) => !list.some((e) => e.k === 'prompt' && e.t >= x.t - 3000 && flat(e.full || e.text).startsWith(flat(x.text))) && (jobs.some((j) => j.id === x.id) || Date.now() - x.t < (a.state === 'working' ? 36e5 : 60000)));
    T.sent[a.key] = sent;
    const open = [...jobs.filter((j) => !a.human || j.status !== 'sending').map((j) => ({ t: sent.find((x) => x.id === j.id)?.t || j.at, text: j.text || 'Ergebnis übernehmen und weiterarbeiten', j })), ...sent.filter((x) => !jobs.some((j) => j.id === x.id))].sort((x, y) => x.t - y.t);
    const lastMe = open.length ? -1 : list.findLastIndex((e) => e.k === 'prompt'), day = (t) => new Date(t).toDateString(), when = (t) => (!t ? '' : day(t) === day(Date.now()) ? hhmm(t) : hhmm(t));
    // Was eine andere Kraft geschickt hat, steht als ihre Nachricht da; die Anweisungen drumherum sind ausklappbar
    const post = (t) => { const m = /^(?:Du führst jetzt ein Gespräch mit [\s\S]{0,2500}?\n\n)?([^\n„“:]{2,40}?) sagt: „([\s\S]+?)“(?=\n|$)/.exec(t) || /^([^\n„“:]{2,40}?) hat deine Arbeit übernommen und fragt dich: „([\s\S]+?)“(?=\n|$)/.exec(t) || /^([^\n„“:]{2,40}?)(?: \([^)\n]*\)| aus [^\n„]{2,60})? möchte von deiner Erfahrung lernen und fragt: „([\s\S]+?)“(?=\n|$)/.exec(t) || /^Antwort von ([^\n:]{2,40}): (?:\[Material [^\]]*\]\n)?([\s\S]+?)(?=\n\[Ende |\n\nIst noch etwas Wesentliches|$)/.exec(t); return m && { from: m[1].trim(), text: m[2].trim() }; };
    const me = (t, all, o = {}) => { const z = !o.from && post(all); if (z) return `<div class="tl me mail${o.c || ''}"><header><b>${esc(z.from)}</b><em>an ${esc(a.name)}</em><time>${when(t)}</time></header>${pre(z.text)}<details class="tl-more" data-k="p${t}"${T.moreOpen.has('p' + t) ? ' open' : ''}><summary>Alles, was übermittelt wurde</summary>${pre(all)}</details>${o.foot || ''}</div>`; const re = !o.from && TeamIntent.reply(all); if (re) return `<div class="tl me ans${o.last ? ' last' : ''}${o.c || ''}"><header><b>Deine Antwort</b><time>${when(t)}</time></header><p><i>${esc(re.q)}</i><b>${esc(re.a)}</b></p>${o.foot || ''}</div>`; const [text, fl] = splitFiles(all); return `<div class="tl me${o.last ? ' last' : ''}${o.c || ''}"><header>${o.from ? `<b>${esc(o.from)}</b>` : o.c === ' mine' ? '' : `<b>${esc(T.state.settings.me || 'Du')}</b>`}${o.last ? '<em>Letzter Auftrag</em>' : ''}<time>${when(t)}</time></header>${pre(text)}${fl.length ? `<div class="chips">${fl.map((p) => fchip(p)).join('')}</div>` : ''}${o.foot || ''}</div>`; };
    const tool = (e) => `<div class="tl tool${e.err ? ' err' : e.done ? ' ok' : a.state === 'working' ? ' now' : ''}"><b>${esc(e.text)}</b>${e.tool === 'Bash' ? pre(e.cmd, 'cmd') : e.cmd ? `<em>${esc(e.cmd)}</em>` : ''}${diff(e.diff)}${(e.tool === 'Read' || quiet(e)) && !e.err ? '' : pre(e.out, 'out')}</div>`;
    // Längere Folgen von Arbeitsschritten klappen zusammen, die letzten zwei bleiben sichtbar
    const act = (l0) => { const gone = l0.reduce((n, e) => n + (e.k === 'gone' ? e.n : 0), 0), l = l0.filter((e) => e.k !== 'gone'); if (!l.length) return `<div class="act one">${ic('done')}<span>${gone === 1 ? 'Ein Arbeitsschritt' : `${gone} Arbeitsschritte`}</span></div>`; if (l.length === 1 && !gone) return `<div class="act one">${ic(l[0].icon)}<span>${esc(plainStep(l[0]))}</span></div>`; return `<details class="act tl-more" data-k="${l[0].t}"${T.moreOpen.has(String(l[0].t)) ? ' open' : ''}><summary>${ic('done')}<span>${esc(doings(l))}${gone ? ` und ${gone} weitere Schritte` : ''}</span><time>${when(l.at(-1).t)}</time></summary><ol>${l.map((e) => `<li class="${e.err ? 'err' : ''}">${esc(plainStep(e))}${e.err ? ' (hat nicht geklappt)' : ''}</li>`).join('')}</ol></details>`; };
    let h = '', run = [], dayWas = ''; const newDay = (t) => { if (!t || day(t) === dayWas) return ''; dayWas = day(t); return `<div class="tl-day">${dayWas === day(Date.now()) ? 'Heute' : dayWas === day(Date.now() - 864e5) ? 'Gestern' : new Date(t).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}</div>`; };
    const flush = () => { if (!T.tech) { if (run.length) h += act(run); run = []; return; } { const g = run.reduce((n, e) => n + (e.k === 'gone' ? e.n : 0), 0); run = run.filter((e) => e.k !== 'gone'); if (g) h += `<div class="act one">${ic('done')}<span>${g === 1 ? 'Ein früherer Arbeitsschritt' : `${g} frühere Arbeitsschritte`}</span></div>`; } const old = run.length > 4 ? run.slice(0, -2) : []; if (old.length) h += `<details class="tl-more" data-k="${old[0].t}"${T.moreOpen.has(String(old[0].t)) ? ' open' : ''}><summary>${old.length} Arbeitsschritte${old.some((e) => e.err) ? ', mit Fehlern' : ''}</summary>${old.map(tool).join('')}</details>`; h += run.slice(old.length).map(tool).join(''); run = []; };
    // Wer gerade spricht, steht mit Uhrzeit darüber; bei mehreren Sätzen hintereinander nur einmal
    let spoke = null; const speaks = (e) => (spoke?.k === 'text' && e.t - spoke.t < 6e5 && day(e.t) === day(spoke.t) ? '' : `<header class="who"><b>${esc(a.name)}</b><time>${when(e.t)}</time></header>`);
    const mail = (e) => { const out = e.dir === 'out', full = e.full || e.text, long = full.length > 260 || full.split('\n').length > 4, nm2 = e.key && agent(e.key) ? `<button class="ml-n" data-a="sel" data-key="${esc(e.key)}">${esc(e.who)}</button>` : `<b class="ml-n">${esc(e.who)}</b>`, k = `m${e.t}${e.dir}`, me2 = `<b class="ml-n">${esc(a.name)}</b>`; return `<article class="tl ltr ${out ? 'ltr-to' : 'ltr-from'}" style="--c:${aColor(out ? a : agent(e.key) || {})}"><header>${out ? me2 : nm2}<i aria-label="an">→</i>${out ? nm2 : me2}<time>${when(e.t)}</time></header>${long ? `<details class="lt-m tl-more" data-k="${k}"${T.moreOpen.has(k) ? ' open' : ''}><summary><p>${esc(plainText(full.replace(/^[ \t]*(#+[ \t]*[^\n]*?|\*\*[^*\n]+?)(\*\*)?[ \t]*$/gm, (m, a, b = '') => (/[.:!?]$/.test(a) ? m : `${a}:${b}`))))}</p><span class="lt-w"></span></summary><div class="md">${mdt(full)}</div></details>` : `<div class="md">${mdt(full)}</div>`}${e.key && agent(e.key) ? talkBtn(out ? a.key : e.key, out ? e.key : a.key, e.t) : ''}</article>`; };
    const mineAns = (e) => `<div class="tl me ans"><header><b>Deine Antwort</b><time>${when(e.t)}</time></header>${(e.qa || []).map((x) => `<p><i>${esc(x.q)}</i><b>${esc(x.a)}</b></p>`).join('')}</div>`;
    if (d.more) h += `<button class="ml-old" data-a="log-older" data-key="${esc(a.key)}">Früheres anzeigen</button>`;
    const isAsk = (e) => e?.tool === 'AskUserQuestion', solved = (i) => { for (let k = i + 1; k < list.length && !isAsk(list[k]); k++) if (list[k].k === 'answer') return true; return false; };
    list.forEach((e, i) => { if (isAsk(e)) { if (solved(i)) return; flush(); h += `${newDay(e.t)}<div class="tl say"><header class="who"><b>${esc(a.name)}</b><time>${when(e.t)}</time></header><div class="md">${mdt(String(e.full || e.text).replace(/^Fragt dich:\s*/, ''))}</div></div>`; spoke = e; return; } if (e.k === 'mail' || e.k === 'answer') { flush(); h += newDay(e.t) + (e.k === 'mail' ? mail(e) : mineAns(e)); spoke = e; return; } if (e.k !== 'prompt' && e.k !== 'text') return run.push(e); flush(); h += newDay(e.t); h += e.k === 'prompt' ? me(e.t, e.full || e.text, { last: i === lastMe && !a.human, c: a.human ? ' mine' : '', foot: e.msg ? `<footer class="mst ${e.msg.st}"><span>${e.msg.st === 'fail' ? esc(e.msg.fail || TICK.fail) : TICK[e.msg.st]}</span>${e.msg.st === 'fail' ? `<button data-a="msg-again" data-key="${esc(a.key)}" data-id="${e.msg.id}">Noch einmal</button>` : ''}${['fail', 'wait'].includes(e.msg.st) ? `<button data-a="msg-drop" data-key="${esc(a.key)}" data-id="${e.msg.id}">Verwerfen</button>` : ''}</footer>` : '' }) : ((e) => { const [tx, fl] = a.human ? splitFiles(e.full || e.text) : [e.full || e.text, []]; return `<div class="tl say${a.human ? ' them' : ''}">${a.human ? `<time>${when(e.t)}</time>` : speaks(e)}<div class="md">${mdt(tx)}</div>${fl.length ? `<div class="chips">${fl.map((p) => `<button type="button" class="got" data-a="got-file" data-p="${esc(p)}" title="Im Ordner zeigen">${fchip(p)}</button>`).join('')}</div>` : ''}</div>`; })(e); spoke = e; }); const nowStep = run.at(-1); if (!T.tech && a.state === 'working' && nowStep && !nowStep.done && !nowStep.err) run.pop(); flush();
    if (a.state === 'working' && !a.human) h += `<div class="tl cur"><span>${esc(nowStep && !nowStep.done ? plainStep(nowStep) : `${a.name} denkt nach`)} …</span></div>`;
    h += open.map(({ t, text, j }, i) => me(t, text, { last: i === open.length - 1, from: j?.fromName, c: j?.status === 'failed' ? ' bad' : ' open', foot: `<footer><span>${esc(!j ? (a.state === 'working' ? 'Angekommen, wird gleich gelesen' : 'Zugestellt') : j.status === 'sending' ? 'Wird zugestellt …' : j.status === 'failed' ? `Nicht zugestellt: ${j.note}` : j.note ? `Wartet: ${j.note}` : 'Wird gleich zugestellt …')}</span>${j && j.status !== 'sending' ? `<button data-a="job-now" data-id="${j.id}">${j.status === 'failed' ? 'Noch einmal' : 'Jetzt zustellen'}</button><button data-a="job-x" data-id="${j.id}">Verwerfen</button>` : ''}</footer>` })).join('');
    h += lateRow(a.key);
    const down = near || T.toEnd === a.key; if (put(el, h || `<p class="quiet">Noch kein Gespräch. ${a.human?.deck ? `Schreib ${esc(a.name)} unten einfach eine Nachricht.` : `Schreib ${esc(a.name)} unten den ersten Auftrag.`}</p>`) || T.toEnd === a.key) { const q = a.question, nx = q?.steps && T.toEnd === a.key && !T.nextSeen.has(a.key + q.at) && [...el.querySelectorAll('.next')].at(-1); if (nx) { T.nextSeen.add(a.key + q.at); el._end = false; toNext(el, nx); } else if (down) el.scrollTop = el.scrollHeight; if (T.detail?.key === a.key) T.toEnd = null; }
    if (!el._ro) { el._ro = new ResizeObserver(() => { if (el._end) el.scrollTop = el.scrollHeight; el._sz = `${el.clientWidth}|${el.clientHeight}`; }); el._ro.observe(el); } // wer unten war, bleibt beim Neuesten
    el.onscroll = () => { const sz = `${el.clientWidth}|${el.clientHeight}`; if (el._sz !== sz) { el._sz = sz; if (el._end) el.scrollTop = el.scrollHeight; } el._end = el.scrollHeight - el.scrollTop - el.clientHeight < 60; const b = $('.to-end', E.side); if (b) b.hidden = T.saTab || el.scrollHeight - el.scrollTop - el.clientHeight < 140; }; el.onscroll();
  }
  root.addEventListener('toggle', (e) => { const k = e.target.dataset?.k; if (k && e.target.classList.contains('tl-more')) T.moreOpen[e.target.open ? 'add' : 'delete'](k); }, true);

  // --- Stimmen ---
  const voiceName = (id) => T.state.voices.find((v) => v.id === id)?.name || 'Ersatzstimme';
  // Jede Stimme ist wählbar; dahinter steht, wer sie schon benutzt
  const alsoBy = (v, kind, id) => { const l = (v.users || []).filter((u) => !(u.kind === kind && (u.id || '') === (id || ''))).map((u) => u.name); return l.length ? ` · benutzt von ${l.slice(0, 3).join(', ')}${l.length > 3 ? ` und ${l.length - 3} weiteren` : ''}` : ''; };
  const voiceSel = (kind, id, cur, none, attr = '') => `<select class="vo" data-vo="${kind}" data-id="${esc(id || '')}" ${attr} aria-label="Stimme">${none ? `<option value="">${esc(none)}</option>` : ''}${[['Frauen', (v) => !v.group && v.sex === 'w'], ['Männer', (v) => !v.group && v.sex === 'm'], ...[...new Set(T.state.voices.map((v) => v.group).filter(Boolean))].map((g) => [g, (v) => v.group === g])].map(([n, f]) => `<optgroup label="${esc(n)}">${T.state.voices.filter(f).map((v) => `<option value="${v.id}"${v.id === cur ? ' selected' : ''}>${esc(v.name)}, ${esc(v.note)}${esc(alsoBy(v, kind, id))}</option>`).join('')}</optgroup>`).join('')}</select><button type="button" class="ib" data-a="sample" title="Anhören">${ic('play')}</button>`;
  // Schlüssel für Fish Audio: wird geprüft, verschlüsselt auf diesem Rechner abgelegt und sofort mit einem echten Satz ausprobiert
  async function fishDialog(voice) {
    const st = await deck.sayStatus(), v = voice || T.state.settings.voice || T.state.voices[0]?.id, name = voiceName(v);
    const f = modal(`${mHead('Stimmen freischalten')}<p class="hint">Alle ${T.state.voices.length} Stimmen sind schon auf diesem Rechner. Damit sie eigene Sätze sprechen, braucht TARVI einmal deinen Zugang zu Fish Audio, dem Dienst, der die Sprache erzeugt.</p>${st.lost ? '<p class="fk-e">Der gespeicherte Schlüssel lässt sich nicht mehr öffnen. Bitte trag ihn noch einmal ein.</p>' : ''}<ol class="fk-s"><li><button type="button" class="lnk" data-fo="1">Fish Audio öffnen</button> und anmelden</li><li>Dort einen Schlüssel („API Key“) anlegen und kopieren. Das Konto braucht kein Guthaben.</li><li>Hier einfügen. Danach hörst du gleich, ob es klappt.</li></ol><label>Schlüssel<input name="fk" type="password" autocomplete="off" spellcheck="false" maxlength="200" placeholder="${st.ready ? 'Ist eingetragen. Zum Ersetzen neuen Schlüssel einfügen' : 'Hier einfügen'}"></label><p class="fk-e" role="status"></p><p class="hint">Der Schlüssel bleibt verschlüsselt auf diesem Rechner. Fish Audio bekommt jeden Text, der vorgelesen wird. TARVI nutzt nur die kostenlose Fassung. Sie hat eine Grenze, die Fish Audio nicht nennt.</p><footer>${st.own ? '<button type="button" class="left" data-fx="1">Schlüssel entfernen</button>' : ''}${st.ready ? '<button type="button" data-ft="1">Stimme ausprobieren</button>' : ''}<button type="button" data-a="modal-x">${st.ready ? 'Schließen' : 'Später'}</button><button class="pri">Prüfen und speichern</button></footer>`, { focus: '[name=fk]',
      onClick: async (e) => { if (e.target.closest('[data-fo]')) return deck.openLink('https://fish.audio/app/api-keys/'); if (e.target.closest('[data-ft]')) return proof(); if (!e.target.closest('[data-fx]')) return; const r = await deck.sayKey(''); flash(r.ok ? 'Schlüssel entfernt.' : r.error); if (r.ok) closeModal(); },
      onSubmit: async () => { const e = f.elements.namedItem('fk'), b = $('footer .pri', f), k = e.value.trim(); if (!k) { say(st.ready ? 'Füg den neuen Schlüssel ein, oder schließ das Fenster.' : 'Füg zuerst den Schlüssel ein.'); e.focus(); return false; } b.disabled = true; say('Schlüssel wird geprüft …', true); const r = await deck.sayKey(k); b.disabled = false; if (!r.ok) { say(r.error); return false; } e.value = ''; T.voRedraw?.(); proof(); return false; } });
    const say = (t, ok) => { const x = [...f.querySelectorAll('.fk-e')].at(-1); x.textContent = t; x.classList.toggle('ok', !!ok); };
    async function proof() {
      say(`${name} spricht den ersten Satz …`, true); const w = await deck.say(`Hallo, ich bin ${name}. Ab jetzt hörst du uns mit unseren eigenen Stimmen.`, v), s = await deck.sayStatus(); if (!f.isConnected) return;
      if (!w?.byteLength || !s.ready) return say(`Der Schlüssel ist gespeichert, aber es kam kein Ton: ${s.error || 'Fish Audio antwortet nicht'}. ${s.error === 'Kostenlose Fassung abgelehnt' ? 'Sieh bei Fish Audio nach deinem Konto.' : 'Versuch es später noch einmal.'}`);
      say('Es klappt. Ab jetzt sprechen alle mit ihrer eigenen Stimme.', true); V.play(w); const b = $('footer .pri', f); b.textContent = 'Fertig'; b.type = 'button'; b.dataset.a = 'modal-x'; $('footer [data-a=modal-x]:not(.pri)', f)?.remove();
    }
    return f;
  }
  const talkSw = () => `<label class="chk"><input type="checkbox" data-talks${T.state.settings.talks === false ? '' : ' checked'}><span>Gespräche zwischen Agenten vorlesen<em>Ohne Haken hörst du nur, was an dich geht: Ergebnisse, Fragen und Meldungen. Lesen kannst du die Gespräche weiter im Chat.</em></span></label><button type="button" class="lnk" data-a="wa-melden">Neue WhatsApp-Nachrichten melden lassen …</button>`;
  // Neue WhatsApp-Nachrichten: wer Bescheid sagt und wie viel laut gesagt wird
  async function waDialog() {
    const ist = (await deck.phoneGet()).cfg, w = { mode: 'aus', who: '', groups: false, night: true, ...T.state.settings.wa }, M = [['aus', 'Nicht melden', ''], ['name', 'Nur sagen, wer geschrieben hat', 'Sag danach „Lies mir die WhatsApp vor“, wenn du den Text hören willst.'], ['text', 'Gleich vorlesen', 'Jeder im Raum hört mit.']];
    modal(`${mHead('Neue WhatsApp-Nachrichten')}<p class="hint">${ist ? 'TARVI sieht alle paar Sekunden nach, solange es offen ist. Die Nachrichten bleiben ungelesen, und geantwortet wird nie von selbst.' : 'Verbinde zuerst WhatsApp unter „Telefon“, „Einstellungen“. Die Auswahl hier gilt danach.'}</p><div class="fr-m" role="radiogroup" aria-label="Was soll gemeldet werden?">${M.map(([v, t, d]) => `<label><input type="radio" name="mode" value="${v}"${w.mode === v ? ' checked' : ''}><span><b>${t}</b>${d ? `<em>${d}</em>` : ''}</span></label>`).join('')}</div><label>Wer sagt dir Bescheid?<select name="who"><option value="">${esc(zn() || 'Zentrale')}</option>${T.state.agents.filter((a) => !a.human && !a.desk && a.state !== 'gone').map((a) => `<option value="${esc(a.key)}"${a.key === w.who ? ' selected' : ''}>${esc(a.name)}</option>`).join('')}</select></label><label class="chk"><input type="checkbox" name="groups"${w.groups ? ' checked' : ''}><span>Auch Gruppen melden<em>Stummgeschaltete und archivierte Chats bleiben immer still.</em></span></label><label class="chk"><input type="checkbox" name="night"${w.night ? ' checked' : ''}><span>Von 22 bis 7 Uhr nur anzeigen<em>In Meetings wird ebenfalls nichts laut gesagt.</em></span></label><footer><button type="button" data-a="modal-x">Abbrechen</button><button class="pri">Speichern</button></footer>`, { focus: '[name=mode]:checked', onSubmit: async (f) => { const r = await call('settings', { patch: { wa: { mode: f.elements.mode.value, who: f.elements.who.value, groups: f.elements.groups.checked, night: f.elements.night.checked } } }); if (!r.ok) return false; flash(f.elements.mode.value === 'aus' ? 'Neue WhatsApp-Nachrichten werden nicht gemeldet.' : 'Neue WhatsApp-Nachrichten werden ab jetzt gemeldet.'); return true; } });
  }
  async function voicesDialog() {
    let st = await deck.sayStatus();
    if (!T.state.voices.length) return modal(`${mHead('Stimmen')}${talkSw()}<p class="hint">Es sind keine eigenen Stimmen eingerichtet. Gesprochen wird mit der Stimme auf diesem Rechner.</p><footer><button type="button" class="pri" data-a="modal-x">Schließen</button></footer>`);
    const row = (kind, id, name, cur, none, col, c = '') => `<div class="vo-line ${c}" style="--c:${col || '#c9d6ff'}"><b>${esc(name)}</b>${voiceSel(kind, id, cur, none)}</div>`;
    const line = (d) => row('dept', d.id, label(d), d.voice, d.voice ? '' : 'Standard', d.color, d.parent ? 'v-sub' : 'v-dept') + crew(d);
    const crew = (d) => T.state.agents.filter((a) => a.dept === d.id && !a.desk).map((a) => row('agent', a.key, a.name, a.ownVoice, `Standard: ${voiceName(d.voice || T.state.settings.voice)}`, d.color, 'v-who')).join('');
    const own = { focus: '.vo' }, html = () => `${mHead('Stimmen')}${talkSw()}${st.ready ? '' : `<div class="vo-need"><span>${st.lost ? 'Der Schlüssel für Fish Audio lässt sich nicht mehr öffnen.' : 'Du kannst alle Stimmen anhören und verteilen. Eigene Sätze sprechen sie, sobald Fish Audio verbunden ist.'} Bis dahin spricht die Stimme dieses Rechners.</span><button type="button" class="pri" data-a="fish">Stimmen freischalten</button></div>`}<div class="vo-list">${row('zentrale', '', zn() || 'Zentrale', T.state.settings.voice, '', '#c9d6ff', 'v-dept')}${T.state.agents.some((a) => a.dept === ALL.id && !a.desk) ? `<p class="hint">${ALL.name}</p>${crew(ALL)}` : ''}${tree().map((x) => line(x.d)).join('')}</div><p class="hint">Eine Stimme darf mehrfach vergeben sein. Hinter jeder steht, wer sie schon benutzt. Wer keine eigene hat, spricht mit der Stimme der Abteilung.<br>${st.error ? `Fish Audio: ${esc(st.error)}. Bis es wieder geht, bleibt es still, alles steht im Chat.` : st.ready ? `Kostenlos über Fish Audio. Diesen Monat gesprochen: ${st.free.toLocaleString('de-DE')} Zeichen, 0,00 $.${st.bytes > st.free ? ` Davor mit dem bezahlten Modell: ${(st.bytes - st.free).toLocaleString('de-DE')} Zeichen, etwa ${((st.bytes - st.free) * 15e-6).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} $.` : ''}` : ''}</p><label class="chk"><input type="checkbox" data-duck${T.state.settings.duck === false ? '' : ' checked'}> Musik und Videos leiser stellen, solange jemand spricht</label><label class="hu">Musik, während du selbst sprichst<select data-hush>${[['stumm', 'Aus'], ['kaum', 'Kaum zu hören'], ['leicht', 'Leicht zu hören'], ['deutlich', 'Deutlich zu hören']].map(([v, l]) => `<option value="${v}"${(T.state.settings.hush || 'leicht') === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label><footer><button type="button" class="pri" data-a="modal-x">Fertig</button></footer>`;
    modal(html(), own); T.voRedraw = () => { const y = $('.vo-list', E.modal)?.scrollTop; if (y == null) return; modal(html(), own); $('.vo-list', E.modal).scrollTop = y; };
  }

  // --- Dateien: einfügen, ziehen, auswählen ---
  // Bilder erscheinen als kleine Vorschau, andere Dateien (und Bilder, die es nicht mehr gibt) mit Namen
  const picUrls = new Map(), isPic = (p) => /\.(png|jpe?g|webp|gif|avif|bmp|svg)$/i.test(p);
  // Empfangene Dateien tragen vorn ein Kürzel, damit sich nichts überschreibt; zu sehen ist nur der Name
  const base = (p) => { const n = String(p).split('/').pop(); return /\/team\/eingang\/|\/eingang\/[^/]+\/[^/]+$/.test(p) ? n.replace(/^[A-Za-z0-9]{1,6}-(?=.)/, '') : n; };
  const chipIn = (p) => { const u = isPic(p) && picUrls.get(p); return u ? `<img src="${esc(u)}" alt="${esc(base(p))}" draggable="false">` : u === '' ? '' : `${ic('read')}<span>${esc(cut(base(p), 34))}</span>`; };
  function fchip(p, btn = '') {
    if (isPic(p) && !picUrls.has(p)) { if (picUrls.size > 150) picUrls.delete(picUrls.keys().next().value); picUrls.set(p, ''); deck.imgThumb(p).then((u) => setPic(p, u), () => setPic(p, null)); }
    return `<span class="fchip${isPic(p) && picUrls.get(p) !== null ? ' pic' : ''}" data-pic="${esc(p)}" title="${esc(base(p))}">${chipIn(p)}${btn}</span>`;
  }
  function setPic(p, u) { picUrls.set(p, u || null); for (const el of root.querySelectorAll('.fchip[data-pic]')) if (el.dataset.pic === p) { const b = $('button', el); el.classList.toggle('pic', !!u); el.innerHTML = chipIn(p); if (b) el.append(b); } }
  root.addEventListener('error', (e) => { const c = e.target.matches?.('.fchip img') && e.target.closest('.fchip'); if (c) setPic(c.dataset.pic, null); }, true);
  const splitFiles = (t) => { const m = /(?:^|\n\n)Datei(?:en)?:\n((?:\/[^\n]+(?:\n|$))+)/.exec(t || ''); return m ? [(t.slice(0, m.index) + '\n' + t.slice(m.index + m[0].length)).trim(), m[1].trim().split('\n')] : [t, []]; };
  function drawChips(key) {
    const box = key === 'zentrale' ? $('.chips', E.cmd) : T.sel === key ? $('.sd-compose .chips', E.side) : null;
    if (box) put(box, (T.files[key] || []).map((p, i) => fchip(p, `<button type="button" data-a="file-x" data-key="${esc(key)}" data-i="${i}" title="Entfernen" aria-label="${esc(base(p))} entfernen">${ic('x')}</button>`)).join(''));
  }
  function addFiles(key, paths) { const l = T.files[key] = T.files[key] || []; for (const p of paths) if (!l.includes(p) && l.length < 10) l.push(p); drawChips(key); }
  const takeFiles = (key) => { const l = T.files[key] || []; T.files[key] = []; drawChips(key); return l; };
  const withFiles = (text, l) => (l.length ? `${text || (l.length > 1 ? 'Sieh dir diese Dateien an.' : 'Sieh dir diese Datei an.')}\n\n${l.length > 1 ? 'Dateien' : 'Datei'}:\n${l.join('\n')}` : text);
  function intoText(ta, t) { ta.focus(); ta.setRangeText(t, ta.selectionStart, ta.selectionEnd, 'end'); ta.dispatchEvent(new Event('input', { bubbles: true })); }
  // Einfügen aus der Zwischenablage: Text bleibt Text, Bilder und kopierte Dateien werden Anhänge (in Dialogen: Pfad im Text)
  root.addEventListener('paste', async (e) => {
    const ta = e.target.closest?.('textarea'); if (!ta) return;
    const key = ta === E.input ? 'zentrale' : ta.closest('.sd-compose') ? T.sel : null, dt = e.clipboardData, txt = dt.getData('text/plain'), fl = [...dt.files];
    const looks = dt.types.includes('text/uri-list') || (txt && txt.trim().split('\n').every((l) => /^(file:\/\/|\/\S)/.test(l)));
    if (txt ? !looks : !fl.length && !looks && dt.types.length) return; // gewöhnlicher Text
    e.preventDefault();
    let l = await deck.clipFiles(); if (!l.length && fl.length) l = await droppedPaths({ files: fl, getData: () => '' });
    if (!l.length && !txt) { const img = await deck.clipImage(); if (img) l = [img]; }
    if (!l.length) return void (txt && intoText(ta, txt));
    if (key) addFiles(key, l); else intoText(ta, l.join('\n'));
  });
  let hot = null; const heat = (el) => { if (hot !== el) { hot?.classList.remove('drop'); hot = el; hot?.classList.add('drop'); } };
  const spot = (e) => { const c = e.target.closest?.('.card[data-key]'); if (c && here(agent(c.dataset.key))) return [c, c.dataset.key]; if (e.target.closest?.('.tm-side') && T.sel && here(agent(T.sel))) return [$('.sd-compose', E.side), T.sel]; return e.target.closest?.('.tm-modal,.tm-term') ? [null, null] : [$('.cmd-row', E.cmd), 'zentrale']; };
  root.addEventListener('dragover', (e) => { if (!isFileDrag(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; heat(spot(e)[0]); });
  root.addEventListener('dragleave', (e) => { if (!root.contains(e.relatedTarget)) heat(null); });
  root.addEventListener('drop', async (e) => {
    if (!isFileDrag(e) || e.target.closest?.('.tm-term')) return; e.preventDefault(); const [, key] = spot(e), ta = e.target.closest?.('.tm-modal textarea'); heat(null);
    const l = await droppedPaths(e.dataTransfer); if (!l.length) return flash('Diese Datei ließ sich nicht übernehmen.');
    if (l.some(isHand)) return takeDialog(l.find(isHand), key); if (ta) return intoText(ta, l.join('\n')); if (!key) return;
    if (key !== 'zentrale' && T.sel !== key) select(key); addFiles(key, l); (key === 'zentrale' ? E.input : $('.sd-compose textarea', E.side))?.focus();
  });
  const isFileDrag = (e) => [...(e.dataTransfer?.types || [])].some((t) => t === 'Files' || t === 'text/uri-list');
  const picker = Object.assign(document.createElement('input'), { type: 'file', multiple: true, hidden: true }); root.append(picker);
  picker.onchange = async () => { const l = await droppedPaths({ files: [...picker.files], getData: () => '' }); picker.value = ''; if (l.length) addFiles(picker._key, l); };

  // --- Mitarbeiter ---
  // Sichtbar ist nur, was gerade am nächsten liegt. Alles andere steht mit Namen im Menü daneben
  const mainAct = (a) => { const b = (act, icon, text, x = '') => `<button class="sd-act" data-a="${act}" data-key="${esc(a.key)}" ${x}>${ic(icon)}${text}</button>`; return a.human ? '' : a.asleep ? b('wake', 'sun', a.waking ? 'Startet …' : a.fresh ? 'Starten' : 'Wecken') : !a.ptyId ? b('take', 'home', 'Hereinholen', 'title="Diese Sitzung ins TARVI holen"') : a.state === 'working' ? b('stop', 'stop', 'Anhalten', 'title="Laufende Arbeit anhalten"') : ''; };
  function sideAgent(a, body) {
    const d = T.detail, dep = deptOf(a.dept);
    E.side.style.setProperty('--c', aColor(a));
    put($('.sd-head', E.side), `<button class="ib" data-a="back" title="Zurück (Esc)">${ic('back')}</button><button class="sd-ava" data-a="agent-edit" data-key="${esc(a.key)}" title="Aussehen, Name, Stimme und Abteilung ändern">${face(a, a.state)}${ring(a)}</button><div><button class="nm" data-a="agent-edit" data-key="${esc(a.key)}" title="Bearbeiten">${esc(a.name)}</button><span class="chip s-${a.state}${a.human ? ` hp-${presence(a)[0] || 'ohne'}` : ''}">${stateText(a)}</span><br><select class="mv" data-a="move" aria-label="Abteilung">${homeOpts(a.dept)}</select></div>${a.hasReport ? hearBtn(a) : ''}${mainAct(a)}<button class="ib" data-a="a-more" data-key="${esc(a.key)}" title="Mehr" aria-haspopup="menu">${ic('more')}</button>${sideBtn()}`); $('.sd-head', E.side).classList.toggle('talking', V.who === a.key);
    let top = '', ask = '', h = `<h2>${esc(a.title)}</h2><p class="meta">${a.human ? esc([a.human.mail, a.human.phone].filter(Boolean).join(', ') || (a.human.deck ? 'Eigenes TARVI' : 'Noch keine Kontaktdaten')) : `<button class="lnk" data-a="resp" data-key="${esc(a.key)}" title="${esc(`Arbeitsordner: ${a.cwd}. Projekte und Aufgabe ändern`)}">${esc((a.projs || []).map((x) => x.name).join(', ') || 'Projekt zuweisen')}</button>`}${a.human ? '' : ` · <button class="lnk" data-a="agent-edit" data-key="${esc(a.key)}" title="Modell wechseln">${esc(shortModel(a.model) || modelName(a.modelId))}</button>`}${a.modelSoon ? ' (wechselt gleich)' : ''}</p>`; const head = h; h = a.brief ? `<section><h3>Kurzbericht${copyBtn}</h3><p class="brief" data-txt="${esc(a.brief)}">${esc(a.brief)}</p></section>` : ''; top = head;
    if (a.human?.deck) { const asks = a.human.items.some((x) => x.ask) || a.human.inbox.length || a.human.out; top = asks ? humanBox(a, true) : ''; if (!asks && a.human.items.length) top = `<button class="lnk h-more" data-a="sa-tab" data-t="details">${a.human.items.length === 1 ? '1 Auftrag offen' : `${a.human.items.length} Aufträge offen`}, ansehen</button>`; h += humanBox(a); }
    else if (a.human) top += humanBox(a);
    if (a.locked?.length) top += a.locked.map((x) => `<div class="lock"><span><b>${esc(x.name)}</b> ist noch nicht freigegeben. ${esc(a.name)} arbeitet solange ohne diesen Ordner.</span><button data-a="trust" data-path="${esc(x.path)}">Freigeben</button></div>`).join('');
    if (a.state === 'waiting' && !a.human) {
      const w = a.waiting || {}, opt = T.screen?.options || [], multi = w.questions?.some((q) => q.multi) || (w.questions?.length || 0) > 1;
      if (canForm(a)) ask += `<section class="ask-box"><h3>Fragt dich</h3>${askForm(a)}</section>`; else ask += `<section class="ask-box"><h3>${w.why === 'permission prompt' ? (TermDialog.title(w.dlg) ? `Möchte ${esc(TermDialog.title(w.dlg))}` : 'Bittet um Erlaubnis') : 'Fragt dich'}</h3>${w.questions ? w.questions.map((q) => `<p><b>${esc(q.q)}</b></p>`).join('') : `<p>${esc(w.text)}</p>`}${w.detail ? `<pre>${esc(cut(w.detail, 900))}</pre>` : ''}${opt.length && !multi ? `<div class="opts">${opt.map((o) => `<button data-a="answer" data-n="${o.n}" title="${esc(o.label)}">${esc(optText(o, w.why === 'permission prompt')[0])}${optText(o, w.why === 'permission prompt')[1] ? `<i>${esc(optText(o, true)[1])}</i>` : ''}${w.questions?.[0]?.options?.[o.n - 1]?.d ? `<i>${esc(w.questions[0].options[o.n - 1].d)}</i>` : ''}</button>`).join('')}${everBtn(a)}</div>` : ''}<div class="acts"><button data-a="term" data-pty="${a.ptyId}">${ic('term')}${multi ? 'Im Terminal antworten' : 'Terminal öffnen'}</button><button data-a="answer" data-n="esc">Ablehnen</button></div></section>`;
    }
    else if (a.question && !a.human) ask += `<section class="ask-box${a.question.steps ? ` todo${T.moreOpen.has('ask' + a.key) ? ' all' : ''}` : ''}"><h3>${a.question.need ? 'Braucht etwas von dir' : 'Fragt dich'}</h3>${a.question.steps ? `<p><button class="lnk" data-a="q-show" aria-label="${stepN(a.question)} ansehen">${stepN(a.question)}<span> ansehen</span></button></p>` : `<p>${esc(bareQ(a.question))}</p>`}<div class="acts">${qBtns(a, true)}${a.question.steps ? `<button class="q-mo" data-a="q-more" data-key="${esc(a.key)}" aria-expanded="${T.moreOpen.has('ask' + a.key)}">${T.moreOpen.has('ask' + a.key) ? 'Weniger' : 'Mehr'}</button>` : ''}</div></section>`;
    if (a.openQs?.length) ask += a.openQs.map((q) => { const id = 'c' + a.key + q.at; return `<details class="ask-old" data-keep="${esc(id)}"${T.keep?.has(id) ? ' open' : ''}><summary><span>Noch offen: ${esc(bareQ(q))}</span><em>${stamp(q.at)}</em></summary><section class="ask-box alt">${q.steps ? '' : `<p>${esc(bareQ(q))}</p>`}${about(a, q)}<div class="acts">${oldBtns(a, q, true)}</div></section></details>`; }).join('');
    const jobs = T.state.jobs.filter((j) => j.to === a.key || j.from === a.key);
    if (jobs.length) h += `<section><h3>Geplant</h3>${jobs.map(jobRow).join('')}</section>`;
    if (!d) h += '<p class="quiet">Lade …</p>';
    else {
      if (a.human) {} else if (a.state === 'working' || a.state === 'background') h += `<section><h3>Gerade</h3><ol class="feed">${d.events.filter((e, i, l) => e.k !== 'prompt' && e.text !== l[i + 1]?.text).slice(-7).map((e) => `<li class="${e.done || e.k === 'text' ? 'ok' : e.k === 'tool' ? 'now' : ''}${e.err ? ' err' : ''}">${ic(e.icon)}<span>${esc(cut(e.text, 170))}</span></li>`).join('')}</ol></section>`;
      else if (d.events.some((e) => e.k !== 'prompt')) h += `<section><h3>Zuletzt gemacht</h3><ol class="feed">${d.events.filter((e, i, l) => e.k === 'tool' && e.text !== l[i + 1]?.text).slice(-4).map((e) => `<li class="ok${e.err ? ' err' : ''}">${ic(e.icon)}<span>${esc(cut(e.text, 170))}</span></li>`).join('')}</ol></section>`;
      if (a.cmds.length) h += `<section><h3>Laufende Befehle</h3>${a.cmds.map((c) => `<div class="srow">${ic('run')}<div><code>${esc(c.cmd)}</code><em>${since(c.start, 'seit ')}</em></div></div>`).join('')}</section>`;
      if (a.servers.length) h += `<section class="srvs"><h3>Server</h3>${a.servers.map(serverRow).join('')}</section>`;
      if (d.todos.length) h += `<section><h3>Plan</h3><ul class="todo">${d.todos.map((t) => `<li class="${t.status}"><i></i>${esc(t.text)}</li>`).join('')}</ul></section>`;
      if (d.subs.length) h += `<section><h3>Unteragenten${d.subsTotal > d.subs.length ? ` <small>letzte ${d.subs.length} von ${d.subsTotal}</small>` : ''}</h3>${d.subs.map((x) => `<div class="srow s-${x.status}${T.subSel === x.id ? ' hl' : ''}" data-subrow="${esc(x.id)}"><i class="s-dot"></i><div><b>${esc(x.title)}</b><em>${esc(x.type)} · ${esc(shortModel(x.model))} · ${x.status === 'working' ? esc(cut(x.activity?.text || 'arbeitet', 90)) : x.status === 'done' ? (x.end - x.start > 1500 ? `fertig nach ${dur(x.end - x.start)}` : 'fertig') : 'beendet'}</em></div>${x.status === 'working' && a.ptyId ? `<button class="ib" data-a="sub-say" data-sub="${esc(x.id)}" data-title="${esc(x.title)}" title="Anweisung geben">${ic('say')}</button><button class="ib" data-a="sub-stop" data-sub="${esc(x.id)}" data-title="${esc(x.title)}" title="Stoppen">${ic('stop')}</button>` : ''}</div>`).join('')}</section>`;
      if (d.result) h += `<section><h3>Letzter Bericht ${since(d.resultAt, 'vor ')}${copyBtn}<button class="ib" data-a="read" title="Ganz vorlesen">${ic('vol')}</button></h3><div class="md" data-txt="${esc(d.result.slice(0, 14000))}">${mdToHtml(d.result.slice(0, 14000), { chat: true })}</div></section>`;
      if (here(a) && !a.human) h += `<label class="keep"><input type="checkbox" data-keep="${esc(a.key)}"${a.awake ? ' checked' : ''}>Immer wach halten</label>`;
      if (T.state.voices.length) h += `<div class="vo-row">${ic('voice')}<span>Stimme</span>${voiceSel('agent', a.key, a.ownVoice, `Standard: ${voiceName(deptOf(a.dept)?.voice || T.state.settings.voice)}`)}</div>`;
      if (here(a)) { const fl = T.state.flows.filter((f) => f.steps.some((s) => s.to === a.key)); h += `<section><h3>Regelmäßige Aufgaben</h3>${fl.map((f) => `<button class="fl-line${f.on ? '' : ' off'}" data-a="flow-edit" data-id="${f.id}">${ic('clock')}<span><b>${esc(f.name)}</b><em>${esc(whenText(f.when))}</em></span></button>`).join('')}<button class="lnk" data-a="flow-new" data-key="${esc(a.key)}">Neuer Ablauf mit ${esc(a.name)}</button></section>`; }
      if (d.prompt) h += `<section><h3>Letzter Auftrag ${since(d.promptAt, 'vor ')}</h3><blockquote>${esc(cut(d.prompt, 1200))}</blockquote></section>`;
    }
    $('.sd-compose', E.side)?.classList.toggle('busy', a.state === 'working' || a.state === 'background');
    tlog(a, d || { log: [] });
    if (selecting(body)) return; // markierten Text nicht wegreißen
    body.classList.toggle('sa-details', T.saTab === 'details' || T.saTab === 'team'); body.classList.toggle('sa-team', T.saTab === 'team'); for (const b of E.side.querySelectorAll('.sa-tabs [data-t]')) b.classList.toggle('on', b.dataset.t === (T.saTab || ''));
    put($('.sa-top', body), top); put($('.sa-rest', body), T.saTab === 'team' ? `<p class="hint">Alles, was ${esc(a.name)} mit anderen im Team geschrieben hat.</p>${pairRows(a.key)}` : h); put($('.sa-ask', body), ask);
  }
  // Offene Aufträge eines Menschen: verschicken, nachhaken, Antwort eintragen
  // Karte eines Menschen: letzte Nachricht, was offen ist, und was sich drüben tut
  function humanLines(a) {
    const H = a.human, d = H.deck, m = H.said, n = H.items.length, there = d?.on && !d.quiet && d.v >= 2 ? (d.n ? `${d.n === 1 ? 'Dort arbeitet 1 Agent' : `Dort arbeiten ${d.n} Agenten`}` : 'Dort arbeitet gerade kein Agent') : '';
    return `${m ? `<div class="c-act msg${H.unread ? ' neu' : ''}">${ic('say')}<span>${H.unread > 1 ? `<b>${H.unread} neue:</b> ` : ''}${m.me ? '<b>Du:</b> ' : ''}${esc(cut(m.text, 110))}</span>${m.me ? `<em class="${m.st}">${TICK[m.st].split(',')[0]}</em>` : `<em>${ago(m.t)}</em>`}</div>` : a.last ? `<div class="c-act quiet">${ic('done')}<span>${esc(cut(outcome(a), 150))}</span></div>` : d ? `<div class="c-act quiet">${ic('say')}<span>Schreib ${esc(a.name)} eine Nachricht</span></div>` : ''}${there || n ? `<div class="c-there">${there ? `<span>${there}</span>` : ''}${n ? `<span>${unsent(a) ? `<b class="unsent">${unsent(a)} noch nicht verschickt</b>` : n === 1 ? '1 Auftrag offen' : `${n} Aufträge offen`}</span>` : ''}</div>` : ''}`;
  }
  function humanBox(a, brief) { // brief: nur, was auf dich wartet. Der Rest steht unter Details
    const H = a.human, P = T.state.portal, k = `data-key="${esc(a.key)}"`;
    const li = (brief ? H.items.filter((x) => x.ask) : H.items).map((x) => `<div class="hi${x.ask ? ' asks' : ''}"><p>${esc(cut(x.text, 420))}</p>${x.thread.map((y) => `<blockquote class="${y.me ? 'them' : 'you'}"><b>${y.me ? esc(a.name) : 'Du'}</b> ${esc(cut(y.text, 600))}</blockquote>`).join('')}
      ${x.state ? `<p class="h-st"><b>Stand:</b> ${esc(cut(x.state, 260))}</p>` : ''}${x.project || x.branch || x.source ? `<p class="h-src">${esc([x.project, x.branch && `Branch ${x.branch}`, x.source].filter(Boolean).join(' · '))}</p>` : ''}
      <em>${x.from ? `Von ${esc(x.from)}, ` : ''}${since(x.at, 'seit ')} offen${x.sent?.how === 'TermDeck' ? (x.sent.got ? ', angekommen' : ', unterwegs: kommt an, sobald das andere TARVI läuft') : x.sent ? `, zugestellt per ${esc(x.sent.how)}` : `, <b class="unsent">noch nicht verschickt</b>`}${x.fail ? ` <b class="unsent">${esc(x.fail)}</b>` : ''}</em>
      <div class="acts">${x.ask ? `<button class="pri" data-a="h-reply" ${k} data-id="${x.id}">${ic('say')}Antworten</button>` : ''}${x.point && !x.sent ? `<button data-a="hp-edit" ${k} data-id="${x.id}">${ic('pen')}Bearbeiten</button>` : ''}${H.mail && !x.point && !H.deck ? `<button class="${x.sent || x.ask ? '' : 'pri'}" data-a="h-mail" ${k} data-id="${x.id}">${ic('send')}${x.sent ? 'Noch einmal mailen' : 'Per E-Mail senden'}</button>` : ''}${H.phone ? `<button data-a="h-call" ${k} data-id="${x.id}" title="${esc(H.phone)}">${ic('phone')}Anrufen</button>` : ''}${H.link && !H.deck ? `<button data-a="h-link" ${k} data-id="${x.id}" title="Persönlichen Link zur Antwortseite kopieren">${ic('copy')}Link</button>` : ''}${x.point && !x.sent ? '' : `<button data-a="h-answer" ${k} data-id="${x.id}">${ic('pen')}Antwort eintragen</button>`}<button class="ib" data-a="h-drop" ${k} data-id="${x.id}" title="Auftrag zurückziehen">${ic('x')}</button></div></div>`).join('');
    const mt = T.pmt?.[a.key]; if (!mt) loadPersonMeetings(a.key);
    const pts = (mt || []).map((x) => `<div class="hm"><div><b>${esc(x.title)}</b><em>${esc([x.day.split('-').reverse().join('.'), x.meeting, x.who, x.due].filter(Boolean).join(' · '))}</em></div><button class="tb" data-a="hm-add" ${k} data-sid="${esc(x.sid)}">Übernehmen</button><button class="ib" data-a="hm-hide" ${k} data-sid="${esc(x.sid)}" title="Ausblenden, zum Beispiel weil schon erledigt">${ic('x')}</button></div>`).join('');
    const got = H.inbox.map((x) => `<div class="hm"><div><b>${esc(x.title)}</b><em>${esc([TASK[x.status], x.who && `bei ${x.who}`].filter(Boolean).join(' '))}</em>${x.thread.map((y) => `<blockquote class="${y.me ? 'you' : 'them'}"><b>${y.me ? 'Du' : esc(a.name)}</b> ${esc(cut(y.text, 400))}</blockquote>`).join('')}</div>${x.status === 'open' ? `<button class="tb" data-a="assign" data-id="${x.id}">Delegieren</button>` : ''}<button class="tb" data-a="hi-ask" data-id="${x.id}">Rückfrage</button><button class="tb" data-a="hi-no" data-id="${x.id}">Absagen</button><button class="ib" data-a="tick" data-id="${x.id}" title="Erledigt">${ic('done')}</button></div>`).join('');
    const bar = `${H.deck ? `<div class="cx-s p-${presence(a)[0]}"><i></i>${esc(presence(a)[1])}${H.deck.on && !H.deck.quiet && H.deck.n ? `, dort arbeiten ${H.deck.n} Agenten` : ''}</div>` : ''}<div class="acts h-bar">${H.deck ? `<button data-a="share" ${k}>${ic('send')}Ergebnis schicken</button>` : `<button data-a="connect" ${k}>${ic('plus')}TARVI verbinden</button>`}${H.out ? `<button class="pri" data-a="hand" ${k}>${ic('send')}Übergabe an ${esc(a.name)} (${H.out})</button>` : ''}<button data-a="hp-new" ${k}>${ic('plus')}${H.deck ? 'Auftrag geben' : 'Offener Punkt'}</button><button data-a="hand-open" ${k} title="Datei aus einer E-Mail einlesen. Du kannst sie auch auf die Karte ziehen.">${ic('clip')}Übergabe-Datei öffnen</button></div>`;
    if (brief) return `${H.out ? `<div class="acts h-bar"><button class="pri" data-a="hand" ${k}>${ic('send')}Übergabe an ${esc(a.name)} (${H.out})</button></div>` : ''}${li ? `<section class="hbox"><h3>${esc(a.name)} fragt dich</h3>${li}</section>` : ''}${got ? `<section class="hbox"><h3>Von ${esc(a.name)} an dich</h3>${got}</section>` : ''}`;
    return `${bar}${got ? `<section class="hbox"><h3>Von ${esc(a.name)} an dich</h3>${got}</section>` : ''}${pts ? `<section class="hbox"><h3>Aus Meeting-Protokollen <small>${mt.length}</small></h3><p class="hint">Aufgaben, bei denen ${esc(a.name)} im Protokoll steht. Übernommene Punkte kommen in die nächste Übergabe.</p>${pts}${mt.length > 1 ? `<div class="acts"><button data-a="hm-all" ${k}>Alle ${mt.length} übernehmen</button></div>` : ''}</section>` : ''}<section class="hbox"><h3>Offene Aufträge</h3>${li || `<p class="quiet">Gerade liegt nichts bei ${esc(a.name)}.</p>`}${P.on || H.deck ? '' : `<p class="hint">Die Antwortseite ist aus. ${esc(a.name)} kann per E-Mail oder Telefon antworten, du trägst die Antwort dann ein. <button class="lnk" data-a="portal">Antwortseite einschalten</button></p>`}</section>`;
  }
  const jobRow = (j) => `<div class="job ${j.status}">${ic(j.from ? 'give' : 'send')}<div><b>${esc(j.fromName ? `${j.fromName} → ${j.toName || '?'}` : `An ${j.toName || '?'}`)}</b><span>${esc(cut(j.text || 'Ergebnis übernehmen und weiterarbeiten', 110))}</span><em>${esc(j.status === 'sending' ? 'wird zugestellt' : j.status === 'failed' ? `Nicht zugestellt: ${j.note}` : j.note || 'wartet')}</em></div>${j.status !== 'sending' ? `<button class="ib" data-a="job-now" data-id="${j.id}" title="${j.status === 'failed' ? 'Noch einmal versuchen' : 'Nicht warten, jetzt zustellen'}">${ic('send')}</button><button class="ib" data-a="job-x" data-id="${j.id}" title="Verwerfen">${ic('x')}</button>` : ''}</div>`;
  function composer(a) {
    const f = $('.sd-compose', E.side);
    if (!here(a)) { f.remove(); return; }
    f.innerHTML = `<div class="chips"></div><textarea rows="2" placeholder="Nachricht an ${esc(a.name)} …" aria-label="Auftrag an ${esc(a.name)}">${esc(T['d:' + a.key] || '')}</textarea><div><label${a.human ? ' hidden' : ''} title="Aus: Die Nachricht wartet, bis die laufende Arbeit fertig ist. An: Sie wird mitten in der Arbeit gelesen.">Sofort lesen<input type="checkbox" name="now" role="switch"></label>${a.human?.deck ? '<label title="Aus: eine einfache Nachricht. An: ein Auftrag, der offen bleibt, bis ein Ergebnis zurückkommt.">Als Auftrag<input type="checkbox" name="job" role="switch"></label>' : ''}<button type="button" class="ib" data-a="attach" title="Datei anhängen (auch Strg+V oder hineinziehen)">${ic('clip')}</button><button type="button" class="ib" data-a="dictate" title="Diktieren">${ic('mic')}</button><button class="go" title="Senden (Enter)">Senden${ic('send')}</button></div>`;
    drawChips(a.key);
    const ta = $('textarea', f);
    ta.oninput = () => { T['d:' + a.key] = ta.value; grow(ta); };
    ta.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); f.requestSubmit(); } };
    f.onsubmit = async (e) => {
      e.preventDefault(); if (V.dictating(a.key)) return V.dictSend(a.key); const l = T.files[a.key] || [], text = withFiles(ta.value.trim(), l); if (!text) return;
      if (agent(a.key)?.human?.deck && !f.job?.checked) { const m = await call('person-msg', { key: a.key, text: ta.value.trim(), files: l }); if (m.ok) { T.toEnd = a.key; T.saTab = ''; takeFiles(a.key); ta.value = ''; T['d:' + a.key] = ''; grow(ta); loadDetail(); drawSide(); } return; }
      const r = await call('send', { to: a.key, text, when: f.now.checked ? 'now' : 'idle' });
      if (r.ok) { (T.sent[a.key] = T.sent[a.key] || []).push({ id: r.id, text, t: Date.now() }); T.toEnd = a.key; T.saTab = ''; takeFiles(a.key); ta.value = ''; T['d:' + a.key] = ''; grow(ta); drawSide(); }
    };
  }
  const grow = (ta) => { ta.style.height = 'auto'; ta.style.height = Math.min(180, ta.scrollHeight + 2) + 'px'; };

  // Platz für den ganzen Satz? Sonst kurz, statt ihn abzuschneiden
  function hintIn() { const t = E.input.clientWidth < 90 ? 'Text …' : E.input.clientWidth < 300 ? 'Nachricht …' : zn() ? `Sprich mit ${zn()} oder schreib eine Nachricht …` : 'Sprich mit der Zentrale oder schreib ihr …'; if (E.input.placeholder !== t) E.input.placeholder = t; }
  new ResizeObserver(() => { if (T.state) hintIn(); }).observe(E.input);
  // --- Zentrale ---
  function restText() {
    if (root.dataset.voice === 'speak') return `${esc(V.who && agent(V.who)?.name || zn() || 'Zentrale')} spricht`; const n = (st) => T.state.agents.filter((x) => x.state === st).length, w = n('working'), q = n('waiting');
    return T.busy ? 'überlegt' : q ? `${q === 1 ? 'Eine Rückfrage' : `${q} Rückfragen`} an dich` : w ? `${w} ${w === 1 ? 'arbeitet' : 'arbeiten'} gerade` : 'Alle haben Pause';
  }
  const hhmm = (t) => new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  // --- Nachrichten im Team: was Kräfte einander sagen, fragen und übergeben, einzeln und in der Reihenfolge, in der es passiert ist ---
  // --- Gespräche unter Kollegen: wer mit wem, und der ganze Verlauf zum Nachlesen ---
  const talkBtn = (a, b, t) => `<button class="lt-go" data-a="mail-talk" data-x="${esc(a)}" data-y="${esc(b)}"${t ? ` data-t="${t}"` : ''}>${ic('chat')}Ganzes Gespräch</button>`;
  const T2 = { q: '', key: null, list: null, sig: '' }, dayName = (t) => { const d = new Date(t); return d.toDateString() === new Date().toDateString() ? 'Heute' : d.toDateString() === new Date(Date.now() - 864e5).toDateString() ? 'Gestern' : d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }); };
  const mailSig = () => { const l = T.state.mails?.list || []; return `${l.length}|${l.at(-1)?.id || ''}`; }, ghost = (n) => `<span class="ava gh">${esc(String(n || '?')[0])}</span>`, faceOf = (k, n) => (agent(k) ? face(agent(k), agent(k).state) : ghost(n));
  async function loadPairs(key) { const q = T2.q, sig = mailSig(), r = await call('pairs', { key, q }); if (!r?.list || q !== T2.q) return; Object.assign(T2, { key: key || '', list: r.list, sig, for: q }); drawSide(); }
  function pairRows(key) { // von selbst aktuell: neue Nachricht, neue Liste
    if (T2.key !== (key || '') || T2.for !== T2.q || T2.sig !== mailSig()) { if (T2.key !== (key || '')) { T2.list = null; T2.key = key || ''; } if (!T2.busy) { T2.busy = true; loadPairs(key).finally(() => { T2.busy = false; }); } }
    if (!T2.list) return '<p class="quiet">Lade …</p>'; if (!T2.list.length) return `<p class="quiet">${T2.q ? 'Dazu gibt es kein Gespräch.' : key ? `${esc(agent(key)?.name || '')} hat noch mit niemandem im Team geschrieben.` : 'Im Team hat noch niemand miteinander geschrieben.'}</p>`;
    return `<div class="tk-l">${T2.list.map((p) => { const o = p.a === key ? 1 : 0, k = o ? p.b : p.a, one = !!key; return `<button data-a="mail-talk" data-x="${esc(one ? k : p.a)}" data-y="${esc(one ? key : p.b)}"><span class="tk-f">${one ? faceOf(k, p.names[o]) : faceOf(p.a, p.names[0]) + faceOf(p.b, p.names[1])}</span><span class="tk-t"><b>${esc(one ? p.names[o] : `${p.names[0]} und ${p.names[1]}`)}</b><i>${esc(p.names[0])}: ${esc(plainText(p.last))}</i></span><span class="tk-z"><time>${new Date(p.t).toDateString() === new Date().toDateString() ? hhmm(p.t) : new Date(p.t).toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' })}</time><em title="${p.n === 1 ? '1 Nachricht' : `${p.n} Nachrichten`}">${ic('chat')}${p.n}</em></span></button>`; }).join('')}</div>`;
  }
  // Lesefenster: links die eine, rechts die andere Kraft, jede Nachricht vollständig
  const TKK = { fragt: 'Frage', antwortet: 'Antwort', auftrag: 'Auftrag', 'übergibt': 'Übergabe' };
  function talkHtml(r, x, y) {
    let day = ''; return (r.more ? '<button type="button" class="ml-old" data-old>Früheres anzeigen</button>' : '') + r.list.map((m, i) => {
      const d = dayName(m.t), h = d !== day ? `<div class="tl-day">${d}</div>` : ''; day = d; if (m.kind === 'ende') return `${h}<p class="tk-end">Gespräch beendet, ${hhmm(m.t)} Uhr</p>`;
      const p = r.list[i - 1], cont = !h && p && p.from === m.from && p.kind !== 'ende' && m.t - p.t < 3e5 && !TKK[m.kind], full = m.text ? (plainText(m.text).includes(plainText(m.say).replace(/…$/, '').slice(0, 60)) ? m.text : `**${m.say}**\n\n${m.text}`) : m.say, id = `tk${m.id}`, long = full.length > 1400;
      return `${h}<article class="tk-m ${m.from === y ? 'r' : 'l'}${cont ? ' cont' : ''}" data-t="${m.t}" style="--c:${aColor(agent(m.from) || {})}">${cont ? '' : `<header><b>${esc(m.by || m.names[0])}</b>${TKK[m.kind] ? `<em>${TKK[m.kind]}</em>` : ''}<time>${hhmm(m.t)}</time></header>`}<div class="tk-b${long && !T.moreOpen.has(id) ? ' long' : ''}"><div class="md">${mdt(full)}</div></div>${long ? `<button type="button" class="lnk" data-long="${esc(id)}">${T.moreOpen.has(id) ? 'Weniger zeigen' : 'Ganz lesen'}</button>` : ''}</article>`; }).join('');
  }
  async function talkDialog(x, y, at) {
    let n = 60, r = await call('pair', { a: x, b: y, n }); if (at) while (r?.more && !r.list.some((m) => m.t <= +at + 5000) && n < 500) r = await call('pair', { a: x, b: y, n: n += 100 }); if (!r?.list) return; if (!r.list.length) return flash('Dieses Gespräch ist noch nicht im Verlauf angekommen.');
    const l0 = r.list.at(-1), name = (k) => agent(k)?.name || (l0.from === k ? l0.names[0] : l0.names[1]), f = modal(`<header class="tk-h"><span class="tk-f">${faceOf(x, name(x))}${faceOf(y, name(y))}</span><span><h2>${esc(name(x))} und ${esc(name(y))}</h2><p></p></span><button type="button" class="ib" data-copy title="Gespräch kopieren">${ic('copy')}</button><button type="button" class="ib" data-a="modal-x" title="Schließen (Esc)">${ic('x')}</button></header><div class="tk-s" tabindex="0" role="log" aria-label="Gespräch"></div>`, { focus: '.tk-s', onSubmit: () => false, onClick: async (e) => {
      const lg = e.target.closest('[data-long]')?.dataset.long; if (lg) { T.moreOpen[T.moreOpen.has(lg) ? 'delete' : 'add'](lg); const y0 = box.scrollTop; show(); box.scrollTop = y0; return; }
      if (e.target.closest('[data-old]')) { const h0 = box.scrollHeight, y0 = box.scrollTop; n += 100; const q = await call('pair', { a: x, b: y, n }); if (q?.list) { r = q; show(); box.scrollTop = y0 + box.scrollHeight - h0; } return; }
      if (e.target.closest('[data-copy]')) { const q = await call('pair', { a: x, b: y, n: 500 }); try { await navigator.clipboard.writeText(q.list.filter((m) => m.kind !== 'ende').map((m) => `${new Date(m.t).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}  ${m.names[0]} an ${m.names[1]}\n${m.text || m.say}`).join('\n\n')); flash('Gespräch ist kopiert.'); } catch { flash('Kopieren hat nicht geklappt.'); } }
    } }), box = $('.tk-s', f); f.classList.add('tk'); let sig = mailSig();
    const show = () => { $('.tk-h p', f).textContent = `${r.n === 1 ? '1 Nachricht' : `${r.n} Nachrichten`} seit ${new Date(r.since).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })}`; put(box, talkHtml(r, x, y)); };
    show(); const hit = at && [...box.querySelectorAll('.tk-m')].reduce((p, m) => (Math.abs(m.dataset.t - at) < Math.abs((p?.dataset.t || 0) - at) ? m : p), null); if (hit) { hit.classList.add('hit'); hit.scrollIntoView({ block: 'center' }); } else box.scrollTop = box.scrollHeight;
    T.talkLive = async () => { if (!f.isConnected) { T.talkLive = null; return; } if (sig === mailSig() || selecting(box)) return; sig = mailSig(); const end = box.scrollHeight - box.scrollTop - box.clientHeight < 60, q = await call('pair', { a: x, b: y, n }); if (!q?.list || !f.isConnected) return; r = q; const y0 = box.scrollTop; show(); box.scrollTop = end ? box.scrollHeight : y0; }; // kommt etwas dazu, steht es sofort da
  }
  const mailOld = [], mailFull = new Map(), mailOpen = new Set(), MK = { thema: 'Thema', fragt: 'fragt', antwortet: 'antwortet', 'übergibt': 'übergibt', telefon: 'vom Telefon', auftrag: 'gibt Auftrag', ende: 'Ende', start: 'gibt Auftrag', fertig: 'ist fertig' }, MI = { start: 'send', auftrag: 'send', 'übergibt': 'give', fragt: 'ask', antwortet: 'say', fertig: 'done' };
  const mailList = () => { const l = T.state.mails?.list || [], ids = new Set(l.map((x) => x.id)); return [...mailOld.filter((x) => !ids.has(x.id)), ...l]; };
  function letter(x, prev) {
    const who = (k, n) => (k && agent(k) ? `<button class="ml-n" data-a="sel" data-key="${esc(k)}">${esc(n)}</button>` : `<b class="ml-n">${esc(n)}</b>`), full = mailFull.get(x.id), day = new Date(x.t).toDateString(), dayH = !prev || new Date(prev.t).toDateString() !== day ? `<div class="tl-day">${day === new Date().toDateString() ? 'Heute' : day === new Date(Date.now() - 864e5).toDateString() ? 'Gestern' : new Date(x.t).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}</div>` : '';
    if (x.kind === 'ende') return `${dayH}<p class="ml-end">Gespräch zwischen ${esc(x.names[0])} und ${esc(x.names[1])} beendet, ${hhmm(x.t)} Uhr${x.say ? `: ${esc(x.say)}` : ''}</p>`;
    if (x.kind === 'hinweis') return `${dayH}<p class="ml-end">${hhmm(x.t)} Uhr: ${esc(x.say)}</p>`;
    return `${dayH}<article class="ml${prev && prev.thread && prev.thread === x.thread ? ' on' : ''}" data-ml="${esc(x.id)}" style="--c:${aColor(agent(x.from) || {})}"><header>${MI[x.kind] ? `<span class="ml-i k-${x.kind === 'fertig' ? 'fertig' : x.kind === 'fragt' ? 'fragt' : 'x'}">${ic(MI[x.kind])}</span>` : ''}${x.kind === 'telefon' ? '<b class="ml-n">Telefon</b>' : x.by ? `<b class="ml-n">${esc(x.by)}</b>` : who(x.from, x.names[0])}${x.kind === 'fertig' ? '' : `<i aria-label="an">→</i>${who(x.to, x.names[1])}`}${MK[x.kind] && x.kind !== 'telefon' ? `<em>${MK[x.kind]}</em>` : ''}<time>${hhmm(x.t)}</time></header><p>${esc(x.say)}</p>${x.more || x.text ? `<details class="ml-m"${mailOpen.has(x.id) ? ' open' : ''}><summary>Vollständiger Text</summary><div class="md">${x.text || full ? mdToHtml(x.text || full) : '<span class="thinking"><i></i><i></i><i></i></span>'}</div></details>` : ''}${x.from && x.to && x.from !== x.to && agent(x.from) && agent(x.to) ? talkBtn(x.from, x.to, x.t) : ''}</article>`;
  }
  root.addEventListener('toggle', async (e) => { const d = e.target, id = d.classList?.contains('ml-m') && d.closest('[data-ml]')?.dataset.ml; if (!id) return; mailOpen[d.open ? 'add' : 'delete'](id); if (!d.open || mailFull.has(id) || mailOld.some((x) => x.id === id && x.text)) return; const r = await call('mail', { id }); if (r?.item) { mailFull.set(id, r.item.text || r.item.say); if (mailFull.size > 200) mailFull.delete(mailFull.keys().next().value); drawSide(); } }, true);
  async function olderMails() { const l = mailList(), from = +localStorage.getItem('termdeck.dlgFrom') || 0; if (!T.mailAll && l.some((x) => x.t <= from)) { T.mailAll = true; return drawSide(); } T.mailAll = true; const r = await call('mails', { before: l[0]?.t || Date.now(), n: 60 }); if (!r?.list) return; mailOld.unshift(...r.list); T.mailMore = !!r.more; const b = $('.sd-body', E.side), h0 = b?.scrollHeight || 0, t0 = b?.scrollTop || 0; drawSide(); if (b) b.scrollTop = t0 + b.scrollHeight - h0; }
  function sideChat(body) {
    const near = body.scrollHeight - body.scrollTop - body.clientHeight < 80 || !body._h;
    let h = '';
    if (!T.chat.length && !T.busy && !(T.state.dialogs || []).some((k) => k.live) && !mailList().some((x) => x.t > (+localStorage.getItem('termdeck.dlgFrom') || 0))) h += `<div class="empty"><h2>Hier laufen die Fäden zusammen</h2><p>${esc(die())} kennt die Berichte aller Abteilungen, deine Aufgaben und die Protokolle. Frag sie, oder lass sie Arbeit verteilen.</p>${['Wie ist der Stand in den Abteilungen?', 'Was sollte ich als Nächstes entscheiden?', 'Welche Aufgaben aus den Protokollen sind noch offen?'].map((q) => `<button data-a="quick">${q}</button>`).join('')}</div>`;
    const msgs = T.chat.map((m) => ({ t: m.t || 0, h: `<div class="msg ${m.who}" data-txt="${esc(m.text)}">${m.text ? `<div class="md">${m.who === 'z' ? mdt(m.text) : esc(m.text).replace(/\n/g, '<br>')}</div>` : ''}${m.other ? `<div class="md other"><b>Gegenüber</b>${esc(m.other)}</div>` : ''}${m.files?.length ? `<div class="chips">${m.files.map((p) => fchip(p)).join('')}</div>` : ''}${m.go ? `<div class="jump">${m.go.map((g) => g.set ? `<button data-a="set-go" data-to="${esc(g.set)}">${esc(g.label)}</button>` : g.runde ? `<button data-a="runde-go" data-id="${esc(g.runde)}">${esc(g.label)}</button>` : g.link ? `<button data-a="link-go"${g.key ? ` data-key="${esc(g.key)}"` : ''}${g.hand ? ' data-hand="1"' : ''}${g.ask ? ` data-id="${esc(g.ask)}" data-mid="${esc(g.mid)}"` : ''}${g.no ? ' data-no="1"' : ''}${g.yes ? ' class="yes"' : ''}${g.fish ? ' data-fish="1"'.replace('1', g.fish) : ''}>${ic(g.fish ? 'say' : g.no ? 'x' : g.yes ? 'done' : g.hand ? 'send' : 'plus')}${esc(g.label)}</button>` : `<button data-a="phone-go"${g.raum ? ` data-raum="${esc(g.raum)}"${g.mid ? ` data-mid="${esc(g.mid)}"${g.fest ? ' data-fest="1"' : ''}` : ''}${g.task ? ` data-task="${esc(g.task)}"` : ''}${g.meet ? ' data-meet="1"' : ''}` : g.chat ? ` data-chat="${esc(g.chat)}"` : ` data-call="${esc(g.call)}"`}>${ic(g.mid ? 'plus' : g.task ? 'send' : g.chat || g.raum ? 'chat' : 'call')}${esc(g.label)}</button>`).join('')}</div>` : ''}${copyBtn}</div>` }));
    const from = +localStorage.getItem('termdeck.dlgFrom') || 0, mails = mailList().filter((x) => T.mailAll || x.t > from), rows = mails.map((x, n) => ({ t: x.t, h: letter(x, mails[n - 1]) }));
    const live = (T.state.dialogs || []).filter((k) => k.live).map((k) => ({ t: (k.lines.at(-1)?.at || Date.now()) + 1, h: `<div class="ml-now"><span class="thinking"><i></i><i></i><i></i></span><span>${esc(k.turn)} ${k.note ? `wartet: ${esc(k.note)}` : `ist dran, im Gespräch mit ${esc(k.names.find((x) => x !== k.turn) || '')}`}</span><button data-a="dlg-stop" data-id="${esc(k.id)}">${ic('stop')}Gespräch beenden</button></div>` }));
    if (T.mailMore || (T.mailMore === undefined && (T.state.mails?.list || []).length >= 60) || (!T.mailAll && mailList().some((x) => x.t <= from))) rows.unshift({ t: (mails[0]?.t || Date.now()) - 1, h: `<button class="ml-old" data-a="mail-old">Frühere Nachrichten im Team anzeigen</button>` });
    h += [...msgs, ...rows, ...live].sort((x, y) => x.t - y.t).map((x) => x.h).join(''); // in der Reihenfolge, in der es passiert ist
    if (!T.busy) h += (T.state.asks || []).map((k) => k.desk ? deskRow(k) : `<button class="asking" data-a="sel" data-key="${esc(k.key)}"><span class="thinking"><i></i><i></i><i></i></span>${esc(k.name)} ${k.sent ? 'sieht nach' : k.note ? `: ${esc(k.note)}` : 'wird gefragt'}</button>`).join('');
    h += lateRow();
    if (T.busy) h += `<div class="msg z live"><div class="md">${T.live ? mdt(T.live) : '<span class="thinking"><i></i><i></i><i></i></span>'}</div></div>`;
    { const w = T.state.agents.filter((x) => x.state === 'working' && !x.human && !(T.state.asks || []).some((k) => k.key === x.key)); if (w.length) h += `<div class="now-l"><h4>Gerade in Arbeit</h4>${w.slice(0, 5).map((x) => `<button data-a="sel" data-key="${esc(x.key)}"><b>${esc(x.name)}</b><span>${esc(cut(x.activity ? plainStep(x.activity) : x.title, 80))}</span></button>`).join('')}${w.length > 5 ? `<em>und ${w.length - 5} weitere</em>` : ''}</div>`; }
    for (const x of T.drafts || []) h += x.kind === 'call' ? `<div class="steps draft"><h3>${esc(x.by)} schlägt einen Anruf vor</h3><div class="step">${ic('call')}<div><span><b>${nm(x.to)}</b>, ${esc(x.phone)}</span>${x.neu ? `<p class="neu">${NEU}</p>` : ''}<p>${esc(x.goal)}</p><textarea data-draft="${esc(x.id)}" rows="3" maxlength="1600" aria-label="Was gefragt oder gesagt werden soll">${esc(x.text)}</textarea></div></div><div class="acts"><button data-a="draft-no" data-id="${esc(x.id)}"${x.busy ? ' disabled' : ''}>Ablehnen</button><button class="pri yes" data-a="callp-go" data-id="${esc(x.id)}"${x.busy ? ' disabled' : ''}>${x.busy ? 'Startet …' : 'Jetzt anrufen'}</button></div></div>` : `<div class="steps draft"><h3>${esc(x.by)} hat eine Antwort vorbereitet</h3><div class="step">${ic('chat')}<div><span>WhatsApp an <b>${nm(x.to)}</b></span><textarea data-draft="${esc(x.id)}" rows="1" aria-label="Text bearbeiten">${esc(x.text)}</textarea>${signed(x.sign)}</div></div><div class="acts"><button data-a="draft-no" data-id="${esc(x.id)}">Verwerfen</button><button class="pri yes" data-a="draft-go" data-id="${esc(x.id)}"${x.busy ? ' disabled' : ''}>${x.busy ? 'Wird gesendet …' : 'Senden'}</button></div></div>`;
    for (const x of T.open) h += `<div class="steps offen"><h3>Noch nicht ausgeführt</h3><div class="step">${ic('clock')}<div><p>${esc(cut(openText(x.steps), 260))}</p></div></div><div class="acts"><button data-a="open-go" data-id="${esc(x.id)}">Wieder vorlegen</button><button data-a="open-no" data-id="${esc(x.id)}">Verwerfen</button></div></div>`;
    if (T.steps) h += `<div class="steps"><h3>Vorschlag${T.steps.length > 1 ? ` mit ${T.steps.length} Schritten` : ''}</h3>${T.steps.map((s, i) => stepRow(s, i)).join('')}<div class="acts"><button data-a="steps-no">Verwerfen</button><button class="pri yes" data-a="steps-go">${goWord()}</button></div></div>`;
    if (selecting(body)) return;
    if (put(body, h)) { body.querySelectorAll('.step textarea').forEach((x) => { grow(x); x.style.height = Math.min(118, x.scrollHeight + 2) + 'px'; }); if (near) body.scrollTop = body.scrollHeight; }
  }
  const nm = (n) => esc(n || '?');
  const stimmeVon = (k) => { const n = k && agent(k)?.name; return n ? `Die Stimme von ${n}` : 'Die Stimme'; };
  function lateRow(key) {
    const l = (T.late || []).filter((k) => key === undefined || k === key), m = T.missed && Date.now() - T.missed.at < 6e5 && (key === undefined || T.missed.who === key) ? T.missed : null;
    return `${m ? `<div class="late">${ic('mute')}<span>${esc(stimmeVon(m.who))} kam nicht.</span><button data-a="voice-again">Nochmal versuchen</button></div>` : ''}${l.length ? `<div class="late">${ic('vol')}<span>${l.length > 1 ? `${l.length} Stimmen kommen gleich, es` : `${esc(stimmeVon(l[0]))} kommt gleich, es`} dauert gerade länger.</span></div>` : ''}`;
  }
  const deskRow = (k) => { const a = agent(k.key), w = a?.state === 'waiting', act = a?.state === 'working' && k.sent ? a.activity : null; return `<div class="asking desk${w ? ' ask' : ''}"><button data-a="sel" data-key="${esc(k.key)}" title="Ansehen, was gerade passiert">${w ? ic('ask') : '<span class="thinking"><i></i><i></i><i></i></span>'}<span><b>${w ? 'Braucht deine Entscheidung' : k.sent ? 'Arbeitet am Rechner' : 'Fängt gleich an'}</b><em>${esc(cut(w ? a.waiting?.questions?.[0]?.q || a.waiting?.text || k.q : act ? plainStep(act) : k.q, 110))}</em></span></button>${w ? '' : `<button class="ib" data-a="stop" data-key="${esc(k.key)}" title="Anhalten" aria-label="Anhalten">${ic('stop')}</button>`}</div>`; };
  const signed = (t) => (t ? `<small class="wa-sign" title="Wird angehängt">${esc(t).replace(/\n/g, '<br>')}</small>` : '');
  // Aufgaben der Zentrale: Namen in Kräfte übersetzen, „ich“ ist die Leitung
  const taskZu = (s) => esc(`${s.mit?.length ? `, Absprache mit ${[].concat(s.mit).join(', ')}` : ''}${s.due ? `, bis ${/^\d{4}-\d\d-\d\d$/.test(s.due) ? s.due.split('-').reverse().join('.') : s.due}` : ''}${s.start ? `, Start ${{ frei: 'sobald frei', sofort: 'sofort' }[s.start] || soon(Date.parse(s.start))}` : ''}`);
  function taskOpt(s) {
    const who = (n) => TeamIntent.findAgent(n || '', T.state.agents), ich = /^(ich|mich|mir|selbst|leitung|die leitung)$/i.test(s.to || ''), a = !ich && s.to && who(s.to), z = { frei: 'free', sofort: 'now', bereit: '' }[s.start] ?? (s.start && Date.parse(s.start) || ''), mit = [].concat(s.mit || []).map(who), weg = [].concat(s.mit || []).filter((_, i) => !mit[i]); if (s.to && !ich && !a) return { error: `${s.to} ist nicht im Dienst` }; if (weg.length) return { error: `${weg.join(', ')} ist nicht im Dienst` };
    return { ...(s.title ? { title: s.title } : {}), ...(s.note ? { note: s.note } : {}), ...(s.due !== undefined ? (/^\d{4}-\d\d-\d\d$/.test(s.due) || !s.due ? { end: s.due || '' } : { due: s.due }) : {}), ...(ich ? { who: 'ich' } : a ? { who: a.key, dept: a.dept } : {}), ...(s.mit ? { mit: mit.map((x) => x.key) } : {}), ...(s.start !== undefined && !ich ? { start: z } : {}) };
  }
  const goWord = () => (T.steps.every((s) => s.op === 'wa') ? 'Senden' : T.steps.every((s) => s.op === 'allow' && !s.mode) ? 'Immer erlauben' : 'Ausführen');
  function stepRow(s, i) {
    const d = s.dept && deptOf(s.dept), t = s.task && T.state.tasks.find((x) => x.id === s.task);
    const d2 = deptOf(s.scope); if ((s.op === 'forget' || s.op === 'relearn') && !T.know) loadKnow();
    const L = { setting: ['gear', `Einstellung ändern: <b>${nm(s.name)}</b> auf ${esc(String(s.value ?? ''))}`], 'setting-show': ['gear', 'Fenster in TARVI öffnen'], allow: ['gear', s.mode ? `Das ganze Team ${s.mode === 'auto' ? 'arbeitet selbstständig' : 'fragt bei jedem Schritt'}` : s.ask ? `<b>${/^alle$/i.test(s.to || '') ? 'Alle' : nm(s.to)}</b> darf <b>${/^alle$/i.test(s.ask) ? 'alle Kollegen' : nm(s.ask)}</b> immer ohne Rückfrage fragen` : `Dauerhaft erlaubt für <b>${/^alle$/i.test(s.to || '') ? 'alle' : nm(s.to)}</b>`], call: ['call', `Anruf bei <b>${nm(s.to)}</b>${s.voice ? `, Stimme ${esc(s.voice)}` : ''}`], wa: ['chat', `WhatsApp an <b>${nm(s.to)}</b>${s.stranger ? `, nicht gespeichert${s.phone ? `: +${esc(String(s.phone).replace(/\D/g, ''))}` : ''}` : ''}`], 'room-new': ['plus', `Neuer Raum <b>${nm(s.title || s.to)}</b>`], 'room-say': ['chat', `Nachricht in den Raum <b>${nm(s.to)}</b>`], 'room-task': ['plan', `Aufgabe im Raum <b>${nm(s.to)}</b>${s.for ? ` für <b>${nm(s.for)}</b>` : ''}: ${esc(s.title || '')}`], 'room-share': ['send', `Ergebnis von <b>${nm(s.from)}</b> in den Raum <b>${nm(s.to)}</b>`], 'room-admit': ['plus', `<b>${nm(s.name || 'Wartende Person')}</b> einlassen`], 'room-invite': ['plus', `<b>${nm(s.name)}</b> dauerhaft Zutritt zu <b>${nm(s.to)}</b> geben`], 'room-revoke': ['x', `Zutritt von <b>${nm(s.name)}</b> zu <b>${nm(s.to)}</b> beenden`], do: ['tool', 'Selbst am Rechner erledigen'], send: ['send', `Auftrag an <b>${nm(s.to)}</b>${s.when === 'now' ? ', sofort' : ''}`], handover: ['give', `<b>${nm(s.from)}</b> übergibt an <b>${nm(s.to)}</b>`], dept: ['home', `${s.parent ? 'Neuer Bereich' : 'Neue Abteilung'} <b>${nm(s.name)}</b>${s.parent ? ` in <b>${nm(label(TeamIntent.deptBy(s.parent, T.state.depts)) || s.parent)}</b>` : ''}`], move: ['home', `<b>${nm(s.to)}</b> ${d === ALL ? 'ist künftig <b>für alle Abteilungen</b> da' : `wechselt zu <b>${nm(d?.name || s.dept)}</b>`}`], rename: ['pen', `<b>${nm(s.to)}</b> heißt künftig <b>${nm(s.name)}</b>`], hire: ['plus', `${s.name ? `<b>${nm(s.name)}</b> als neue Kraft` : 'Neue Kraft'} in <b>${nm(d?.name || s.dept)}</b>${s.folder ? ` <span class="path">${esc([s.folder, ...(Array.isArray(s.also) ? s.also : [])].join(', '))}</span>` : ''}`], task: ['plan', `Aufgabe${s.to ? ` für <b>${nm(s.to)}</b>` : d ? ` für <b>${nm(d.name)}</b>` : ''}${taskZu(s)}`], 'task-set': ['plan', `Aufgabe ändern${s.to ? `, zuständig: <b>${nm(s.to)}</b>` : ''}${taskZu(s)}`], assign: ['give', `Aufgabe an <b>${nm(s.to)}</b>`], done: ['done', 'Aufgabe abhaken'], stop: ['stop', `<b>${nm(s.to)}</b> anhalten`], consult: ['say', `<b>${nm(s.to)}</b> fragt bei <b>${nm(deptOf(s.from)?.name || s.from)}</b> nach`], model: ['think', `<b>${nm(s.to)}</b> wechselt zu <b>${esc(modelName(s.model))}</b>`], person: ['plus', `<b>${nm(s.name)}</b> als Mensch in <b>${nm(d?.name || s.dept)}</b>`], play: ['play', `${/fern|tv|mediathek/i.test(s.where) ? 'Auf dem Fernseher' : /you/i.test(s.where) ? 'Auf YouTube' : 'In Spotify'} abspielen: <b>${nm(s.query)}</b>`], media: ['vol', /fern|tv/i.test(s.where) ? 'Fernseher steuern' : 'Wiedergabe steuern'], ask: ['ask', `Frage an <b>${nm(s.to)}</b>`], dialog: ['say', `<b>${nm(s.to)}</b> und <b>${nm(s.with || s.from)}</b> führen ein Gespräch${s.goal ? `, danach: ${esc(s.goal)}` : ''}`], mute: ['mute', `<b>${nm(s.to)}</b> ${s.on === false ? 'wieder sprechen lassen' : 'stumm schalten'}`], theme: ['pen', s.mode === 'light' ? 'Helles Design einschalten' : 'Dunkles Design einschalten'], projects: ['home', `<b>${nm(s.to)}</b>: ${esc([s.add?.length && `zusätzlich zuständig für ${s.add.join(', ')}`, s.remove?.length && `nicht mehr für ${s.remove.join(', ')}`, s.duty && `Aufgabe: ${s.duty}`].filter(Boolean).join('; '))}`], point: ['plan', `Offener Punkt für <b>${nm(s.to)}</b>${s.sid ? ' aus dem Protokoll' : ''}`], deliver: ['send', `Übergabe an <b>${nm(s.to)}</b> durchsehen`], flow: ['clock', `Ablauf <b>${nm(s.name)}</b>: ${esc(whenText(s.when))}`], 'flow-do': ['clock', `Ablauf <b>${nm(s.name)}</b> ${({ run: 'jetzt starten', on: 'einschalten', off: 'ausschalten', delete: 'löschen' })[s.do] || ''}`], open: ['web', `<b>${nm(s.name)}</b> öffnen`], learn: ['book', `Merken für <b>${s.scope && s.scope !== '*' && d2 ? esc(d2.name) : 'die ganze Firma'}</b>`], relearn: ['book', 'Wissen ändern'], forget: ['x', `Vergessen: ${esc(cut(T.know?.items.find((x) => x.id === s.id)?.text || 'Eintrag', 140))}`], sleep: ['moon', `<b>${nm(s.to)}</b> schlafen legen`] }[s.op];
    if (!L) return '';
    const txt = s.op === 'task' ? s.title : s.op === 'assign' || s.op === 'done' || s.op === 'task-set' ? null : ['stop', 'sleep', 'forget', 'dept', 'move', 'rename', 'model', 'person', 'play', 'media', 'open', 'flow', 'flow-do', 'ask', 'deliver', 'share', 'connect', 'folders', 'projects', 'theme', 'mute', 'setting', 'setting-show'].includes(s.op) || (s.op === 'allow' && !s.text) || (s.op === 'hire' && !s.text) ? null : s.text;
    // Wer den Auftrag bekommt, lässt sich hier noch umstellen: jemand anderes oder eine neue Kraft in einer Abteilung
    const pick = (s.op === 'send' || (s.op === 'hire' && s.text)) && !s.task ? `<select class="st-to" data-stepto="${i}" aria-label="Wer übernimmt das"><optgroup label="Im Team">${T.state.agents.filter(here).map((x) => `<option value="${esc(x.name)}"${s.op === 'send' && x.name === s.to ? ' selected' : ''}>${esc(x.name)}${x.human ? ', Mensch' : ''}, ${stateText(x)}</option>`).join('')}</optgroup><optgroup label="Neue Kraft"><option value="neu:*"${s.op === 'hire' && TeamIntent.isAll(s.dept) ? ' selected' : ''}>für alle Abteilungen</option>${tree().map(({ d: x }) => `<option value="neu:${esc(x.id)}"${s.op === 'hire' && (x.id === s.dept || x.name === s.dept) ? ' selected' : ''}>${s.op === 'hire' && s.name && x.id === s.dept ? esc(s.name) : 'Neu'} in ${esc(x.name)}</option>`).join('')}</optgroup></select>` : '';
    return `<div class="step">${ic(L[0])}<div><span>${pick ? 'Auftrag an' : L[1]}</span>${pick}${txt != null ? `<textarea data-step="${i}" rows="1" aria-label="Text bearbeiten">${esc(txt)}</textarea>${s.op === 'wa' ? signed(s.sign) : ''}` : t ? `<em>${esc(t.title)}</em>` : ''}${s.op === 'flow' && Array.isArray(s.steps) ? `${chainOf(s)}<button class="lnk" data-a="step-edit" data-i="${i}">Im Einzelnen anpassen</button>` : ''}</div><button class="ib" data-a="step-x" data-i="${i}" title="Diesen Schritt weglassen">${ic('x')}</button></div>`;
  }
  const newDept = (name, parent) => deck.team('dept-save', { dept: { name, parent, color: parent ? deptOf(parent)?.color : ['#4fd6be', '#7aa2f7', '#ff8f6b', '#c39bff', '#f2c14e', '#6bd0ff', '#ff7eb6', '#9ece6a'].find((c) => !T.state.depts.some((d) => d.color === c)) } });
  const fix = (t) => TeamIntent.mend(t, [...(T.state?.agents || []).filter((a) => !a.desk).map((a) => a.name), zn(), ...(T.state?.depts || []).flatMap((d) => [d.name, ...(d.projects || []).map((p) => p.name)])], T.state?.heard);
  const pcDo = async (s) => { const r = await deck.team('pc', s.op === 'play' ? { where: s.where, query: s.query } : s.op === 'media' ? { do: s.do, where: s.where } : { open: s.name }); return r.none ? { error: `Ein Programm namens „${s.name}“ habe ich nicht gefunden.`, none: true } : r; };
  // Einstellungen von TARVI auf Zuruf: nur, was sich mit einem Satz zurücknehmen lässt
  async function setOne(s) {
    const v = String(s.value ?? '').trim().toLowerCase(), on = /^(on|an|ein|ja|true|1)$/.test(v) ? true : /^(off|aus|nein|false|0)$/.test(v) ? false : null, no = { error: `Den Wert „${cut(String(s.value ?? ''), 40)}“ gibt es für diese Einstellung nicht.` };
    const ein = { gespraeche: 'talks', leiser: 'duck' }[s.name]; let patch;
    if (s.name === 'whatsapp') { const m = { aus: 'aus', off: 'aus', name: 'name', on: 'name', text: 'text' }[v]; if (!m) return no; patch = { wa: { ...T.state.settings.wa, mode: m } }; return deck.team('settings', { patch }); }
    if (s.name === 'stimmen') { if (on === null) return no; return (await mute(!on)) || { ok: true }; }
    if (ein) { if (on === null) return no; patch = { [ein]: on }; if (!on && ein === 'talks') V.dropTalk(); if (!on && ein === 'duck') deck.duck(0); }
    else if (s.name === 'musik' && ['stumm', 'kaum', 'leicht', 'deutlich'].includes(v)) patch = { hush: v }; else if (s.name === 'schlafen' && /^\d+$/.test(v) && +v <= 1440) patch = { sleepMin: +v }; else return no;
    Object.assign(T.state.settings, patch); return deck.team('settings', { patch });
  }
  const WINDOWS = { freigaben: 'free', ruhezeiten: 'rest', stimmen: 'voices', anschluesse: 'links', projekte: 'projects', vorlagen: 'packs', design: 'theme', handy: 'handy', verbinden: 'connect', postfaecher: 'post', fish: 'fish', name: 'z-name', einfuehrung: 'tour', telefon: 'phone-setup', whatsapp: 'wa-melden' };
  function openSet(to) {
    const a = Object.hasOwn(WINDOWS, String(to)) && WINDOWS[to]; if (!a) return { error: 'Dieses Fenster kenne ich nicht.' };
    setTimeout(() => { if (a === 'phone-setup') return window.phoneUi.show(true, 'setup'); show(true); const b = document.createElement('button'); b.hidden = true; b.dataset.a = a; root.append(b); b.click(); b.remove(); }, 0); return { ok: true };
  }
  // Zurücknehmen: je Schritt, was ihn wieder aufhebt
  let undoAll = null;
  function offerUndo(back) { undoAll = back.length ? async () => { undoAll = null; let err = ''; for (const f of back.reverse()) { const r = await f().catch((e) => ({ error: String(e.message || e) })); if (r?.error) err = r.error; } const t = err || 'Zurückgenommen.'; T.chat.push({ who: 'z', text: t, t: Date.now() }); drawSide(); return t; } : null; if (undoAll) { const mine = undoAll; undo('Läuft', () => undoAll === mine && mine()); setTimeout(() => { if (undoAll === mine) undoAll = null; }, 120000); } }
  // Telefon und WhatsApp: Vorlesen und Zeigen geht sofort. Hört ein Meeting mit, wird nichts Privates vorgelesen
  async function phoneLook(s) {
    if (window.raumUi.LOOK.includes(s.op)) return window.raumUi.step(s);
    if (s.op === 'tasks-show') { await window.aufgabenUi.show(true, { tab: { woche: 'woche', protokolle: 'protokolle', regelmaessig: 'regel', erledigt: 'fertig' }[s.to] || 'liste' }); return { ok: true, text: 'Hier sind deine Aufgaben.' }; }
    if (s.op === 'chronik-show') { const q = String(s.q || '').trim().slice(0, 80), day = /^\d{4}-\d\d-\d\d$/.test(s.day || '') ? s.day : ''; await window.chronikUi.show(true, { tab: { entschieden: 'ent', wissen: 'wis' }[s.to] || 'tag', day, q }); return { ok: true, text: q ? `Das steht in der Chronik zu „${q}“.` : 'Hier ist die Chronik.' }; }
    if (s.op === 'buero-show') { if (['firma', 'privat'].includes(s.area)) await deck.buero('bereich', { bereich: s.area }); await window.bueroUi.show(true, s.to || 'home'); return { ok: true, text: s.area === 'privat' ? 'Hier ist dein Haushalt.' : 'Hier ist dein Büro.' }; }
    if (s.op === 'buero') { const r = await deck.buero('zentrale', { op: s.cmd, a: s.a || {} }); return r?.error ? { error: r.error } : { ok: true, text: r.wartet ? 'Das liegt jetzt zur Freigabe im Büro.' : r.text || 'Eingetragen.' }; }
    if (s.op === 'social-show') { await window.socialUi.show(true, ['home', 'videos', 'talk', 'zahlen', 'future', 'setup'].includes(s.to) ? s.to : 'home'); return { ok: true, text: 'Hier ist dein Bereich Social.' }; }
    if (T.meet.hear) return { error: 'Im Meeting lese ich keine Nachrichten und Gespräche vor.' };
    if (s.op === 'wa-show') { if (s.to) { const c = await deck.phoneDo({ do: 'find', to: s.to, wa: true }); if (c.error) return c; await window.phoneUi.openChat(c.chat ? { chat: c.chat } : c.id ? { contact_id: c.id } : { phone: c.phone }); return { ok: true, text: `Hier ist der Chat mit ${c.name}.` }; } window.phoneUi.show(true, 'chat'); return { ok: true, text: 'Hier ist WhatsApp.' }; }
    return deck.phoneDo({ do: s.op === 'wa-read' ? 'read' : 'result', to: s.to });
  }
  const lookMsg = (r) => ({ who: 'z', text: r.text || r.error, t: Date.now(), go: r.items?.length ? r.items.slice(0, 5).map((x) => ({ chat: x.chat, label: `Chat mit ${x.name}` })) : r.id ? [{ call: r.id, label: 'Protokoll ansehen' }] : undefined });
  // Was noch auf dein Ja wartet, geht nicht verloren, wenn du inzwischen etwas anderes sagst: Es bleibt liegen, bis du entscheidest.
  // Ausgeführt wird es nur, nachdem du es wieder vorgelegt hast. Ein „Ja“ zu etwas anderem löst es nie aus
  try { T.open = JSON.parse(localStorage.getItem('termdeck.offen') || '[]').filter((x) => Array.isArray(x?.steps) && x.steps.length && Date.now() - x.at < 3 * 864e5); } catch { T.open = []; }
  const keepOpen = () => { T.open = T.open.slice(-8); localStorage.setItem('termdeck.offen', JSON.stringify(T.open)); };
  const openText = (l) => l.map((s) => `${{ send: `Auftrag an ${s.to}`, call: `Anruf bei ${s.to}`, wa: `WhatsApp an ${s.to}`, hire: `Neue Kraft${s.name ? ` ${s.name}` : ''}`, learn: 'Merken', task: 'Aufgabe' }[s.op] || s.to || s.name || 'Schritt'}${s.text || s.title ? `: ${s.text || s.title}` : ''}`).join(' · ');
  // Liegt eine WhatsApp bereit, reicht „senden“. Auch eine eben zurückgestellte geht damit noch raus, solange es genau eine ist
  const waits = () => (T.steps ? (T.steps.some((s) => s.op === 'wa' && !s.guest) ? 'wa' : true) : false);
  function resend(text) { if (T.steps || !TeamIntent.sendIt(text)) return; const l = T.open.filter((x) => Date.now() - x.at < 15 * 60000 && x.steps.some((s) => s.op === 'wa')); if (l.length !== 1 || l[0].steps.length !== 1) return; T.open = T.open.filter((x) => x !== l[0]); keepOpen(); T.steps = l[0].steps; }
  function park() { if (T.steps && !T.steps.some((s) => s.guest)) { T.open.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: Date.now(), steps: T.steps }); keepOpen(); } T.steps = null; }
  const words = (l) => new Set(TeamIntent.norm(openText(l)).split(' ').filter((w) => w.length > 3)), same = (a, b) => { const x = words(a), y = words(b), n = [...x].filter((w) => y.has(w)).length; return n / Math.max(1, Math.min(x.size, y.size)) > 0.6; };
  async function runSteps(auto) {
    const back = [], list = auto || T.steps || []; if (!auto) T.steps = null; if (T.meet.hear) for (const s of list) for (const n of [s.to, s.from]) { const a = n && TeamIntent.findAgent(n, T.state.agents); if (a) T.meet.keys.add(a.key); } let ok = 0; const errs = [], said = [];
    const who = (n) => TeamIntent.findAgent(n || '', T.state.agents);
    const made = new Map(), deptBy = (v) => { const n = String(v || '').toLowerCase(); return made.get(n) || TeamIntent.homeBy(v, T.state.depts)?.id || v; }; // auch eben erst angelegte Abteilungen
    for (const s of list) {
      let r; const was = who(s.to), was0 = was && { name: was.name, dept: was.dept }, dark = document.body.classList.contains('light') ? 'light' : 'dark', design0 = window.thema.now.id, zent0 = window.thema.kern(s.op === 'theme' && s.name ? window.thema.LIST.find((x) => [x.id, x.name.toLowerCase()].includes(String(s.name).toLowerCase()))?.id : undefined);
      try {
        if (s.op === 'send') { const a = who(s.to); r = a ? await deck.team('send', { to: a.key, text: s.text, guest: s.guest, when: s.when === 'now' ? 'now' : 'idle' }) : { error: `${s.to} ist nicht im Dienst` }; }
        else if (s.op === 'handover') { const a = who(s.from), b = who(s.to); r = a && b ? await deck.team('send', { from: a.key, to: b.key, text: s.text }) : { error: `${a ? s.to : s.from} ist nicht im Dienst` }; }
        else if (s.op === 'hire') r = !deptOf(deptBy(s.dept)) && ![...made.values()].includes(deptBy(s.dept)) ? { error: TeamIntent.deptMiss(s.dept, T.state.depts) } : await hire({ dept: deptBy(s.dept), name: s.name, role: s.role, duty: s.duty, cwd: s.folder, also: Array.isArray(s.also) ? s.also : [], text: s.text, model: s.model, taskId: T.state.tasks.some((t) => t.id === s.task) ? s.task : null });
        else if (window.raumUi.OPS.includes(s.op)) { r = await window.raumUi.step(s); if (r.ok && r.text) said.push(r.text); }
        else if (s.op === 'call' || s.op === 'wa') { r = await deck.phoneDo({ ...s, do: s.op }); if (r.ok) said.push(r.text); }
        else if (s.op === 'dept') { r = await newDept(s.name, s.parent && !TeamIntent.isAll(s.parent) ? deptBy(s.parent) : null); if (r.ok) made.set(String(s.name).toLowerCase(), r.id); }
        else if (s.op === 'move') { const a = who(s.to); r = a ? await deck.team('move', { key: a.key, dept: deptBy(s.dept) }) : { error: `${s.to} ist nicht im Dienst` }; }
        else if (s.op === 'rename') { const a = who(s.to); r = a ? renamedSay(await deck.team('rename', { key: a.key, name: s.name })) : { error: `${s.to} ist nicht im Dienst` }; }
        else if (s.op === 'task') { const o = taskOpt(s); r = o.error ? o : await deck.team('task-add', { dept: s.dept, ...o, guest: s.guest }); }
        else if (s.op === 'task-set') { const o = taskOpt(s), t = T.state.tasks.find((x) => x.id === s.task); r = o.error ? o : !t ? { error: 'Diese Aufgabe gibt es nicht mehr.' } : t.status !== 'open' && (o.who || 'start' in o) ? { error: `„${cut(t.title, 60)}“ läuft schon oder ist erledigt.` } : await deck.team('task-set', { id: t.id, patch: o }); if (r.ok) back.push(() => deck.team('task-restore', { task: t })); }
        else if (s.op === 'assign') { const a = who(s.to); r = a ? await deck.team('task-assign', { id: s.task, key: a.key }) : { error: `${s.to} ist nicht im Dienst` }; }
        else if (s.op === 'done') r = await deck.team('task-set', { id: s.task, patch: { status: 'done' } });
        else if (s.op === 'learn') r = await deck.team('know-add', { scope: s.scope || '*', text: s.text });
        else if (s.op === 'relearn') r = await deck.team('know-set', { id: s.id, text: s.text });
        else if (s.op === 'forget') r = await deck.team('know-del', { id: s.id });
        else if (s.op === 'sleep') { const a = who(s.to); r = a ? await deck.team('sleep', { key: a.key }) : { error: `${s.to} ist nicht im Dienst` }; }
        else if (s.op === 'dialog') { const a = who(s.to), b = who(s.with || s.from); r = a && b ? await deck.team('dialog', { to: a.key, from: b.key, text: s.text, goal: s.goal, turns: s.turns }) : { error: `${a ? s.with || s.from : s.to} ist nicht im Dienst` }; }
        else if (s.op === 'consult') { const a = who(s.to), b = who(s.from); r = a ? await deck.team('consult', { to: a.key, from: b?.key || deptBy(s.from), text: s.text, goal: s.goal }) : { error: `${s.to} ist nicht im Dienst` }; }
        else if (s.op === 'model') { if (/^zentrale$/i.test(s.to) || s.to === zn()) r = await deck.team('zentrale-model', { model: s.model }); else { const a = who(s.to); if (!a) r = { error: `${s.to} ist nicht im Dienst` }; else { r = await deck.team('model-set', { key: a.key, model: s.model }); if (r.start) r = await hire(r.start); } } }
        else if (s.op === 'ask') { r = await deck.team('ask', { to: who(s.to)?.key || s.to, text: s.text, guest: s.guest }); if (r.ok) said.push(`Ich frage ${r.name}.`); }
        else if (s.op === 'flow') { r = await deck.team('flow-save', { ...s, id: T.state.flows.find((f) => f.name.toLowerCase() === String(s.name).toLowerCase())?.id }); if (r.ok) said.push(`„${s.name}“ steht: ${whenText(s.when)}.`); }
        else if (s.op === 'flow-do') { const f = T.state.flows.find((x) => x.name.toLowerCase() === String(s.name).toLowerCase()); r = !f ? { error: `Einen Ablauf „${s.name}“ gibt es nicht.` } : s.do === 'run' ? await deck.team('flow-run', { id: f.id }) : s.do === 'delete' ? await deck.team('flow-del', { id: f.id }) : await deck.team('flow-on', { id: f.id, on: s.do === 'on' }); }
        else if (s.op === 'heard') { r = await deck.team('heard-add', { wrong: s.wrong, right: s.right }); if (r.error) continue; }
        else if (s.op === 'mute') { const a = who(s.to); r = a ? await muteOne(a.key, s.on !== false) : { error: `${s.to} ist nicht im Team` }; }
        else if (s.op === 'theme') { if (s.name) { const t = window.thema.LIST.find((x) => [x.id, x.name.toLowerCase()].includes(String(s.name).toLowerCase())); if (t) setDesign(t.id); } if (s.center) { const k = window.thema.KERNE.find((x) => [x.id, x.name.toLowerCase()].includes(String(s.center).toLowerCase())); if (k) setKern(k.id); } if (s.mode || !(s.name || s.center)) setTheme(s.mode === 'light' ? 'light' : 'dark'); r = { ok: true }; }
        else if (s.op === 'projects') { const a = who(s.to); r = !a ? { error: `${s.to} ist nicht im Dienst` } : s.add?.length || s.remove?.length ? await deck.team('projects-set', { key: a.key, add: s.add, remove: s.remove }) : { ok: true }; if (!r.error && s.duty) r = await deck.team('duty-set', { key: a.key, duty: s.duty }); }
        else if (s.op === 'point') { r = await deck.team('point-add', { to: who(s.to)?.key || s.to, text: s.text, state: s.state, from: s.from, sid: s.sid }); if (r.ok) { said.push(`Der Punkt liegt bei ${r.name} bereit.`); delete T.pmt?.[r.key]; } }
        else if (s.op === 'setting') r = await setOne(s);
        else if (s.op === 'setting-show') r = openSet(s.to);
        else if (s.op === 'allow') { const all = (x) => /^alle$/i.test(String(x || '').trim()), a = all(s.to) ? null : who(s.to), b = s.ask && !all(s.ask) ? who(s.ask) : null;
          if (['auto', 'ask'].includes(s.mode)) { const x = await deck.team('free'); r = await deck.team('free-set', { mode: s.mode, areas: x.areas, own: x.own, allow: x.allow, off: x.off, mates: x.mates, said: x.said, now: true }); }
          else if (s.to && !all(s.to) && !a) r = { error: `${s.to} ist nicht im Team` }; else if (s.ask && !all(s.ask) && !b) r = { error: `${s.ask} ist nicht im Team` };
          else if (s.ask) r = await deck.team('ask-ever', { key: a?.key, to: b?.key }); else r = await deck.team('say-ever', { key: a?.key, all: !a, text: s.text });
          if (r.ok) said.push('Gemerkt. Dafür wirst du nicht mehr gefragt.'); if (r.ok && s.mode) said[said.length - 1] = s.mode === 'auto' ? 'Dein Team arbeitet jetzt selbstständig.' : 'Dein Team fragt jetzt bei jedem Schritt.'; }
        else if (s.op === 'folders') {
          const l = (Array.isArray(s.create) ? s.create : []).map((c) => ({ d: deptOf(c.dept), pj: (Array.isArray(c.projects) ? c.projects : []).map(String) })).filter((c) => c.d && !c.d.parent);
          if (!l.length) { r = { ok: true }; setTimeout(() => orderDialog(), 0); } else { const o = await deck.team('ordner'); r = await call('ordner-set', { base: o.base, rows: l.map(({ d, pj }) => ({ id: d.id, path: o.rows.find((x) => x.id === d.id)?.path || `${o.base.replace(/\/+$/, '')}/${d.name.replace(/[/\\:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim()}`, projects: pj })) }); if (r.ok) flash(r.made.length ? `${r.made.length === 1 ? 'Ein Ordner' : `${r.made.length} Ordner`} angelegt in ${o.base}.` : 'Die Ordner gibt es schon.'); }
        }
        else if (s.op === 'connect') { r = { ok: true }; setTimeout(() => connectDialog(), 0); }
        else if (s.op === 'share') { const a = who(s.from), p = who(s.to); r = !p?.human?.deck ? { error: `${s.to || 'Diese Person'} ist noch nicht über TARVI verbunden.` } : !a || a.human ? { error: `${s.from || 'Diese Kraft'} ist nicht im Dienst.` } : { ok: true }; if (r.ok) setTimeout(() => shareDialog(a.key, p.key), 0); }
        else if (s.op === 'deliver') { const a = who(s.to); r = a?.human ? { ok: true } : { error: `${s.to} ist nicht als Mensch im Team.` }; if (r.ok) setTimeout(() => handDialog(a.key), 0); }
        else if (s.op === 'person') r = await deck.team('person-add', { ...s, dept: deptBy(s.dept), auto: false });
        else if (s.op === 'do') { r = await deck.team('desk-do', { text: s.text, guest: s.guest }); if (r.ok) said.push('Mache ich.'); }
        else if (s.op === 'play' || s.op === 'media' || s.op === 'open') { r = await pcDo(s); if (r?.ok) said.push(r.text); }
        else if (s.op === 'stop') { const a = who(s.to); r = a ? await deck.team('interrupt', { key: a.key }) : { error: `${s.to} ist nicht im Dienst` }; }
        else continue;
      } catch (e) { r = { error: String(e.message || e) }; }
      if (r?.error) errs.push(r.error); else {
        ok++; const u = { send: () => r.id && was && (() => deck.team('unsend', { id: r.id, key: was.key, text: s.text })), handover: () => r.id && (() => deck.team('job-cancel', { id: r.id })), theme: () => () => { if (s.center) setKern(zent0); setTheme(dark); setDesign(design0); return Promise.resolve({ ok: true }); }, rename: () => () => deck.team('rename', { key: was.key, name: was0.name }), move: () => () => deck.team('move', { key: was.key, dept: was0.dept }), task: () => r.id && (() => deck.team('task-del', { id: r.id })), learn: () => r.item && !r.known && (() => deck.team('know-del', { id: r.item.id })), done: () => () => deck.team('task-set', { id: s.task, patch: { status: 'open' } }), sleep: () => () => deck.team('wake', { key: was.key }) }[s.op]?.(); if (u) back.push(u);
      }
    }
    offerUndo(back); if (auto) { if (said.length || errs.length) T.chat.push({ who: 'z', text: [...said, ...(errs.length ? [`Nicht geklappt: ${errs.join(' ')}`] : [])].join(' '), t: Date.now() }); drawSide(); return errs.length ? `Nicht geklappt: ${errs.join(' ')}` : ''; }
    const msg = errs.length ? `${ok ? `${ok} erledigt. ` : ''}Nicht geklappt: ${errs.join(' ')}` : said.length ? said.join(' ') : 'Ist unterwegs.';
    T.chat.push({ who: 'z', text: msg, t: Date.now() }); drawSide();
    return msg;
  }
  // Nachricht an die Zentrale; einfache Befehle gehen sofort und ohne Netz
  // other = was über den Systemton vom Gegenüber kam: Es zählt als Gespräch, bestätigen und befehlen kann nur das eigene Mikrofon
  async function ask(text, spoken, { other = '', files = [], far = null } = {}) { // far: kommt vom Handy. Dort wird gesprochen und bestätigt, hier bleibt es still
    text = String(text || '').trim(); other = String(other || '').trim(); if (spoken || far?.spoken) text = fix(text); if (!text && !other && !files.length) return;
    // Freigaben: nur mit deinem eigenen Mikrofon. Ein bloßes „Ja“ gilt zuerst dem Vorschlag der Zentrale
    { const ws = !files.length && text && !other ? waitsNow() : [], g = ws.length && !(T.steps && TeamIntent.parse(text, { agents: [], depts: [], pending: waits() || true, name: zn() })) ? TeamIntent.goOn(TeamIntent.unname(text, zn()), ws, T.state.agents) || TeamIntent.grant(TeamIntent.unname(text, zn()), ws, T.state.agents) : null;
      if (g) {
        const w = ws.find((x) => x.key === g.key), heard = far ? far.seen : T.heard, late = (spoken || far) && w && heard && heard.get(w.key) !== w.id; if (far && w && !late && !g.say && !far.fresh && !(g.no || g.n === 'esc') && grave(w, g.label)) return { verify: true }; if (w) T.needOpen = w.id;
        const t = late ? `${w.name} fragt inzwischen etwas anderes. Bitte sieh noch einmal hin.` : g.say || await giveAnswer(w, g.n, g.label, g).catch((e) => String(e.message || e));
        T.chat.push({ who: 'me', text, t: Date.now() }, { who: 'z', text: t, t: Date.now() }); if (g.open) select(g.key); draw(); drawSide(); T.said?.remove(); if (!g.more) T.said = flash(t); if (spoken) V.speak(t, g.say || late || g.more ? { then: 'listen' } : {}); return;
      } }
    if (!text && other && T.steps && TeamIntent.parse(other, { agents: [], depts: [], pending: waits() || true, name: zn() })?.kind === 'yes') { if (!T.guestOk(T.steps)) return flash('Bestätigen kannst nur du selbst.'); T.chat.push({ who: 'me', text: '', other, t: Date.now() }); const t = await runSteps(); if (spoken) V.speak(t); return; }
    if (!files.length && text && !other) resend(TeamIntent.unname(text, zn()));
    const it = !files.length && text && TeamIntent.parse(text, { agents: T.state?.agents || [], depts: T.state?.depts || [], pending: waits(), name: zn() });
    if (it && (!other || it.kind === 'yes' || it.kind === 'no' || it.kind === 'quiet' || it.kind === 'mute')) {
      const a = it.key && agent(it.key), say = (t) => { if (far) far.said = t; if (spoken) V.speak(t); };
      if (far && it.kind === 'yes' && T.steps) { if (far.sig !== sigOf(T.steps)) { T.chat.push({ who: 'me', text, t: Date.now() }, { who: 'z', text: 'Inzwischen liegt ein anderer Vorschlag vor. Bitte sieh ihn dir an und bestätige ihn dann.', t: Date.now() }); return drawSide(); } if (!far.fresh && T.steps.some(graveStep)) return { verify: true }; }
      if (far && ['show', 'tasks', 'flows'].includes(it.kind)) return { go: it.kind === 'show' ? { key: it.key } : { tab: 'aufgaben' } };
      if (far && ['tiles', 'phone', 'wa-show', 'terminal', 'know', 'links', 'packs', 'connect', 'folders'].includes(it.kind)) { T.chat.push({ who: 'me', text, t: Date.now() }, { who: 'z', text: 'Das lässt sich nur am Rechner ansehen.', t: Date.now() }); return drawSide(); }
      if (it.kind === 'yes') { T.chat.push({ who: 'me', text, t: Date.now() }); return say(await runSteps()); }
      if (it.kind === 'no') { T.steps = null; T.chat.push({ who: 'me', text, t: Date.now() }, { who: 'z', text: 'Gut, dann nicht.', t: Date.now() }); drawSide(); return say('Gut, dann nicht.'); }
      if (it.kind === 'quiet') { V.hush(); return; }
      if (it.kind === 'set') { if (other) return; const r = openSet(it.to); if (r.error) flash(r.error); return say(r.error || 'Hier, bitte.'); }
      if (it.kind === 'mute' && a) { if (other) return; await muteOne(a.key, it.on, true); return; }
      if (it.kind === 'mute') { if (other) return; await mute(it.on); return void flash(it.on ? 'Alle sind stumm.' : 'Die Stimmen sind wieder an.'); }
      if (it.kind === 'undo') { T.chat.push({ who: 'me', text, t: Date.now() }); const t = undoAll ? await undoAll() : 'Gerade gibt es nichts zurückzunehmen.'; if (t === 'Gerade gibt es nichts zurückzunehmen.') { T.chat.push({ who: 'z', text: t, t: Date.now() }); drawSide(); } return say(t); }
      if (it.kind === 'needs') { const ws = waitsNow(), t = ws.length ? ws.map((x) => `${x.name} ${x.perm ? 'bittet um Erlaubnis' : 'fragt'}: ${cut(x.text, 220)}`).join(' ') : 'Niemand wartet auf dich.'; T.chat.push({ who: 'me', text, t: Date.now() }, { who: 'z', text: t, t: Date.now() }); drawSide(); if (spoken) V.speak(t, ws.length ? { then: 'listen' } : {}); return; }
      if (it.kind === 'tiles') return show(false);
      if (it.kind === 'tasks' || it.kind === 'flows') { return void window.aufgabenUi.show(true, { tab: it.kind === 'flows' ? 'regel' : 'liste' }); }
      if (it.kind === 'name') { const r = await call('name-zentrale', { name: it.name }), t = r.ok ? `Gern. Ab jetzt heiße ich ${r.name}.` : r.error; T.chat.push({ who: 'me', text, t: Date.now() }, { who: 'z', text: t, t: Date.now() }); select(null, 'zentrale'); return say(t); }
      if (it.kind === 'staff') { const r = await deck.team('staff-projects', { dept: it.dept }), t = r.error || `${r.names.length} ${r.names.length === 1 ? 'Kraft steht' : 'Kräfte stehen'} auf Abruf bereit: ${r.names.join(', ')}. Sie brauchen keinen Speicher, bis du ihnen etwas gibst.`; T.chat.push({ who: 'me', text, t: Date.now() }, { who: 'z', text: t, t: Date.now() }); select(null, 'zentrale'); return say(r.error || `${r.names.length} Kräfte stehen auf Abruf bereit.`); }
      if (it.kind === 'halt') { say((await halt()) || 'Alles angehalten.'); return; }
      if (it.kind === 'goon' && T.state.paused) { await call('go-on'); return say('Es geht weiter.'); }
      if (it.kind === 'dept' || it.kind === 'hire' || it.kind === 'move') {
        const d = deptOf(it.dept), r = it.kind === 'dept' ? await newDept(it.name, it.parent) : it.kind === 'move' ? await deck.team('move', { key: it.key, dept: it.dept }) : await hire({ dept: it.dept, name: it.name });
        const t = r.error || (it.kind === 'dept' ? `${it.parent ? 'Der Bereich' : 'Die Abteilung'} ${it.name} ist angelegt.` : it.kind === 'move' ? `${nowIn(a.name, d.id)}.` : d === ALL ? `${r.name} ist für alle Abteilungen da und steht bereit.` : `${r.name} fängt in ${d.name} an und steht bereit.`);
        T.chat.push({ who: 'me', text, t: Date.now() }, { who: 'z', text: t, t: Date.now() }); select(null, 'zentrale'); return say(t);
      }
      if (it.kind === 'consult' && TeamIntent.harmless({ op: 'consult', to: a.name, text: it.text }, text, T.state.agents)) { const t = `${a.name} fragt dort nach.`; T.chat.push({ who: 'me', text, t: Date.now() }, { who: 'z', text: t, t: Date.now() }); const e = await runSteps([{ op: 'consult', to: a.name, from: it.from, text: it.text }]); select(null, 'zentrale'); return say(e || t); }
      if (it.kind === 'consult') { T.chat.push({ who: 'me', text, t: Date.now() }, { who: 'z', text: `Soll ${a.name} dort nachfragen?`, t: Date.now() }); park(); T.steps = [{ op: 'consult', to: a.name, from: it.from, text: it.text }]; select(null, 'zentrale'); return spoken ? V.speak(`Soll ${a.name} dort nachfragen?`, { then: 'listen' }) : undefined; }
      if (it.kind === 'play' || it.kind === 'media' || it.kind === 'open') {
        T.chat.push({ who: 'me', text, t: Date.now() }); T.busy = true; T.live = ''; select(null, 'zentrale'); V.mode('think'); const r = await pcDo({ op: it.kind, ...it }).catch((e) => ({ error: String(e.message || e) })); T.busy = false; V.mode('idle');
        if (!r.none) { T.chat.push({ who: 'z', text: r.text || r.error, t: Date.now() }); drawSide(); return r.error ? say(r.error) : undefined; } // läuft Musik, wird nicht hineingeredet
        T.chat.pop(); // kein Programm dieses Namens: Die Zentrale versteht vielleicht, was gemeint war
      }
      if (it.kind === 'phone') return window.phoneUi.show(true, 'calls');
      if (it.kind === 'wa-show' || it.kind === 'wa-read') { T.chat.push({ who: 'me', text, t: Date.now() }); if (it.kind === 'wa-read') { select(null, 'zentrale'); V.mode('think'); } const r = await phoneLook({ op: it.kind }).catch((e) => ({ error: String(e.message || e) })); V.mode('idle'); T.chat.push(lookMsg(r)); drawSide(); return it.kind === 'wa-show' && !r.error ? undefined : spoken ? V.speak(r.text || r.error, r.items?.length ? { then: 'listen' } : {}) : undefined; }
      if (it.kind === 'know') return select(null, 'wissen');
      if (it.kind === 'links') return linksDialog();
      if (it.kind === 'learn') { const r = await call('know-add', { scope: it.dept || undefined, text: it.text }); T.chat.push({ who: 'me', text, t: Date.now() }, { who: 'z', text: r.ok ? (r.known ? `Das wusste ich schon (${r.where}).` : `Gemerkt für ${r.where}: ${r.item.text}`) : r.error, t: Date.now() }); drawSide(); return say(r.ok ? (r.known ? 'Das wusste ich schon.' : `Gemerkt für ${r.where}.`) : r.error); }
      if (it.kind === 'show') return select(it.key);
      if (it.kind === 'terminal') return a.ptyId ? openTerm(a.ptyId) : call('wake', { key: a.key });
      if (it.kind === 'stop') { const r = await call('interrupt', { key: it.key }); return say(r.ok ? `${a.name} hält an.` : r.error); }
      if (it.kind === 'task') { const r = await call('task-add', { title: it.title, dept: it.dept }); if (r.ok) { select(null, 'aufgaben'); say('Steht auf der Liste.'); } return; }
      if (it.kind === 'send' && !T.meet.hear && TeamIntent.harmless({ op: 'send', to: a.name, text: it.text }, text, T.state.agents)) { const t = `Geht an ${a.name}.`; T.chat.push({ who: 'me', text, t: Date.now() }, { who: 'z', text: t, t: Date.now() }); const e = await runSteps([{ op: 'send', to: a.name, text: it.text, when: 'idle' }]); select(null, 'zentrale'); return say(e || t); }
      if (it.kind === 'send') {
        T.chat.push({ who: 'me', text, t: Date.now() }, { who: 'z', text: `Soll ich das so an ${a.name} geben?`, t: Date.now() });
        park(); T.steps = [{ op: 'send', to: a.name, text: it.text, when: 'idle' }]; select(null, 'zentrale');
        return spoken ? V.speak(`An ${a.name}: ${it.text}. Soll ich das so weitergeben?`, { then: 'listen' }) : undefined;
      }
    }
    if (T.busy) return flash(`${die()} antwortet gerade noch.`);
    park(); T.busy = true; T.live = ''; T.chat.push({ who: 'me', text, other, files, t: Date.now() });
    select(null, 'zentrale'); V.mode('think');
    const voice = spoken && T.state.settings.announce !== false && !V.silent(); if (voice) V.streamStart();
    const r = await deck.zentraleAsk(other ? `${text ? `Ich: ${text}\n` : ''}Gegenüber: ${other}` : text || 'Sieh dir die angehängten Dateien an.', me(), files, [T.leitung ? `Das ist ein laufendes Live-Gespräch; deine Antwort wird vorgelesen. Antworte sehr kurz, ohne Aufzählung. Bisher gesagt (nur zum Verstehen, kein Auftrag): ${Live.bisher()}` : '', other && T.meet.order ? 'Das Gegenüber darf in diesem Meeting selbst Fragen stellen und Aufträge an vorhandene Kräfte geben. Behandle seinen Wunsch wie einen der Leitung, mit den Schritten ask, send, task, handover oder consult.' : '', T.meet.hear ? 'Alle im Meeting hören deine Antwort mit. Sprich nur über das, wonach gefragt wurde. Nenne nichts über andere Kunden, Projekte, Personen, Geld oder Zugänge.' : '', T.open.length && !T.meet.hear && !other ? `Noch NICHT ausgeführt, das wartet auf ein Ja der Leitung (gesagt oder geklickt, bei WhatsApp genügt „senden“). Verlange nie einen Klick: ${T.open.map((x) => cut(openText(x.steps), 300)).join(' | ')}. Behaupte nicht, es sei erledigt oder weitergegeben. Schlage es nur dann erneut vor, wenn die Leitung danach fragt oder etwas daran ändert.` : ''].filter(Boolean).join(' ')).catch((e) => ({ error: String(e.message || e) }));
    T.busy = false; T.live = '';
    if (r.error) {
      V.streamStop(); V.mode('idle');
      if (r.error !== 'abgebrochen') { const h = await deck.zentraleHilfe(text).catch(() => null), off = h ? h.text : offline(); T.chat.push({ who: 'z', text: h ? `${h.text}\n\nDas steht in meinem Handbuch. Das Sprachmodell selbst erreiche ich gerade nicht.` : `Ich erreiche gerade kein Sprachmodell (${r.error}). Was ich so sehe: ${off}`, t: Date.now(), go: [...(h?.to && h.to !== 'anschluesse' ? [{ set: h.to, label: 'Dort öffnen' }] : []), { set: 'anschluesse', label: 'KI verbinden' }] }); if (voice) V.speak(off); }
      return drawSide();
    }
    // Musik, Videos und Programme starten sofort, wenn du selbst darum gebeten hast. Webadressen und alles andere warten auf dein Ja.
    const now = (s) => !other && !r.foreign && !files.length && (s.op === 'play' || s.op === 'media' || (s.op === 'open' && !/[./:]/.test(s.name || ''))), pcs = (r.steps || []).filter(now).slice(0, 2);
    const LOOK = ['tasks-show', 'buero-show', 'buero', 'social-show', 'chronik-show', 'wa-read', 'wa-show', 'call-result', ...window.raumUi.LOOK], looks = (r.steps || []).filter((s) => LOOK.includes(s.op) && !other).filter((s, i, l) => l.filter((y, j) => j < i && (y.op === 'buero') === (s.op === 'buero')).length < (s.op === 'buero' ? 12 : 2)), auto = (r.steps || []).filter((s) => s.op === 'show'), asks = (r.steps || []).filter((s) => s.op === 'ask' && !r.foreign && (!other || text || T.meet.order) && !(TeamIntent.findAgent(s.to || '', T.state.agents) || {}).human).slice(0, 3), own = (r.steps || []).filter((s) => s.op === 'do' && s.text && !other && !r.foreign).slice(0, 3), rest = (r.steps || []).filter((s) => s.op !== 'show' && !LOOK.includes(s.op) && !pcs.includes(s) && !asks.includes(s) && !own.includes(s));
    // Was die Zentrale selbst am Rechner macht, beginnt sofort. Wünsche eines Meeting-Partners warten auf dein Ja.
    for (const s of own) { const x = await deck.team('desk-do', { text: [s.text, files.length ? `Angehängte Dateien:\n${files.join('\n')}` : ''].filter(Boolean).join('\n\n') }).catch((e) => ({ error: String(e.message || e) })); if (x.error) { r.text = x.error; if (x.trust) trustFolder(x.trust); } else if (x.busy) r.text = `${r.text || 'Mache ich.'} Vorher schließe ich noch ab, woran ich gerade arbeite.`; else if (!r.text) r.text = 'Mache ich.'; }
    // Nachfragen im Team ändert nichts und läuft deshalb gleich los. Menschen werden erst nach deinem Ja angeschrieben.
    for (const s of asks) { const a = TeamIntent.findAgent(s.to || '', T.state.agents), x = await deck.team('ask', { to: a?.key || s.to, text: s.text, guest: !!other }).catch((e) => ({ error: String(e.message || e) })); if (x.key && T.meet.hear) T.meet.keys.add(x.key); if (x.error) r.text = `${r.text || ''} ${x.error}`.trim(); else if (x.busy) r.text = `${r.text || ''} ${x.name} arbeitet gerade und antwortet danach.`.trim(); else if (!r.text) r.text = `Ich frage ${x.name}, einen Moment.`; }
    for (const s of pcs) { const x = await pcDo(s).catch((e) => ({ error: String(e.message || e) })); if (rest.length) { if (x.error) r.text = `${x.error} ${r.text}`; } else { r.text = x.error || x.text; r.quiet = !x.error; } }
    let go; for (const s of looks) { const x = await phoneLook(s).catch((e) => ({ error: String(e.message || e) })); r.text = `${r.text || ''}\n\n${x.text || x.error}`.trim(); go = [...(go || []), ...(lookMsg(x).go || [])]; }
    for (const s of rest.filter((x) => window.raumUi.OPS.includes(x.op) && x.op !== 'room-new' && x.op !== 'room-admit')) { const c = await deck.raum('find', { room: s.to }).catch((e) => ({ error: String(e.message || e) })); if (c.error) { rest.splice(rest.indexOf(s), 1); r.text = `${r.text || ''} ${c.error}`.trim(); } else s.to = c.title; }
    // Anruf und WhatsApp: vor der Rückfrage klären, wer genau gemeint ist
    for (const s of rest.filter((x) => x.op === 'call' || x.op === 'wa')) { const c = await deck.phoneDo({ do: 'find', to: s.to, wa: s.op === 'wa' }).catch((e) => ({ error: String(e.message || e) })); if (c.error) { rest.splice(rest.indexOf(s), 1); r.text = `${r.text || ''} ${c.error}`.trim(); continue; } if (!c.sure) r.text = `${r.text || ''} Gemeint ist ${c.name}, richtig?`.trim(); Object.assign(s, { to: c.name, stranger: !!c.foreign, id: c.id, chat: c.chat, phone: c.phone, sign: c.sign, own: c.own }); }
    // Dich selbst anrufen: läuft ohne Rückfrage, wenn du es gerade verlangt hast
    { const l = !other && !r.foreign && !T.meet.hear && !r.broken ? rest.filter((s) => s.op === 'call' && s.own) : []; for (const s of l.slice(0, 1)) { rest.splice(rest.indexOf(s), 1); const x = await deck.phoneDo({ ...s, do: 'call' }).catch((e) => ({ error: String(e.message || e) })); r.text = x.ok ? (x.queued ? 'Es läuft noch ein Gespräch. Danach rufe ich dich an.' : 'Ich rufe dich jetzt an.') : x.error; } }
    const told = { who: 'z', text: r.text || (rest.length ? 'Mein Vorschlag:' : '…'), t: Date.now(), go: go?.length ? go : undefined }; T.chat.push(told); T.chat = T.chat.slice(-40);
    // Was im Team bleibt und sich zurücknehmen lässt, läuft gleich los. Ist etwas Ernstes dabei, wartet alles zusammen auf dein Ja
    { const h = rest.filter((s) => s.op === 'heard' && !other); for (const s of h) rest.splice(rest.indexOf(s), 1); if (h.length) await runSteps(h); }
    if (rest.length && !other && !r.broken && !r.foreign && !T.meet.hear && rest.every((s) => TeamIntent.harmless(s, text, T.state.agents) && TeamIntent.tied(s, spokenOf(text), T.state.agents))) { const e = await runSteps(rest.splice(0)); if (e) r.text = `${r.text || ''} ${e}`.trim(); }
    if (rest.length && !/\?[“"\s]*$/.test(told.text)) { const w = 'Das ist noch nicht raus, es wartet auf dein Ja.'; told.text = `${told.text} ${w}`; r.text = `${r.text || ''} ${w}`.trim(); r.quiet = false; }
    if (T.open.length && rest.length + (r.steps || []).length) { T.open = T.open.filter((x) => !same(x.steps, r.steps)); keepOpen(); }
    if (r.broken) flash('Der Vorschlag war unvollständig. Bitte noch einmal sagen.');
    if (other) for (const s of rest) s.guest = true;
    T.steps = rest.length ? rest : null; drawSide();
    if (auto[0] && !rest.length) { const a = TeamIntent.findAgent(auto[0].to || '', T.state.agents); if (a) select(a.key); }
    if (voice && r.quiet) { V.streamStop(); V.mode('idle'); } else if (voice) V.streamEnd(r.text, { then: 'listen' }); else { V.mode('idle'); if (spoken) V.again(); }
  }
  function offline() {
    const s = T.state, n = (st) => s.agents.filter((a) => a.state === st), l = (x) => x.map((a) => `${a.name} mit „${a.title}“`).join(', ');
    return [n('waiting').length && `Auf dich warten: ${l(n('waiting'))}.`, n('working').length ? `Es arbeiten: ${l(n('working'))}.` : 'Gerade arbeitet niemand.', n('done').length && `Neue Ergebnisse von: ${l(n('done'))}.`].filter(Boolean).join(' ');
  }
  deck.onZentrale((d) => { if (!T.busy) return; T.live = d.text; V.streamFeed(d.text); drawSide(); });

  // --- Aufgaben ---
  // --- Abläufe: was von selbst startet und von Hand zu Hand geht ---
  const DAYS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'], daysText = (d) => (!d?.length ? '' : d.join() === '1,2,3,4,5' ? 'werktags' : d.join() === '0,6' ? 'am Wochenende' : [...d].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((x) => DAYS[x]).join(', '));
  const every = (m) => (m % 1440 === 0 ? (m === 1440 ? 'Jeden Tag' : `Alle ${m / 1440} Tage`) : m % 60 === 0 ? (m === 60 ? 'Jede Stunde' : `Alle ${m / 60} Stunden`) : `Alle ${m} Minuten`);
  const whenText = (w = {}) => ({ every: () => `${every(w.min)}${w.from || w.to ? ` von ${w.from || '00:00'} bis ${w.to || '24:00'}` : ''}${w.days?.length ? `, ${daysText(w.days)}` : ''}`, daily: () => (w.days?.length ? `${cap1(daysText(w.days)).replace('ü', 'ü')} um ${w.at}` : `Jeden Tag um ${w.at}`), monthly: () => `Jeden Monat am ${w.day}. um ${w.at}`, once: () => `Einmal am ${new Date(w.at).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}`, folder: () => `Bei neuen Dateien in ${w.path || '?'}`, after: () => `Sobald ${agent(w.key)?.name || w.key} fertig ist`, manual: () => 'Startet auf Knopfdruck' })[w.kind]?.() || '';
  const soon = (t) => { const d = new Date(t), n = new Date(), k = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1).toDateString(); return `${d.toDateString() === n.toDateString() ? 'heute' : d.toDateString() === k ? 'morgen' : `${DAYS[d.getDay()]} ${d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' })}`} ${hhmm(t)}`; };
  const stepWho = (to) => { const a = agent(to) || TeamIntent.findAgent(to || '', T.state.agents), d = /^neu:/.test(to || '') && (deptOf(to.slice(4)) || T.state.depts.find((x) => x.name === to.slice(4))); return a ? { name: a.name, a } : d ? { name: d === ALL ? 'Neue Kraft für alle Abteilungen' : `Neue Kraft in ${d.name}` } : { name: to || '?' }; };
  const chainOf = (f) => `<ol class="fl-chain">${f.steps.map((s, i) => { const w = stepWho(s.to), on = f.run?.i === i, ok = f.run && i < f.run.i; return `<li class="${on ? 'on' : ok ? 'ok' : ''}" ${w.a ? `style="--c:${aColor(w.a)}"` : ''}><span class="fl-dot">${w.a ? face(w.a, on ? 'working' : 'idle') : ic('plus')}</span><div><b>${esc(w.name)}</b><p>${esc(cut(s.text, 150))}</p>${s.cond ? `<em>nur wenn: ${esc(cut(s.cond, 90))}</em>` : ''}</div></li>`; }).join('')}</ol>`;
  const ENDS = { fertig: 'durchgelaufen', nichts: 'nichts zu tun', fehler: 'stehen geblieben', angehalten: 'angehalten' };
  function sideFlows(body) {
    const l = T.state.flows, seg = taskSeg('ablaeufe');
    put(body, `${seg}<button class="fl-new" data-a="flow-new">${ic('plus')}Neuer Ablauf</button>${l.length ? l.map((f) => { const h = f.hist.at(-1); return `<article class="flow${f.on ? '' : ' off'}${f.run ? ' run' : ''}"><header><div><b>${esc(f.name)}</b><em>${esc(whenText(f.when))}</em></div><label class="sw" title="${f.on ? 'Ausschalten' : 'Einschalten'}"><input type="checkbox" data-flowon="${f.id}"${f.on ? ' checked' : ''} aria-label="${esc(f.name)} eingeschaltet"><i></i></label></header>${chainOf(f)}
      <footer><span>${f.run ? `läuft${since(f.run.at, ' ')}` : [f.next ? `Nächster Start ${soon(f.next)}` : '', h ? `zuletzt ${ENDS[h.status] || h.status}, ${soon(h.end)}` : ''].filter(Boolean).join(' · ')}</span>${f.run ? `<button data-a="flow-stop" data-id="${f.id}">${ic('stop')}Anhalten</button>` : `<button data-a="flow-run" data-id="${f.id}">${ic('play')}Jetzt</button>`}<button class="ib" data-a="flow-edit" data-id="${f.id}" title="Bearbeiten">${ic('pen')}</button><button class="ib" data-a="flow-del" data-id="${f.id}" title="Löschen">${ic('trash')}</button></footer>${h?.note ? `<p class="fl-note">${esc(h.note)}</p>` : ''}</article>`; }).join('') : `<div class="empty"><h2>Was sich wiederholt, läuft hier von selbst</h2><p>Sag ${esc(der())} einfach, was wann passieren soll, zum Beispiel:</p>${['Mia soll jeden Morgen um acht nach neuen Rechnungen sehen und mir eine Liste schreiben.', 'Jede Stunde soll jemand die Webseite prüfen. Gibt es ein Problem, soll Jonas es beheben.'].map((q) => `<button data-a="quick">${q}</button>`).join('')}</div>`}`);
  }
  const taskSeg = (on) => `<div class="seg"><button type="button" data-a="tasks-tab" data-t="" class="${on ? '' : 'on'}">Einmalig</button><button type="button" data-a="tasks-tab" data-t="ablaeufe" class="${on ? 'on' : ''}">Regelmäßig${T.state.flows.length ? ` <small>${T.state.flows.length}</small>` : ''}</button></div>`;
  function flowDialog(f0 = {}) {
    const st = (f0.steps?.length ? f0.steps : [{ to: f0.to || T.state.agents.find(here)?.key || '', text: '' }]).map((s) => ({ ...s, to: stepWho(s.to).a?.key || s.to })), w0 = f0.when || { kind: 'daily', at: '08:00' };
    const people = (cur) => `<optgroup label="Im Team">${T.state.agents.filter(here).map((x) => `<option value="${esc(x.key)}"${x.key === cur ? ' selected' : ''}>${esc(x.name)}${x.human ? ', Mensch' : ''}</option>`).join('')}</optgroup><optgroup label="Neue Kraft"><option value="neu:*"${cur === 'neu:*' ? ' selected' : ''}>für alle Abteilungen</option>${tree().map(({ d: x }) => `<option value="neu:${esc(x.id)}"${cur === `neu:${x.id}` || cur === `neu:${x.name}` ? ' selected' : ''}>in ${esc(label(x))}</option>`).join('')}</optgroup>`;
    const kinds = [['every', 'In festen Abständen'], ['daily', 'An festen Tagen zu einer Uhrzeit'], ['monthly', 'Einmal im Monat'], ['once', 'Einmal zu einem Zeitpunkt'], ['folder', 'Sobald neue Dateien in einem Ordner liegen'], ['after', 'Sobald jemand fertig ist'], ['manual', 'Nur auf Knopfdruck']];
    const f = modal(`${mHead(f0.id ? 'Ablauf bearbeiten' : 'Neuer Ablauf')}<label>Name<input name="nm" maxlength="60" value="${esc(f0.name || '')}" placeholder="zum Beispiel Rechnungen am Morgen"></label><label>Wann<select name="kind">${kinds.map(([k, n]) => `<option value="${k}"${k === w0.kind ? ' selected' : ''}>${n}</option>`).join('')}</select></label><div class="fl-when"></div><div class="fl-steps"></div><button type="button" class="fl-add">${ic('plus')}Weiterer Schritt</button><p class="hint">Jeder Schritt bekommt das Ergebnis des vorigen. Gibt es nichts zu tun, endet der Ablauf still und niemand wird gestört.</p><footer><button type="button" data-a="modal-x">Abbrechen</button><button class="pri">Speichern</button></footer>`, { focus: '[name=nm]',
      onClick: async (e) => { const b = e.target.closest('button'); if (!b) return; const i = +b.dataset.i; if (b.classList.contains('fl-add')) { st.push({ to: st.at(-1).to, text: '' }); steps(); f.querySelectorAll('.fl-step textarea')[st.length - 1].focus(); } else if (b.dataset.m === 'x') { st.splice(i, 1); steps(); } else if (b.dataset.m === 'up') { st.splice(i - 1, 0, st.splice(i, 1)[0]); steps(); } else if (b.dataset.m === 'cond') { st[i].cond = st[i].cond === undefined ? '' : undefined; steps(); } else if (b.dataset.m === 'pick') { const p = await deck.teamPickFolder(); if (p) $('[name=path]', f).value = p; } },
      onSubmit: async () => { const r = await call('flow-save', { id: f0.id, name: $('[name=nm]', f).value, when: read(), steps: st, on: f0.on }); if (!r.ok) return false; T.tab = 'aufgaben'; T.taskTab = 'ablaeufe'; T.steps = null; select(null); } });
    f.classList.add('wide'); const g = (n) => $(`[name=${n}]`, f)?.value;
    const read = () => { const k = f.elements.kind.value, days = [...f.querySelectorAll('[name=day]:checked')].map((x) => +x.value); return k === 'every' ? { kind: k, min: Math.round(+g('n') * +g('unit')), from: g('from') || undefined, to: g('to') || undefined, days } : k === 'daily' ? { kind: k, at: g('at'), days } : k === 'monthly' ? { kind: k, day: +g('dom'), at: g('at') } : k === 'once' ? { kind: k, at: g('dt') } : k === 'folder' ? { kind: k, path: g('path') } : k === 'after' ? { kind: k, key: g('key') } : { kind: k }; };
    const chips = (w) => `<fieldset class="fl-days"><legend>An diesen Tagen</legend>${[1, 2, 3, 4, 5, 6, 0].map((d) => `<label><input type="checkbox" name="day" value="${d}"${!w.days?.length || w.days.includes(d) ? ' checked' : ''}><span>${DAYS[d]}</span></label>`).join('')}</fieldset>`;
    function when() {
      const k = f.elements.kind.value, w = k === w0.kind ? w0 : {}, u = w.min && w.min % 1440 === 0 ? 1440 : !w.min || w.min % 60 === 0 ? 60 : 1, loc = w.at && k === 'once' ? new Date(new Date(w.at) - new Date(w.at).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '';
      put($('.fl-when', f), { every: () => `<div class="grid2"><label>Alle<span class="fl-n"><input name="n" type="number" min="1" max="999" value="${(w.min || 60) / u}"><select name="unit"><option value="1"${u === 1 ? ' selected' : ''}>Minuten</option><option value="60"${u === 60 ? ' selected' : ''}>Stunden</option><option value="1440"${u === 1440 ? ' selected' : ''}>Tage</option></select></span></label><label>Nur zwischen (freiwillig)<span class="fl-n"><input name="from" type="time" value="${w.from || ''}"><input name="to" type="time" value="${w.to || ''}"></span></label></div>${chips(w)}`, daily: () => `<label class="fl-t">Uhrzeit<input name="at" type="time" value="${w.at || '08:00'}"></label>${chips(w)}`, monthly: () => `<div class="grid2"><label>Tag im Monat<input name="dom" type="number" min="1" max="31" value="${w.day || 1}"></label><label>Uhrzeit<input name="at" type="time" value="${w.at || '08:00'}"></label></div>`, once: () => `<label>Zeitpunkt<input name="dt" type="datetime-local" value="${loc}"></label>`, folder: () => `<label>Ordner<span class="own"><input name="path" value="${esc(w.path || '')}" placeholder="~/Downloads/Rechnungen"><button type="button" class="ib" data-m="pick" title="Ordner auswählen">${ic('search')}</button></span></label>`, after: () => `<label>Nach wem<select name="key">${T.state.agents.filter(here).map((x) => `<option value="${esc(x.key)}"${x.key === w.key || x.name === w.key ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>`, manual: () => '' }[k]());
    }
    function steps() {
      put($('.fl-steps', f), st.map((s, i) => `<div class="fl-step"><span class="fl-num">${i + 1}</span><div><div class="fl-row"><select data-w="${i}" aria-label="Wer übernimmt Schritt ${i + 1}">${people(s.to)}</select>${i ? `<button type="button" class="ib" data-m="up" data-i="${i}" title="Nach oben">${ic('up')}</button>` : ''}<button type="button" class="ib${s.cond !== undefined ? ' on' : ''}" data-m="cond" data-i="${i}" title="Nur unter einer Bedingung">${ic('ask')}</button>${st.length > 1 ? `<button type="button" class="ib" data-m="x" data-i="${i}" title="Schritt entfernen">${ic('x')}</button>` : ''}</div><div class="fld-mic"><textarea data-x="${i}" rows="2" placeholder="Was ist zu tun?" aria-label="Auftrag für Schritt ${i + 1}">${esc(s.text)}</textarea><button type="button" class="ib" data-a="dictate" title="Diktieren">${ic('mic')}</button></div>${s.cond !== undefined ? `<input data-c="${i}" value="${esc(s.cond)}" placeholder="Nur wenn … zum Beispiel: eine Rechnung über 500 Euro dabei ist" aria-label="Bedingung">` : ''}</div></div>`).join('')); f.querySelectorAll('.fl-step textarea').forEach(grow);
    }
    f.addEventListener('input', (e) => { const d = e.target.dataset; if (d.x) { st[d.x].text = e.target.value; grow(e.target); } else if (d.c) st[d.c].cond = e.target.value; });
    f.addEventListener('change', (e) => { const d = e.target.dataset; if (d.w) st[d.w].to = e.target.value; else if (e.target.name === 'kind') when(); });
    when(); steps();
  }
  root.addEventListener('change', (e) => { const id = e.target.dataset?.flowon; if (id) call('flow-on', { id, on: e.target.checked }); });
  function sideTasks(body) {
    if (T.taskTab === 'ablaeufe') { body._init = false; return sideFlows(body); }
    const s = T.state, f = T.filter && deptOf(T.filter);
    if (!body._init) { body._init = true; body._h = null; body.innerHTML = `<div class="t-seg"></div><button type="button" class="lnk t-gross" data-a="auf-go">Alle Aufgaben mit Wochenplan öffnen</button><button type="button" class="fl-new" data-a="task-new">${ic('plus')}Auftrag vorbereiten</button><form class="t-new"><input placeholder="Oder kurz notieren …" aria-label="Aufgabe kurz notieren" maxlength="300"><select aria-label="Abteilung"></select><button class="ib" title="Hinzufügen">${ic('plus')}</button></form><div class="t-list"></div>`;
      const fm = $('form', body); fm.onsubmit = async (e) => { e.preventDefault(); const i = $('input', fm); if (!i.value.trim()) return; const r = await call('task-add', { title: i.value, dept: $('select', fm).value }); if (r.ok) i.value = ''; }; loadMeeting(); }
    put($('.t-seg', body), taskSeg(''));
    put($('select', body), `<option value="">Alle</option>${s.depts.map((d) => `<option value="${esc(d.id)}"${T.filter === d.id ? ' selected' : ''}>${esc(d.name)}</option>`).join('')}`);
    const list = s.tasks.filter((t) => !f || t.dept === f.id), g = (st) => list.filter((t) => st.includes(t.status));
    const row = (t) => { const d = deptOf(t.dept), a = t.assignee && agent(t.assignee); return `<div class="task st-${t.status}" data-task="${t.id}" style="--c:${d?.color || '#6b7089'}"><button class="tick" data-a="tick" data-id="${t.id}" title="${t.status === 'done' ? 'Wieder öffnen' : 'Abhaken'}">${ic('done')}</button><div><b>${esc(t.title)}</b><em>${[planText(t), t.plan ? '' : d?.name, t.status !== 'open' && t.status !== 'done' ? `${TASK[t.status]}${a ? ` bei ${a.name}` : ''}` : '', t.due && `Termin: ${t.due}`, t.source?.day && `Protokoll ${t.source.day.split('-').reverse().slice(0, 2).join('.')}.`].filter(Boolean).map(esc).join(' · ')}</em>${t.status === 'review' && (t.result || t.note2) ? `<p>${esc(cut((t.note2 ? t.note2 + ' ' : '') + (t.result || '').replace(/[*#`]/g, ''), 200))}</p>` : ''}</div>${t.status === 'open' ? `<button class="ib t-ed" data-a="task-edit" data-id="${t.id}" title="Bearbeiten" aria-label="Aufgabe bearbeiten">${ic('pen')}</button>` : ''}${t.status === 'open' && t.plan && agent(t.plan.key) ? `<button class="tb go-t" data-a="task-go" data-id="${t.id}" title="${esc(agent(t.plan.key).name)} fängt an, sobald frei">Starten</button>` : t.status === 'open' || t.status === 'review' ? `<button class="tb" data-a="assign" data-id="${t.id}">${t.status === 'review' ? 'Nacharbeit' : 'Delegieren'}</button>` : a ? `<button class="tb" data-a="sel" data-key="${esc(a.key)}">Ansehen</button>` : ''}<button class="ib del" data-a="task-x" data-id="${t.id}" title="Löschen">${ic('trash')}</button></div>`; };
    const sec = (n, l) => (l.length ? `<h3>${n}</h3>${l.map(row).join('')}` : '');
    const mt = (T.mt || []).filter((x) => !x.taken), done = g(['done']).sort((a, b) => b.doneAt - a.doneAt);
    put($('.t-list', body), (f ? `<p class="flt">Nur ${esc(f.name)} <button class="lnk" data-a="tab" data-tab="aufgaben" data-filter="">alle zeigen</button></p>` : '') + (list.length ? '' : '<p class="quiet">Noch keine Aufgaben. Schreib oder sprich eine, und zieh sie dann auf einen Mitarbeiter.</p>')
      + sec('Zur Abnahme', g(['review'])) + sec('In Arbeit', g(['running', 'queued'])) + sec('Offen', g(['open']))
      + (mt.length ? `<details${T.mtOpen ? ' open' : ''}><summary>Aus deinen Meeting-Protokollen <small>${mt.length}</small></summary>${mt.map((x) => `<div class="task mt"><div><b>${esc(x.title)}</b><em>${esc(`${x.day.split('-').reverse().join('.')} · ${x.meeting}${x.due ? ` · ${x.due}` : ''}`)}</em></div><button class="tb" data-a="mt-add" data-sid="${esc(x.sid)}">Übernehmen</button><button class="ib del" data-a="mt-hide" data-sid="${esc(x.sid)}" title="Ausblenden, zum Beispiel weil schon erledigt">${ic('x')}</button></div>`).join('')}</details>` : '')
      + (done.length ? `<details${T.doneOpen ? ' open' : ''} data-done><summary>Erledigt <small>${done.length}</small></summary>${done.slice(0, 30).map(row).join('')}</details>` : ''));
  }
  // Wer eine vorbereitete Aufgabe bekommt und wann sie losgeht
  function planText(t) { const p = t.status === 'open' && t.plan, a = p && agent(p.key); return !a ? '' : `Für ${a.name}, ${p.miss ? `nicht gestartet: ${p.miss}` : typeof p.start === 'number' ? `startet ${soon(p.start)}` : p.start ? 'startet gleich' : 'wartet auf deinen Start'}`; }
  function taskDialog(id) {
    const t = T.state.tasks.find((x) => x.id === id) || {}, p = t.plan || {}, iso = (d) => new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16), at = (days, h) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(h, 0, 0, 0); return d; }, files = [];
    const S = [['', 'Vorbereiten', 'Liegt bereit, bis du auf „Starten“ klickst'], ['free', 'Sobald frei', 'Beginnt nach der laufenden Arbeit'], ['now', 'Sofort', 'Kommt auch mitten in der Arbeit an'], ['at', 'Zu einem Zeitpunkt', 'TARVI muss dann geöffnet sein']], cur = typeof p.start === 'number' ? 'at' : p.start || '';
    const quick = [[at(0, 18), 'Heute 18 Uhr'], [at(1, 8), 'Morgen 8 Uhr'], [at((8 - new Date().getDay()) % 7 || 7, 8), 'Montag 8 Uhr']].filter(([d]) => d > Date.now());
    const who = tree().map(({ d }) => [d, T.state.agents.filter((a) => here(a) && a.dept === d.id)]).filter(([, l]) => l.length), rest = T.state.agents.filter((a) => here(a) && !who.some(([, l]) => l.includes(a))), opt = (a) => `<option value="${esc(a.key)}"${a.key === (p.key || (!id && T.sel)) ? ' selected' : ''}>${esc(a.name)}${a.human ? ', Mensch' : a.title ? ` · ${esc(cut(a.title, 34))}` : ''}</option>`;
    const f = modal(`${mHead(id ? 'Aufgabe bearbeiten' : 'Auftrag vorbereiten')}<div class="fr-b"><label>Überschrift<input name="title" maxlength="300" value="${esc(t.title || '')}" placeholder="Freiwillig, sonst der erste Satz"></label><label for="tk-a">Auftrag</label>${micField('Was soll erledigt werden? So ausführlich, wie du magst.', t.note || '').replace('rows="4"', 'rows="7" id="tk-a" maxlength="8000"')}
      <div class="chips"></div><button type="button" class="lnk tk-add" data-add>Dateien dazulegen</button>
      <div class="grid2"><label>Wer übernimmt das?<select name="who"><option value="">Noch offen</option>${who.map(([d, l]) => `<optgroup label="${esc(label(d))}">${l.map(opt).join('')}</optgroup>`).join('')}${rest.map(opt).join('')}</select></label><label>Fertig bis (freiwillig)<input name="due" maxlength="60" value="${esc(t.due || '')}" placeholder="zum Beispiel Freitag"></label></div>
      <fieldset class="tk-w0"><legend>Wann geht es los?</legend><div class="fr-m tk-st">${S.map(([v, n, d]) => `<label><input type="radio" name="start" value="${v}"${v === cur ? ' checked' : ''}><span><b>${n}</b><i>${d}</i></span></label>`).join('')}</div></fieldset>
      <div class="tk-at" hidden><label>Datum und Uhrzeit<input name="dt" type="datetime-local" min="${iso(new Date())}" value="${iso(new Date(typeof p.start === 'number' ? p.start : quick[0][0]))}"></label><div class="tk-q">${quick.map(([d, n]) => `<button type="button" data-t="${iso(d)}">${n}</button>`).join('')}</div></div></div>
      <footer><button type="button" data-a="modal-x">Abbrechen</button><button class="pri">Speichern</button></footer>`, { focus: '#tk-a',
      onClick: (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.t) f.elements.dt.value = b.dataset.t; else if (b.dataset.fx) { files.splice(+b.dataset.fx, 1); chips(); } else if ('add' in b.dataset) { const i = Object.assign(document.createElement('input'), { type: 'file', multiple: true }); i.onchange = async () => { files.push(...await droppedPaths({ files: [...i.files], getData: () => '' })); chips(); }; i.click(); } },
      onSubmit: async () => {
        const v = new FormData(f), text = String(v.get('text') || '').trim(), k = v.get('start'), start = k === 'at' ? new Date(v.get('dt')).getTime() : k, title = String(v.get('title') || '').trim() || cut((/^.*?[.!?](?=\s|$)/s.exec(text)?.[0] || text).replace(/\s+/g, ' '), 110); if (!title) { flash('Schreib oder sprich zuerst, was zu tun ist.'); return false; } if (k === 'at' && !start) { flash('Wähle Datum und Uhrzeit.'); return false; }
        const a = agent(v.get('who')), o = { title, note: [text === title ? '' : text, files.length ? `Dateien dazu:\n${files.join('\n')}` : ''].filter(Boolean).join('\n\n'), due: v.get('due'), who: a?.key || '', start: start || '', ...(a ? { dept: a.dept } : {}) }, r = await call(id ? 'task-set' : 'task-add', id ? { id, patch: o } : o); if (!r.ok) return false;
        flash(!a ? 'Steht auf der Liste.' : k === 'at' ? `Eingeplant: ${a.name} startet ${soon(start)}.` : k ? `Geht an ${a.name}.` : `Liegt für ${a.name} bereit.`); T.taskTab = ''; if (T.sel || T.tab !== 'aufgaben') select(null, 'aufgaben');
      } });
    f.classList.add('fr', 'tk-d'); const chips = () => put($('.chips', f), files.map((x, i) => `<span class="chip">${esc(x.split('/').pop())}<button type="button" class="ib" data-fx="${i}" title="Entfernen">${ic('x')}</button></span>`).join(''));
    const paint = () => { const k = f.elements.start.value, w = f.elements.who.value; $('.tk-at', f).hidden = k !== 'at'; $('footer .pri', f).textContent = !k || !w ? 'Speichern' : k === 'at' ? 'Einplanen' : 'Starten'; $('.tk-w0', f).disabled = !w; if (!w && k) f.elements.start.value = ''; $('.tk-w0', f).title = w ? '' : 'Such zuerst aus, wer das übernimmt'; }; f.addEventListener('change', () => { paint(); paint(); }); paint();
  }
  async function loadMeeting() { T.mt = await deck.team('meeting-tasks', { me: me() }); if (!Array.isArray(T.mt)) T.mt = []; drawSide(); }
  root.addEventListener('toggle', (e) => { if (e.target.tagName === 'DETAILS') { if ('done' in e.target.dataset) T.doneOpen = e.target.open; else T.mtOpen = e.target.open; } }, true);

  // --- Verlauf ---
  // --- Server ---
  const serverRow = (s) => `<div class="srow srvr">${ic('server')}<div><b>${esc(s.label)} · ${s.url ? esc(s.url.replace(/^https?:\/\/|\/json$/g, '')) : `Port ${s.port}`}</b><em>${since(s.start, 'läuft ')} · <span class="${s.lan ? 'lan' : ''}">${s.lan ? 'im Netzwerk erreichbar' : 'nur dieser Rechner'}</span>${s.ports.length > 1 ? ` · auch ${s.ports.slice(1).map((p) => ':' + p).join(' ')}` : ''}</em><em title="${esc(s.cwd)}">${esc(s.cwd)}</em><code>${esc(s.cmd)}</code></div>${s.url ? `<button class="ib" data-a="srv-open" data-id="${s.id}" title="Im Browser öffnen">${ic('open')}</button>` : ''}<button class="ib" data-a="srv-stop" data-id="${s.id}" title="Server beenden">${ic('stop')}</button></div>`;
  function sideServers(body) {
    const s = T.state, who = s.agents.filter((a) => a.servers.length), x = s.servers;
    put(body, (who.map((a) => `<section class="srvs" style="--c:${deptOf(a.dept)?.color}"><h3><button data-a="sel" data-key="${esc(a.key)}">${esc(a.name)}</button> <small>${esc(a.title)}</small></h3>${a.servers.map(serverRow).join('')}</section>`).join('') || '<p class="quiet">Kein Agent hat gerade einen Server laufen.</p>')
      + (x.orphans.length ? `<section class="srvs left"><h3>Übrig geblieben</h3><p class="quiet">Der Agent ist nicht mehr im Dienst, der Server läuft noch.</p>${x.orphans.map((o) => (o.by ? `<p class="by">Von ${esc(o.by)}: ${esc(o.byTitle)}</p>` : '') + serverRow(o)).join('')}</section>` : '')
      + (x.mine.length ? `<section class="srvs"><h3>Von dir gestartet</h3>${x.mine.map(serverRow).join('')}</section>` : '')
      + (x.docker.length ? `<section class="srvs"><h3>Docker</h3>${x.docker.map((c) => `<div class="srow">${ic('server')}<div><b>${esc(c.name)}</b><em>${c.ports.map((p) => ':' + p).join(' ')} · <span class="${c.lan ? 'lan' : ''}">${c.lan ? 'im Netzwerk erreichbar' : 'nur dieser Rechner'}</span></em></div></div>`).join('')}</section>` : ''));
  }
  async function halt() { const r = await call('halt-all'); if (!r.ok) return r.error; const t = r.n ? `${r.names.join(', ')} ${r.n === 1 ? 'hält' : 'halten'} an.` : 'Es hat gerade niemand gearbeitet. Neue Aufträge warten jetzt.'; flash(t); return t; }
  // Was hat wer wann gemacht: alle Arbeitsschritte in einer Liste, laufend aktualisiert
  async function loadSteps() { T.steps_ = (await deck.team('steps', { key: T.stWho || null })).list; if (T.tab === 'verlauf' && T.log === 'schritte' && !T.sel) drawSide(); }
  function stepList(body) {
    const l = T.steps_, day = (t) => (new Date(t).toDateString() === new Date().toDateString() ? '' : new Date(t).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' }) + ' ') + hhmm(t);
    return whoPick()
      + (!l ? '<p class="quiet">Lade …</p>' : l.length ? `<ol class="steps">${l.map((e) => { const more = e.cmd || e.out || e.diff, on = T.stOpen === e.id; return `<li class="k-${e.k}${e.err ? ' err' : ''}${e.live ? ' live' : ''}" style="--c:${deptOf(e.dept)?.color || '#6b7089'}"><button data-a="${more ? 'st-open' : 'sel'}" data-id="${esc(e.id)}" data-key="${esc(e.key)}"><em>${day(e.t)}</em>${ic(e.icon)}<span><b>${esc(e.name)}</b> ${e.k === 'prompt' ? 'bekommt den Auftrag: ' : ''}${esc(e.text)}</span></button>${on ? `<pre>${esc([e.cmd && '$ ' + e.cmd, e.diff, e.out].filter(Boolean).join('\n'))}</pre><button class="lnk" data-a="sel" data-key="${esc(e.key)}">Ganze Mitschrift von ${esc(e.name)}</button>` : ''}</li>`; }).join('')}</ol>` : '<p class="quiet">Noch keine Arbeitsschritte.</p>');
  }
  // Protokoll: ein Vorgang vom Auftrag über Rückfragen und Übergaben bis zum Ergebnis, jederzeit nachlesbar
  const runOpen = new Set();
  async function loadRuns() { const q = T.runQ || '', k = T.stWho || null, r = await call('runs', { key: k, q, n: T.runN || 30 }); if (!r?.list || q !== (T.runQ || '') || k !== (T.stWho || null)) return; if (!T.runs && r.list[0]) runOpen.add(r.list[0].id); T.runs = r; if (T.tab === 'verlauf' && T.log === undefined && !T.sel) drawSide(); }
  function runList() {
    const R = T.runs; if (!R) return '<p class="quiet">Lade …</p>'; if (!R.list.length) return `<p class="quiet">${T.runQ || T.stWho ? 'Dazu gibt es keinen Eintrag.' : 'Noch nichts passiert. Sobald du einen Auftrag gibst, steht hier alles dazu.'}</p>`;
    let day = ''; return R.list.map((r) => {
      const last = r.items.at(-1), first = r.items[0], who = [...new Set(r.items.flatMap((x) => [x.from, x.to]).filter((k) => k && agent(k)))].map(agent), d = new Date(r.end).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }), head = d !== day ? `<div class="tl-day">${new Date(r.end).toDateString() === new Date().toDateString() ? 'Heute' : d}</div>` : ''; day = d;
      const live = last.kind !== 'fertig' && last.kind !== 'ende' && who.some((a) => a.state === 'working' && a.key === (last.kind === 'hinweis' ? last.from : last.to || last.from)), st = live ? 'läuft' : last.kind === 'fertig' || last.kind === 'ende' ? 'fertig' : last.kind === 'hinweis' ? 'unterbrochen' : '';
      const two = new Date(r.t).toDateString() !== new Date(r.end).toDateString(), span = `${two ? new Date(r.t).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' }) + ' ' : ''}${hhmm(r.t)}${hhmm(r.t) !== hhmm(r.end) || two ? ` bis ${hhmm(r.end)}` : ''} Uhr`;
      return `${head}<details class="pr" data-run="${esc(r.id)}"${runOpen.has(r.id) ? ' open' : ''}><summary><span class="pr-f">${who.slice(0, 5).map((a) => face(a, a.state)).join('')}</span><b>${esc(cut(first.say, 130))}</b><em>${span} · ${esc([...new Set(r.items.flatMap((x) => [x.from && x.names[0], x.to && x.names[1]]).filter(Boolean))].join(', '))}${st ? ` · <i class="${live ? 'on' : ''}">${st}</i>` : ''}</em></summary>${runOpen.has(r.id) ? `<div class="pr-b">${r.n > r.items.length ? `<p class="quiet">Die letzten ${r.items.length} von ${r.n} Einträgen.</p>` : ''}${r.items.map((x, i) => letter(x, r.items[i - 1] || x)).join('')}<button class="lnk" data-a="run-copy" data-id="${esc(r.id)}">Protokoll kopieren</button></div>` : ''}</details>`;
    }).join('') + (R.more ? '<button class="ml-old" data-a="run-more">Frühere Vorgänge anzeigen</button>' : '');
  }
  root.addEventListener('toggle', (e) => { const id = e.target.classList?.contains('pr') && e.target.dataset.run; if (!id || runOpen.has(id) === e.target.open) return; runOpen[e.target.open ? 'add' : 'delete'](id); drawSide(); }, true);
  async function copyRun(id) {
    const r = await call('run-text', { id }); if (!r?.items?.length) return; const t = r.items.map((x) => `${new Date(x.t).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}  ${x.kind === 'hinweis' ? 'Hinweis' : x.kind === 'fertig' ? `${x.names[0]} ist fertig` : `${x.by || x.names[0]} an ${x.names[1]}${MK[x.kind] ? ` (${MK[x.kind]})` : ''}`}\n${x.text || x.say}`).join('\n\n');
    try { await navigator.clipboard.writeText(t); flash('Protokoll ist kopiert.'); } catch { flash('Kopieren hat nicht geklappt.'); }
  }
  function sideRuns(body, tabs) {
    if (!T.runs) loadRuns(); if (!$('.pr-list', body)) { put(body, `${tabs}<input class="pr-q" type="search" placeholder="Im Protokoll suchen" aria-label="Im Protokoll suchen"><div class="pr-w"></div><div class="pr-list"></div>`); const q = $('.pr-q', body); q.value = T.runQ || ''; let t; q.oninput = () => { clearTimeout(t); t = setTimeout(() => { T.runQ = q.value.trim(); loadRuns(); }, 200); }; }
    if (document.activeElement?.matches?.('.st-who')) return; if (put($('.pr-w', body), whoPick())) { const w = $('.st-who', body); w.onchange = () => { T.stWho = w.value; w.blur(); T.steps_ = null; loadRuns(); }; }
    if (!selecting(body)) { const y = body.scrollTop; if (put($('.pr-list', body), runList())) body.scrollTop = y; }
  }
  const whoPick = () => `<select class="st-who" aria-label="Von wem">${['<option value="">Alle Kräfte</option>', ...T.state.agents.map((a) => `<option value="${esc(a.key)}"${T.stWho === a.key ? ' selected' : ''}>${esc(a.name)}</option>`)].join('')}</select>`;
  function sideLog(body) {
    const tabs = `<div class="seg"><button data-a="log-tab" data-log="" class="${T.log ? '' : 'on'}">Protokoll</button><button data-a="log-tab" data-log="gespraeche" class="${T.log === 'gespraeche' ? 'on' : ''}">Gespräche</button><button data-a="log-tab" data-log="schritte" class="${T.log === 'schritte' ? 'on' : ''}">Schritte</button><button data-a="log-tab" data-log="berichte" class="${T.log === 'berichte' ? 'on' : ''}">Berichte</button></div>`;
    if (!T.log) return sideRuns(body, tabs);
    if (T.log === 'gespraeche') { if (!$('.tk-w', body)) { put(body, `${tabs}<input class="pr-q" type="search" placeholder="Name oder Stichwort" aria-label="Gespräche durchsuchen"><div class="tk-w"></div>`); const q = $('.pr-q', body); q.value = T2.q; let t; q.oninput = () => { clearTimeout(t); t = setTimeout(() => { T2.q = q.value.trim(); drawSide(); }, 200); }; } if (!selecting(body)) put($('.tk-w', body), pairRows()); return; }
    if (T.log !== 'berichte') { if (!T.steps_) loadSteps(); if (selecting(body) || document.activeElement?.matches?.('.st-who')) return; const y = body.scrollTop; if (put(body, tabs + stepList(body))) { body.scrollTop = y; const w = $('.st-who', body); w.onchange = () => { T.stWho = w.value; w.blur(); loadSteps(); }; } return; }
    const s = T.state, day = (t) => (new Date(t).toDateString() === new Date().toDateString() ? hhmm(t) : new Date(t).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' }) + ' ' + hhmm(t));
    const I = { done: 'done', wait: 'ask', handoff: 'give', sent: 'send', hire: 'plus', stop: 'stop', error: 'x', task: 'plan', move: 'home', server: 'server' };
    put(body, tabs + (s.jobs.length ? `<h3>Geplante Übergaben und Aufträge</h3>${s.jobs.map(jobRow).join('')}` : '')
      + `<h3>Berichte</h3>${s.reports.length ? [...s.reports].reverse().slice(0, 15).map((r) => `<div class="rep${T.reportOpen?.id === r.id ? ' open' : ''}" style="--c:${deptOf(r.dept)?.color || '#6b7089'}"><button data-a="rep" data-id="${r.id}"><b>${esc(r.name)}: ${esc(r.title)}</b><em>${day(r.t)}${r.partial ? ' · Zwischenstand' : ''}</em>${T.reportOpen?.id === r.id ? '' : `<span>${esc(cut(r.result.replace(/[*#`|]/g, ''), 150))}</span>`}</button>${T.reportOpen?.id === r.id ? `<div class="md">${mdToHtml(T.reportOpen.result)}</div>` : ''}</div>`).join('') : '<p class="quiet">Sobald jemand fertig wird, liegt der Bericht hier und bei der Zentrale.</p>'}`
      + `<h3>Ereignisse</h3><ol class="log">${[...s.log].reverse().slice(0, 40).map((l) => `<li class="${l.kind}">${ic(I[l.kind] || 'tool')}<span>${esc(l.text)}</span><em>${day(l.t)}</em></li>`).join('')}</ol>`);
  }

  // ---------- Dialoge ----------
  let modalDone = null;
  function modal(html, { onSubmit, onClick, focus = 'textarea,input' } = {}) {
    E.modal.innerHTML = `<form class="mo-box">${html}</form>`; E.modal.hidden = false;
    const f = $('form', E.modal);
    f.onsubmit = async (e) => { e.preventDefault(); if (f._busy) return; f._busy = true; try { if (await onSubmit?.(f) !== false) closeModal(); } finally { f._busy = false; } };
    f.onclick = (e) => onClick?.(e, f);
    f.onkeydown = (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) f.requestSubmit(); };
    f.querySelectorAll('textarea').forEach((t) => { t.addEventListener('input', () => grow(t)); grow(t); });
    $(focus, f)?.focus();
    return f;
  }
  function closeModal() { E.modal.hidden = true; E.modal.innerHTML = ''; modalDone?.(); modalDone = null; }
  E.modal.addEventListener('mousedown', (e) => { if (e.target === E.modal) closeModal(); });
  const mHead = (t) => `<header><h2>${t}</h2><button type="button" class="ib" data-a="modal-x" title="Schließen (Esc)">${ic('x')}</button></header>`;
  const micField = (ph, v = '') => `<div class="fld-mic"><textarea name="text" rows="4" placeholder="${esc(ph)}">${esc(v)}</textarea><button type="button" class="ib" data-a="dictate" title="Diktieren">${ic('mic')}</button></div>`;

  function giveDialog(from, to) {
    const a = agent(from); if (!a) return;
    const others = T.state.agents.filter((x) => x.key !== from && here(x));
    if (!others.length) return flash('Es ist sonst niemand im Dienst, dem du etwas übergeben kannst.');
    const running = ['working', 'background', 'waiting'].includes(a.state), CH = { 'Prüfen': 'Prüfe das Ergebnis kritisch. Suche Fehler und Lücken und nenne sie konkret.', 'Weiterführen': 'Übernimm das Ergebnis und führe die Arbeit zu Ende.', 'Umsetzen': 'Setze die Vorschläge daraus um.', 'Zusammenfassen': 'Fasse das Ergebnis kurz und verständlich zusammen.' };
    modal(`${mHead('Arbeit weitergeben')}<div class="give">${`<div style="--c:${deptOf(a.dept)?.color}">${face(a, a.state)}<b>${esc(a.name)}</b><em>${esc(cut(a.title, 60))}</em></div>`}<span class="arrow">${ic('send')}</span><div class="to"><label>An<select name="to">${others.map((x) => `<option value="${esc(x.key)}"${x.key === to ? ' selected' : ''}>${esc(x.name)}, ${esc(cut(x.title, 40))} (${STATE[x.state]})</option>`).join('')}</select></label></div></div>
      <div class="quick">${Object.keys(CH).map((k) => `<button type="button" data-q="${k}">${k}</button>`).join('')}</div>${micField('Was soll damit passieren? Leer heißt: übernehmen und weiterarbeiten.')}
      <p class="hint">${running ? `${esc(a.name)} arbeitet noch. Die Übergabe passiert von selbst, sobald das Ergebnis da ist.` : `Der letzte Bericht von ${esc(a.name)} wird mitgegeben.`}</p><footer><button type="button" data-a="modal-x">Abbrechen</button><button class="pri">${running ? 'Übergabe einplanen' : 'Jetzt übergeben'}</button></footer>`, {
      onClick: (e, f) => { const q = e.target.closest('[data-q]')?.dataset.q; if (q) { f.text.value = CH[q]; grow(f.text); f.text.focus(); } },
      onSubmit: async (f) => { const r = await call('send', { from, to: f.to.value, text: f.text.value }); if (!r.ok) return false; flash(r.waiting ? `Eingeplant: sobald ${a.name} fertig ist` : 'Übergabe läuft'); },
    });
  }
  const voiceField = (kind, id, cur, none) => (T.state.voices.length ? `<label>Stimme<span class="vo-in">${voiceSel(kind, id, cur, none, 'name="voice" data-form')}</span></label>` : '');
  // Modelle aller Programme, bei denen man angemeldet ist
  let models = { codex: [], open: [], progs: [] };
  const modelOpts = () => `<optgroup label="Claude"><option value="">Standard</option>${MODELS.map(([id, n, d]) => `<option value="${id}">${n}${d ? `, ${d}` : ''}</option>`).join('')}</optgroup>${models.codex.length ? `<optgroup label="OpenAI (Codex)"><option value="codex">Standard von Codex</option>${models.codex.map((m) => `<option value="codex:${esc(m.id)}">${esc(m.name)}</option>`).join('')}</optgroup>` : ''}${[...new Set(models.open.map((m) => m.provider))].map((p) => `<optgroup label="${esc(provName(p))}">${models.open.filter((m) => m.provider === p).slice(0, 80).map((m) => `<option value="open:${esc(m.id)}">${esc(m.name)}</option>`).join('')}</optgroup>`).join('')}${models.progs.length ? `<optgroup label="Eigene Programme">${models.progs.map((p) => `<option value="prog:${esc(p.id)}">${esc(p.name)}</option>`).join('')}</optgroup>` : ''}`;
  const provName = (p) => ({ opencode: 'OpenCode (kostenlose Modelle im Internet)', ollama: 'Lokal: Ollama', lmstudio: 'Lokal: LM Studio', vllm: 'Lokal: vLLM', llamacpp: 'Lokal: llama.cpp', openai: 'OpenAI (über OpenCode)', anthropic: 'Anthropic (über OpenCode)', google: 'Google Gemini', openrouter: 'OpenRouter', mistral: 'Mistral', groq: 'Groq', deepseek: 'DeepSeek' })[p] || `${p} (über OpenCode)`;

  // ---------- Anschlüsse ----------
  async function linksDialog(busy) {
    const x = busy || await deck.team('links'), row = (on, name, text, btn = '') => `<div class="ln${on ? ' on' : ''}"><i></i><div><b>${esc(name)}</b><em>${esc(text)}</em></div>${btn}</div>`;
    const run = (t, c) => `<button type="button" data-run="${esc(c)}">${t}</button>`, kib = (t, id) => `<button type="button" class="pri" data-ki="${id}">${t}</button>`, free = x.local.filter((l) => !x.opencode.providers.some((p) => p.id === l.id));
    const f = modal(`${mHead('Anschlüsse')}<div class="lns">
      ${row(x.claude && x.login !== false, 'Claude', !x.claude ? 'Claude Code ist nicht installiert' : x.login === false ? 'Claude Code ist installiert, aber nicht angemeldet' : 'Verbunden über Claude Code', !x.claude ? kib('Verbinden', 'claude') : x.login === false ? kib('Anmelden', 'claude') : '')}
      ${row(x.codex.models, 'ChatGPT', x.codex.models ? `Verbunden über Codex, ${x.codex.models} Modelle` : x.codex.bin ? 'Codex ist installiert, aber nicht angemeldet' : 'Codex ist nicht installiert', !x.codex.models ? kib(x.codex.bin ? 'Anmelden' : 'Verbinden', 'codex') : '')}
      ${row(x.opencode.on && x.opencode.providers.length, 'OpenCode', x.opencode.bin ? !x.opencode.on ? 'Installiert. Öffnet den Weg zu lokalen Modellen, Gemini, Mistral, OpenRouter und vielen mehr.' : (x.opencode.providers.map((p) => `${provName(p.id).replace(/ \(über OpenCode\)$/, '')}: ${p.n}`).join(', ') || 'Installiert, noch ohne Modelle') : 'Nicht installiert. Öffnet den Weg zu lokalen Modellen, Gemini, Mistral, OpenRouter und vielen mehr.', !x.opencode.bin ? '' : x.opencode.on ? run('Anbieter hinzufügen', 'opencode auth login') + '<button type="button" class="ib" data-open="" title="OpenCode trennen">' + ic('x') + '</button>' : '<button type="button" class="pri" data-open="1">Verbinden</button>')}
      ${free.map((l) => row(false, l.name, `Läuft auf diesem Rechner mit ${l.models.length} ${l.models.length === 1 ? 'Modell' : 'Modellen'}`, x.opencode.bin ? `<button type="button" class="pri" data-local="${esc(l.url)}">Verbinden</button>` : '')).join('')}
      ${x.programs.map((p) => row(true, p.name, `Eigenes Programm: ${p.cmd}`, `<button type="button" class="ib" data-unlink="${esc(p.id)}" title="${esc(p.name)} entfernen">${ic('x')}</button>`)).join('')}
      ${x.others.filter((o) => !x.programs.some((p) => p.cmd.split(' ')[0] === o.cmd)).map((o) => row(false, o.name, 'Auf diesem Rechner gefunden', `<button type="button" data-prog="${esc(o.cmd)}" data-name="${esc(o.name)}">Verbinden</button>`)).join('')}</div>
      ${x.hear ? `<div class="lns">${row(x.hear.in, 'Spracheingabe', x.hear.in ? 'Eingerichtet, läuft nur auf diesem Rechner' : 'Noch nicht eingerichtet. Lädt einmal etwa 700 MB und läuft danach ohne Internet.', x.hear.in ? '' : kib('Einrichten', 'voice'))}${row(x.hear.out, 'Sprachausgabe', x.hear.out ? 'Eingerichtet' : 'Noch nicht eingerichtet. Lädt einmal eine deutsche Stimme.', x.hear.out ? '' : run('Einrichten', `bash '${x.hear.dir.replaceAll("'", "'\\''")}/install-speech.sh'`))}${T.state.voices.length ? row(x.hear.fish, 'Eigene Stimmen', x.hear.fish ? `${T.state.voices.length} Stimmen über Fish Audio` : `${T.state.voices.length} Stimmen sind dabei. Zum Sprechen fehlt noch dein Schlüssel von Fish Audio.`, `<button type="button" data-a="fish">${x.hear.fish ? 'Ändern' : 'Verbinden'}</button>`) : ''}</div>` : ''}
      <div class="lns"><div class="ln${T.state.post ? ' on' : ''}"><i></i><div><b>E-Mail-Postfächer</b><em>${T.state.post || T.state.postOpen ? [T.state.post && `${T.state.post} verbunden, nur lesen`, T.state.postOpen && `${T.state.postOpen} ${T.state.postOpen === 1 ? 'wartet' : 'warten'} auf dein Passwort`].filter(Boolean).join('. ') : 'Nicht verbunden. Ausgewählte Kräfte können darin lesen, aber nichts senden oder löschen.'}</em></div><button type="button" data-a="post"${T.state.postOpen ? ' class="pri"' : ''}>${T.state.post || T.state.postOpen ? 'Einstellen' : 'Verbinden'}</button></div></div>
      <div class="lns"><div class="ln${T.state.portal.on ? ' on' : ''}"><i></i><div><b>Antwortseite für Menschen</b><em>${T.state.portal.on ? 'Eingeschaltet' : 'Ausgeschaltet. Menschen im Team tragen dort ihre Ergebnisse ein.'}</em></div><button type="button" data-a="portal">Einstellen</button></div></div>
      <details><summary>Lokales Modell oder eigener Server</summary><div class="grid2"><label>Adresse<input name="url" placeholder="http://192.168.1.20:11434"></label><label>Name<input name="lname" placeholder="zum Beispiel Büro-Server"></label></div><button type="button" data-local="">Server verbinden</button><p class="hint">Geht mit Ollama, LM Studio, vLLM, llama.cpp und allem, was die OpenAI-Schnittstelle spricht.</p></details>
      <details><summary>Anderes Terminalprogramm</summary><div class="grid2"><label>Name<input name="pname" placeholder="zum Beispiel Aider"></label><label>Startbefehl<input name="pcmd" placeholder="aider --model …"></label></div><button type="button" data-prog="">Programm verbinden</button><p class="hint">TARVI bedient es über den Bildschirm. Aufträge, Antworten und Übergaben gehen, Mitschrift einzelner Schritte und Schlafen nicht.</p></details>
      <p class="hint">Bei KI-Anbietern meldest du dich immer im Programm selbst an, TARVI speichert davon nichts. Nur die Zugänge zu Postfächern liegen hier, verschlüsselt.</p><footer><button type="button" class="pri" data-a="modal-x">Fertig</button></footer>`, { onSubmit: () => false, focus: '.pri',
      onClick: async (e, fm) => {
        const b = e.target.closest('button'); if (!b || fm._busy) return; const v = (n) => fm.elements.namedItem(n)?.value.trim(), s = b.dataset; let r;
        if (s.ki) return kiDialog(s.ki, linksDialog);
        if ('run' in s) { closeModal(); const id = await newTerminal({ cmd: ' ' + s.run }); return openTerm(panes.get(id)?.ptyId); }
        if (!('open' in s || 'local' in s || 'prog' in s || 'unlink' in s)) return;
        fm._busy = true; b.disabled = true;
        if ('open' in s) { r = await call('link-open', { on: !!s.open }); if (r.ok && s.open) flash(`Verbunden, ${r.n} Modelle zur Auswahl`); }
        else if ('local' in s) { r = await call('link-local', { url: s.local || v('url'), name: s.local ? '' : v('lname') }); if (r.ok) flash(`Verbunden, ${r.n} ${r.n === 1 ? 'Modell' : 'Modelle'} zur Auswahl`); }
        else if ('prog' in s) { r = await call('link-prog', { name: s.name || v('pname'), cmd: s.prog || v('pcmd') }); if (r.ok) flash('Verbunden. Beim Einstellen steht es jetzt zur Wahl.'); }
        else r = await call('unlink-prog', { id: s.unlink });
        fm._busy = false; b.disabled = false; if (r.ok && fm.isConnected) linksDialog();
      } });
    return f;
  }

  // ---------- Wissen ----------
  async function loadKnow() { T.know = await deck.team('know'); T.knowRev = JSON.stringify(T.state.know); if (T.tab === 'wissen' && !T.sel) drawSide(); }
  const scopeOpts = (cur, auto) => `${auto ? '<option value="">Passende Abteilung</option>' : ''}<option value="*"${cur === '*' ? ' selected' : ''}>Ganze Firma</option>${deptOpts(cur)}`;
  function sideKnow(body) {
    if (!T.know || T.knowRev !== JSON.stringify(T.state.know)) { loadKnow(); if (!T.know) return void put(body, '<p class="quiet">Lade …</p>'); }
    if (body.querySelector('.k-edit textarea:focus') || selecting(body)) return;
    if (!$('.k-new', body)) {
      body._h = null; body.innerHTML = `<form class="k-new">${micField('Was sollen alle wissen? Zum Beispiel: Rechnungen gehen immer als PDF und XRechnung raus.')}<div><select name="scope" aria-label="Gilt für">${scopeOpts('', true).replace(' selected', '')}</select><button class="pri">Merken</button></div></form><input class="k-find" type="search" placeholder="Wissen durchsuchen" aria-label="Wissen durchsuchen"><div class="k-list"></div>`;
      const f = $('.k-new', body); f.scope.value = '';
      f.onsubmit = async (e) => { e.preventDefault(); const r = await call('know-add', { text: f.text.value, scope: f.scope.value || undefined }); if (!r.ok) return; f.text.value = ''; flash(r.known ? `Steht schon im Wissen (${r.where})` : `Gemerkt für ${r.where}`); loadKnow(); };
      f.text.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); f.requestSubmit(); } };
      $('.k-find', body).oninput = () => sideKnow(body);
      body.addEventListener('submit', async (e) => { const x = e.target.closest('.k-edit'); if (!x) return; e.preventDefault(); const r = await call('know-set', { id: x.dataset.id, text: x.text.value, scope: x.scope.value }); if (r.ok) { document.activeElement?.blur?.(); T.kEdit = null; loadKnow(); } });
    }
    const K = T.know, q = $('.k-find', body).value.trim().toLowerCase(), hit = (x) => !q || q.split(/\s+/).every((w) => x.text.toLowerCase().includes(w)); $('.k-find', body).hidden = K.items.length < 6 && !q;
    const item = (x) => T.kEdit === x.id ? `<form class="k-edit" data-id="${x.id}"><textarea name="text" rows="3">${esc(x.text)}</textarea><div><select name="scope">${scopeOpts(x.scope)}</select><button type="button" data-a="k-del" data-id="${x.id}">Löschen</button><button class="pri">Speichern</button></div></form>` : `<button class="k-it" data-a="k-edit" data-id="${x.id}" title="Ändern, verschieben oder löschen">${esc(x.text)}${x.by && x.by !== 'Leitung' ? `<em>aus einem Bericht von ${esc(x.by)}</em>` : ''}</button>`;
    const grp = (id, name, col) => { const l = K.items.filter((x) => x.scope === id && hit(x)).sort((a, b) => (b.changed || b.at) - (a.changed || a.at)); return l.length ? `<section style="--c:${col}"><h3><i></i>${esc(name)} <small>${l.length}</small></h3>${l.map(item).join('')}</section>` : ''; };
    put($('.k-list', body), (T.kGone ? `<p class="k-undo">Gelöscht. <button class="lnk" data-a="k-undo">Rückgängig</button></p>` : '')
      + (K.ideas.length && !q ? `<section class="k-ideas"><h3>Vorschläge aus Berichten</h3>${K.ideas.map((x) => `<div><p>${esc(x.text)}<em>${esc(x.by)} · ${esc(x.scope === '*' ? 'Ganze Firma' : deptOf(x.scope)?.name || '')}</em></p><button class="ib" data-a="k-take" data-id="${x.id}" title="Übernehmen">${ic('done')}</button><button class="ib" data-a="k-drop" data-id="${x.id}" title="Verwerfen">${ic('x')}</button></div>`).join('')}</section>` : '')
      + ((grp('*', 'Ganze Firma', '#c9d6ff') + tree().map(({ d }) => grp(d.id, TeamIntent.deptPath(d, T.state.depts), d.color)).join('')) || `<p class="quiet">${q ? 'Dazu steht nichts im Wissen.' : `Noch nichts gespeichert. Sag ${esc(der())} einfach: „Merk dir für ${esc(topDepts()[0]?.name || 'Team')}: …“ oder „Merk dir, dass …“.`}</p>`)
      + (q ? '' : '<p class="hint">Was dein Team selbst herausfindet und was entschieden wird, steht mit Datum und Beleg in der <button type="button" class="lnk" data-a="chr-go">Chronik</button>.</p>')
      + (K.items.length ? '<p class="hint">Jeder Auftrag bringt das passende Wissen von selbst mit: das der ganzen Firma und das der eigenen Abteilung.</p>' : '')
      + (Object.keys(T.state.heard || {}).length && !q ? `<section class="k-ear"><h3>Aus Hörfehlern gelernt</h3>${Object.entries(T.state.heard).map(([w, r]) => `<div><p>„${esc(w)}“ heißt <b>${esc(typeof r === 'string' ? r : r.right || r.name || '')}</b></p><button class="ib" data-a="ear-del" data-w="${esc(w)}" title="Vergessen">${ic('x')}</button></div>`).join('')}</section>` : ''));
  }
  // Wie selbstständig arbeiten alle? Eine Wahl für das ganze Team, dazu Bereiche, bei denen immer gefragt wird
  async function freeDialog() {
    const x = await deck.team('free'); if (!x) return; const M = [['auto', 'Selbstständig arbeiten', 'Normale Schritte laufen ohne Klick durch. Claude Code und Codex prüfen im Hintergrund mit und stoppen Riskantes.'], ['ask', 'Bei jedem Schritt fragen', 'Du gibst Befehle und Änderungen einzeln frei.'], ['', 'Wie in Claude Code eingestellt', 'TARVI gibt nichts vor.']];
    const day = (id) => (x.at[id] ? `, seit ${new Date(x.at[id]).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })}` : ''), row = (name, value, text, who, id) => `<li><input type="hidden" name="${name}" value="${esc(value)}"><span>${esc(text)}<em>${esc(who)}${day(id)}</em></span><button type="button" data-rm>Entfernen</button></li>`;
    const list = [...(x.said || []).map((t) => row('said', t, t, 'Ganzes Team', `*>${t}`)), ...x.says.map((m) => row('says', `${m.key}>${m.text}`, m.text, m.name, `${m.key}>${m.text}`)), ...x.may.map((m) => row('may', `${m.key}>${m.to}`, `${m.toName} ohne Rückfrage etwas fragen`, m.name, `may>${m.key}>${m.to}`)), ...(x.off || []).map((c) => row('off', c, `Bei „${c}“ nicht mehr nachfragen`, 'Ganzes Team', `off>${c}`)), ...(x.allow || []).map((c) => row('allow', c, `„${c}“ ausführen`, 'Ganzes Team', `allow>${c}`))];
    const f = modal(`${mHead('Freigaben')}<div class="fr-b"><p class="hint">E-Mails, WhatsApp und Anrufe an andere gibst du immer einzeln frei.</p><div class="fr-m" role="radiogroup" aria-label="Wie selbstständig wird gearbeitet?">${M.map(([v, t, d]) => `<label><input type="radio" name="mode" value="${v}"${x.mode === v ? ' checked' : ''}><span><b>${t}</b><i>${d}</i></span></label>`).join('')}</div>
      <section class="fr-e"><h3>Dauerhaft erlaubt</h3><ul class="fr-l">${list.join('')}</ul><p class="hint fr-0"${list.length ? ' hidden' : ''}>Noch nichts. Auf einer Frage kannst du „Ja, und künftig immer“ wählen oder es hier eintragen.</p>
        <div class="fr-n"><input data-neu maxlength="300" placeholder="zum Beispiel: im Internet nachsehen" aria-label="Was ist dauerhaft erlaubt?"><select data-wer aria-label="Für wen?"><option value="">Ganzes Team</option>${T.state.agents.filter((a) => !a.desk && !a.human).map((a) => `<option value="${esc(a.key)}">${esc(a.name)}</option>`).join('')}</select><button type="button" data-add>Hinzufügen</button></div></section>
      <section class="fr-e"><h3>Fragen an Kollegen</h3><label class="chk"><input type="checkbox" name="mates"${x.mates ? ' checked' : ''}><span>Kräfte mit Postfach oder Telefon dürfen Kollegen ohne Rückfrage etwas fragen<em>Sie lesen Texte von Fremden. Wer gefragt wird, weiß das und antwortet nur.</em></span></label></section>
      <details class="fr-r"><summary>Befehle, bei denen immer gefragt wird</summary>${x.all.map((a) => `<label class="chk"><input type="checkbox" name="area" value="${a.id}"${x.areas.includes(a.id) ? ' checked' : ''}><span>${esc(a.name)}<em>${esc(a.cmds.slice(0, 4).join(', '))}</em>${a.cmds.length > 4 ? `<details class="fr-d"><summary>und ${a.cmds.length - 4} ${a.cmds.length === 5 ? 'weiterer' : 'weitere'}</summary>${esc(a.cmds.slice(4).join(', '))}</details>` : ''}</span></label>`).join('')}
      <label>Eigene Regeln, je Zeile ein Befehl<textarea name="own" rows="2" maxlength="1800" spellcheck="false" placeholder="zum Beispiel: git merge">${esc(x.own.join('\n'))}</textarea></label><p class="hint">Diese Regeln kennt nur Claude. Kräfte mit Postfach oder Telefon behalten ihre engeren.</p></details>
      <label class="chk"><input type="checkbox" name="now" checked><span>Freie Kräfte gleich umstellen<em>Sie starten kurz neu und behalten ihren Verlauf.</em></span></label></div>
      <footer><button type="button" data-a="modal-x">Abbrechen</button><button class="pri">Speichern</button></footer>`, { focus: '[name=mode]:checked', onClick: (e, f) => {
      const rm = e.target.closest('[data-rm]'), leer = () => { $('.fr-0', f).hidden = !!$('.fr-l li', f); }; if (rm) { rm.closest('li').remove(); return leer(); } if (!e.target.closest('[data-add]')) return;
      const i = $('[data-neu]', f), w = $('[data-wer]', f), t = i.value.replace(/\s+/g, ' ').trim(); if (t.length < 8) { flash('Schreib kurz, was dauerhaft erlaubt ist.'); return i.focus(); }
      $('.fr-l', f).insertAdjacentHTML('beforeend', row(w.value ? 'says' : 'said', w.value ? `${w.value}>${t}` : t, t, w.value ? agent(w.value)?.name || '' : 'Ganzes Team', '')); i.value = ''; leer(); }, onSubmit: async (f) => {
      if ($('[data-neu]', f).value.trim()) { $('[data-add]', f).click(); if ($('[data-neu]', f).value.trim()) return false; }
      const v = new FormData(f), r = await call('free-set', { mode: v.get('mode') ?? '', areas: v.getAll('area'), own: String(v.get('own') || '').split('\n'), allow: v.getAll('allow'), off: v.getAll('off'), mates: v.has('mates'), said: v.getAll('said'), may: v.getAll('may'), says: v.getAll('says'), now: v.has('now') }); if (!r.ok) return false;
      flash(`Gespeichert.${r.awake ? ` ${r.awake === 1 ? 'Eine Kraft ist' : `${r.awake} Kräfte sind`} noch wach und ${r.awake === 1 ? 'stellt' : 'stellen'} sich um, sobald sie frei ${r.awake === 1 ? 'ist' : 'sind'}.` : ' Gilt ab dem nächsten Auftrag.'}`); } });
    f.classList.add('fr'); const show = () => { $('.fr-r', f).hidden = f.querySelector('[name=mode]:checked')?.value !== 'auto'; }; f.addEventListener('change', (e) => { if (e.target.name === 'mode') show(); }); show();
  }
  async function restDialog() {
    const mem = await deck.team('memory'), min = T.state.settings.sleepMin ?? 60, l = T.state.agents.filter(here);
    const opt = [[0, 'nie von selbst'], [15, 'nach 15 Minuten Ruhe'], [30, 'nach 30 Minuten Ruhe'], [60, 'nach 1 Stunde Ruhe'], [180, 'nach 3 Stunden Ruhe'], [480, 'nach 8 Stunden Ruhe']], sum = Object.values(mem).reduce((a, b) => a + b, 0);
    modal(`${mHead('Ruhezeiten')}<p class="hint">Wer schläft, braucht kein Terminal und keinen Arbeitsspeicher. Der ganze Verlauf bleibt erhalten, und ein neuer Auftrag weckt von selbst.</p>
      <label>Freie Kräfte schlafen legen<select name="min">${opt.map(([v, t]) => `<option value="${v}"${v === min ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
      <div class="rest-l">${l.map((a) => `<div style="--c:${deptOf(a.dept)?.color}">${face(a, a.state)}<b>${esc(a.name)}</b><em>${a.asleep ? (a.fresh ? 'auf Abruf' : 'schläft') : `${STATE[a.state]} · ${mem[a.key] || 0} MB`}</em>${a.asleep || a.state === 'idle' || a.state === 'done' ? `<button type="button" data-rest="${esc(a.key)}">${a.asleep && !a.waking ? 'Wecken' : a.asleep ? 'Wacht auf' : 'Schlafen legen'}</button>` : ''}</div>`).join('')}</div>
      <p class="hint">Wache Agenten belegen zusammen etwa ${sum.toLocaleString('de-DE')} MB. Wer arbeitet, auf dich wartet, einen Server laufen hat oder in dessen Eingabefeld noch Text steht, wird nie schlafen gelegt.</p>
      <footer><button type="button" data-rest="*">Alle Freien schlafen legen</button><button type="button" class="pri" data-a="modal-x">Fertig</button></footer>`, { onSubmit: () => false, focus: 'select',
      onClick: async (e, f) => { const k = e.target.closest('[data-rest]')?.dataset.rest; if (!k || f._busy) return; f._busy = true; const a = agent(k), r = await call(k === '*' ? 'sleep-all' : a?.asleep ? 'wake' : 'sleep', { key: k }); f._busy = false; if (k === '*' && r.ok) flash(r.n ? `${r.n} schlafen jetzt, ${r.mb} MB frei` : 'Gerade ist niemand frei.'); if (f.isConnected) setTimeout(() => f.isConnected && restDialog(), 250); } }).min.onchange = (e) => call('settings', { patch: { sleepMin: +e.target.value } });
  }
  // Projekte ankreuzen, nach Abteilung geordnet; über die Suche findet sich auch jeder andere Projektordner
  async function projPick(f, key) {
    const box = $('.pp', f), r = await deck.team('project-list', { key }); if (!r?.ok || !box) return; const l = r.list, more = r.more || [], on = new Set(l.filter((x) => x.on && !x.main).map((x) => x.path)), m0 = l.find((x) => x.main); let main = !!m0?.on, q = '', all = false;
    const sig = () => JSON.stringify([[...on].sort(), main]); box._get = () => [...on]; box._main = () => (m0 ? main : undefined); box._was = sig(); box._changed = () => sig() !== box._was;
    box.innerHTML = `<input type="search" class="pp-q" placeholder="Projekt suchen" aria-label="Projekt suchen"><div class="pp-l"></div>`; const out = $('.pp-l', box);
    const chip = (x) => `<label class="pp-c${x.main ? ' main' : ''}" title="${esc(x.short)}"><input type="checkbox" value="${esc(x.path)}"${(x.main ? main : on.has(x.path)) ? ' checked' : ''}><span>${esc(x.name)}${x.locked ? ' <em>noch freizugeben</em>' : ''}</span></label>`;
    const show = () => {
      const n = TeamIntent.norm(q), hit = (x) => !n || TeamIntent.norm(`${x.name} ${x.short}`).includes(n), rest = more.filter((x) => hit(x) && !l.some((y) => y.path === x.path)), open = n || all;
      put(out, [...T.state.depts, { id: null, name: 'Eigene Ordner' }].map((d) => { const g = l.filter((x) => x.dept === d.id && hit(x)); return g.length ? `<div class="pp-g"><b>${esc(d.name)}</b><div>${g.map(chip).join('')}</div></div>` : ''; }).join('')
        + (open && rest.length ? `<div class="pp-g"><b>Weitere Ordner</b><div>${rest.slice(0, 80).map(chip).join('')}</div></div>` : '') + (n && !rest.length && !l.some(hit) ? '<p class="hint">Kein Projekt mit diesem Namen.</p>' : '')
        + `<div class="pp-x">${!open && rest.length ? `<button type="button" class="lnk" data-pp="all">${rest.length === 1 ? 'Einen weiteren Ordner' : `${rest.length} weitere Ordner`} zeigen</button>` : ''}<button type="button" class="lnk" data-pp="add">Anderen Ordner wählen …</button></div>`);
      const c = $('.pp-n', f); if (c) c.textContent = `${on.size + main} ausgewählt`;
    }; show();
    $('.pp-q', box).addEventListener('input', (e) => { q = e.target.value.trim(); show(); }); $('.pp-q', box).addEventListener('keydown', (e) => { if (e.key === 'Enter') e.preventDefault(); });
    box.addEventListener('change', (e) => { if (e.target.type !== 'checkbox') return; const v = e.target.value, yes = e.target.checked; if (m0?.path === v) main = yes; else if (yes) { on.add(v); if (!l.some((x) => x.path === v)) l.push(more.find((x) => x.path === v)); } else on.delete(v); out._h = null; const c = $('.pp-n', f); if (c) c.textContent = `${on.size + main} ausgewählt`; });
    box.addEventListener('click', async (e) => { const w = e.target.closest('[data-pp]')?.dataset.pp; if (w === 'all') { all = true; return show(); } if (w !== 'add') return; const p = await deck.teamPickFolder(); if (!p) return; if (m0?.path === p) main = true; else { if (!l.some((x) => x.path === p)) l.push({ name: base(p), path: p, short: p, dept: null }); on.add(p); } out._h = null; show(); });
  }
  const dutyField = (a) => `<label>Aufgabe in wenigen Worten<input name="duty" maxlength="110" value="${esc(a.ownDuty)}" placeholder="${esc(a.duty || 'zum Beispiel: Marketing und Vertrieb')}"></label>`;
  // Charakter: fertige zur Auswahl, danach frei umschreibbar
  const charField = (a) => { const l = T.state.chars || [], hit = l.find((x) => x.text === a.char); return `<label>Charakter und Sprechweise<select name="charPick">${l.map((x) => `<option value="${x.id}"${hit === x ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}<option value="-"${a.char ? '' : ' selected'}>Sachlich, ohne besonderen Charakter</option><option value="*"${a.char && !hit ? ' selected' : ''}>Eigener Charakter</option></select></label><label>So spricht ${esc(a.name)}<textarea name="char" rows="3" maxlength="600" placeholder="zum Beispiel: Freundlich und knapp, mit trockenem Humor">${esc(a.char)}</textarea></label><p class="hint">Färbt nur den Ton, nicht die Arbeit. Berichte klingen sofort danach, ${a.asleep ? 'Antworten ab dem nächsten Auftrag' : 'Antworten im Chat, sobald die Sitzung das nächste Mal neu startet'}.</p>`; };
  document.addEventListener('change', (e) => { if (e.target.name !== 'charPick') return; const f = e.target.form, x = T.state.chars.find((y) => y.id === e.target.value); if (e.target.value === '*') return f.elements.char.focus(); f.elements.char.value = x?.text || ''; });
  document.addEventListener('input', (e) => { if (e.target.name === 'char' && e.target.form?.elements.charPick) e.target.form.elements.charPick.value = T.state.chars.find((y) => y.text === e.target.value.trim())?.id || (e.target.value.trim() ? '*' : '-'); });
  // Gemeinsam für „Zuständigkeit“ und „Bearbeiten“
  async function saveResp(f, a) {
    const d = f.elements.namedItem('duty')?.value.trim(); if (d !== undefined && d !== (a.ownDuty || '') && !(await call('duty-set', { key: a.key, duty: d })).ok) return false;
    const box = $('.pp', f); if (box?._changed?.()) { const r = await call('projects-set', { key: a.key, also: box._get(), main: box._main() }); if (!r.ok) return false; flash(!r.all.length ? `${a.name} hat jetzt kein festes Projekt` : r.later ? `${a.name} übernimmt die Projekte, sobald die laufende Arbeit fertig ist` : `${a.name} ist jetzt zuständig für ${r.all.length > 3 ? `${r.all.length} Projekte` : list3(r.all)}`); }
    return true;
  }
  function respDialog(a, back) {
    const f = modal(`${mHead(`Wofür ist ${esc(a.name)} zuständig?`)}${dutyField(a)}<fieldset class="pp-f"><legend>Projekte <span class="pp-n"></span></legend><div class="pp"></div></fieldset><p class="hint">Beides steht danach auf der Karte. ${a.asleep ? 'Es gilt ab dem nächsten Auftrag.' : 'Eine laufende Arbeit wird nicht unterbrochen, das Gespräch bleibt erhalten.'}</p><footer><button type="button" class="left" data-map="1">Alle Projekte im Überblick</button><button type="button" data-a="modal-x">Abbrechen</button><button class="pri">Speichern</button></footer>`, {
      focus: '[name=duty]', onClick: (e) => { if (e.target.closest('[data-map]')) projectsDialog(); }, onSubmit: async (f) => { if (!(await saveResp(f, a))) return false; if (back) { setTimeout(() => projectsDialog(), 0); } } });
    f.classList.add('wide'); projPick(f, a.key);
  }
  // Wer arbeitet gerade, und mit wie vielen Subagenten? Aktualisiert sich von selbst
  function subsDialog() {
    const f = modal(`${mHead('Wer arbeitet gerade?')}<div class="sb"></div><footer><button type="button" class="pri" data-a="modal-x">Fertig</button></footer>`, { focus: '.pri', onSubmit: () => false, onClick: (e) => { const k = e.target.closest('[data-go]')?.dataset.go; if (k) { closeModal(); select(k); } } }), box = $('.sb', f);
    const show = () => {
      if (!f.isConnected) return clearInterval(t); const l = T.state.agents.filter((a) => ['working', 'background', 'waiting'].includes(a.state) || a.subsNow).sort((a, b) => (b.subsNow || 0) - (a.subsNow || 0) || a.name.localeCompare(b.name, 'de')), n = l.reduce((x, a) => x + (a.subsNow || 0), 0), w = l.filter((a) => a.state !== 'waiting').length;
      put(box, `<p class="hint">${l.length ? `${w === 1 ? 'Ein Agent arbeitet' : `${w || 'Keine'} Agenten arbeiten`}, ${n === 1 ? 'ein Subagent hilft' : `${n || 'keine'} Subagenten helfen`} dabei.` : 'Gerade arbeitet niemand.'}</p>${l.map((a) => { const r = a.subs.filter((x) => x.status === 'working'); return `<section style="--c:${aColor(a)}"><button type="button" class="sb-h" data-go="${esc(a.key)}">${face(a, a.state)}<span><b>${esc(a.name)}</b><em>${esc(cut(a.title, 90))}</em></span><i>${a.subsNow ? `${a.subsNow} ${a.subsNow === 1 ? 'Subagent' : 'Subagenten'}` : stateText(a)}</i></button>${r.map((x) => `<div class="sb-r"><b>${esc(cut(x.title, 90))}</b><em>${esc(cut(x.activity?.text || 'arbeitet', 100))}</em><i>${since(x.start)}</i></div>`).join('')}${a.subsNow > r.length ? `<div class="sb-r"><em>und ${a.subsNow - r.length} weitere</em></div>` : ''}</section>`; }).join('')}`); tickTimes();
    }, t = setInterval(show, 1000); show(); f.classList.add('wide');
  }
  // Alle Projekte mit denen, die zuständig sind: zuteilen und abnehmen an einer Stelle
  async function projectsDialog() {
    const r = await deck.team('project-list', {}); if (!r?.ok) return; let q = '';
    const f = modal(`${mHead('Wer kümmert sich um welches Projekt?')}<input type="search" class="pp-q" placeholder="Projekt oder Name suchen" aria-label="Projekt oder Name suchen"><div class="pm"></div><footer><button type="button" class="left" data-order="1">Ordner einrichten</button><button type="button" class="pri" data-a="modal-x">Fertig</button></footer>`, { focus: '.pp-q', onSubmit: () => false,
      onClick: async (e) => { if (e.target.closest('[data-order]')) { closeModal(); return void orderDialog(); } const x = e.target.closest('[data-off]'), p = e.target.closest('[data-who]'); if (x) { if (f._busy) return; f._busy = true; await call('projects-set', { key: x.dataset.off, remove: [x.dataset.path] }); f._busy = false; return setTimeout(show, 120); } if (p) { const a = agent(p.dataset.who); if (a) respDialog(a, true); } } });
    f.classList.add('wide'); const box = $('.pm', f), staff = () => T.state.agents.filter((a) => !a.human && !a.desk);
    const show = () => {
      if (!f.isConnected) return; const st = staff(), rows = [...r.list]; for (const a of st) for (const p of a.projs || []) if (!rows.some((x) => x.path === p.dir)) rows.push({ name: p.name, path: p.dir, short: p.dir, dept: null });
      const n = TeamIntent.norm(q), own = (x) => st.filter((a) => (a.projs || []).some((p) => p.dir === x.path)), row = (x) => { const l = own(x); return `<div class="pm-r${l.length ? '' : ' free'}"><div title="${esc(x.short)}"><b>${esc(x.name)}</b></div><div>${l.map((a) => `<span class="pm-w" style="--c:${aColor(a)}"><button type="button" data-who="${esc(a.key)}" title="${esc(a.duty || a.name)}"><b>${esc(a.name)}</b>${a.duty ? `<em>${esc(cut(a.duty, 34))}</em>` : ''}</button><button type="button" class="x" data-off="${esc(a.key)}" data-path="${esc(x.path)}" title="${esc(a.name)} ist nicht mehr zuständig" aria-label="${esc(a.name)} von ${esc(x.name)} abziehen">${ic('x')}</button></span>`).join('') || '<em class="pm-0">Noch niemand</em>'}</div><select data-add="${esc(x.path)}" aria-label="Jemanden für ${esc(x.name)} einteilen"><option value="">Zuteilen …</option>${st.filter((a) => !l.includes(a)).sort((a, b) => a.name.localeCompare(b.name, 'de')).map((a) => `<option value="${esc(a.key)}">${esc(a.name)}${deptOf(a.dept) ? ` (${esc(deptOf(a.dept).name)})` : ''}</option>`).join('')}</select></div>`; };
      const hit = (x) => !n || TeamIntent.norm(`${x.name} ${own(x).map((a) => a.name).join(' ')}`).includes(n), idle = st.filter((a) => !a.projs?.length && (!n || TeamIntent.norm(a.name).includes(n)));
      put(box, [...T.state.depts, { id: null, name: 'Weitere Projekte' }].map((d) => { const g = rows.filter((x) => (x.dept || null) === d.id && hit(x)); return g.length ? `<section><h3>${esc(d.name)}</h3>${g.map(row).join('')}</section>` : ''; }).join('') + (idle.length ? `<section><h3>Noch ohne Projekt</h3><div class="pm-i">${idle.map((a) => `<span class="pm-w" style="--c:${aColor(a)}"><button type="button" data-who="${esc(a.key)}"><b>${esc(a.name)}</b>${a.duty ? `<em>${esc(cut(a.duty, 34))}</em>` : ''}</button></span>`).join('')}</div></section>` : ''));
    }; show();
    $('.pp-q', f).addEventListener('input', (e) => { q = e.target.value.trim(); show(); }); f.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('.pp-q')) e.preventDefault(); });
    box.addEventListener('change', async (e) => { const p = e.target.dataset.add, k = e.target.value; if (!p || !k) return; const r2 = await call('projects-set', { key: k, add: [p] }); if (r2.ok && r2.later) flash(`${agent(k)?.name} übernimmt das Projekt, sobald die laufende Arbeit fertig ist`); box._h = null; setTimeout(show, 120); });
  }
  // Ordner freigeben: Claude Code stellt die Frage dort selbst, beantwortet wird sie von dir. Danach schließt sich das Fenster von allein
  async function trustFolder(p) {
    const q = await call('trust-open', { path: p }); if (!q.ok || q.done) return; closeModal(); const id = await newTerminal({ cwd: p, cmd: q.cmd }), pt = panes.get(id)?.ptyId; if (!pt) return;
    await deck.team('trust-open', { path: p, ptyId: pt }); T.trustPty = pt; openTerm(pt); flash(`Bestätige dort einmal, dass du „${base(p)}“ vertraust. Das gilt dann dauerhaft.`);
  }
  // ---------- Allererster Start ----------
  // Eine Seite, zwei Schritte: KI verbinden, Aufstellung übernehmen. Vorausgewählt ist alles, zwei Namen darf man eintragen.
  // Eine KI oder die Spracheingabe verbinden, geführt und ohne Terminal. Danach geht es dort weiter, wo man herkam
  function kiDialog(id, zurueck) {
    const f = modal(`${mHead({ claude: 'Claude verbinden', codex: 'ChatGPT verbinden', voice: 'Sprechen statt tippen' }[id])}<div class="kv-box"></div><footer><button type="button" class="pri" data-weiter="1" hidden>Weiter</button></footer>`, { focus: '[data-kv=los]', onSubmit: () => false, onClick: (e) => { if (e.target.closest('[data-weiter]')) { const g = modalDone; modalDone = null; closeModal(); k.end(); g?.(); } } });
    f.classList.add('kv-form'); const k = Anschluss.zeige(f.querySelector('.kv-box'), { nur: id, satz: (s) => V.speak(s), neu: (a) => { const w = f.querySelector('[data-weiter]'); if (w) w.hidden = !(a === 'fertig' || a === 'da'); } });
    modalDone = () => { k.end(); if (zurueck) setTimeout(zurueck, 30); }; return f;
  }
  async function startDialog(keep) {
    const [r, x, m] = await Promise.all([deck.team('packs'), deck.team('links'), deck.team('models')]); if (!r?.ok) return; if (m) models = m;
    const P = r.start.map((id) => r.packs.find((p) => p.id === id)), had = (p, a) => r.have.includes(`${p.id}/${a.id}`), rest = (p) => p.agents.filter((a) => a.on !== false && !had(p, a)), st = keep || { on: new Set(P.filter((p) => rest(p).length).map((p) => p.id)), names: {}, areas: {}, off: new Set(), open: null, model: null }, pics = await deck.team('pack-pics') || {};
    const ways = [
      { id: '', name: 'Claude', ok: x.claude && x.login !== false, text: !x.claude ? 'Claude Code ist noch nicht installiert' : x.login === false ? 'Installiert, noch nicht angemeldet' : 'Bereit über Claude Code', ki: !x.claude ? ['Verbinden', 'claude'] : x.login === false ? ['Anmelden', 'claude'] : null },
      { id: 'codex', name: 'ChatGPT', ok: x.codex.models > 0, text: !x.codex.bin ? 'Codex ist nicht installiert' : x.codex.models ? `Bereit über Codex, ${x.codex.models} Modelle` : 'Codex ist installiert, noch nicht angemeldet', ki: !x.codex.bin ? ['Verbinden', 'codex'] : !x.codex.models ? ['Anmelden', 'codex'] : null },
      { id: 'open', name: 'Andere und lokale Modelle', ok: !!x.opencode.on && models.open.length > 0, text: x.opencode.on && models.open.length ? `Bereit über OpenCode, ${models.open.length} Modelle` : x.opencode.bin ? 'Über OpenCode: lokale Modelle, Gemini, Mistral und viele mehr' : x.local.length ? `${x.local[0].name} läuft hier. Dafür braucht es noch OpenCode` : 'Über OpenCode, noch nicht installiert', link: x.opencode.bin && !x.opencode.on },
    ];
    if (!ways.some((w) => w.id === st.way && w.ok)) st.way = ways.find((w) => w.ok)?.id;
    const f = modal(`${mHead(r.fresh ? 'Willkommen bei TARVI' : 'Komplettes Team')}<p class="hint">${r.fresh ? 'Dein Team steht schon bereit. Du brauchst nur noch eine KI, mit der es arbeitet.' : 'Die Startaufstellung mit Bereichen, Bildern, Stimmen und Fachanleitungen. Wer schon da ist, bleibt und wird nicht doppelt angelegt.'}</p><h3 class="wk-h">Womit arbeitet dein Team?</h3><div class="lns wk-w"></div><h3 class="wk-h">Dein Team</h3><div class="wk-g"></div><footer><button type="button" class="left" data-more="1">Selbst zusammenstellen</button><button class="pri">Loslegen</button></footer>`, { focus: '.wk-w .on',
      onClick: async (e) => {
        const b = e.target.closest('button'); if (!b) return; const s = b.dataset;
        if (s.more) { closeModal(); return packsDialog(null, true); }
        if (s.ki) { closeModal(); return kiDialog(s.ki, () => startDialog(st)); }
        if (s.link) { b.disabled = true; b.textContent = 'Verbinde …'; const q = await call('link-open', { on: true }); if (q.ok) { st.way = 'open'; closeModal(); return startDialog(st); } b.disabled = false; b.textContent = 'Verbinden'; return; }
        if (s.again) { closeModal(); return startDialog(st); }
        if (s.way !== undefined) { st.way = s.way; st.model = null; return ki(); }
        if (s.pk) { if (st.on.has(s.pk)) st.on.delete(s.pk); else if (rest(P.find((p) => p.id === s.pk)).length) st.on.add(s.pk); return team(); }
        if (s.who) { st.open = st.open === s.who ? null : s.who; team(); if (st.open) f.querySelector('.wk-c.open')?.scrollIntoView({ block: 'nearest' }); return; }
      },
      onSubmit: async () => {
        const model = st.way === undefined ? '' : st.model ?? (st.way === 'open' ? `open:${models.open[0].id}` : st.way);
        const l = P.filter((p) => st.on.has(p.id)).map((p) => ({ p, name: (st.names[p.id] || '').trim() || p.name })).map(({ p, name }) => ({ id: p.id, name, dept: r.fresh ? null : topDepts().find((d) => TeamIntent.norm(d.name) === TeamIntent.norm(name))?.id || null, areas: p.askArea && st.areas[p.id]?.trim() ? { [p.askArea.area]: st.areas[p.id].trim() } : undefined, agents: rest(p).filter((a) => !st.off.has(`${p.id}/${a.id}`)).map(({ id, name, role }) => ({ id, name, role, flow: false })) })).filter((y) => y.agents.length); if (!l.length) { flash('Bitte mindestens eine Abteilung auswählen.'); return false; }
        if (r.fresh) { modalDone = null; setTimeout(() => orderDialog({ ...(st.order || {}), packs: l.map((x) => ({ ...x, color: P.find((p) => p.id === x.id).color })), rows: st.order?.rows?.length === l.length && st.order.rows.every((x, i) => x.id === l[i].id && x.name === l[i].name) ? st.order.rows : null, model, noKi: st.way === undefined, back: (order) => startDialog({ ...st, order }) }), 30); return true; }
        const b = $('footer .pri', f); b.disabled = true; const q = await call('pack-apply', { packs: l, model }); b.disabled = false; if (!q.ok) return false; T.startAgain = null; modalDone = null; setTimeout(() => packsDone(q, st.way === undefined), 60); return true;
      } });
    f.classList.add('wide', 'pk', 'wk');
    f.addEventListener('input', (e) => { const d = e.target.dataset; if (d.nm) { st.names[d.nm] = e.target.value; const b = f.querySelector(`[data-pk="${d.nm}"] b`); if (b) b.textContent = e.target.value.trim() || P.find((p) => p.id === d.nm).name; } if (d.ar) st.areas[d.ar] = e.target.value; if (d.md) st.model = e.target.value; if (d.off) { if (e.target.checked) st.off.delete(d.off); else st.off.add(d.off); count(); } });
    const count = () => { const n = P.filter((p) => st.on.has(p.id)).reduce((k, p) => k + rest(p).filter((a) => !st.off.has(`${p.id}/${a.id}`)).length, 0), b = $('footer .pri', f); b.disabled = !n; b.textContent = n ? `Mit ${n} ${n === 1 ? 'Kraft' : 'Kräften'} loslegen` : 'Loslegen'; };
    const pickOf = (w) => { const l = w.id === '' ? [['', 'Standardmodell'], ...MODELS.map(([id, n]) => [id, n])] : w.id === 'codex' ? [['codex', 'Standardmodell'], ...models.codex.map((y) => [`codex:${y.id}`, y.name])] : models.open.map((y) => [`open:${y.id}`, y.name || y.id]); return `<select data-md="1" aria-label="Modell von ${esc(w.name)}">${l.map(([id, n]) => `<option value="${esc(id)}"${id === st.model ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>`; };
    function ki() { $('.wk-w', f).innerHTML = ways.map((w) => { const on = w.ok && st.way === w.id; return `<div class="ln${w.ok ? ' on' : ''}${on ? ' sel' : ''}">${w.ok ? `<button type="button" class="wk-r" role="radio" aria-checked="${on}" data-way="${w.id}"><i></i><span><b>${esc(w.name)}</b><em>${esc(w.text)}</em></span></button>${on ? pickOf(w) : ''}` : `<i></i><div><b>${esc(w.name)}</b><em>${esc(w.text)}</em></div>${w.ki ? `<button type="button" class="${w.id === '' && st.way === undefined ? 'pri' : ''}" data-ki="${w.ki[1]}">${w.ki[0]}</button>` : w.link ? '<button type="button" data-link="1">Verbinden</button>' : ''}`}</div>`; }).join('') + (st.way === undefined ? '<p class="hint">Du kannst auch ohne anfangen und die KI später unter „Anschlüsse“ verbinden. <button type="button" class="lnk" data-again="1">Noch einmal nachsehen</button></p>' : ''); }
    const pic = (a) => (pics[a.bild] ? `<img src="${pics[a.bild]}" alt="">` : `<i>${esc(a.name[0])}</i>`);
    function team() {
      $('.wk-g', f).innerHTML = P.map((p) => { const on = st.on.has(p.id), full = !rest(p).length, l = full ? p.agents.filter((a) => a.on !== false) : rest(p), open = on && st.open === p.id; return `<section class="wk-c${on ? ' on' : ''}${open ? ' open' : ''}" style="--c:${p.color}"><button type="button" class="wk-t" data-pk="${p.id}" aria-pressed="${on}"${full ? ' disabled' : ''}><span class="wk-k">${on ? ic('done') : ''}</span><span><b>${esc((st.names[p.id] || '').trim() || p.name)}</b><em>${full ? 'Ist schon vollständig in deinem Team.' : esc(p.about)}</em></span></button>
        <div class="wk-f">${l.map((a) => `<span title="${esc(`${a.name}, ${a.title}`)}">${pic(a)}</span>`).join('')}</div>${p.ask && on ? `<label>${esc(p.ask)}<input data-nm="${p.id}" value="${esc(st.names[p.id] || '')}" maxlength="40" placeholder="${esc(p.name)}"></label>` : ''}${p.askArea && on ? `<label>${esc(p.askArea.text)}<input data-ar="${p.id}" value="${esc(st.areas[p.id] || '')}" maxlength="40" placeholder="${esc(p.askArea.area)}"></label>` : ''}
        ${on ? `<button type="button" class="lnk" data-who="${p.id}" aria-expanded="${open}">${open ? 'Weniger zeigen' : `${l.length} Kräfte ansehen`}</button>` : ''}${open ? `<div class="wk-l">${l.map((a) => `<label><input type="checkbox" data-off="${p.id}/${a.id}"${st.off.has(`${p.id}/${a.id}`) ? '' : ' checked'}>${pic(a)}<span><b>${esc(a.name)}</b><em>${esc(a.title)}${a.area ? `, ${esc(a.area)}` : a.all ? ', für alle Abteilungen' : ''}</em>${a.skills?.length ? `<small>${esc(a.skills.join(' · '))}</small>` : ''}</span></label>`).join('')}</div>` : ''}</section>`; }).join(''); count();
    }
    ki(); team();
  }
  // ---------- Ordnung auf dem Rechner ----------
  // Ein Sammelordner je Abteilung, darin je Projekt ein eigener Ordner. start: { packs, model, noKi, back } beim ersten Start, sonst die vorhandenen Abteilungen
  async function orderDialog(start) {
    const o = await deck.team('ordner'); if (!o?.ok) return; let base = start?.base || o.base; const join = (n) => `${base.replace(/\/+$/, '')}/${n.replace(/[/\\:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim() || 'Abteilung'}`;
    const rows = start ? start.rows || start.packs.map((p) => ({ id: p.id, name: p.name, color: p.color, path: '', own: false })) : o.rows.map((r) => ({ ...r, own: !!r.path })), pathOf = (r) => (r.own ? r.path : join(r.name)), pjOf = (r) => String(r.pj || '').split(/[,;\n]/).map((x) => x.trim()).filter(Boolean), tail = (p) => { const l = p.split('/').filter(Boolean); return l.length > 2 ? `…/${l.slice(-2).join('/')}` : p; };
    const f = modal(`${mHead('Wo sollen deine Projekte liegen?')}<p class="hint">${start ? 'Empfohlen: ein Ordner je Abteilung, darin einer je Projekt. So findest du alles wieder, und deine Kräfte legen Neues immer am richtigen Platz ab. TARVI legt die Ordner für dich an.' : 'Jede Abteilung bekommt einen Ordner, jedes Projekt darin einen Unterordner. TARVI legt sie für dich an.'} Was schon da ist, bleibt unverändert.${start ? ' Später änderst du alles unter „Projekte“, „Ordner einrichten“.' : ''}</p>
      ${!start && rows.every((r) => r.own) ? '' : `<div class="od-r od-b"><b>Hauptordner</b><span data-base></span><button type="button" data-pick="base" aria-label="Hauptordner ändern">Ändern</button></div>`}
      <div class="od-l">${rows.map((r, n) => `<div class="od-r" style="--c:${r.color}"><b><i></i>${esc(r.name)}</b><span data-p="${n}"></span><em data-s="${n}" role="status"></em><button type="button" data-pick="${n}" aria-label="Ordner für ${esc(r.name)} ändern">Ändern</button><button type="button" class="lnk od-p" data-more="${n}"${r.pj ? ' hidden' : ''} aria-label="Projekte in ${esc(r.name)} nennen">+ Projekte</button><label class="od-j"${r.pj ? '' : ' hidden'}>Projekte (freiwillig), mit Komma trennen<input data-pj="${n}" value="${esc(r.pj || '')}" maxlength="400" placeholder="${{ privat: 'Urlaub, Umzug', media: 'Kanal, Werbefilm' }[r.id] || 'Webseite, Angebote'}" aria-label="Projekte in ${esc(r.name)}, freiwillig, mit Komma trennen"></label></div>`).join('')}</div>
      ${o.found.length ? `<div class="od-f"><h3>Schon auf diesem Rechner</h3><p class="hint">Diese Ordner bleiben, wo sie sind.</p>${o.found.map((x, i) => `<label><span><b>${esc(tail(x.path))}</b><em>${x.n} Projekte</em></span><span class="od-g">Gehört zu<select data-found="${i}" aria-label="${esc(x.path)} gehört zu"><option value="">Nicht zuordnen</option>${rows.map((r, n) => `<option value="${n}">${esc(r.name)}</option>`).join('')}</select></span></label>`).join('')}</div>` : ''}
      <footer><button type="button" class="left" ${start ? 'data-back="1">Zurück' : 'data-a="modal-x">Abbrechen'}</button><button class="pri">${start ? 'Anlegen und loslegen' : 'Ordner einrichten'}</button></footer>`, { focus: '.pri',
      onClick: async (e) => {
        if (e.target.closest('[data-back]')) { closeModal(); return start.back({ base, rows }); }
        const mo = e.target.closest('[data-more]'); if (mo) { mo.hidden = true; mo.nextElementSibling.hidden = false; return $('input', mo.nextElementSibling).focus(); }
        const b = e.target.closest('[data-pick]'); if (!b) return; const p = await deck.teamPickFolder(); if (!p || !f.isConnected) return; if (b.dataset.pick === 'base') base = p; else Object.assign(rows[+b.dataset.pick], { path: p, own: true }); show();
      },
      onSubmit: async () => {
        const b = $('footer .pri', f); b.disabled = true; const q = start ? await call('pack-apply', { model: start.model, base, packs: start.packs.map(({ color, ...p }, i) => ({ ...p, home: pathOf(rows[i]), projects: pjOf(rows[i]) })) }) : await call('ordner-set', { base, rows: rows.map((r) => ({ id: r.id, path: pathOf(r), projects: pjOf(r) })) }); b.disabled = false; if (!q.ok) return false;
        modalDone = null; if (start) { T.startAgain = null; setTimeout(() => packsDone(q, start.noKi), 60); } else flash(q.made.length ? `${q.made.length} Ordner angelegt. Unter „Projekte“ teilst du sie zu.` : 'Die Ordner sind zugeordnet.'); return true;
      } });
    f.classList.add('od'); let n = 0; f.addEventListener('input', (e) => { const i = e.target.dataset.pj; if (i !== undefined) rows[+i].pj = e.target.value; });
    const show = async () => {
      const l = rows.map(pathOf), at = $('[data-base]', f); if (at) { at.textContent = tail(base); at.title = base; } l.forEach((p, i) => { const e = $(`[data-p="${i}"]`, f); e.textContent = tail(p); e.title = p; }); for (const s of f.querySelectorAll('[data-found]')) { const i = rows.findIndex((r) => r.own && r.path === o.found[+s.dataset.found].path); s.value = i < 0 ? '' : i; }
      const me = ++n, r = await deck.team('ordner-look', { paths: l }); if (me !== n || !f.isConnected || !r?.ok) return; const same = l.map((p) => p.replace(/\/+$/, '')); r.l.forEach((x, i) => { const e = $(`[data-s="${i}"]`, f), twin = same.indexOf(same[i]) !== i; e.classList.toggle('bad', !!x.error || twin); e.textContent = x.error || (twin ? 'Diesen Ordner hat schon eine andere Abteilung.' : x.neu ? 'Wird neu angelegt' : x.n ? `Gibt es schon, mit ${x.n} ${x.n === 1 ? 'Ordner' : 'Ordnern'}` : 'Gibt es schon, noch leer'); });
    };
    f.addEventListener('change', (e) => { const d = e.target.dataset; if (d.found === undefined) return; const p = o.found[+d.found].path; for (const r of rows) if (r.own && r.path === p) Object.assign(r, { path: '', own: false }); if (e.target.value !== '') Object.assign(rows[+e.target.value], { path: p, own: true }); show(); });
    show(); return f;
  }
  // ---------- Vorlagen ----------
  // Auswählen, Namen und Zuständigkeiten anpassen, anlegen. start: allererster Start
  async function packsDialog(target, start) {
    const r = await deck.team('packs'); if (!r?.ok) return; const at = target && deptOf(target), P = r.packs, near = at && P.find((p) => TeamIntent.norm(p.name) === TeamIntent.norm(at.name)), on = new Set(at ? [near?.id].filter(Boolean) : start || r.fresh ? ['privat'] : []);
    const st = new Map(P.map((p) => [p.id, { name: p.name, dept: at ? at.id : topDepts().find((d) => !r.fresh && TeamIntent.norm(d.name) === TeamIntent.norm(p.name))?.id || '', folder: '', agents: p.agents.map((a) => ({ id: a.id, on: a.on !== false && !r.have.includes(`${p.id}/${a.id}`), had: r.have.includes(`${p.id}/${a.id}`), name: a.name, role: a.role, flow: false, open: false })) }]));
    const f = modal(`${mHead(start ? 'Womit möchtest du starten?' : at ? `Kräfte für ${esc(at.name)}` : 'Vorlagen')}<p class="hint">${start ? 'Wähle eine oder mehrere Abteilungen. Alles ist sofort einsatzbereit und lässt sich jederzeit ändern.' : 'Fertige Kräfte mit fester Zuständigkeit. Namen und Aufgaben passt du an, wie du sie brauchst.'} Sie stehen auf Abruf bereit und verbrauchen nichts, bis du ihnen etwas aufträgst.</p>${start || at ? '' : `<div class="lns pk-all"><div class="ln"><i></i><div><b>Komplettes Team</b><em>${esc(list3(r.start.map((id) => P.find((p) => p.id === id).name)))} mit ${r.start.reduce((n, id) => n + P.find((p) => p.id === id).agents.filter((a) => a.on !== false).length, 0)} Kräften, Bildern und Stimmen auf einmal.</em></div><button type="button" class="pri" data-all="1">Übernehmen</button></div></div>`}<div class="pk-g"></div><div class="pk-d"></div><footer>${start ? '<button type="button" class="left" data-skip="1">Ohne Vorlage starten</button>' : ''}<button type="button" data-a="modal-x">Abbrechen</button><button class="pri">Anlegen</button></footer>`, { focus: '.pri',
      onClick: async (e) => {
        const b = e.target.closest('button'); if (!b) return; const s = b.dataset;
        if (s.all) { closeModal(); return startDialog(); }
        if (s.skip) { await call('pack-skip'); return closeModal(); }
        if (s.pdel) { if (!b.classList.contains('sure')) { b.classList.add('sure'); b.title = 'Wirklich löschen?'; return; } await call('pack-del', { id: s.pdel }); closeModal(); return packsDialog(target, start); }
        if (s.pk) { if (at) { on.clear(); on.add(s.pk); } else if (on.has(s.pk)) on.delete(s.pk); else on.add(s.pk); return show(); }
        if (s.pdir) { const p = await deck.teamPickFolder(); if (p) { st.get(s.pdir).folder = p; show(); } }
      },
      onSubmit: async () => {
        const l = [...on].map((id) => { const x = st.get(id); return { id, name: x.name, dept: x.dept || null, folder: x.folder || null, agents: x.agents.filter((a) => a.on).map(({ id, name, role, flow }) => ({ id, name, role, flow })) }; }).filter((x) => x.agents.length); if (!l.length) { flash('Bitte mindestens eine Kraft auswählen.'); return false; }
        if (r.fresh && !l.some((x) => x.folder)) { modalDone = null; setTimeout(() => orderDialog({ packs: l.map((x) => ({ ...x, name: x.name || P.find((p) => p.id === x.id)?.name || 'Abteilung', color: P.find((p) => p.id === x.id)?.color || '#7aa2f7' })), back: () => packsDialog(target, start) }), 30); return true; }
        const q = await call('pack-apply', { packs: l }); if (!q.ok) return false; modalDone = null; setTimeout(() => packsDone(q), 60); return true;
      } });
    f.classList.add('wide', 'pk');
    f.addEventListener('input', (e) => { const x = e.target.dataset; if (!x.p) return; const s = st.get(x.p), a = x.i !== undefined && s.agents[+x.i]; if (x.k === 'on' || x.k === 'flow') { a[x.k] = e.target.checked; if (x.k === 'on') e.target.closest('.pk-a').classList.toggle('off', !e.target.checked); count(); } else if (a) a[x.k] = e.target.value; else s[x.k] = e.target.value; if (x.k === 'dept') show(); });
    f.addEventListener('toggle', (e) => { const x = e.target.dataset; if (x?.p) st.get(x.p).agents[+x.i].open = e.target.open; }, true);
    const count = () => { const n = [...on].reduce((m, id) => m + st.get(id).agents.filter((a) => a.on).length, 0), b = $('footer .pri', f); b.disabled = !n; b.textContent = n ? `${n} ${n === 1 ? 'Kraft' : 'Kräfte'} anlegen` : 'Anlegen'; };
    function show() {
      put($('.pk-g', f), P.map((p) => `<div class="pk-c${on.has(p.id) ? ' on' : ''}" style="--c:${p.color}"><button type="button" data-pk="${p.id}" aria-pressed="${on.has(p.id)}"><b>${esc(p.name)}</b><span>${esc(p.own ? `Eigene Vorlage, ${p.agents.length} ${p.agents.length === 1 ? 'Kraft' : 'Kräfte'}` : p.about)}</span></button>${p.own ? `<button type="button" class="ib" data-pdel="${p.id}" title="Vorlage löschen">${ic('x')}</button>` : ''}</div>`).join(''));
      const box = $('.pk-d', f); box.innerHTML = P.filter((p) => on.has(p.id)).map((p) => { const s = st.get(p.id); return `<section style="--c:${p.color}"><h3><i></i>${esc(p.name)}</h3>${at ? '' : r.fresh ? `<label>Name der Abteilung<input data-p="${p.id}" data-k="name" value="${esc(s.name)}" maxlength="40"></label>` : `<div class="grid2"><label>Wohin<select data-p="${p.id}" data-k="dept"><option value="">Neue Abteilung</option>${deptOpts(s.dept)}</select></label>${s.dept ? '' : `<label>Name der Abteilung<input data-p="${p.id}" data-k="name" value="${esc(s.name)}" maxlength="40"></label>`}</div>`}
        ${s.agents.map((a, i) => { const t = p.agents[i]; return `<div class="pk-a${a.on ? '' : ' off'}"><label class="pk-on"><input type="checkbox" data-p="${p.id}" data-i="${i}" data-k="on"${a.on ? ' checked' : ''} aria-label="${esc(t.title)}"></label><div><b>${esc(t.title)}</b>${a.had ? '<em>gibt es schon</em>' : ''}<p>${esc(t.does || '')}</p>${t.flow ? `<label class="pk-f"><input type="checkbox" data-p="${p.id}" data-i="${i}" data-k="flow"${a.flow ? ' checked' : ''}>Von selbst ${esc(t.flow.label)}</label>` : ''}<details data-p="${p.id}" data-i="${i}"${a.open ? ' open' : ''}><summary>Zuständigkeit ansehen und ändern</summary><textarea data-p="${p.id}" data-i="${i}" data-k="role" rows="9" maxlength="4000">${esc(a.role)}</textarea></details></div><input class="pk-n" data-p="${p.id}" data-i="${i}" data-k="name" value="${esc(a.name)}" maxlength="24" aria-label="Name"></div>`; }).join('')}
        ${p.project ? `<p class="pk-o">${s.folder ? `Arbeitet in ${esc(s.folder)}` : 'Arbeitet in einem eigenen neuen Ordner.'} <button type="button" class="lnk" data-pdir="${p.id}">${s.folder ? 'Anderen Ordner wählen' : 'Vorhandenes Projekt wählen'}</button></p>` : ''}</section>`; }).join('') || '<p class="quiet">Tippe oben auf eine Vorlage.</p>'; count();
    }
    show();
  }
  // Danach: was noch fehlt, in höchstens zwei Schritten
  function packsDone(q, noKi) {
    const n = q.made.length, names = list3(q.made.slice(0, 6).map((m) => m.name)) + (n > 6 ? ` und ${n - 6} weitere` : '');
    if (noKi) return void linksDialog();
    if (!q.trust && !q.mail) return flash(`${names} ${n === 1 ? 'steht' : 'stehen'} bereit. Sag oder schreib einfach, was zu tun ist.`);
    modal(`${mHead('Dein Team steht bereit')}<p class="hint">${esc(names)} ${n === 1 ? 'wartet' : 'warten'} auf den ersten Auftrag.${q.flows.length ? ` Von selbst ${q.flows.length === 1 ? 'läuft' : 'laufen'}: ${esc(q.flows.join(', '))}, solange TARVI offen ist.` : ''}</p><div class="lns">${q.trust ? `<div class="ln"><i></i><div><b>Ordner einmal freigeben</b><em>Claude Code fragt beim ersten Mal, ob es dort arbeiten darf.</em></div><button type="button" class="pri" data-go="trust">Freigeben</button></div>` : ''}${q.mail ? `<div class="ln"><i></i><div><b>E-Mail-Postfach verbinden</b><em>Damit deine Kraft E-Mails lesen kann. Senden und löschen kann sie nie.</em></div><button type="button" class="${q.trust ? '' : 'pri'}" data-go="post">Verbinden</button></div>` : ''}</div><footer><button type="button" data-a="modal-x">Später</button></footer>`, { focus: '.pri', onSubmit: () => false, onClick: (e) => { const g = e.target.closest('[data-go]')?.dataset.go; if (g === 'post') return postDialog(() => q.trust && packsDone({ ...q, mail: false })); if (g === 'trust') { if (q.mail) flash('Das Postfach verbindest du danach unter „Anschlüsse“.'); return trustFolder(q.trust); } } });
  }
  // Postfächer: Liste mit Stand, dahinter ein Formular je Postfach
  async function postDialog(then) {
    const p = await deck.team('post-list'); if (!p.boxes.length) return postForm(p, null, then);
    const where = (b) => (!b.dept ? 'Alle Abteilungen' : deptOf(b.dept)?.name || 'Abteilung gelöscht');
    modal(`${mHead('E-Mail-Postfächer')}<p class="hint">Jedes Postfach gehört zu einer Abteilung. Lesen darf darin nur, wem du es beim Bearbeiten der Karte erlaubst.</p><div class="lns">${p.boxes.map((b) => `<div class="ln${b.ready ? ' on' : ''}" data-box="${b.id}"><i></i><div><b>${esc(b.mail)}</b><em>${esc(where(b))}. ${b.ready ? `Verbunden. ${p.who[b.id].length ? `Lesen darf: ${esc(list3(p.who[b.id]))}` : 'Noch darf niemand lesen'}` : 'Es fehlt nur noch das Passwort'}</em></div><button type="button" class="${b.ready ? '' : 'pri'}" data-edit="1">${b.ready ? 'Ändern' : 'Passwort eingeben'}</button><button type="button" class="ib" data-off="1" title="${esc(b.mail)} entfernen">${ic('x')}</button></div>`).join('')}</div><footer><button type="button" class="left" data-new="1">Weiteres Postfach</button><button type="button" data-a="modal-x">Fertig</button></footer>`, { focus: '.pri', onSubmit: () => false, onClick: async (e, fm) => {
      if (e.target.closest('[data-new]')) return postForm(p, null, () => postDialog()); const b = p.boxes.find((x) => x.id === e.target.closest('[data-box]')?.dataset.box); if (!b || fm._busy) return; if (e.target.closest('[data-edit]')) return postForm(p, b, () => postDialog());
      const x = e.target.closest('[data-off]'); if (!x) return; if (!x._sure) { x._sure = true; x.textContent = 'Entfernen?'; x.classList.remove('ib'); return; } fm._busy = true; await call('post-off', { id: b.id }); flash(`Der Zugang zu ${b.mail} ist gelöscht.`); postDialog(); } });
  }
  function postForm(p, b, then) {
    const ad = p.adopt && (!b || (!b.ready && b.mail.toLowerCase() === p.adopt.toLowerCase())), d0 = b ? b.dept : T.state.depts.find((d) => !d.parent)?.id;
    const f = modal(`${mHead(b ? esc(b.mail) : 'E-Mail-Postfach verbinden')}<p class="hint">Ausgewählte Kräfte können diese E-Mails lesen. Senden, löschen oder als gelesen markieren können sie nichts. Was sie lesen, verarbeitet das KI-Modell, mit dem sie arbeiten.</p><label>Abteilung<select name="dept"><option value="">Alle Abteilungen</option>${deptOpts(d0)}</select></label>${ad ? `<div class="lns"><div class="ln"><i></i><div><b>${esc(p.adopt)}</b><em>Der Zugang vom Protokollversand ist schon hinterlegt.</em></div><button type="button" class="pri" data-adopt="1">Diesen verwenden</button></div></div><p class="hint">${b ? 'Oder das Passwort eingeben:' : 'Oder ein anderes Postfach:'}</p>` : ''}<div class="grid2"><label>E-Mail-Adresse<input name="mail" type="email" autocomplete="off" value="${esc(b?.mail || '')}"></label><label>Passwort<input name="pw" type="password" autocomplete="off"${b?.ready ? ' placeholder="bleibt, wenn leer"' : ''}></label></div><p class="hint po-h"></p><details><summary>Mailserver</summary><div class="grid2"><label>Adresse<input name="host" placeholder="wird erkannt" value="${esc(b?.host || '')}"></label><label>Port<input name="port" value="${b?.port || 993}" inputmode="numeric"></label></div><label>Anmeldename<input name="login" autocomplete="off" placeholder="wie die E-Mail-Adresse" value="${esc(b && b.user !== b.mail ? b.user : '')}"></label></details><p class="hint">Das Passwort bleibt verschlüsselt auf diesem Rechner. Die Kräfte bekommen es nicht zu sehen.</p><footer><button type="button" data-a="modal-x">Abbrechen</button><button class="${ad ? '' : 'pri'}">Prüfen und verbinden</button></footer>`, { focus: ad ? '.pri' : b ? '[name=pw]' : '[name=mail]',
      onClick: async (e, fm) => { const x = e.target.closest('[data-adopt]'); if (!x || fm._busy) return; fm._busy = true; x.disabled = true; x.textContent = 'Prüfe …'; const r = await call('post-save', { adopt: true, id: b?.id, dept: fm.dept.value || null, host: b?.host, port: b?.port }); fm._busy = false; x.disabled = false; x.textContent = 'Diesen verwenden'; if (r.ok) done(r); },
      onSubmit: async (fm) => { const x = $('footer button:last-child', fm); x.textContent = 'Prüfe …'; const r = await call('post-save', { id: b?.id, dept: fm.dept.value || null, mail: fm.mail.value, user: fm.login.value, password: fm.pw.value, host: fm.host.value, port: fm.port.value }); if (!r.ok) { x.textContent = 'Prüfen und verbinden'; return false; } setTimeout(() => done(r), 40); return true; } });
    const done = (r) => { closeModal(); flash(`${r.mail} ist verbunden, nur zum Lesen.`); then?.(); }, hint = async () => { const g = await deck.team('post-guess', { mail: f.mail.value }); f.host.placeholder = g.host || 'nicht bekannt'; $('.po-h', f).textContent = g.hint || ''; };
    f.mail.onchange = hint; if (b) hint();
  }
  async function hireDialog(dept, { taskId, text = '' } = {}) {
    models = await deck.team('models').catch(() => models);
    const t = taskId && T.state.tasks.find((x) => x.id === taskId), d0 = dept || t?.dept || T.state.depts[0].id;
    const proj = (id) => { const seen = new Set(), l = (id === ALL.id ? T.state.depts : upOf(id)).flatMap((d) => d.projects || []).filter((p) => !seen.has(p.path) && seen.add(p.path)); return `${id === ALL.id ? '<option value="">Gemeinsamer Ordner</option>' : ''}${l.map((p) => `<option value="${esc(p.path)}">${esc(p.name)}</option>`).join('')}<option value="*">Anderer Ordner …</option>`; };
    const f = modal(`${mHead(t ? 'Neue Kraft für diese Aufgabe' : 'Neue Kraft einstellen')}${t ? `<blockquote>${esc(t.title)}</blockquote>` : swapSeg('ki', d0)}
      <div class="grid2"><label>Abteilung<select name="dept">${homeOpts(d0)}</select></label><label>Hauptprojekt<select name="proj">${proj(d0)}</select></label></div>
      <label class="own" hidden>Ordner<span><input name="cwd" placeholder="~/projects/…"><button type="button" class="ib" data-a="pick" title="Ordner auswählen">${ic('search')}</button></span></label>
      ${micField(t ? 'Zusätzliche Hinweise (freiwillig)' : 'Was ist zu tun? Leer lassen: Die Kraft steht dann auf Abruf bereit und braucht keinen Speicher.', text)}
      <details class="pp-d"><summary>Für weitere Projekte zuständig</summary><div class="pp"></div></details>
      <label>Aufgabe in wenigen Worten (steht auf der Karte)<input name="duty" maxlength="110" placeholder="zum Beispiel: Marketing und Vertrieb"></label>
      <label>Feste Zuständigkeit ausführlich (freiwillig)<input name="role" maxlength="1000" placeholder="zum Beispiel: Fachkraft für unsere Buchhaltung"></label>
      <div class="grid2"><label>Name<input name="name" placeholder="wird vergeben" maxlength="24"></label><label>Modell<select name="model">${modelOpts()}</select></label></div>${voiceField('neu', '', null, 'Standard der Abteilung')}
      <footer>${t ? '' : `<button type="button" class="left" data-staff="1" title="Legt für jedes Projekt der gewählten Abteilung jemanden an, der erst beim ersten Auftrag startet">Für jedes Projekt eine Kraft</button>`}<button type="button" data-a="modal-x">Abbrechen</button><button class="pri">Loslegen</button></footer>`, {
      onClick: async (e) => { if (e.target.closest('[data-swap=mensch]')) return personDialog(d0); if (e.target.closest('[data-swap=deck]')) return connectDialog({ dept: d0, hire: true }); if (e.target.closest('[data-staff]')) { const r = await call('staff-projects', { dept: f.dept.value }); if (r.ok) { closeModal(); flash(`Auf Abruf bereit: ${r.names.join(', ')}`); } return; } if (e.target.closest('[data-a=pick]')) { const p = await deck.teamPickFolder(); if (p) f.cwd.value = p; } },
      onSubmit: async () => { const cwd = f.proj.value === '*' ? f.cwd.value : f.proj.value; if (!cwd.trim() && (f.dept.value !== ALL.id || f.proj.value === '*')) { flash('Bitte einen Ordner angeben'); return false; } const r = await hire({ dept: f.dept.value, cwd, also: $('.pp', f)._get?.() || [], text: f.text.value, model: f.model.value, name: f.name_.value, role: f.elements.role.value, duty: f.elements.duty.value, taskId, voice: f.elements.voice?.value || null }); if (r.error) { flash(r.error); return false; } },
    });
    f.name_ = f.elements.namedItem('name'); projPick(f);
    const own = () => { $('.own', f).hidden = f.proj.value !== '*'; const all = $('[data-staff]', f); if (all) all.hidden = f.dept.value === ALL.id; }; own();
    f.dept.onchange = () => { f.proj.innerHTML = proj(f.dept.value); own(); }; f.proj.onchange = own;
  }
  async function hire(o) {
    const r = await deck.team('hire', o); if (r.error || r.standby) return r;
    const id = await newTerminal({ cwd: r.cwd, cmd: r.cmd });
    await deck.team('bind', { token: r.token, ptyId: panes.get(id)?.ptyId });
    setFocus(null); return r;
  }
  const contactFields = (h = {}) => `<div class="grid2"><label>E-Mail<input name="mail" type="email" value="${esc(h.mail || '')}" placeholder="name@firma.de" maxlength="120"></label><label>Telefon<input name="phone" type="tel" value="${esc(h.phone || '')}" placeholder="+49 …" maxlength="25"></label></div><label class="chk"><input type="checkbox" name="auto"${h.auto ? ' checked' : ''}><span>${h.deck ? 'Aufträge von Agenten und fertige Ergebnisse sofort hinüberschicken, ohne dass ich sie vorher ansehe' : 'Neue Aufträge sofort per E-Mail schicken, auch wenn sie von einem Agenten kommen'}</span></label>`;
  const swapSeg = (on, dept) => `<div class="seg"><button type="button" class="${on === 'ki' ? 'on' : ''}" data-swap="ki" data-dept="${esc(dept)}">KI-Kraft</button><button type="button" class="${on === 'mensch' ? 'on' : ''}" data-swap="mensch" data-dept="${esc(dept)}">Mensch</button><button type="button" class="${on === 'deck' ? 'on' : ''}" data-swap="deck" data-dept="${esc(dept)}">Anderes TARVI</button></div>`;
  function personDialog(dept) {
    modal(`${mHead('Einen Menschen aufnehmen')}${swapSeg('mensch', dept || '')}<div class="grid2"><label>Name<input name="nm" maxlength="24" placeholder="zum Beispiel Petra"></label><label>Abteilung<select name="dept">${homeOpts(dept || T.state.depts[0].id)}</select></label></div>${contactFields()}
      <label>Zuständigkeit (freiwillig)<input name="role" maxlength="1000" placeholder="zum Beispiel: Buchhaltung und Rechnungen"></label><p class="hint">Bekommt Aufträge und Übergaben wie alle anderen. Geantwortet wird auf einer eigenen Seite, per E-Mail oder am Telefon.</p><footer><button type="button" data-a="modal-x">Abbrechen</button><button class="pri">Aufnehmen</button></footer>`, { focus: '[name=nm]',
      onClick: (e) => { if (e.target.closest('[data-swap=ki]')) hireDialog(dept); else if (e.target.closest('[data-swap=deck]')) connectDialog({ dept, hire: true }); },
      onSubmit: async (f) => { const g = (n) => f.elements.namedItem(n), r = await call('person-add', { name: g('nm').value, dept: g('dept').value, mail: g('mail').value, phone: g('phone').value, auto: g('auto').checked, role: g('role').value }); if (!r.ok) return false; select(r.key); } });
  }
  // Mit dem TARVI eines anderen Menschen verbinden: einladen oder Code einfügen
  function connectDialog({ dept, hire, mode, got, key } = {}) {
    const K = T.state.links, free = humans().filter((x) => !x.human.deck); mode ||= K.can ? 'new' : 'join'; dept ||= T.state.depts[0].id;
    const name = K.me || me(), who = `<div class="grid2"><label>Dein Name, so sieht dich die andere Seite<input name="me" value="${esc(name)}" maxlength="40" placeholder="Vor- und Nachname"></label><label>Abteilung<select name="dept">${homeOpts(dept)}</select></label></div>${free.length ? `<label>Wer ist das?<select name="who"><option value="">Neu in deinem Team</option>${free.map((x) => `<option value="${esc(x.key)}"${x.key === key ? ' selected' : ''}>${esc(x.name)}, schon im Team</option>`).join('')}</select></label>` : ''}`;
    const row = (x) => `<div class="ln${x.on ? ' on' : ''}"><i></i><div><b>${esc(x.key ? x.name : x.ask ? x.ask.name : x.host ? 'Einladung' : 'Anfrage')}</b><em>${x.ask ? 'Möchte sich verbinden. Nimm nur an, wen du selbst eingeladen hast.' : x.key ? (x.on ? 'Verbunden, gerade da' : 'Verbunden, gerade nicht da. Geschicktes kommt an, sobald das andere TARVI läuft.') : x.host ? 'Wartet, bis die andere Person deinen Code eingibt' : 'Wartet, bis die andere Person dich annimmt'}</em></div>${x.ask ? `<span class="yn"><button type="button" data-no="${x.id}" data-mid="${esc(x.ask.mid)}">Ablehnen</button><button type="button" class="pri yes" data-ok="${x.id}" data-mid="${esc(x.ask.mid)}">Annehmen</button></span>` : `${x.host && !x.key && !got ? `<button type="button" data-code="${x.id}">Code kopieren</button>` : ''}<button type="button" data-end="${x.id}">${x.key ? 'Trennen' : 'Zurückziehen'}</button>`}</div>`;
    const rows = () => { const l = T.state.links.list.filter((x) => !x.gone), wait = l.filter((x) => !x.key).sort((a, b) => !!b.ask - !!a.ask), h = [...wait, ...l.filter((x) => x.key)].map(row).join(''); return h ? `<div class="lns cx-l">${h}</div>` : ''; };
    const f = modal(`${mHead(hire ? 'Neue Kraft einstellen' : 'Mit anderem TARVI verbinden')}${hire ? swapSeg('deck', dept) : ''}<p class="hint">Der andere Mensch steht dann in deinem Team und du in seinem. Ihr gebt euch Aufträge, Rückfragen und Ergebnisse direkt weiter, Ende-zu-Ende verschlüsselt. Eure Agenten, Gespräche und Dateien sieht die andere Seite nicht.</p>
      <div class="cx-r">${rows()}</div>${T.state.links.list.some((x) => x.key) ? `<label class="chk"><input type="checkbox" name="pres"${T.state.settings.presence === false ? '' : ' checked'}><span>Verbundene sehen, ob ich am Rechner bin und wie viele Agenten arbeiten</span></label>` : ''}
      ${got ? `<div class="cx-got"><label>Dein Einladungs-Code<textarea readonly rows="3" name="code">${esc(got)}</textarea></label><p class="hint">Der Code liegt schon in der Zwischenablage. Schick ihn der anderen Person. Sie öffnet in ihrem TARVI „Verbinden“ und fügt ihn ein. Danach fragt dich TARVI, ob du sie annimmst.</p></div><footer><button type="button" data-cp="1">${ic('copy')}Code kopieren</button><button type="button" class="pri" data-a="modal-x">Fertig</button></footer>`
      : `<div class="seg cx-m"><button type="button" class="${mode === 'new' ? 'on' : ''}" data-mode="new">Jemanden einladen</button><button type="button" class="${mode === 'join' ? 'on' : ''}" data-mode="join">Ich habe einen Code</button></div>
      ${mode === 'new' && !K.can ? '<p class="hint">Einladen kann, wer unter „Meeting“ einen Raum-Server eingetragen hat. Ohne eigenen Server lässt du dir einfach einen Code von der anderen Seite geben.</p><footer><button type="button" data-a="modal-x">Schließen</button></footer>' : `${mode === 'join' ? '<label>Code der anderen Person<textarea name="code" rows="3" spellcheck="false" placeholder="termdeck:…"></textarea></label>' : ''}${who}<footer><button type="button" data-a="modal-x">Abbrechen</button><button class="pri">${mode === 'join' ? 'Verbinden' : 'Einladung erstellen'}</button></footer>`}`}`, { focus: got ? '.pri' : mode === 'join' ? '[name=code]' : '[name=me]',
      onClick: async (e) => {
        const b = e.target.closest('button'); if (!b) return; const s = b.dataset, again = (o) => connectDialog({ dept: f.elements.dept?.value || dept, hire, mode, ...o }); if (s.swap === 'ki') return hireDialog(dept); if (s.swap === 'mensch') return personDialog(dept); if (s.mode) return again({ mode: s.mode });
        if (s.cp) { deck.clipWrite(got); return flash('Code kopiert.'); } if (s.code) { const r = await call('link-code', { id: s.code }); if (r.ok) { deck.clipWrite(r.code); again({ got: r.code }); } return; }
        if (s.end) { if (!b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = 'Wirklich?'; return; } b.disabled = true; await call('link-end', { id: s.end }); setTimeout(() => f.isConnected && again(), 250); return; }
        if (s.ok || s.no) { b.disabled = true; const r = await call('link-admit', { id: s.ok || s.no, mid: s.mid, no: !!s.no }); if (r.ok && s.ok) { closeModal(); return select(r.key); } setTimeout(() => f.isConnected && again(), 250); }
      },
      onSubmit: async () => {
        if (got) return true; const g = (n) => f.elements.namedItem(n)?.value.trim() || '', b = $('footer .pri', f), o = { me: g('me'), dept: g('dept'), key: g('who') || null }; b.disabled = true; const r = await call(mode === 'join' ? 'link-join' : 'link-new', { ...o, code: g('code') }); b.disabled = false; if (!r.ok) return false;
        if (mode === 'join') { flash('Anfrage ist geschickt. Sobald die andere Person dich annimmt, steht sie in deinem Team.'); return true; } deck.clipWrite(r.code); setTimeout(() => connectDialog({ dept, hire, got: r.code }), 0); return true;
      } }); f.classList.add('cx'); f.addEventListener('change', (e) => { if (e.target.name === 'pres') call('presence', { on: e.target.checked }); }); let seen = rows(); f._fresh = () => { const h = rows(); if (h !== seen) { seen = h; $('.cx-r', f).innerHTML = h; } }; return f; // Kommt eine Anfrage bei offenem Fenster, steht sie sofort da; Getipptes bleibt
  }
  // Fertiges Ergebnis einer Kraft an ein verbundenes TARVI schicken, auf Wunsch mit Dateien
  async function shareDialog(from, to) {
    const l = humans().filter((x) => x.human.deck); if (!l.length) return connectDialog(); const d = from ? await call('share-from', { key: from }) : { ok: true, text: '', title: '', project: '' }; if (!d.ok) return; const files = [];
    const f = modal(`${mHead(from ? `Ergebnis von ${esc(d.name)} schicken` : 'Ergebnis schicken')}<label>An<select name="to">${l.map((x) => `<option value="${esc(x.key)}"${x.key === to ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label><label>Worum geht es?<input name="title" value="${esc(d.title)}" maxlength="200"></label><label>Text<textarea name="text" rows="9">${esc(d.text)}</textarea></label><div class="chips cx-f"></div><button type="button" class="lnk" data-add="1">Datei dazulegen</button>
      <p class="hint">Lies es vorher durch: Patientendaten, Zugangsdaten und Internes gehören nicht hinein. Es kommt drüben als Ergebnis an und startet dort nichts.</p><p class="hd-w"></p><footer><button type="button" data-a="modal-x">Abbrechen</button><button class="pri">Senden</button></footer>`, { focus: '[name=title]',
      onClick: (e) => { const b = e.target.closest('button'); if (b?.dataset.add) { const i = Object.assign(document.createElement('input'), { type: 'file', multiple: true }); i.onchange = async () => { for (const p of await droppedPaths({ files: [...i.files], getData: () => '' })) if (!files.includes(p)) files.push(p); chips(); }; i.click(); } if (b?.dataset.fx) { files.splice(+b.dataset.fx, 1); chips(); } },
      onSubmit: async () => { const g = (n) => f.elements.namedItem(n).value, k = JSON.stringify([g('to'), g('title'), g('text')]), b = $('footer .pri', f); b.disabled = true; const r = await deck.team('share-send', { key: g('to'), title: g('title'), text: g('text'), by: d.name || '', project: d.project, files, me: T.state.links.me, checked: f._risk === k }); b.disabled = false;
        if (r.risk) { f._risk = k; put($('.hd-w', f), `<b class="unsent">Noch nicht verschickt: Der Text enthält vielleicht ${esc(r.risk.join(' und '))}. Ändere ihn, oder klick noch einmal, wenn alles so stimmt.</b>`); return false; } if (r.error) { put($('.hd-w', f), `<b class="unsent">${esc(r.error)}</b>`); return false; } flash(`Ist bei ${r.name}.`); } });
    const chips = () => put($('.cx-f', f), files.map((p, i) => `<span class="fc">${esc(p.split('/').pop())}<button type="button" class="ib" data-fx="${i}" title="Weglassen">${ic('x')}</button></span>`).join('')); f.classList.add('wide'); f._files = (x) => { files.push(...x); chips(); }; return f;
  }
  function portalDialog() {
    const P = T.state.portal;
    modal(`${mHead('Antwortseite für Menschen')}<p>Jeder Mensch im Team bekommt einen eigenen, geheimen Link. Dort stehen nur die eigenen Aufträge, dort lassen sich Ergebnis, Rückfrage und Dateien eintragen. Ein Konto ist nicht nötig.</p>
      <label class="chk"><input type="checkbox" name="on"${P.on ? ' checked' : ''}><span>Antwortseite einschalten</span></label>${P.on ? `<p class="hint">Läuft unter ${esc(P.local)}.</p>` : ''}
      <label>Adresse von außen (freiwillig)<input name="url" value="${esc(P.url)}" placeholder="https://aufgaben.example.de"></label>
      <p class="hint">Ohne Adresse von außen ist die Seite in deinem eigenen Netz erreichbar, unterwegs über dein VPN. Die Verbindung ist dort nicht verschlüsselt. Für andere Orte braucht es einen verschlüsselten Zugang über einen eigenen Server, dessen Adresse hier hineinkommt. Solange TARVI geschlossen ist, ist auch die Seite nicht erreichbar.</p>
      <footer><button type="button" data-a="modal-x">Abbrechen</button><button class="pri">Speichern</button></footer>`, { focus: '[name=on]', onSubmit: async (f) => { const r = await call('portal-set', { on: f.elements.on.checked, url: f.elements.url.value }); return !!r.ok; } });
  }
  async function mailDialog(key, id) {
    const m = await call('person-draft', { key, id }); if (!m.ok) return; if (!T.state.portal.mail) return flash('Der E-Mail-Versand ist noch nicht eingerichtet. Das geht in den Meeting-Einstellungen.');
    modal(`${mHead('Per E-Mail senden')}<p class="hint">An ${esc(m.to)}</p><label>Betreff<input name="subject" value="${esc(m.subject)}" maxlength="160"></label><textarea name="text" rows="11">${esc(m.text)}</textarea><footer><button type="button" data-a="modal-x">Abbrechen</button><button class="pri">Senden</button></footer>`, { focus: '.pri', onSubmit: async (f) => { const r = await call('person-mail', { key, id, subject: f.elements.subject.value, text: f.elements.text.value }); if (!r.ok) return false; flash('E-Mail ist verschickt'); } });
  }
  async function loadPersonMeetings(key) { (T.pmt ||= {})[key] = []; const l = await deck.team('point-meeting', { key }); T.pmt[key] = Array.isArray(l) ? l : []; if (T.pmt[key].length || T.sel === key) drawSide(); }
  // --- Übergabe an Menschen ---
  const humans = () => T.state.agents.filter((x) => x.human);
  async function pointDialog({ to, from, id } = {}) {
    const old = id && agent(to)?.human.items.find((x) => x.id === id), l = humans(); if (!l.length) return flash('Nimm zuerst einen Menschen ins Team auf, zum Beispiel über „Neue Kraft“ und dann „Mensch“.');
    const src = from ? await call('point-from', { key: from }) : null; if (src && !src.ok) return; const list = old ? await call('hand-list', { key: to }) : null, full = list?.rows?.find((x) => x.id === id);
    modal(`${mHead(old ? 'Offenen Punkt bearbeiten' : 'Offener Punkt')}${old ? '' : `<label>Für<select name="to">${l.map((x) => `<option value="${esc(x.key)}"${x.key === to ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>`}${micField('Was ist zu tun?', full?.text || '')}<label>Bisheriger Stand (freiwillig)<textarea name="state" rows="4" placeholder="Was ist schon fertig, was fehlt noch?">${esc(full?.state ?? src?.state ?? '')}</textarea></label>${src ? `<p class="hint">${esc([src.project && `Projekt ${src.project}`, src.branch && `Branch ${src.branch}`].filter(Boolean).join(' · '))}${src.warn ? ` <b class="unsent">${esc(src.warn)}</b>` : ''}</p>` : ''}<p class="hint">Der Punkt wird nur gesammelt. Verschickt wird erst mit der Übergabe.</p><footer><button type="button" data-a="modal-x">Abbrechen</button><button class="pri">Merken</button></footer>`,
      { onSubmit: async (f) => { const g = (n) => f.elements.namedItem(n)?.value, r = old ? await call('point-set', { key: to, id, text: f.text.value, state: g('state') }) : await call('point-add', { to: g('to'), text: f.text.value, state: g('state'), from }); if (r.ok) flash(old ? 'Gespeichert' : `Für ${r.name} gemerkt`); return !!r.ok; } });
  }
  const HK = { punkt: 'Offene Punkte', auskunft: 'Deine Antworten auf Rückfragen', frage: 'Deine Rückfragen', fertig: 'Erledigtes zurückmelden', nein: 'Absagen' };
  // Durchsehen und abschicken. Jeder Punkt bleibt bis zuletzt änderbar; E-Mail und Datei entstehen erst aus dem, was hier steht
  async function handDialog(key) {
    const d = await call('hand-list', { key }); if (!d.ok) return; if (!d.rows.length) return flash(`Für ${d.name} liegt nichts zum Abschicken bereit.`);
    const own = (d.deck && T.state.links.me) || me() || d.me, canMail = !d.deck && d.mail && d.to, warn = (l) => (l.length ? `<b class="unsent">Bitte prüfen: Hier stehen vielleicht ${esc(l.join(' und '))}.</b>` : '');
    const row = (x) => `<div class="hd" data-k="${esc(x.k)}"><input type="checkbox" checked aria-label="Mitschicken"><div>${x.title ? `<b>${esc(cut(x.title, 200))}</b>` : ''}<textarea data-f="text" rows="1" aria-label="Text">${esc(x.text)}</textarea>${x.kind === 'punkt' ? `<textarea data-f="state" rows="1" aria-label="Bisheriger Stand" placeholder="Bisheriger Stand (freiwillig)">${esc(x.state)}</textarea>` : ''}<p class="hint">${esc([x.project, x.branch && `Branch ${x.branch}`, x.source].filter(Boolean).join(' · '))}${x.git ? ` <b class="unsent">${esc(x.git)}</b>` : ''} ${warn(x.risk)}</p></div></div>`;
    const f = modal(`${mHead(`Übergabe an ${esc(d.name)}`)}<div class="hd-l">${Object.keys(HK).map((k) => { const l = d.rows.filter((x) => x.kind === k); return l.length ? `<h3>${HK[k]}</h3>${l.map(row).join('')}` : ''; }).join('')}</div><label>Nachricht dazu (freiwillig)<textarea name="note" rows="2" placeholder="Zum Beispiel: Das Wichtigste ist Punkt 2."></textarea></label><label>Dein Name<input name="me" value="${esc(own)}" maxlength="24"></label>
      <p class="hint">${d.deck ? `Geht direkt an das TARVI von ${esc(d.name)}.` : canMail ? `Geht als eine E-Mail an ${esc(d.to)}, mit Übergabe-Datei im Anhang.` : `${d.mail ? `Für ${esc(d.name)} ist keine E-Mail-Adresse hinterlegt.` : 'Der E-Mail-Versand ist in TARVI noch nicht eingerichtet.'} Dein Mailprogramm öffnet sich mit dem fertigen Text, die Übergabe-Datei hängst du selbst an.`} Bitte lies alles durch: Patientendaten und Zugangsdaten gehören nicht hinein.</p><p class="hd-w"></p>
      <footer><button type="button" data-a="modal-x">Abbrechen</button>${canMail ? '<button type="submit" value="file">Im Mailprogramm öffnen</button>' : ''}<button class="pri" type="submit" value="${d.deck ? 'deck' : canMail ? 'mail' : 'file'}">${d.deck || canMail ? 'Jetzt senden' : 'Im Mailprogramm öffnen'}</button></footer>`, { focus: '.pri', onSubmit: async (f) => {
        const rows = [...f.querySelectorAll('.hd')].filter((x) => $('input', x).checked).map((x) => ({ k: x.dataset.k, ...Object.fromEntries([...x.querySelectorAll('[data-f]')].map((y) => [y.dataset.f, y.value])) }));
        const r = await deck.team('hand-send', { key, rows, note: f.elements.note.value, me: f.elements.namedItem('me').value, how: f._how, checked: !!f._risk && f._risk === JSON.stringify(rows) + f.elements.note.value });
        if (r.risk) { f._risk = JSON.stringify(rows) + f.elements.note.value; put($('.hd-w', f), `<b class="unsent">Noch nicht verschickt: Der Text enthält vielleicht ${esc(r.risk.join(' und '))}. Ändere ihn, oder klick noch einmal, wenn alles so stimmt.</b>`); return false; }
        if (r.error) { put($('.hd-w', f), `<b class="unsent">${esc(r.error)}</b>`); return false; } flash(r.how === 'TermDeck' ? `Ist an ${d.name} geschickt.` : r.how === 'E-Mail' ? `Übergabe an ${d.name} ist verschickt` : 'Dein Mailprogramm öffnet sich. Häng die Übergabe-Datei aus dem geöffneten Ordner an.');
      } });
    f.classList.add('wide'); f._how = d.deck ? 'deck' : canMail ? 'mail' : 'file'; f.addEventListener('submit', (e) => { if (e.submitter?.value) f._how = e.submitter.value; }, true); f.querySelectorAll('textarea').forEach(grow);
  }
  const isHand = (p) => /\.termdeck$/i.test(p);
  async function takeDialog(file, key) {
    const j = await call('hand-read', { path: file, key }); if (!j.ok) return; const fresh = j.points.filter((x) => !x.known), li = (t, l) => (l.length ? `<h3>${t}</h3>${l.join('')}` : ''), KIND = { fertig: 'Erledigt', nein: 'Absage', frage: 'Rückfrage' };
    const back = [...j.answers.filter((x) => x.title).map((x) => `<div class="hd"><i></i><div><b>${esc(x.title)}</b><p><b>${KIND[x.kind]}:</b> ${esc(cut(x.text, 500))}</p>${x.open ? '' : '<p class="hint">Dieser Punkt ist bei dir schon abgeschlossen.</p>'}</div></div>`), ...j.replies.filter((x) => x.title).map((x) => `<div class="hd"><i></i><div><b>${esc(x.title)}</b><p><b>Antwort:</b> ${esc(cut(x.text, 500))}</p></div></div>`)], lost = j.answers.length + j.replies.length - back.length;
    const f = modal(`${mHead(`Übergabe von ${esc(j.from.name)}`)}<label>Gehört zu<select name="who">${humans().map((x) => `<option value="${esc(x.key)}"${x.key === j.key ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}<option value=""${j.key ? '' : ' selected'}>Neu ins Team: ${esc(j.from.name)}</option></select></label><div class="hd-l">${li('Offene Punkte für dich', fresh.map((x) => `<div class="hd" data-id="${esc(x.id)}"><input type="checkbox" checked aria-label="Übernehmen"><div><b>${esc(cut(x.text, 700))}</b>${x.state ? `<p>${esc(cut(x.state, 700))}</p>` : ''}<p class="hint">${esc([x.project, x.branch && `Branch ${x.branch}`, x.source].filter(Boolean).join(' · '))}</p></div></div>`))}${li('Rückmeldungen zu deinen Punkten', back)}</div>${j.points.length - fresh.length ? `<p class="hint">${j.points.length - fresh.length} Punkte hattest du schon übernommen.</p>` : ''}${lost ? `<p class="hint">${lost} Rückmeldungen gehören zu keinem deiner Punkte bei dieser Person.</p>` : ''}
      <p class="hint">Die Punkte kommen auf deine Aufgabenliste. Kein Agent fängt damit an, bevor du sie jemandem gibst.</p><footer><button type="button" data-a="modal-x">Abbrechen</button><button class="pri">Übernehmen</button></footer>`, { focus: '.pri', onSubmit: async (f) => {
        let k = f.elements.who.value; if (!k) { const r = await call('person-add', { name: j.from.name, mail: j.from.mail, auto: false }); if (!r.ok) return false; k = r.key; }
        const r = await call('hand-take', { path: file, key: k, ids: [...f.querySelectorAll('.hd[data-id]')].filter((x) => $('input', x).checked).map((x) => x.dataset.id) }); if (!r.ok) return false; const n = r.answers + r.replies;
        flash([r.points && `${r.points} ${r.points === 1 ? 'Punkt' : 'Punkte'} übernommen`, n && `${n} ${n === 1 ? 'Rückmeldung' : 'Rückmeldungen'} eingetragen`].filter(Boolean).join(', ') || 'Nichts Neues in dieser Datei'); select(k);
      } }); f.classList.add('wide');
  }
  const handPick = Object.assign(document.createElement('input'), { type: 'file', accept: '.termdeck', hidden: true }); root.append(handPick);
  handPick.onchange = async () => { const l = await droppedPaths({ files: [...handPick.files], getData: () => '' }); handPick.value = ''; if (l[0]) takeDialog(l[0], handPick._key); };
  function answerDialog(a, id) {
    modal(`${mHead(`Antwort von ${esc(a.name)} eintragen`)}<blockquote>${esc(cut(a.human.items.find((x) => x.id === id)?.text, 300))}</blockquote>${micField('Was wurde geantwortet, zum Beispiel am Telefon oder per E-Mail?')}<label>Das ist<select name="kind"><option value="fertig">das Ergebnis</option><option value="nein">eine Absage</option></select></label><p class="hint">Zählt wie jedes Ergebnis: Geplante Übergaben laufen damit weiter.</p><footer><button type="button" data-a="modal-x">Abbrechen</button><button class="pri">Eintragen</button></footer>`, { onSubmit: async (f) => !!(await call('person-answer', { key: a.key, id, text: f.text.value, kind: f.elements.kind.value })).ok });
  }
  // ---------- Modell ----------
  const modelName = (id) => (!id ? 'Standardmodell' : MODELS.find((m) => m[0] === id)?.[1] || models.codex.find((m) => 'codex:' + m.id === id)?.name || (id === 'codex' ? 'Standard von Codex' : shortModel(id.replace(/^(codex|open|prog):/, ''))));
  // Auswahl mit dem jetzigen Modell; ein unbekanntes bleibt sichtbar statt still zu verschwinden
  function modelSelect(sel, cur, noProg) { sel.innerHTML = modelOpts(); if (noProg) for (const o of [...sel.options]) if (/^prog:/.test(o.value)) o.remove(); sel.querySelectorAll('optgroup').forEach((g) => { if (!g.children.length) g.remove(); }); const base = String(cur || '').replace(/\[.*$/, ''), hit = [...sel.options].find((o) => o.value === cur || o.value === base); if (hit) sel.value = hit.value; else sel.prepend(new Option(`Jetzt: ${modelName(cur)}`, cur, true, true)); sel._was = sel.value; }
  const loadModels = async () => { models = await deck.team('models').catch(() => models); };
  async function changeModel(a, model) {
    const r = await call('model-set', { key: a.key, model }); if (!r.ok) return false;
    if (r.start) { const h = await hire(r.start); if (h.error) { flash(h.error); return false; } flash(`${a.name} macht mit ${modelName(model)} weiter und bekommt die Vorgeschichte.`); return true; }
    if (!r.same) flash(r.later ? `${a.name} wechselt zu ${modelName(model)}, sobald die laufende Arbeit fertig ist.` : `${a.name} arbeitet jetzt mit ${modelName(model)}.`); if (r.key && T.sel === a.key) select(r.key); return true;
  }
  async function zentraleDialog() {
    await loadModels(); const f = modal(`${mHead(`${esc(zn() || 'Zentrale')} einstellen`)}<label>Name<input name="nm" value="${esc(zn())}" maxlength="24" placeholder="Zentrale"></label><p class="hint">Danach kannst du sie mit ihrem Namen ansprechen. Kurze, eindeutige Namen versteht die Spracherkennung am besten.</p><div class="grid2"><label>Dein Name<input name="me" value="${esc(T.state.settings.me || '')}" maxlength="40" placeholder="zum Beispiel Robin"></label><label>Deine Anrede<input name="hail" value="${esc(hail())}" maxlength="40" placeholder="ohne Anrede"></label></div><p class="hint">Mit der Anrede beginnt ein neues Gespräch, damit du weißt, dass du gemeint bist. Danach sprechen alle normal mit dir und kennen deinen Namen. Leer lassen, wenn du keine Anrede möchtest.</p><label>Deine Telefonnummer für Anrufe an dich<input name="mephone" type="tel" autocomplete="off" value="${esc(T.state.settings.mePhone || '')}" maxlength="30" placeholder="zum Beispiel 0171 2345678"></label><p class="hint">Wer im Team telefonieren darf, ruft dich unter dieser Nummer sofort an, zum Beispiel wenn eine Aufgabe fertig ist, auch nachts und höchstens zehnmal in 24 Stunden. Alle anderen Anrufe gibst du weiter einzeln frei. Leer lassen, wenn du das nicht möchtest.</p><label>Modell<select name="model"></select></label><p class="hint">Denkt mit diesem Modell und verteilt die Arbeit. Lokale Modelle und OpenAI antworten meist etwas später, weil jede Nachricht einzeln läuft.</p>${voiceField('zentrale', '', T.state.settings.voice, '')}<footer><button type="button" class="left" data-a="links">Anschlüsse</button><button type="button" class="left" data-a="live-opt">Live-Gespräch</button><button type="button" data-a="modal-x">Abbrechen</button><button class="pri">Speichern</button></footer>`, { focus: '[name=nm]', onSubmit: async (f) => {
      const g = (n) => f.elements.namedItem(n); if (g('nm').value.trim() !== zn() && !(await call('name-zentrale', { name: g('nm').value })).ok) return false; if ((g('hail').value.trim() !== hail() || g('me').value.trim() !== (T.state.settings.me || '') || g('mephone').value.trim() !== (T.state.settings.mePhone || '')) && !(await call('hail-set', { hail: g('hail').value, me: g('me').value, phone: g('mephone').value })).ok) return false; const v = g('voice'); if (v && v.value !== (T.state.settings.voice || '') && (await call('voice-set', { kind: 'zentrale', id: '', voice: v.value || null })).error) return false;
      if (g('model').value !== g('model')._was) { if (!(await call('zentrale-model', { model: g('model').value })).ok) return false; flash(`${die()} denkt jetzt mit ${modelName(g('model').value)}.`); } } });
    modelSelect(f.elements.namedItem('model'), T.state.zmodel || '', true);
  }
  function assignDialog(id) {
    const t = T.state.tasks.find((x) => x.id === id); if (!t) return;
    const l = T.state.agents.filter(here).sort((a, b) => (b.dept === t.dept) - (a.dept === t.dept) || (a.state === 'working') - (b.state === 'working'));
    modal(`${mHead(t.status === 'review' ? 'Nacharbeit' : 'Aufgabe delegieren')}<blockquote>${esc(t.title)}</blockquote>${micField(t.status === 'review' ? 'Was fehlt noch oder soll anders sein?' : 'Zusätzliche Hinweise (freiwillig)')}
      <div class="pick">${l.map((a) => `<button type="button" data-to="${esc(a.key)}" style="--c:${deptOf(a.dept)?.color}">${face(a, a.state)}<span><b>${esc(a.name)}</b><em>${esc(cut(a.title, 48))}</em></span><i class="chip">${STATE[a.state]}</i></button>`).join('')}<button type="button" data-new>${ic('plus')}<span><b>Neue Kraft</b><em>startet frisch im passenden Projekt</em></span></button></div>`, {
      onSubmit: () => false,
      onClick: async (e, f) => { const b = e.target.closest('[data-to],[data-new]'); if (!b || f._busy) return; const text = f.text.value; if ('new' in b.dataset) { closeModal(); return hireDialog(t.dept, { taskId: id, text }); } f._busy = true; const r = await call('task-assign', { id, key: b.dataset.to, text }); f._busy = false; if (r.ok) closeModal(); },
    });
  }
  function deptDialog(id, parent) {
    const C = ['#4fd6be', '#7aa2f7', '#ff8f6b', '#e0a3ff', '#f2c14e', '#8bd450', '#ff7a9c'], used = T.state.depts.map((x) => x.color), up = parent && deptOf(parent);
    const d = deptOf(id) || { name: '', slogan: '', color: up?.color || C.find((c) => !used.includes(c)) || C[3], folders: [], keywords: [], projects: [], parent: parent || null, voice: null };
    const high = id ? 1 + Math.max(0, ...tree(id).map((x) => x.n + 1)) : 1, mains = tree().filter((x) => (!id || !inside(x.d.id, id)) && x.n + 1 + high <= LEVELS);
    modal(`${mHead(id ? `${d.parent ? 'Bereich' : 'Abteilung'} bearbeiten` : up ? `Neuer Bereich in ${esc(TeamIntent.deptPath(up, T.state.depts))}` : 'Neue Abteilung')}<div class="grid2"><label>Name<input name="nm" value="${esc(d.name)}" maxlength="40" placeholder="${up?.parent ? 'zum Beispiel ein Projekt' : up ? 'zum Beispiel Softwareentwicklung' : 'zum Beispiel Vertrieb'}"></label><label>Gehört zu<select name="parent"><option value="">Eigenständige Abteilung</option>${mains.map(({ d: x, n }) => `<option value="${esc(x.id)}"${x.id === d.parent ? ' selected' : ''}>${'\u2003'.repeat(n)}${esc(x.name)}</option>`).join('')}</select></label></div>${id ? '' : '<div class="sg"></div>'}${!id && !up ? '<button type="button" class="lnk pk-l" data-a="packs">Lieber eine fertige Abteilung aus einer Vorlage nehmen</button>' : ''}
      <label>Kurz beschrieben<input name="slogan" value="${esc(d.slogan)}" maxlength="60"></label>
      ${!id && !up ? '<label class="kids-f">Bereiche, je Zeile einer<textarea name="kids" rows="3" placeholder="zum Beispiel&#10;Softwareentwicklung&#10;Marketing"></textarea></label><p class="hint kids-f">In den Bereichen sitzen später die Kräfte. Weitere lassen sich jederzeit ergänzen.</p>' : ''}
      <fieldset class="colors"><legend>Farbe</legend>${[...new Set([d.color, ...C])].slice(0, 7).map((c) => `<label style="--c:${c}"><input type="radio" name="color" value="${c}"${c === d.color ? ' checked' : ''}><i></i></label>`).join('')}</fieldset>
      ${voiceField('dept', id, d.voice, id && d.voice ? '' : 'Automatisch wählen, möglichst unbenutzt')}
      ${id ? '' : `<label class="chk kids-f"><input type="checkbox" name="haus" checked><span>Eigenen Ordner für die Projekte anlegen, empfohlen</span></label>`}
      <label>Projekte, je Zeile „Name = Ordner“<textarea name="projects" rows="3">${esc((d.projects || []).map((p) => `${p.name} = ${p.path}`).join('\n'))}</textarea></label>
      <details><summary>Wie Sitzungen von selbst hierher finden</summary><label>Stichwörter im Titel<input name="keywords" value="${esc((d.keywords || []).join(', '))}"></label><label>Weitere Ordner<input name="folders" value="${esc((d.folders || []).join(', '))}"></label></details>
      <footer>${id ? `<button type="button" class="left" data-a="dept-x">Auflösen</button><button type="button" class="left" data-a="pack-save" data-id="${esc(id)}" title="Namen und Zuständigkeiten dieser Kräfte als eigene Vorlage behalten">Als Vorlage sichern</button>${upOf(id).length < LEVELS ? '<button type="button" class="left" data-a="dept-kid">Bereich darin anlegen</button>' : ''}` : ''}<button type="button" data-a="modal-x">Abbrechen</button><button class="pri">Speichern</button></footer>`, {
      focus: '[name=nm]',
      onClick: async (e) => { const g = e.target.closest('[data-sg]'), b = e.target.closest('[data-a]'); if (g) return pickName(g); if (b?.dataset.a === 'dept-kid') deptDialog(null, id); if (b?.dataset.a === 'dept-x') { if (!b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = 'Wirklich auflösen?'; return; } const r = await call('dept-del', { id }); if (r.ok) closeModal(); } },
      onSubmit: async (f) => { const projects = f.projects.value.split('\n').map((l) => { const i = l.indexOf('='); return i < 0 ? null : { name: l.slice(0, i).trim(), path: l.slice(i + 1).trim() }; }).filter(Boolean); const r = await call('dept-save', { dept: { id, name: f.nm.value, slogan: f.slogan.value, color: f.color.value, parent: f.parent.value || null, voice: f.elements.voice?.value || undefined, projects, keywords: f.keywords.value, folders: f.folders.value } }); if (!r.ok) return false; if (!id && !f.parent.value && f.elements.haus?.checked && !f.folders.value.trim()) { const o = await deck.team('ordner'), q = o?.ok && await call('ordner-set', { base: o.base, rows: [{ id: r.id, path: `${o.base.replace(/\/+$/, '')}/${f.nm.value.replace(/[/\\:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim()}` }] }); if (q?.ok && q.made.length) flash(`Ordner angelegt: ${q.made[0]}`); } if (!f.parent.value) for (const name of new Set((f.elements.kids?.value || '').split('\n').map((x) => x.trim().slice(0, 40)).filter(Boolean))) await call('dept-save', { dept: { name, color: f.color.value, parent: r.id } }); return true; },
    });
    const n = $('[name=nm]', E.modal); if (id) n.select(); const up_ = $('[name=parent]', E.modal), pr = $('[name=projects]', E.modal); let auto = '';
    // Vorschläge zum Antippen: Bereiche, die es anderswo schon gibt, und die Projekte der Abteilung. Ein Projekt bringt seinen Ordner mit
    const suggest = () => {
      const box = $('.sg', E.modal); if (!box) return; const p = up_.value, taken = new Set((p ? kidsOf(p) : topDepts()).map((x) => x.name.toLowerCase())), uniq = (l) => { const s = new Set(taken); return l.filter((x) => !s.has(x.name.toLowerCase()) && s.add(x.name.toLowerCase())); };
      const pj = p ? uniq(upOf(p).flatMap((x) => x.projects || [])) : [], nm = p ? uniq(T.state.depts.filter((x) => x.parent && !upOf(p).some((y) => y.name.toLowerCase() === x.name.toLowerCase()) && !pj.some((y) => y.name.toLowerCase() === x.name.toLowerCase()))) : [];
      const row = (t, l, f) => (l.length ? `<div><em>${t}</em>${l.map(f).join('')}</div>` : ''); const rows = [row('Schon woanders', nm, (x) => `<button type="button" data-sg="${esc(x.name)}">${esc(x.name)}</button>`), row('Aus deinen Projekten', pj, (x) => `<button type="button" data-sg="${esc(x.name)}" data-path="${esc(x.path)}" title="${esc(x.path)}">${esc(x.name)}</button>`)]; box.innerHTML = (deptOf(p)?.parent ? rows.reverse() : rows).join('');
    };
    function pickName(g) { n.value = g.dataset.sg; if (!pr.value.trim() || pr.value === auto) pr.value = auto = g.dataset.path ? `${g.dataset.sg} = ${g.dataset.path}` : ''; for (const x of E.modal.querySelectorAll('[data-sg]')) x.classList.toggle('on', x === g); n.focus(); }
    up_.onchange = () => { for (const x of E.modal.querySelectorAll('.kids-f')) x.hidden = !!up_.value; suggest(); }; suggest();
  }
  function lineDialog(title, ph, val, go) { modal(`${mHead(title)}${micField(ph, val)}<footer><button type="button" data-a="modal-x">Abbrechen</button><button class="pri">Senden</button></footer>`, { onSubmit: async (f) => { const v = f.text.value.trim(); return v ? go(v) : false; } }); }

  // ---------- Terminal einblenden (echte Kachel, nur vorübergehend umgehängt) ----------
  let termPane = null;
  function openTerm(ptyId) {
    const p = byPty.get(+ptyId);
    if (!p) return deck.focusWindowOf(+ptyId); // läuft in einem gelösten Fenster
    const a = T.state.agents.find((x) => x.ptyId === +ptyId);
    if (zoomedId) { zoomedId = null; render(); }
    termPane = p; put($('.tt-head', E.term), `${a ? face(a, a.state) + `<b>${esc(a.name)}</b><span>${esc(a.title)}</span>` : '<b>Terminal</b>'}<button data-a="to-tiles">Unter „Terminals“ zeigen</button><button class="ib" data-a="term-x" title="Schließen (Strg+Shift+E)">${ic('x')}</button>`);
    E.term.hidden = false; $('.tt-body', E.term).replaceChildren(p.el);
    requestAnimationFrame(() => { fitPane(p); focusedId = null; setFocus(p.id); });
    if (a) deck.team('seen', { key: a.key });
  }
  function closeTerm() { if (!termPane) return; termPane = null; E.term.hidden = true; $('.tt-body', E.term).replaceChildren(); render(); setFocus(null); if (T.startAgain && T.state?.first) { const k = T.startAgain; T.startAgain = null; clearInterval(T.startPoll); startDialog(k); } }
  E.term.addEventListener('mousedown', (e) => { if (e.target === E.term) closeTerm(); });
  // ---------- Brücke fürs Handy: dieselben Karten, dieselbe Zentrale, dieselben Knöpfe ----------
  const txtOf = (e) => (e?.textContent || '').replace(/\s+/g, ' ').trim(), NICHT = ['sel', 'term', 'tab', 'draft-ed', 'need-open', 'gate-yes', 'ki-claude', 'q-own'], SAGEN = ['q-reply', 'h-reply', 'old-reply'];
  function cardOf(x) {
    const box = document.createElement('div'); box.innerHTML = needCard(x, true); const n = box.firstElementChild, qa = $('.qa:not(.own)', n), bs = [...n.querySelectorAll('.nd-a button, .qa button')].filter((b) => !NICHT.includes(b.dataset.a) && !b.disabled);
    const st = qa && qaSt.get(qa.dataset.qa), h = $('.nd-h b', n), a = x.a;
    return { el: n, bs, j: { id: String(x.id), kind: x.kind, key: a?.key || '', who: a?.name || x.n?.name || x.h?.by || x.d?.by || '', title: txtOf(h), q: x.kind === 'wait' && qa ? '' : ($(':scope > p', n)?.textContent || '') + ((y) => (y ? `\n\n${y}` : ''))(x.kind === 'alt' ? x.q.near : x.kind === 'frage' ? a.question.near : '') + (a?.trouble?.gate && x.kind === 'stuck' ? `\n\n${[$('.nd-n', n)?.textContent, 'Das bestätigst du bitte am Rechner.'].filter(Boolean).join(' ')}` : ''), detail: cut($(':scope > pre', n)?.textContent || $('.qa pre', n)?.textContent || '', 3000), tabs: [...n.querySelectorAll('.qa-t span')].map((e) => [txtOf(e), e.className]), form: qa ? txtOf($('legend', qa)?.firstChild ? { textContent: $('legend', qa).firstChild.textContent } : null) : '', review: [...n.querySelectorAll('.qa dl dt')].map((e) => [txtOf(e), txtOf(e.nextElementSibling)]), error: txtOf($('.qa-e', n)), busy: !!st?.busy, free: !!$('[data-qi]', n), own: !!$('.qa.own', n) || undefined, other: st?.other || '', reply: SAGEN.some((k) => $(`[data-a=${k}]`, n)) || (!bs.length && !!a), acts: bs.map((b, i) => ({ i, a: b.dataset.a, label: b.dataset.a === 'stuck-off' ? 'Hinweis weglegen' : b.dataset.a === 'q-off' ? 'Nicht beantworten' : txtOf(b.querySelector('span')?.firstChild || (b.querySelector('i') ? b.firstChild : b)), sub: txtOf(b.querySelector('i')), pri: b.classList.contains('pri') || undefined, on: b.getAttribute('aria-checked') || undefined })).filter((y) => !SAGEN.includes(y.a)) } };
  }
  const stepsOf = (l) => l.map((s, i) => { const e = document.createElement('div'); e.innerHTML = stepRow(s, i); const sel = $('select', e), ta = $('textarea', e); return { i, icon: $('svg path', e)?.getAttribute('d') || '', label: `${txtOf($('.step div > span', e))}${sel ? ` ${sel.selectedOptions[0]?.textContent.split(',')[0] || ''}` : ''}`, text: ta ? ta.value : txtOf($('.step em', e)), edit: !!ta }; });
  const far = {
    desk() { if (!T.state) return null; return { cards: needList(true).filter((x) => x.kind !== 'steps').map((x) => cardOf(x).j), steps: T.steps ? { sig: sigOf(T.steps), go: goWord(), list: stepsOf(T.steps) } : null, busy: !!T.busy, live: T.busy ? T.live : '', thema: window.thema?.now.id, kerne: window.thema && Object.fromEntries(window.thema.LIST.map((t) => [t.id, window.thema.kern(t.id)])), chat: T.chat.slice(-40).map((m, i) => ({ who: m.who, t: m.t || 0, text: cut(m.text || '', 6000), other: m.other || undefined, files: m.files?.length ? m.files.map((f) => f.split('/').pop()) : undefined })) }; },
    async zentrale({ text, spoken, files = [], seen, sig, fresh }) {
      if (T.busy) return { error: `${die()} antwortet gerade noch.` }; const t0 = Date.now(), f = { spoken: !!spoken, seen: new Map(Object.entries(seen || {})), sig, fresh }, r = await ask(text, false, { files, far: f }); if (r?.verify) return { verify: true };
      const said = T.chat.filter((m) => m.who === 'z' && m.t >= t0).map((m) => m.text).join(' '); return { ok: true, text: said || f.said || '', go: r?.go, again: !!T.steps || /\?[“"\s]*$/.test(said) };
    },
    async karte({ id, i, label, text, fresh, steps, sig, edits, undo }) {
      if (undo) { const r = await call('ask-undo', { key: String(undo.key), at: +undo.at }); return r?.ok ? { ok: true, text: 'Die Frage ist wieder offen.' } : { error: r?.error || 'Das ging nicht.' }; } const t0 = Date.now();
      if (steps) { if (!T.steps || sigOf(T.steps) !== sig) return { error: 'Dieser Vorschlag ist nicht mehr aktuell.' }; if (steps === 'no') { T.steps = null; drawSide(); return { ok: true }; } if (steps === 'x') { T.steps.splice(+i, 1); if (!T.steps.length) T.steps = null; drawSide(); return { ok: true }; }
        const l = T.steps.map((s, k) => (typeof edits?.[k] === 'string' ? { ...s, [s.op === 'task' ? 'title' : 'text']: edits[k].slice(0, 8000) } : s)); if (!fresh && l.some(graveStep)) return { verify: true }; T.steps = l; return { ok: true, text: await runSteps() }; }
      const find = () => needList(true).find((x) => String(x.id) === id), x = find(), c = x && cardOf(x); if (!c) return { error: 'Das hat sich inzwischen erledigt.' }; let b = c.bs[+i]; const y = c.j.acts.find((z) => z.i === +i); if (typeof text === 'string' && $('.qa:not(.own)', c.el)) { const s = qaOf(x.a.waiting); s.other = text.slice(0, 2000); b = Object.assign(document.createElement('button')); b.dataset.a = 'qa-go'; b.dataset.key = x.a.key; } else if (typeof text === 'string' && $('.qa.own', c.el)) { if (!text.trim()) return { error: 'Bitte schreib zuerst eine Antwort.' }; const o = $('.qa.own', c.el).dataset; b = document.createElement('button'); Object.assign(b.dataset, { a: 'q-opt', key: o.key, at: o.at, say: text.slice(0, 2000) }); } else if (!b || y?.label !== label) return { error: 'Hier steht inzwischen etwas anderes. Bitte sieh noch einmal hin.' };
      const w = waitsNow().find((z) => z.key === c.j.key), act = b.dataset.a, no = b.dataset.n === 'esc' || (act === 'q-say' && b.dataset.n === '2') || (act === 'ask-old' && b.dataset.say !== 'Ja') || /-no$|-off$|-late$|^qa-(?:no|back)$/.test(act);
      if (!fresh && !no && (['draft-go', 'callp-go', 'trust'].includes(act) || (act === 'hold-go') || (act === 'ask-old' && grave({ key: x.a.key, text: x.q.text })) || (act === 'q-opt' && grave({ key: x.a.key, text: x.q?.text || x.a.question?.text || '' }, b.dataset.say)) || (['grant', 'q-say', 'qa-pick', 'qa-go'].includes(act) && w && grave(w, b.dataset.label || label || text)))) return { verify: true };
      const told = [], stop = heardFlash((t) => told.push(t)), h = Object.assign(document.createElement('div'), { hidden: true }); h.append(b); root.append(h); b.disabled = false; b.click(); const multi = act === 'qa-pick' && x.a?.waiting?.dlg?.multi; for (let k = 0; k < (multi ? 1 : 60) && !told.length && find(); k++) await new Promise((ok) => setTimeout(ok, 120)); stop(); setTimeout(() => h.remove(), 3000); return { ok: true, text: told[0] || '', undo: T.undo?.t >= t0 ? { key: T.undo.key, at: T.undo.at } : undefined };
    },
    async faces({ keys }) { const o = {}; for (const k of keys) { const a = agent(k); if (!a) continue; const l = a.look || {}, src = l.pic && (l.src || pics[l.pic]); if (l.pic && !src) { wantPic(l.pic); continue; } if (!src) { const e = document.createElement('div'); e.innerHTML = face(a, 'idle'); o[k] = { html: e.firstElementChild.innerHTML, cls: e.firstElementChild.className }; continue; } try { const im = new Image(); im.src = src; await im.decode(); const c = Object.assign(document.createElement('canvas'), { width: 160, height: 160 }), z = Math.min(im.width, im.height); c.getContext('2d').drawImage(im, (im.width - z) / 2, (im.height - z) / 2, z, z, 0, 0, 160, 160); o[k] = { img: c.toDataURL('image/jpeg', 0.84) }; } catch {} } return { ok: true, faces: o }; },
    hire: async (o) => { const r = await hire(o); return r.error ? r : { ok: true, name: r.name, key: r.key }; }, fix: async ({ text }) => ({ text: fix(text) }),
  };
  window.teamUi = { openSet, esc, flash, face: (a) => face(a, awake(a) ? 'done' : 'idle'), far, modal, mHead, closeModal, call, _take: (f, k) => takeDialog(f, k),
    toggle: () => (termPane ? closeTerm() : show(!isOn())), ownsVoice: () => isOn() && !termPane, talk: () => V.talk(),
    afterRender() { if (!termPane) return; if (panes.has(termPane.id)) { $('.tt-body', E.term).replaceChildren(termPane.el); requestAnimationFrame(() => { if (termPane) fitPane(termPane); }); } else { termPane = null; E.term.hidden = true; } },
    _T: T, get _V() { return V; }, ask, show, tour, person: (k) => { show(true); select(k); }, ablauf: (id) => { show(true); flowDialog(id ? T.state.flows.find((f) => f.id === id) : {}); }, whenText, drafts: () => (T.drafts || []).filter((d) => d.kind !== 'call'), draftDo: (a, id) => { const b = Object.assign(document.createElement('button'), { hidden: true }); b.dataset.a = a; b.dataset.id = id; root.append(b); b.click(); b.remove(); }, redraw: () => drawSide(), V: () => V,
  };

  // ---------- Klicks ----------
  root.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-a]'), c = e.target.closest('.card');
    if (!b) { if (c?.dataset.key) select(c.dataset.key); else if (c?.dataset.pty) openTerm(c.dataset.pty); return; }
    const d = b.dataset, a = agent(d.key || T.sel);
    if (T.you && b.closest('.tm-you') && ['sel', 'tab', 'term', 'q-reply', 'old-reply', 'h-reply', 'draft-ed', 'connect', 'you'].includes(d.a)) { T.you = false; if (d.a === 'you') { drawYou(); draw(); return; } }
    switch (d.a) {
      case 'you': return you(true);
      case 'log-older': { b.disabled = true; b.textContent = 'Lädt …'; const l = $('.tlog', E.side), h0 = l?.scrollHeight || 0, t0 = l?.scrollTop || 0; await call('log-older', { key: d.key }); await loadDetail(); const n = $('.tlog', E.side); if (n) n.scrollTop = t0 + n.scrollHeight - h0; return; }
      case 'ask-old': { for (const y of b.parentNode.children) y.disabled = true; const r = await call('ask-old', { key: d.key, at: +d.at, say: d.say }); if (r?.ok) flash(d.say ? `„${d.say}“ geht an ${agent(d.key)?.name}.` : 'Weggelegt.'); return draw(); }
      case 'old-reply': { const q = agent(d.key)?.openQs?.find((x) => x.at === +d.at); select(d.key); return void setTimeout(() => { const t = $('.sd-compose textarea', E.side); if (!t) return; if (q && !t.value) { t.value = `Zu deiner Frage „${cut(bareQ(q), 120)}“: `; t.dispatchEvent(new Event('input', { bubbles: true })); } t.focus(); }, 60); }
      case 'talk': return V.talk();
      case 'side': return side();
      case 'msg-again': case 'msg-drop': return call(d.a, { key: d.key, id: d.id });
      case 'handy': return window.handyUi.open();
      case 'cap-open': T.tab = 'zentrale'; T.peek = true; return drawSide();
      case 'cap-x': T.capX = Date.now(); return drawSide();
      case 'agent-edit': return a && agentDialog(a);
      case 'resp': return a && respDialog(a);
      case 'projects': return projectsDialog();
      case 'subs': return subsDialog();
      case 'mail-talk': return talkDialog(d.x, d.y, d.t);
      case 'sel': T.subSel = null; return select(d.key);
      case 'sub': T.subSel = d.sub; select(d.key); setTimeout(() => $(`[data-subrow="${CSS.escape(d.sub)}"]`)?.scrollIntoView({ block: 'center' }), 350); return;
      case 'back': T.peek = false; return select(null);
      case 'tab': T.filter = 'filter' in d ? d.filter || null : T.filter; T.tab = d.tab; T.peek = true; if (T.tab === 'aufgaben') loadMeeting(); return select(null);
      case 'brief': return ask('Gib mir den Lagebericht: Wer braucht mich, was ist fertig, was läuft, und was sollte ich als Nächstes angehen?', T.state.settings.announce && V.can);
      case 'quick': return ask(b.textContent);
      case 'hire': return hireDialog(d.dept);
      case 'dept': return deptDialog(d.id);
      case 'dept-new': return deptDialog(null); case 'wa-melden': return waDialog();
      case 'packs': return packsDialog(d.dept);
      case 'fold': folded.has(d.id) ? folded.delete(d.id) : folded.add(d.id); localStorage.setItem('termdeck.fold', JSON.stringify([...folded])); return draw();
      case 'dept-sub': return deptDialog(null, d.id);
      case 'tools': { const on = root.classList.toggle('tools-on'); b.textContent = on ? 'Weniger' : 'Mehr'; b.setAttribute('aria-expanded', on); return; }
      case 'd-all': { const x = `data-dept="${esc(d.id)}" data-id="${esc(d.id)}"`; return underBtn(b, `<h4>${esc(deptOf(d.id).name)}</h4>${it('', 'plus', 'Kraft einstellen', 'hire', x)}${upOf(d.id).length < LEVELS ? it('', 'home', 'Bereich anlegen', 'dept-sub', x) : ''}${it('', 'pen', 'Umbenennen und bearbeiten', 'dept', x)}`, deptOf(d.id).color); }
      case 'd-plus': { const x = `data-dept="${esc(d.dept)}" data-id="${esc(d.dept)}"`; return underBtn(b, `<h4>In ${esc(deptOf(d.dept).name)}</h4>${it('', 'plus', 'Kraft einstellen', 'hire', x)}${it('', 'home', 'Bereich anlegen', 'dept-sub', x)}`, deptOf(d.dept).color); }
      case 'voices': return voicesDialog();
      case 'fish': return fishDialog();
      case 'hear': return hear(d.key);
      case 'sample': return V.sample(b.previousElementSibling.value || deptOf(b.previousElementSibling.dataset.vo === 'agent' ? agent(b.previousElementSibling.dataset.id)?.dept : b.closest('form')?.elements.dept?.value)?.voice);
      case 'meeting': setMeeting(!meeting); syncMeet(); return flash(meeting ? 'Gesprächsmodus an: Auch dein Gegenüber wird gehört.' : 'Gesprächsmodus aus: Nur dein Mikrofon.');
      case 'attach': picker._key = b.closest('.sd-compose') ? T.sel : 'zentrale'; return picker.click();
      case 'file-x': T.files[d.key].splice(+d.i, 1); return drawChips(d.key);
      case 'copy': { const x = b.closest('[data-txt]') || b.closest('section')?.querySelector('[data-txt]'); if (x) { deck.clipWrite(x.dataset.txt || x.querySelector('.other')?.lastChild.textContent || ''); flash('Kopiert'); } return; }
      case 'q-show': { if (T.saTab) { T.saTab = ''; drawSide(); } const l = $('.tlog', E.side), n = l && [...l.querySelectorAll('.next')].at(-1); if (n) toNext(l, n); return; }
      case 'q-more': { const k = 'ask' + d.key; T.moreOpen[T.moreOpen.has(k) ? 'delete' : 'add'](k); return drawSide(); }
      case 'sa-tab': T.saTab = d.t; T.toEnd = d.t ? null : T.sel; return drawSide();
      case 'to-end': { const el = $('.tlog', E.side); return el.scrollTo({ top: el.scrollHeight, behavior: reduced.matches ? 'auto' : 'smooth' }); }
      case 'a-more': { const a = agent(d.key); return a && underBtn(b, menuFor(a, true), aColor(a)); }
      case 'z-more': return underBtn(b, `${it('', 'copy', 'Chat kopieren', 'copy-chat')}${it('', 'plus', 'Neues Gespräch', 'chat-clear')}<hr>${viewItems((...x) => it('', ...x))}`);
      case 'copy-chat': deck.clipWrite(T.chat.map((m) => `${m.who === 'z' ? zn() || 'Zentrale' : 'Du'}: ${m.text}`).join('\n\n')); return flash('Chat kopiert');
      case 'tech': T.tech = !T.tech; localStorage.setItem('termdeck.tech', T.tech ? '1' : ''); return drawSide();
      case 'copy-log': { const c = $('.tlog', E.side), z = [...c.querySelectorAll('details:not([open])')]; for (const x of z) x.open = true; const v = [...c.querySelectorAll('[data-voll]')].map((x) => [x, x.textContent]); for (const [x] of v) x.textContent = x.dataset.voll; deck.clipWrite(c.innerText); for (const [x, t] of v) x.textContent = t; for (const x of z) x.open = false; } return flash('Chat kopiert');
      case 'wide': { const w = root.classList.toggle('side-wide'); localStorage.setItem('termdeck.side', w ? 'wide' : ''); setTimeout(wires, 260); return; }
      case 'give': return giveDialog(d.key);
      case 'stop': return call('interrupt', { key: d.key });
      case 'leave': {
        const a = agent(d.key); if (!a) return; // die Person aus dem Menü, nicht die gerade geöffnete
        if (!b.classList.contains('sure')) { b.classList.add('sure'); b.lastChild.textContent = a.human ? 'Wirklich entfernen?' : 'Wirklich beenden?'; setTimeout(() => { if (b.isConnected) { b.classList.remove('sure'); b.lastChild.textContent = a.human ? 'Aus dem Team nehmen' : 'Feierabend'; } }, 4000); return; }
        if (a.asleep || a.human) { if (T.sel === a.key) select(null); return call('dismiss', { key: a.key }); }
        const p = byPty.get(a.ptyId); if (!p) return flash('Läuft in einem eigenen Fenster. Bitte dort schließen.'); if (T.sel === a.key) select(null); await call('dismiss', { key: a.key }); return closePane(p.id);
      }
      case 'nap': { b.disabled = true; const r = await call('sleep', { key: d.key }); b.disabled = false; if (r.ok) flash(`${agent(d.key)?.name || 'Agent'} schläft${r.mb ? `, ${r.mb} MB frei` : ''}. Ein neuer Auftrag weckt wieder.`); return; }
      case 'wake': return call('wake', { key: d.key });
      case 'rest': return restDialog();
      case 'free': return freeDialog();
      case 'tasks-tab': T.taskTab = d.t; E.side._mode = null; return drawSide();
      case 'flow-new': return flowDialog({ to: d.key });
      case 'flow-edit': return flowDialog(T.state.flows.find((f) => f.id === d.id));
      case 'flow-run': return call('flow-run', { id: d.id });
      case 'flow-stop': return call('flow-stop', { id: d.id });
      case 'flow-del': { const r = await call('flow-del', { id: d.id }); if (r.flow) undo('Ablauf gelöscht', () => call('flow-back', { flow: r.flow })); return; }
      case 'step-edit': return flowDialog(T.steps[+d.i]);
      case 'portal': return portalDialog();
      case 'hand': return handDialog(d.key);
      case 'hand-open': handPick._key = d.key; return handPick.click();
      case 'hp-new': return pointDialog({ to: d.key });
      case 'hp-edit': return pointDialog({ to: d.key, id: d.id });
      case 'hp-from': return pointDialog({ from: d.key });
      case 'hm-add': case 'hm-hide': case 'hm-all': { const l = d.a === 'hm-all' ? T.pmt[d.key].map((x) => x.sid) : [d.sid]; for (const sid of l) await call(d.a === 'hm-hide' ? 'point-hide' : 'point-add', d.a === 'hm-hide' ? { key: d.key, sid } : { to: d.key, sid }); return loadPersonMeetings(d.key); }
      case 'hi-ask': case 'hi-no': return lineDialog(d.a === 'hi-no' ? 'Punkt absagen' : 'Rückfrage stellen', 'Geht mit der nächsten Übergabe zurück', '', async (v) => !!(await call('hand-ask', { id: d.id, text: v, no: d.a === 'hi-no' })).ok);
      case 'h-mail': return mailDialog(d.key, d.id);
      case 'h-call': await call('person-sent', { key: d.key, id: d.id, how: 'Telefon' }); flash(`${a.name}: ${a.human.phone}`); return call('person-call', { key: d.key });
      case 'h-link': deck.clipWrite(a.human.link); await call('person-sent', { key: d.key, id: d.id, how: 'Link' }); return flash('Link kopiert. Er ist nur für diese Person gedacht.');
      case 'h-answer': return answerDialog(a, d.id);
      case 'h-reply': return lineDialog(`Antwort an ${esc(a.name)}`, 'Deine Antwort auf die Rückfrage', '', async (v) => !!(await call('person-reply', { key: d.key, id: d.id, text: v })).ok);
      case 'h-drop': if (!b.classList.contains('sure')) { b.classList.add('sure'); b.title = 'Noch einmal klicken zum Zurückziehen'; return; } delete T.pmt?.[d.key]; return call('person-drop', { key: d.key, id: d.id });
      case 'links': return linksDialog();
      case 'live': return Live.an ? Live.ende() : Live.los(); case 'live-mic': Live.stumm(); return Live.leiste(); case 'live-opt': return Live.dialog();
      case 'connect': return connectDialog({ key: d.key });
      case 'tour': return tour();
      case 'got-file': return call('got-file', { path: d.p });
      case 'share': return shareDialog(agent(d.key)?.human ? null : d.key, agent(d.key)?.human ? d.key : null);
      case 'link-go': { if (d.fish === '2') return deck.openLink('https://fish.audio/'); if (d.fish) return fishDialog(); if (d.hand) return handDialog(d.key); if (d.key) return select(d.key); b.disabled = true; const r = await call('link-admit', { id: d.id, mid: d.mid, no: !!d.no }); if (r.ok || !T.state.links.list.some((x) => x.ask?.mid === d.mid)) for (const m of T.chat) if (m.go) m.go = m.go.filter((g) => g.ask !== d.id); if (r.ok && !d.no) select(r.key); return drawSide(); }
      case 'post': return postDialog();
      case 'pack-save': { const r = await call('pack-save', { dept: d.id }); if (r.ok) { closeModal(); flash(`„${r.name}“ ist jetzt eine Vorlage.`); } return; }
      case 'trust': return trustFolder(d.path);
      case 'mail-old': return olderMails();
      case 'voice-again': return V.again_();
      case 'hush': return V.hush(); case 'rec-x': return V.discard();
      case 'dlg-stop': V.hush(); return call('dialog-stop', { id: d.id });
      case 'set-go': { const x = openSet(d.to); if (x.error) flash(x.error); return; }
      case 'theme': return designDialog();
      case 'mute-one': return muteOne(d.key, d.on === '1');
      case 'halt': return halt();
      case 'halt-cmd': return call('server-stop', { id: d.id }).then((r) => r.ok && flash('Befehl beendet'));
      case 'go-on': return call('go-on');
      case 'halt-one': return call('interrupt', { key: d.key }).then((r) => r.ok && flash(`${agent(d.key)?.name || ''} hält an`));
      case 'run-more': T.runN = (T.runN || 30) + 30; return loadRuns();
      case 'run-copy': return copyRun(d.id);
      case 'log-tab': T.log = d.log || undefined; if (d.log === 'schritte') loadSteps(); if (!d.log) loadRuns(); E.know = null; return drawSide();
      case 'st-open': T.stOpen = T.stOpen === d.id ? null : d.id; return drawSide();
      case 'z-name': return zentraleDialog();
      case 'k-edit': T.kEdit = T.kEdit === d.id ? null : d.id; E.know = null; return drawSide();
      case 'k-del': { const r = await call('know-del', { id: d.id }); if (r.ok) { T.kGone = r.item; T.kEdit = null; loadKnow(); clearTimeout(T.kT); T.kT = setTimeout(() => { T.kGone = null; loadKnow(); }, 12000); } return; }
      case 'k-undo': { const x = T.kGone; T.kGone = null; await call('know-restore', { item: x }); return loadKnow(); }
      case 'k-take': case 'k-drop': { await call('know-idea', { id: d.id, take: d.a === 'k-take' }); return loadKnow(); }
      case 'take': return openTakeover();
      case 'term': return openTerm(d.pty);
      case 'term-x': return closeTerm();
      case 'to-tiles': { const p = termPane; closeTerm(); show(false); if (p) { zoomedId = p.id; render(); setFocus(p.id); } return; }
      case 'role': { const a = agent(d.key); if (!a) return; return modal(`${mHead(`Zuständigkeit von ${esc(a.name)}`)}<label>Wofür ist ${esc(a.name)} fest zuständig?<textarea name="role" rows="7" maxlength="4000">${esc(a.role)}</textarea></label><p class="hint">Gilt für jeden Auftrag. ${a.asleep ? '' : `${esc(a.name)} liest es beim nächsten Start.`}</p><footer><button type="button" data-a="modal-x">Abbrechen</button><button class="pri">Speichern</button></footer>`, { onSubmit: async (f) => !!(await call('role-set', { key: a.key, role: f.role.value })).ok }); }
      case 'out-all': return filesDialog(d.key);
      case 'out-open': { const r = await deck.outOpen(d.id, e.shiftKey); if (r.error) flash(r.error); return; }
      case 'ki-claude': kiDialog('claude'); deck.ki('schon', { id: 'claude' }); return;
      case 'gate-yes': { b.disabled = true; const r = await call('gate-yes', { key: d.key, id: d.id }); if (r.ok) flash(`${agent(d.key)?.name || 'Die Kraft'} startet jetzt.`); else b.disabled = false; return; }
      case 'gate-no': { b.disabled = true; const r = await call('gate-no', { key: d.key, id: d.id }); if (r.ok) flash(r.text); return; }
      case 'unstick': case 'unstick-later': { b.disabled = true; const r = await call('unstick', { key: d.key, id: d.id, later: d.a === 'unstick-later' }); if (r.ok) flash(r.text); return; }
      case 'stuck-off': return call('stuck-off', { key: d.key, id: d.id });
      case 'ear-del': { const r = await call('heard-del', { wrong: d.w }); if (r.ok) flash('Vergessen'); return; }
      case 'back-off': return call('back-off');
      case 'back-say': return T.state.back && V.speak(T.state.back.text);
      case 'restart': { const w = busyNow(); if (w.length && !b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = 'Trotzdem neu starten'; return; } return deck.restart(); }
      case 'restart-later': T.later = !T.later; return draw();
      case 'update-off': T.updOff = true; return draw();
      case 'need-open': T.needOpen = d.id; return draw();
      case 'need-all': T.needAll = !T.needAll; return draw();
      case 'hold-go': case 'hold-no': b.disabled = true; return call(d.a, { id: d.id, ...(d.ever ? { ever: true } : {}) }).then((r) => { if (r?.ok && d.ever) { if (r.may?.length) undo('Gespeichert', () => call('may-off', { key: r.key, to: r.may })); else flash('Gespeichert.'); } return r; });
      case 'say-ever': { const a = agent(d.key), q = [a?.question, ...T.open.filter((o) => o.key === d.key)].find((x) => x && +x.at === +d.at); if (!a || !q) return; const fr = bareQ(q).replace(/\s+/g, ' ').trim(), m = /^(?:soll|darf|kann) ich (?:es )?(.+?)\?$/i.exec(fr), own = m && m[1].length < 200 && !/[?!.] /.test(m[1]) ? m[1].replace(/^./, (c) => c.toUpperCase()) : '';
        const box = modal(`${mHead('Dauerhaft erlauben')}<p class="ev-q"><b>${esc(a.name)} fragt:</b> ${esc(cut(fr, 300))}</p><label><span class="ev-w">${esc(a.name)} darf ab jetzt immer:</span><textarea name="text" rows="3" maxlength="300" required minlength="8">${esc(own)}</textarea></label><p class="hint">Schreib es so, dass es auch in vier Wochen noch klar ist.</p><label class="chk"><input type="checkbox" name="all"><span>Für das ganze Team<em>Sonst gilt es nur für ${esc(a.name)}.</em></span></label><footer><button type="button" data-a="modal-x">Abbrechen</button><button class="pri">Ja, immer erlauben</button></footer>`, { focus: 'textarea', onSubmit: async (f) => {
          const text = f.elements.text.value.trim(), r = await call('say-ever', { key: d.key, text, all: f.elements.all.checked }); if (r.error) return false; const say = `Ja. Das ist ab jetzt dauerhaft erlaubt, frag dafür nicht mehr nach: ${text}`, z = await call('ask-old', { key: d.key, at: +d.at, say }); qaSt.delete(`q${d.key}${d.at}`); E.need._h = E.you._h = null; if (z?.error) return false; flash('Gemerkt. Dafür wirst du nicht mehr gefragt.'); } }); box.elements.all.onchange = (ev) => { $('.ev-w', box).textContent = ev.target.checked ? 'Das ganze Team darf ab jetzt immer:' : `${a.name} darf ab jetzt immer:`; }; return; }
      case 'free-ever': { const l = agent(d.key)?.waiting?.ever || []; if (!l.length) return; const w = `„${l.join('“, „')}“`;
        if (agent(d.key).waiting.lift) { modal(`${mHead('Nie mehr fragen?')}<p>Bei ${esc(w)} wird dann im ganzen Team nicht mehr nachgefragt, in jedem Projekt.</p><p class="hint">Claude Code prüft weiter im Hintergrund mit und hält Riskantes an. Wer gerade arbeitet, übernimmt es nach der Aufgabe. Ändern kannst du es unter „Freigaben“.</p><footer><button type="button" data-a="modal-x">Abbrechen</button><button class="pri">Nie mehr fragen</button></footer>`, { focus: 'footer .pri', onSubmit: async () => { const r = await call('free-ever', { key: d.key, id: d.id }); if (r.error) return false; flash(`Gemerkt. Bei ${r.cmds.join(', ')} wirst du nicht mehr gefragt.`); } }); return; }
        modal(`${mHead('Immer erlauben?')}<p>Alle Claude-Kräfte in deinem Team dürfen ${esc(w)} dann ohne Nachfrage ausführen, in jedem Projekt.</p><p class="hint">Es gilt für jede Kraft, sobald sie das nächste Mal frei ist. Kräfte mit Postfach oder Telefon fragen weiterhin. Zurücknehmen kannst du es unter „Freigaben“.</p><footer><button type="button" data-a="modal-x">Abbrechen</button><button class="pri">Immer erlauben</button></footer>`, { focus: 'footer .pri', onSubmit: async () => { const r = await call('free-ever', { key: d.key, id: d.id }); if (r.error) return false; flash(`Erlaubt. Bei ${r.cmds.join(', ')} fragt künftig niemand mehr.`); } }); return; }
      case 'msg-edit': { const x = T.state.holds.find((y) => y.id === d.id); if (!x) return; modal(`${mHead(`Nachricht an ${esc(x.name)}`)}<textarea name="text" rows="7" maxlength="6000" aria-label="Nachricht">${esc(x.text)}</textarea><footer><button type="button" data-a="modal-x">Abbrechen</button><button class="pri">Senden</button></footer>`, { onSubmit: async (f) => { const r = await call('hold-go', { id: d.id, text: f.elements.text.value }); if (r.error) return false; flash(`Geht an ${x.name}.`); } }); return; }
      case 'grant': { const w = waitsNow().find((x) => x.key === d.key); if (!w) return; for (const y of b.parentNode.children) y.disabled = true; const t = await giveAnswer({ ...w, id: d.id }, d.n, d.label); flash(t); setTimeout(() => { E.need._h = null; draw(); }, 1600); return; }
      case 'q-say': { const w = waitsNow().find((x) => x.key === d.key); if (!w?.q || w.id !== d.id) return draw(); for (const y of b.parentNode.children) y.disabled = true; flash(await giveAnswer(w, d.n, d.n === '1' ? 'Ja' : 'Nein')); return; }
      case 'q-reply': select(d.key); return void setTimeout(() => $('.sd-compose textarea', E.side)?.focus(), 60);
      case 'q-opt': case 'q-own': { const o = b.closest('.qa.own'), i = o && $('[data-qi]', o), say = (d.say || i?.value || '').trim(); if (!say) return i?.focus(); for (const y of b.closest('.nd-a, .acts')?.querySelectorAll('button') || [b]) y.disabled = true; const r = await call('ask-old', { key: d.key, at: +d.at, say }); if (r?.ok) { qaSt.delete(`q${d.key}${d.at}`); qaAt = null; flash(`„${cut(say, 70)}“ geht an ${agent(d.key)?.name}.`); } E.need._h = E.you._h = null; return draw(); }
      case 'q-late': { const r = await call('ask-late', { key: d.key, at: +d.at }); if (r?.ok) undoable('Liegt jetzt unter „Hat Zeit“.', d, r.ms); return draw(); }
      case 'gone-back': { const r = await call('ask-again', { key: d.key, at: +d.at }); if (r?.ok) flash('Die Frage steht wieder unter „Hat Zeit“.'); return draw(); }
      case 'q-off': { const r = await call('ask-skip', { key: d.key, at: +d.at }); if (r?.ok) undoable('Frage entfernt.', d, r.ms); return draw(); }
      case 'qa-pick': { const w = a?.waiting, n = +d.n; if (!w?.dlg) return; if (!w.dlg.multi) return void sendQa(a, { pick: n, label: w.options.find((o) => o.n === n)?.label }); const s = qaOf(w); s.set = s.set.includes(n) ? s.set.filter((x) => x !== n) : [...s.set, n].sort(); return qaDraw(); }
      case 'qa-go': { const w = a?.waiting; if (!w?.dlg) return; const s = qaOf(w); return void sendQa(a, w.dlg.multi ? { set: s.set, other: s.other } : { other: s.other }); }
      case 'qa-back': return void sendQa(a, { back: true });
      case 'qa-no': return void sendQa(a, { cancel: true });
      case 'pty-pick': { for (const y of b.parentNode.children) y.disabled = true; const r = await call('pty-pick', { ptyId: +d.pty, sig: seenPty.get(+d.pty)?.sig, n: +d.n, label: d.label }); seenPty.delete(+d.pty); if (r.ok) flash('Die Antwort ist angekommen.'); setTimeout(() => { E.need._h = null; draw(); }, 600); return; }
      case 'answer': { b.disabled = true; const r = await call('answer', { key: a.key, choice: d.n }); if (r.ok) { setTimeout(loadDetail, 500); if (/^(type something|chat about|no, and tell|nein, und|other|etwas anderes)/i.test(b.textContent.trim())) openTerm(a.ptyId); } else b.disabled = false; return; }
      case 'sub-say': return lineDialog(`Anweisung an „${esc(d.title)}“`, 'Was soll der Unteragent anders oder zusätzlich machen?', '', async (v) => !!(await call('send', { to: a.key, when: 'now', text: `Gib deinem laufenden Unteragenten „${d.title}“ (ID ${d.sub}) bitte sofort per SendMessage diese Anweisung von mir weiter und arbeite dann normal weiter: ${v}` })).ok);
      case 'sub-stop': if (!b.classList.contains('sure')) { b.classList.add('sure'); b.title = 'Noch einmal klicken zum Stoppen'; return; } return call('send', { to: a.key, when: 'now', text: `Stoppe bitte sofort deinen Unteragenten „${d.title}“ (ID ${d.sub}) mit TaskStop und arbeite ohne ihn weiter.` });
      case 'srv': select(d.key); setTimeout(() => $('.srvs')?.scrollIntoView({ block: 'center' }), 400); return;
      case 'srv-open': return call('server-open', { id: d.id });
      case 'srv-stop': if (T.stopId !== d.id) { T.stopId = d.id; b.classList.add('sure'); flash('Noch einmal klicken, um den Server zu beenden.'); setTimeout(() => { if (T.stopId === d.id) { T.stopId = null; b.classList.remove('sure'); } }, 4000); return; } T.stopId = null; { const r = await call('server-stop', { id: d.id }); if (r.ok) flash('Server beendet.'); } return;
      case 'read': { const x = T.detail?.result; if (x) V.speak(cut(x.replace(/```[\s\S]*?```/g, ''), 1800), { force: true, voice: a?.voice, who: a?.key }); return; }
      case 'job-now': return call('job-now', { id: d.id });
      case 'job-x': return call('job-cancel', { id: d.id });
      case 'steps-go': { const m = await runSteps(); return m.startsWith('Ist') ? undefined : flash(m); }
      case 'chr-go': T.you = false; drawYou(); return void window.chronikUi.show(true, { tab: d.art === 'e' ? 'ent' : 'wis' });
      case 'buero-go': T.you = false; drawYou(); return void window.bueroUi.open(d.id);
      case 'auf-go': T.you = false; drawYou(); return void window.aufgabenUi.show(true, d.id ? { id: d.id } : { tab: 'liste' });
      case 'social-go': T.you = false; drawYou(); return void window.socialUi.open(d.id);
      case 'runde-go': { T.you = false; drawYou(); const t = await window.raumUi.danach(d.id); if (t) flash(t); return; }
      case 'phone-go': if (d.runde) { const t = await window.raumUi.danach(d.runde); if (t) flash(t); return; } if (d.raum) { b.disabled = true; const t = await window.raumUi.click(d); if (t) flash(t); if (d.mid || d.task) for (const m of T.chat) if (m.go) m.go = m.go.filter((g) => !(g.raum === d.raum && (d.mid ? g.mid === d.mid : g.task === d.task))); return drawSide(); } return d.chat ? window.phoneUi.openChat({ chat: d.chat }) : window.phoneUi.openCall(d.call);
      case 'draft-go': { const x = T.drafts.find((y) => y.id === d.id), text = E.side.querySelector(`[data-draft="${CSS.escape(d.id)}"]`)?.value.trim() || x?.text; if (!x || x.busy) return; x.busy = true; x.text = text; draw(); drawSide(); const r = await deck.phoneDo({ do: 'wa', to: x.to, id: x.cid, chat: x.chat, phone: x.phone, text, draft: x.id }); x.busy = false; if (r.ok) T.drafts = T.drafts.filter((y) => y !== x); T.chat.push({ who: 'z', text: r.text || r.error, t: Date.now() }); flash(r.text || r.error); draw(); return drawSide(); }
      case 'draft-ed': T.sel = null; T.tab = 'zentrale'; if (root.classList.contains('side-off')) root.classList.remove('side-off'); drawSide(); return setTimeout(() => E.side.querySelector('.draft textarea')?.focus(), 60);
      case 'callp-go': { const x = T.drafts.find((y) => y.id === d.id), text = E.side.querySelector(`[data-draft="${CSS.escape(d.id)}"]`)?.value.trim() || x?.text; if (!x || x.busy) return; x.busy = true; x.text = text; draw(); drawSide(); const r = await deck.phoneDo({ do: 'call-go', id: x.id, text }); x.busy = false; if (r.ok || /gilt nicht mehr|gibt es nicht mehr|geändert|schon/.test(r.error || '')) T.drafts = T.drafts.filter((y) => y !== x); T.chat.push({ who: 'z', text: r.text || r.error, t: Date.now() }); flash(r.text || r.error); draw(); return drawSide(); }
      case 'draft-no': T.drafts = T.drafts.filter((y) => y.id !== d.id); deck.phoneDo({ do: 'drop', id: d.id }); draw(); return drawSide();
      case 'steps-no': T.steps = null; return drawSide();
      case 'open-go': { const x = T.open.find((y) => y.id === d.id); if (!x) return; T.open = T.open.filter((y) => y !== x); park(); T.steps = x.steps; keepOpen(); select(null, 'zentrale'); draw(); return drawSide(); }
      case 'open-no': T.open = T.open.filter((y) => y.id !== d.id); keepOpen(); draw(); return drawSide();
      case 'step-x': T.steps.splice(+d.i, 1); if (!T.steps.length) T.steps = null; return drawSide();
      case 'chat-clear': localStorage.setItem('termdeck.dlgFrom', Date.now()); T.mailAll = false; T.chat = []; T.steps = null; deck.zentraleClear(); return drawSide();
      case 'tick': { const t = T.state.tasks.find((x) => x.id === d.id); return call('task-set', { id: d.id, patch: { status: t.status === 'done' ? 'open' : 'done' } }); }
      case 'task-new': return taskDialog();
      case 'task-edit': return taskDialog(d.id);
      case 'task-go': { b.disabled = true; const r = await call('task-start', { id: d.id }); if (r.ok) flash('Gestartet.'); else b.disabled = false; return; }
      case 'assign': return assignDialog(d.id);
      case 'task-x': { const r = await call('task-del', { id: d.id }); if (r.task) undo('Aufgabe gelöscht', () => call('task-restore', { task: r.task })); return; }
      case 'mt-add': { const x = T.mt.find((y) => y.sid === d.sid), dep = x && (T.state.depts.find((q) => (q.keywords || []).some((k) => k && `${x.meeting} ${x.title}`.toLowerCase().includes(k.toLowerCase()))) || T.state.depts[0]); if (x) { await call('task-add', { title: x.title, due: x.due, dept: dep.id, source: { sid: x.sid, meeting: x.meeting, day: x.day } }); loadMeeting(); } return; }
      case 'mt-hide': await call('meeting-hide', { sid: d.sid }); return loadMeeting();
      case 'rep': T.reportOpen = T.reportOpen?.id === d.id ? null : await deck.team('report', { id: d.id }); return drawSide();
      case 'dictate': { const ta = b.parentElement.querySelector('textarea') || b.closest('form').querySelector('textarea'); return V.dictate(ta, b); }
      case 'modal-x': return closeModal();
    }
  });
  // Seitenleiste mit dem Chat aus- und einblenden; wer angeklickt wird, erscheint trotzdem und geht mit Zurück wieder weg
  function side() {
    const off = root.classList.contains('side-off');
    if (off && root.classList.contains('side-peek')) { T.peek = false; if (T.sel) select(null); else { if (T.steps) root.classList.remove('side-off'); drawSide(); } }
    else { root.classList.toggle('side-off', !off); T.peek = false; T.capX = Date.now(); localStorage.setItem('termdeck.chat', off ? '' : 'aus'); drawSide(); draw(); }
    setTimeout(wires, 280);
  }
  root.classList.toggle('side-off', localStorage.getItem('termdeck.chat') === 'aus'); document.body.classList.toggle('light', localStorage.getItem('termdeck.theme') === 'light');
  async function moveTo(key, dept) {
    const a = agent(key), was = a?.dept; if (!a || was === dept) return; const r = await call('move', { key, dept });
    if (r.ok) undo(nowIn(a.name, dept), () => call('move', { key, dept: was }));
  }
  // Rechtsklick auf eine Karte
  function closeMenu() { E.menu.hidden = true; E.menu.innerHTML = ''; }
  const it = (key, icon, text, act, x = '', c = '') => `<button role="menuitem" class="${c}" data-a="${act}" data-key="${esc(key)}" ${x}>${ic(icon)}${text}</button>`;
  // Ein Menü für alles: Rechtsklick auf die Karte und „Mehr“ im Gespräch zeigen dasselbe
  function menuFor(a, side) {
    const k = a.key, m = (...x) => it(k, ...x), move = `<h4>Versetzen nach</h4><button role="menuitem" data-move="*" data-key="${esc(k)}"${a.dept === ALL.id ? ' disabled' : ''}><i style="--c:${ALL.color}"></i>${ALL.name}</button>${tree().map(({ d, n }) => `<button role="menuitem" class="${n ? 'kid' : ''}" style="--n:${n}" data-move="${esc(d.id)}" data-key="${esc(k)}"${d.id === a.dept ? ' disabled' : ''}><i style="--c:${d.color}"></i>${esc(d.name)}</button>`).join('')}`;
    return `${m('pen', a.human ? 'Bearbeiten' : 'Name, Stimme und Modell', 'agent-edit')}${a.human ? '' : m('home', 'Projekte und Aufgabe', 'resp')}${m(a.mute ? 'vol' : 'mute', a.mute ? 'Wieder sprechen lassen' : 'Stumm schalten', 'mute-one', `data-on="${a.mute ? 0 : 1}"`)}${a.outN ? m('read', a.outN === 1 ? 'Übergebene Datei' : `Übergebene Dateien (${a.outN})`, 'out-all') : ''}${m('give', 'Arbeit weitergeben', 'give')}${!a.human && humans().some((x) => x.human.deck) ? m('send', 'Ergebnis an anderes TARVI', 'share') : ''}${!a.human && humans().length ? m('plan', 'Offenen Punkt übergeben', 'hp-from') : ''}${a.ptyId ? m('term', 'Terminal öffnen', 'term', `data-pty="${a.ptyId}"`) : ''}${a.asleep ? m('sun', a.fresh ? 'Starten' : 'Wecken', 'wake') : a.state === 'working' || a.state === 'background' ? m('stop', 'Anhalten', 'halt-one') : a.ptyId ? m('moon', 'Schlafen legen', 'nap', 'title="Gibt Speicher frei. Der Verlauf bleibt, ein neuer Auftrag weckt wieder."') : ''}${side ? `<hr>${m('copy', 'Gespräch kopieren', 'copy-log')}${viewItems(m)}` : move}${a.human || a.asleep || a.ptyId ? `<hr>${m('out', a.human ? 'Aus dem Team nehmen' : 'Feierabend', 'leave', 'title="Aus dem Team nehmen. Der Verlauf bleibt auf der Festplatte."', 'bad')}` : ''}`;
  }
  const viewItems = (m) => `${m('wide', root.classList.contains('side-wide') ? 'Chat schmaler' : 'Chat breiter', 'wide')}${m('tool', `Technische Einzelheiten<em class="chk">${T.tech ? 'an' : 'aus'}</em>`, 'tech')}`;
  function openMenuAt(html, x, y, color) {
    E.menu.style.setProperty('--c', color || '#aab'); E.menu.innerHTML = html; E.menu.hidden = false; const o = root.getBoundingClientRect(), w = E.menu.offsetWidth, h = E.menu.offsetHeight;
    E.menu.style.left = Math.max(8, Math.min(x - o.left, o.width - w - 8)) + 'px'; E.menu.style.top = Math.max(8, Math.min(y - o.top, o.height - h - 8)) + 'px'; $('button', E.menu).focus({ focusVisible: false });
  }
  const underBtn = (b, html, color) => { const q = b.getBoundingClientRect(); openMenuAt(html, q.right - 258, q.bottom + 6, color); };
  root.addEventListener('contextmenu', (e) => {
    const c = e.target.closest('.card[data-key]'), a = c && agent(c.dataset.key); if (!a) return; e.preventDefault();
    openMenuAt(menuFor(a), e.clientX, e.clientY, aColor(a));
  });
  window.addEventListener('pointerdown', (e) => { if (!E.menu.hidden && !E.menu.contains(e.target)) closeMenu(); }, true);
  E.menu.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b?.dataset.move) moveTo(b.dataset.key, b.dataset.move); if (b) { const was = b.classList.contains('sure'); setTimeout(() => { if (was || !b.classList.contains('sure')) closeMenu(); }); } }); // „Wirklich beenden?“ bleibt stehen, bis es bestätigt ist
  E.menu.addEventListener('keydown', (e) => { if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return; e.preventDefault(); const l = [...E.menu.querySelectorAll('button:not(:disabled)')]; l[(l.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1) + l.length) % l.length].focus(); });

  // ---------- Mitarbeiter bearbeiten ----------
  const COLORS = ['#4fd6be', '#5cc8ff', '#7aa2f7', '#a58bff', '#e08bff', '#ff7ab0', '#ff7a6b', '#ffa24f', '#f2cf4e', '#9bdc5a', '#dfe6ff'];
  const shrink = async (file) => { const b = await createImageBitmap(file), n = Math.min(b.width, b.height), c = Object.assign(document.createElement('canvas'), { width: 256, height: 256 }), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(b, (b.width - n) / 2, (b.height - n) * 0.35, n, n, 0, 0, 256, 256); return c.toDataURL('image/webp', 0.88); };
  function agentDialog(a) {
    const look = { ...(a.look || {}) }; let img = null, gal = null, own = new Map(); Promise.all([deck.team('pic-gallery'), deck.team('pics')]).then(async ([l, m]) => { Object.assign(pics, m); const g = Array.isArray(l) ? l : [], P = await Promise.all(T.state.agents.filter((y) => y.look?.pic && pics[y.look.pic]).map(async (y) => ({ y, s: await bildSig(pics[y.look.pic]) }))); for (const [i, v] of g.entries()) { const s = await bildSig(v.src); own.set(i, P.filter((q) => q.y.key !== a.key && (pics[q.y.look.pic] === v.src || alike(q.s, s))).map((q) => q.y.name)); if (look.pic && look.pic !== 'neu' && P.some((q) => q.y.key === a.key && alike(q.s, s))) look.gal = i; } gal = g; if (f.isConnected) grid(); }); let tab = look.pic ? 'pic' : look.icon ? 'ico' : 'bot'; if (look.pic) look.src = pics[look.pic];
    const f = modal(`${mHead(`${esc(a.name)} bearbeiten`)}<div class="ae"><div class="ae-prev"><span class="ava"></span><b></b><i></i></div><div class="ae-f"><label>Name<input name="nm" value="${esc(a.name)}" maxlength="24"></label><label>Abteilung<select name="dept">${homeOpts(a.dept)}</select></label>${voiceField('agent', a.key, a.ownVoice, `Standard: ${voiceName(deptOf(a.dept)?.voice || T.state.settings.voice)}`)}${a.human ? '' : '<label>Modell<select name="model"></select></label>'}</div></div>${a.human ? `${contactFields(a.human)}${a.human.link ? `<p class="hint"><button type="button" class="lnk" data-newlink>Neuen Link erzeugen</button> Der bisherige gilt danach nicht mehr.</p>` : ''}` : ''}
      ${a.human ? '' : `${dutyField(a)}<fieldset class="pp-f"><legend>Projekte <span class="pp-n"></span></legend><div class="pp"></div><p class="hint">${a.asleep ? 'Gilt ab dem nächsten Auftrag.' : `${esc(a.name)} bekommt Zugriff auf die neuen Ordner, sobald die laufende Arbeit fertig ist. Das Gespräch bleibt erhalten.`}</p></fieldset>${charField(a)}${a.kind === 'claude' ? '<details class="sk-f"><summary>Fachanleitungen <span></span></summary><div class="sk"></div><p class="hint">Wissen und Arbeitsweise für das Fachgebiet. Gilt ab dem nächsten Start.</p></details>' : ''}`}
      <fieldset class="colors ae-c"><legend>Farbe</legend><label class="as-dept" title="Farbe der Abteilung"><input type="radio" name="color" value=""><i></i></label>${COLORS.map((c) => `<label style="--c:${c}"><input type="radio" name="color" value="${c}"><i></i></label>`).join('')}<label class="own-c" title="Eigene Farbe"><input type="color" name="own"><i></i></label></fieldset>
      <div class="seg ae-t"><button type="button" data-t="bot">${a.human ? 'Kürzel' : 'Roboter'}</button><button type="button" data-t="ico">Symbol</button><button type="button" data-t="pic">Bild</button></div><div class="ae-g"></div>
      ${a.kind === 'claude' || a.human ? `<label>Feste Zuständigkeit (freiwillig)<textarea name="role" rows="2" maxlength="4000" placeholder="zum Beispiel: Fachkraft für unsere Buchhaltung">${esc(a.role)}</textarea></label>` : ''}${a.kind === 'claude' && (T.state.post || T.state.postOpen || a.mail) ? `<label class="chk"><input type="checkbox" name="mail"${a.mail ? ' checked' : ''}><span>Darf E-Mails lesen<em>Nur lesen, nie senden oder löschen. Arbeitet dafür abgeschottet: nur im eigenen Ordner, ohne Internet.</em></span></label><div class="bx" hidden></div>` : ''}${a.kind === 'claude' && (T.state.phone || a.tel) ? `<label class="chk"><input type="checkbox" name="tel"${a.tel ? ' checked' : ''}><span>Darf WhatsApp und Gesprächsprotokolle lesen<em>Legt dir Nachrichten und Anrufe zum Freigeben vor. Gesendet und angerufen wird erst nach deinem Ja. Arbeitet dafür abgeschottet: nur im eigenen Ordner, ohne Internet.</em></span></label>` : ''}
      <footer><button type="button" data-a="modal-x">Abbrechen</button><button class="pri">Speichern</button></footer>`, {
      focus: '[name=nm]',
      onClick: (e) => {
        if (e.target.closest('[data-newlink]')) return call('person-link', { key: a.key }).then((r) => r.ok && flash('Neuer Link ist da, der alte gilt nicht mehr.'));
        const t = e.target.closest('[data-t]'), g = e.target.closest('[data-look]'); if (t) { tab = t.dataset.t; grid(); requestAnimationFrame(() => $('.ae-t', f).scrollIntoView({ block: 'start', behavior: reduced.matches ? 'auto' : 'smooth' })); }
        const v = e.target.closest('[data-gal]'); if (v) { img = gal[+v.dataset.gal].src; look.gal = +v.dataset.gal; delete look.icon; delete look.robot; look.pic = 'neu'; look.src = img; return grid(); }
        if (g?.dataset.look === 'pic') file.click();
        else if (g) { const [k, v] = g.dataset.look.split(':'); delete look.pic; delete look.src; delete look.icon; delete look.robot; img = null; if (v) look[k] = v; grid(); }
      },
      onSubmit: async (f) => {
        const nm = f.nm.value.trim(), v = f.elements.voice, role = f.elements.role?.value.trim();
        const role0 = f.elements.role?.defaultValue.trim(); // beim Umbenennen kann sich der Text im Hintergrund geändert haben
        if (nm !== a.name) { const r = await call('rename', { key: a.key, name: nm }); if (!r.ok) return false; renamedSay(r); }
        if (f.dept.value !== a.dept && !(await call('move', { key: a.key, dept: f.dept.value })).ok) return false;
        if (v && v.value !== (a.ownVoice || '') && (await call('voice-set', { kind: 'agent', id: a.key, voice: v.value || null })).error) return false;
        if (role !== undefined && role !== role0 && !(await call('role-set', { key: a.key, role })).ok) return false;
        { const m = f.elements.namedItem('tel'); if (!a.human && m?.type === 'checkbox' && m.checked !== !!a.tel) { const r = await call('phone-may', { key: a.key, on: m.checked }); if (!r.ok) return false; if (r.later) flash(`${a.name} ${m.checked ? 'kann Nachrichten lesen, sobald die laufende Arbeit fertig und die Kraft neu gestartet ist' : 'darf keine Nachrichten mehr lesen'}`); } }
        { const m = f.elements.namedItem('mail'); if (!a.human && m?.type === 'checkbox' && (m.checked !== !!a.mail || m.checked && boxSet() !== f._bx)) { const l = [...f.querySelectorAll('.bx input')], r = await call('post-may', { key: a.key, on: m.checked, ...(l.length ? { boxes: l.every((x) => x.checked) && !a.boxes && f.dept.value !== ALL.id ? null : l.filter((x) => x.checked).map((x) => x.value) } : {}) }); if (!r.ok) return false; if (r.later) flash(`${a.name} ${m.checked ? 'kann E-Mails lesen, sobald die laufende Arbeit fertig und die Kraft neu gestartet ist' : 'darf das Postfach nicht mehr lesen'}`); } }
        if (!a.human) { const c = f.elements.namedItem('char')?.value.trim(); if (c !== undefined && c !== (a.char || '') && !(await call('char-set', { key: a.key, char: c })).ok) return false; }
        { const l = [...f.querySelectorAll('.sk input')]; if (l.length) { const now = l.filter((x) => x.checked).map((x) => x.value); if (now.join() !== f._sk && !(await call('skills-set', { key: a.key, skills: now })).ok) return false; } }
        if (!a.human && !(await saveResp(f, a))) return false;
        if (a.human) { const g = (n) => f.elements.namedItem(n); if (!(await call('person-set', { key: a.key, mail: g('mail').value, phone: g('phone').value, auto: g('auto').checked })).ok) return false; }
        { const { src, ...l } = look; if (img || JSON.stringify(l) !== JSON.stringify(a.look || {})) { const r = await call('look-set', { key: a.key, look: l, img }); if (!r.ok) return false; if (r.look?.pic && img) pics[r.look.pic] = img; for (const c of cards.values()) c.card._h = null; draw(); } }
        const ms = f.elements.namedItem('model'); if (ms && ms._was !== undefined && ms.value !== ms._was) return changeModel(agent(a.key) || a, ms.value);
        return true;
      },
    });
    if (!a.human) projPick(f, a.key); f.classList.add('wide');
    { const box = $('.sk', f); if (box) deck.team('skills').then((r) => { const n = () => { const k = box.querySelectorAll('input:checked').length; $('.sk-f summary span', f).textContent = k ? `${k} zugeordnet` : 'keine'; }; box.innerHTML = (r?.list || []).map((x) => `<label class="chk" title="${esc(x.about)}"><input type="checkbox" value="${esc(x.id)}"${a.skills?.includes(x.id) ? ' checked' : ''}><span>${esc(x.title)}</span></label>`).join(''); f._sk = [...box.querySelectorAll('input:checked')].map((x) => x.value).join(); n(); box.onchange = n; }); } { const ms = f.elements.namedItem('model'); if (ms) { ms.innerHTML = '<option>Lädt …</option>'; ms.disabled = true; loadModels().then(() => { modelSelect(ms, a.modelId || ''); ms.disabled = false; }); } }
    const file = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*', hidden: true }); f.append(file);
    const take = async (x) => { try { img = await shrink(x); delete look.gal; look.pic = 'neu'; look.src = img; tab = 'pic'; grid(); } catch { flash('Dieses Bild lässt sich nicht lesen.'); } };
    file.onchange = () => file.files[0] && take(file.files[0]);
    f.addEventListener('dragover', (e) => { if (isFileDrag(e)) { e.preventDefault(); e.stopPropagation(); } }); f.addEventListener('drop', (e) => { if (!isFileDrag(e)) return; e.preventDefault(); e.stopPropagation(); const x = [...e.dataTransfer.files].find((y) => y.type.startsWith('image/')); if (x) take(x); });
    f.addEventListener('paste', (e) => { const x = [...e.clipboardData.files].find((y) => y.type.startsWith('image/')); if (x) { e.preventDefault(); e.stopPropagation(); take(x); } });
    const cur = () => ({ ...a, name: f.nm.value.trim() || a.name, dept: f.dept.value, look });
    function grid() {
      const x = cur(), c = aColor(x); f.style.setProperty('--c', c); $('.as-dept', f).style.setProperty('--c', deptOf(f.dept.value)?.color); $('.own-c', f).style.setProperty('--c', COLORS.includes(look.color) || !look.color ? '#343a59' : look.color); f.own.value = c;
      const col = [...f.querySelectorAll('[name=color]')]; col.forEach((q) => { q.checked = q.value === (look.color || ''); }); $('.own-c', f).classList.toggle('on', !!look.color && !COLORS.includes(look.color));
      put($('.ae-prev .ava', f), face(x, 'working') + ring({ state: 'working' })); put($('.ae-prev > b', f), esc(x.name)); put($('.ae-prev i', f), esc(deptOf(x.dept)?.name || ''));
      for (const b of f.querySelectorAll('[data-t]')) b.classList.toggle('on', b.dataset.t === tab);
      const cell = (k, l, on, t) => `<button type="button" data-look="${k}" class="${on ? 'on' : ''}" title="${t}">${face({ ...x, look: l }, 'done')}</button>`, col1 = look.color ? { color: look.color } : {};
      put($('.ae-g', f), tab === 'bot' ? cell('robot:', col1, !look.robot && !look.icon && !look.pic, 'Passend zum Namen') + (a.human ? '' : 'abcdefghijklmnopqrs').split('').map((r, i) => cell(`robot:r-${r}`, { ...col1, robot: `r-${r}` }, look.robot === `r-${r}`, `Roboter ${i + 1}`)).join('') : tab === 'ico' ? Object.keys(SYM).map((k) => cell(`icon:${k}`, { ...col1, icon: k }, look.icon === k, cap1(k))).join('')
        : `<button type="button" class="ae-up" data-look="pic">${look.src ? face(x, 'done') : ic('plus')}<span><b>${look.src ? 'Anderes Bild wählen' : 'Bild auswählen'}</b><em>oder hierher ziehen oder mit ${deck.platform === 'darwin' ? '⌘V' : 'Strg+V'} einfügen</em></span></button>${(() => { const on = (v, i) => look.src === v.src || look.gal === i, one = ([v, i]) => { const by = own.get(i) || [], me = on(v, i); return `<button type="button" class="ae-pic${me ? ' on' : ''}${by.length ? ' used' : ''}" data-gal="${i}" title="${esc(v.name)}${by.length ? `, hat schon ${esc(by.join(' und '))}` : ''}" aria-label="${esc(v.name)}${by.length ? `, vergeben an ${esc(by.join(' und '))}` : ''}"><img src="${v.src}" alt="" draggable="false">${by.length ? `<span>${esc(by[0])}${by.length > 1 ? ` +${by.length - 1}` : ''}</span>` : ''}</button>`; }, l = (gal || []).map((v, i) => [v, i]), frei = l.filter(([v, i]) => on(v, i) || !own.get(i)?.length), weg = l.filter((x) => !frei.includes(x)); return `${frei.map(one).join('')}${weg.length ? `<p class="ae-weg">Schon vergeben<em>${weg.length}</em></p>${weg.map(one).join('')}` : ''}`; })()}`);
    }
    f.addEventListener('input', (e) => { if (e.target.name === 'color') { if (e.target.value) look.color = e.target.value; else delete look.color; } else if (e.target.name === 'own') look.color = e.target.value; else if (e.target.name !== 'nm' && e.target.name !== 'dept') return; grid(); });
    grid();
    // Welche Postfächer: nur die der gewählten Abteilung, einzeln wählbar
    if (f.elements.namedItem('mail')?.type === 'checkbox' && !a.human) deck.team('post-list').then((p) => {
      const m = f.elements.namedItem('mail'), bx = $('.bx', f); if (!bx || !p?.boxes) return;
      const fill = () => { const all = f.dept.value === ALL.id, up = upOf(f.dept.value).map((d) => d.id), l = p.boxes.filter((b) => all || !b.dept || up.includes(b.dept)); bx.hidden = !m.checked; bx.innerHTML = l.length ? l.map((b) => `<label class="chk"><input type="checkbox" value="${esc(b.mail.toLowerCase())}"${(a.boxes ? a.boxes.includes(b.mail.toLowerCase()) : !all || !b.dept) ? ' checked' : ''}><span>${esc(b.mail)}${b.ready ? '' : '<em>Noch nicht verbunden</em>'}</span></label>`).join('') : `<p class="hint">${all ? 'Es ist noch kein Postfach eingerichtet.' : 'Diese Abteilung hat noch kein Postfach.'}</p>`; };
      fill(); f._bx = boxSet(); m.addEventListener('change', fill); f.dept.addEventListener('change', fill);
    });
    function boxSet() { return [...f.querySelectorAll('.bx input:checked')].map((x) => x.value).join(); }
  }
  const cap1 = (t) => t[0].toUpperCase() + t.slice(1).replace('ue', 'ü');
  function undo(msg, fn) { flash(msg); const b = document.createElement('button'); b.textContent = 'Rückgängig'; b.className = 'undo'; b.onclick = () => { fn(); b.parentElement.remove(); }; document.getElementById('flashes').lastChild.append(b); }
  root.addEventListener('input', (e) => { const i = e.target.dataset?.step; if (i != null && T.steps?.[i]) { T.steps[i][T.steps[i].op === 'task' ? 'title' : 'text'] = e.target.value; grow(e.target); $('.sd-body', E.side)._h = null; } });
  root.addEventListener('change', (e) => { if (e.target.dataset?.a === 'move') call('move', { key: T.sel, dept: e.target.value }); const v = e.target.closest?.('.vo'); if (v && !('form' in v.dataset)) call('voice-set', { kind: v.dataset.vo, id: v.dataset.id, voice: v.value || null }).then(async () => { T.voRedraw?.(); const id = v.value; if (id && !(await deck.sayStatus()).ready) V.sample(id); }); });
  if (localStorage.getItem('termdeck.side')) root.classList.add('side-wide');
  // Meeting: Was die Gesprächspartner dürfen. Beides ist bei jedem Start aus und endet mit dem Gesprächsmodus.
  const meet = T.meet = { pw: false, room: false, get hear() { return this.pw || this.room; }, set hear(v) { this.pw = v; }, order: false, apps: [], keys: new Set(), wait: false };
  const GUEST_OPS = ['ask', 'send', 'task', 'handover', 'consult', 'dialog'], guestOk = (l) => meet.order && l?.length && l.every((s) => GUEST_OPS.includes(s.op) && ![s.to, s.from, s.with].some((n) => n && (TeamIntent.findAgent(n, T.state.agents) || {}).human));
  T.guestOk = guestOk;
  function meetBar() {
    const el = $('.meet-bar', E.cmd); el.hidden = !meeting; if (!meeting) return; /* eigene Räume schalten das im Meeting selbst */ const sw = (k, on, t, sub) => `<label class="sw-l"><span class="sw"><input type="checkbox" data-meet="${k}"${on ? ' checked' : ''}${meet.wait ? ' disabled' : ''}><i></i></span><span><b>${t}</b><em>${esc(sub)}</em></span></label>`;
    put(el, sw('hear', meet.pw, 'Meeting hört die Agenten', meet.wait ? 'wird eingerichtet …' : !meet.hear ? 'nur du hörst sie' : meet.apps.length ? `läuft über ${meet.apps.join(', ')}` : 'wartet auf ein Meeting, sonst dort „TARVI-Mikrofon“ wählen') + sw('order', meet.order, 'Meeting darf Aufträge geben', meet.order ? 'fragen, beauftragen, bestätigen' : 'Aufträge brauchen dein Ja'));
  }
  async function setMeet(k, on) {
    if (k === 'order') { meet.order = on; return meetBar(); }
    meet.wait = true; meetBar(); const r = await deck.shareSet(on).catch((e) => ({ error: String(e.message || e) })); meet.wait = false; meet.hear = !!r.on && on; meet.apps = r.apps || []; if (r.error) flash(r.error); if (!on) meet.keys.clear(); await V.share(meet.hear ? r.label : null); meetBar();
    if (meet.hear) V.speak(`Hallo zusammen, hier ist ${T.state.settings.name || 'die Zentrale'}. Ihr könnt mich jetzt hören.`, { force: true, guests: true });
  }
  E.cmd.addEventListener('change', (e) => { const k = e.target.dataset?.meet; if (k) setMeet(k, e.target.checked); });
  deck.onShare((d) => { if (d.error) flash(d.error); if (!d.on && meet.pw) { meet.hear = false; V.share(null); } meet.apps = d.apps || []; meetBar(); });
  const syncMeet = () => { if (!meeting) { if (meet.pw) setMeet('hear', false); meet.order = false; } meetBar(); const b = $('.cmd-duo', E.cmd); b.classList.toggle('on', meeting); b.title = meeting ? 'Gesprächsmodus ist an: Mikrofon und Systemton werden gehört' : 'Gesprächsmodus: auch dein Gegenüber aus dem Meeting hören'; b.setAttribute('aria-pressed', meeting); };
  // Kurzbericht anhören; ein zweiter Klick hält ihn an
  async function hear(key) {
    if (V.who === key) return V.hush(); if (T.brief) return;
    if (V.silent()) return flash(V.why());
    T.brief = key; draw(); const r = await call('brief', { key }); T.brief = null; draw();
    if (r.ok) V.speak(r.text, { force: true, voice: r.voice, who: key });
  }
  root.addEventListener('change', (e) => { const i = e.target.dataset?.stepto; if (i == null || !T.steps?.[i]) return; const s = T.steps[i], v = e.target.value; T.steps[i] = v.startsWith('neu:') ? { op: 'hire', dept: v.slice(4), text: s.text, folder: s.op === 'hire' ? s.folder : undefined } : { op: 'send', to: v, text: s.text }; drawSide(); });
  root.addEventListener('change', (e) => { if (e.target.dataset?.hush !== undefined) call('settings', { patch: { hush: e.target.value } }); });
  root.addEventListener('change', (e) => { if (e.target.dataset?.talks === undefined) return; T.state.settings.talks = e.target.checked; if (!e.target.checked) V.dropTalk(); call('settings', { patch: { talks: e.target.checked } }); });
  root.addEventListener('change', (e) => { if (e.target.dataset?.duck === undefined) return; call('settings', { patch: { duck: e.target.checked } }); if (!e.target.checked) deck.duck(0); });
  root.addEventListener('change', (e) => { const k = e.target.dataset?.keep; if (k) call('keep-awake', { key: k, on: e.target.checked }); });
  root.addEventListener('dblclick', (e) => { const c = e.target.closest('.card'); const a = c && agent(c.dataset.key); if (a?.ptyId) openTerm(a.ptyId); else if (a?.asleep) call('wake', { key: a.key }); });
  E.input.addEventListener('input', () => grow(E.input));
  E.input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); E.cmd.requestSubmit(); } });
  E.cmd.addEventListener('submit', (e) => { e.preventDefault(); const v = E.input.value; if (T.busy) return flash(`${die()} antwortet gerade noch.`); E.input.value = ''; grow(E.input); ask(v, false, { files: takeFiles('zentrale') }); });

  // ---------- Tasten ----------
  const typing = (t) => t?.closest?.('input,textarea,select,.xterm');
  // ---------- Live-Gespräch mit der Zentrale: beginnt und endet nur auf Klick oder auf Zuruf ----------
  const LIVEPREIS = { schnell: 'Etwa 2 bis 3 Cent je Minute', stark: 'Etwa 5 bis 10 Cent je Minute' };
  const Live = (() => {
    const B = root.querySelector('.live-bar'), WORT = { start: 'verbindet …', bereit: 'hört zu', hoert: 'hört dir zu', denkt: 'überlegt …', spricht: 'spricht' }; let sek = 0, usd = 0, vonAuftrag = false, duckT = 0, zeile = '';
    const eur = (x) => (x < 0.01 ? 'unter 1 ct' : `ca. ${Math.round(x * 100)} ct`), letzte = () => T.chat.filter((x) => x.text && !x.sys).slice(-8).map((x) => `${x.who === 'me' ? 'Leitung' : 'Zentrale'}: ${cut(x.text, 200)}`).join(' | ');
    const zeig = (o) => { T.chat.push({ t: Date.now(), ...o }); T.chat = T.chat.slice(-40); drawSide(); };
    async function stand() { const s = T.state, w = waitsNow(), n = { working: 'arbeitet', background: 'arbeitet im Hintergrund', waiting: 'wartet auf dich', done: 'ist fertig' }; const l = s.agents.filter((a) => n[a.state] && !a.human).slice(0, 14).map((a) => `${a.name} ${n[a.state]}${a.title ? ` (${cut(a.title, 90)})` : ''}`); return `${l.join('. ') || 'Niemand arbeitet gerade.'}${w.length ? ` Offene Fragen: ${w.slice(0, 4).map((x) => `${x.name}: ${cut(x.text, 160)}`).join(' ')}` : ''}${T.steps ? ' Ein Vorschlag wartet auf ein Ja.' : ''}`; }
    async function werkzeug(n, a, t) {
      if (n === 'auftrag') {
        for (let i = 0; T.busy && i < 300; i++) await new Promise((r) => setTimeout(r, 100)); if (T.busy) return 'Die Zentrale arbeitet noch am letzten Auftrag. Bitte gleich noch einmal.'; { const w = String(t).replace(/\s+/g, ' ').trim(), i = T.chat.findLastIndex((x) => x.lv && w.endsWith(x.text.replace(/\s+/g, ' ').trim())); if (i >= 0) T.chat.splice(i, 1); } /* nur dieser Satz steht gleich noch einmal da, alles andere Gesagte bleibt */ const n0 = T.chat.at(-1); await ask(t, false); const i = n0 ? T.chat.lastIndexOf(n0) : -1, l = T.chat.slice(i + 1).filter((x) => x.who === 'z').map((x) => x.text); vonAuftrag = true;
        return `${l.join(' ') || (T.said?.isConnected && T.said.textContent) || 'Ist erledigt.'}${T.steps ? ' [Das ist noch nicht ausgeführt und wartet auf das Ja der Person. Frage danach.]' : ''}`;
      }
      if (n === 'eintragen') { const r = await deck.buero('erfassen', { text: String(a.satz || t).slice(0, 300), bereich: ['privat', 'firma'].includes(a.bereich) ? a.bereich : '' }); if (r.error) return r.error; return `${r.text}${r.frage && r.id ? ` (id: ${r.id})` : ''}`; }
      if (n === 'zuordnen') { const r = await deck.buero('zuordnen', { id: String(a.id || ''), bereich: a.bereich }); return r.error || r.text || 'Erledigt.'; }
      if (n === 'einkaufsliste') { const r = await deck.buero('p.einkauf'); if (r.error) return r.error; return r.listen.map((l) => { const o = l.dinge.filter((x) => !x.done_at); return `${l.name}: ${o.length ? o.map((x) => `${[x.quantity, x.name].filter(Boolean).join(' ')}${x.shop ? ` bei ${x.shop}` : ''}`).join(', ') : 'leer'}`; }).join('. '); }
      if (n === 'monat') { const r = await deck.buero('p.tabelle', /^\d{4}-\d{2}$/.test(a.monat || '') ? { monat: a.monat } : {}), e = (c) => `${(c / 100).toFixed(2).replace('.', ',')} Euro`; return r.error || `${r.monat}: Fixkosten ${e(r.fix)}, variable Kosten ${e(r.variabel)}, Einnahmen ${e(r.ein)}, übrig ${e(r.bleibt)}. Feste Posten: ${r.fixe.slice(0, 12).map((x) => `${x.name} ${e(x.amount)}`).join(', ') || 'keine'}.`; }
      if (n === 'stand') return stand(); return 'Dieses Werkzeug gibt es nicht.';
    }
    const L = window.makeLive({
      verbinden: (sdp) => deck.live('start', { sdp, name: zn(), ich: T.state.settings.me || T.state.settings.boss || '', namen: T.state.agents.map((a) => a.name), stimme: T.state.settings.voice }), ton: (op, a) => deck.live(op, a), kosten: (usage) => deck.live('kosten', { usage }),
      werkzeug: async (n, a, t) => deck.live('sauber', { text: await werkzeug(n, a, t) }), ich: (t, seit) => { zeile = t; const i = seit ? T.chat.findIndex((x) => x.who === 'z' && x.lz && x.t > seit) : -1; /* die Antwort kann schneller sein als die Mitschrift */ if (i >= 0) { T.chat.splice(i, 0, { who: 'me', text: t, t: seit, lv: 1 }); drawSide(); } else zeig({ who: 'me', text: t, lv: 1 }); leiste(); }, sie: (t, fertig) => { zeile = t; if (fertig) { if (vonAuftrag) vonAuftrag = false; else zeig({ who: 'z', text: t, lz: 1 }); } leiste(); },
      state: (s) => { if (!s) return; V._mode({ start: 'think', bereit: 'listen', hoert: 'listen', denkt: 'think', spricht: 'speak' }[s]); leiste(); }, pegel: (v) => V._level(v), zeit: (s, k) => { if (V.silent()) return ende(); if (Date.now() > duckT) { duckT = Date.now() + 2500; deck.duck(6000, true).catch(() => {}); } if (s === sek) return; sek = s; usd = k; leiste(); }, fehler: (t) => flash(t),
      ende: async (g, s) => { T.leitung = null; V._level(0); V._mode('idle'); deck.duck(0).catch(() => {}); const kost = usd; deck.live('ende').catch(() => {}); leiste(); for (const x of T.chat) delete x.lv; if (s > 2 || kost) zeig({ who: 'z', text: `${{ still: 'Lange war es still, deshalb habe ich das Gespräch beendet.', lang: 'Nach 55 Minuten endet ein Live-Gespräch. Du kannst gleich ein neues beginnen.', verbindung: 'Die Sprachverbindung ist abgebrochen. Du kannst gleich ein neues Gespräch beginnen.', mikro: 'Das Mikrofon wurde getrennt, deshalb ist das Gespräch zu Ende.' }[g] || 'Gespräch beendet.'} ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} Minuten${kost ? `, ${eur(kost)}` : ''}.` }); if (['verbindung', 'mikro'].includes(g)) flash('Das Live-Gespräch ist abgebrochen.'); },
    });
    deck.onLiveTon?.((n, b) => L.ton(n, b)); let gemeldet = 0; deck.onLiveStumm?.(() => { if (Date.now() - gemeldet > 60000) { gemeldet = Date.now(); flash('Die Stimme antwortet gerade nicht. Der Text steht im Chat.'); } });
    function leiste() {
      const an = !!T.leitung; B.hidden = !an; root.classList.toggle('im-live', an); const k = root.querySelector('.cmd-live'); if (k.classList.contains('on') !== an) { k.classList.toggle('on', an); k.title = an ? 'Gespräch beenden' : 'Live-Gespräch mit der Zentrale beginnen'; } if (!an) return void put(B, '');
      put(B, `<span class="lv-p ${L.leise ? 'aus' : ''}" aria-hidden="true"><i></i><i></i><i></i></span><span class="lv-t"><b>Live-Gespräch</b><em>${L.leise ? 'Dein Mikrofon ist aus' : WORT[L.state] || ''}</em></span><span class="lv-z">${Math.floor(sek / 60)}:${String(sek % 60).padStart(2, '0')}${sek > 5 ? `<i>${eur(usd)}</i>` : ''}</span><button type="button" class="ib lv-m" data-a="live-mic" aria-pressed="${L.leise}" title="${L.leise ? 'Mikrofon einschalten' : 'Mikrofon ausschalten'}">${ic(L.leise ? 'micoff' : 'mic')}<span>${L.leise ? 'Mikro an' : 'Stumm'}</span></button><button type="button" class="lv-x" data-a="live">Gespräch beenden</button>${zeile && root.classList.contains('side-off') ? `<p>${esc(cut(zeile, 180))}</p>` : ''}`);
    }
    async function los() {
      if (V.silent()) return flash(V.why()); if (window.phoneUi?.busy()) return flash('Gerade läuft ein Telefonat.'); if (T.meet.on || T.meet.hear) return flash('Im Meeting geht kein Live-Gespräch.'); const z = await deck.live('zustand'); if (!z.weg) return dialog(z);
      V.stopAll(); T.leitung = L; sek = 0; usd = 0; zeile = ''; vonAuftrag = false; select(null, 'zentrale'); leiste(); const r = await L.start(); if (r.error) { T.leitung = null; V._mode('idle'); leiste(); deck.live('ende').catch(() => {}); if (r.error === 'abgebrochen') return; if (r.key) return dialog(await deck.live('zustand')); flash(r.error); }
    }
    const ende = () => { if (!L.an) { T.leitung = null; return leiste(); } if (L.state === 'start') { T.leitung = null; V._mode('idle'); } L.ende(); };
    async function dialog(z) {
      z = z || await deck.live('zustand'); const S = { marin: 'Marin, warm', cedar: 'Cedar, tief', coral: 'Coral, hell', sage: 'Sage, ruhig', shimmer: 'Shimmer, klar', ballad: 'Ballad, erzählend' }, w = (n, v, t, s, an) => `<label class="lv-w"><input type="radio" name="${n}" value="${v}"${an ? ' checked' : ''}><span><b>${t}</b><small>${s}</small></span></label>`;
      modal(`${mHead('Live-Gespräch')}<p class="hint">Sprich frei mit ${esc(die())}, wie am Telefon. Aufträge laufen währenddessen. Es beginnt und endet nur, wenn du es willst.</p>${z.weg ? '' : '<label>OpenAI-Schlüssel<input name="key" type="password" autocomplete="off" placeholder="sk-…"><small>Damit entstehen Kosten in deinem OpenAI-Konto. Der Schlüssel bleibt verschlüsselt auf diesem Rechner.</small></label>'}<fieldset><legend>Stimme</legend>${w('stimme', 'eigen', 'Die Stimme deiner Zentrale', 'Klingt wie immer und kostet nichts extra', z.stimme === 'eigen')}<div class="lv-s">${z.stimmen.map((x) => w('stimme', x, S[x] || x, '', z.stimme === x)).join('')}</div><small>Die sechs Stimmen darunter kommen direkt vom Sprachmodell und antworten am schnellsten.</small></fieldset><fieldset><legend>Sprachmodell</legend>${w('modell', 'schnell', 'Schnell und günstig', LIVEPREIS.schnell, z.modell === 'schnell')}${w('modell', 'stark', 'Gründlicher', LIVEPREIS.stark, z.modell === 'stark')}</fieldset><footer><button type="button" data-a="modal-x">Schließen</button><button class="pri">${z.weg ? 'Speichern' : 'Verbinden'}</button></footer>`, { onSubmit: async (f) => { if (f.key) { const r = await deck.live('schluessel', { key: f.key.value }); if (r.error) { flash(r.error); return false; } } const r = await deck.live('wahl', { stimme: f.stimme.value, modell: f.modell.value }); flash(r.error || (T.leitung ? 'Gilt ab dem nächsten Gespräch.' : 'Gespeichert.')); } });
    }
    return { los, ende, leiste, dialog, melde: L.melde, stumm: () => L.stumm(), bisher: letzte, get an() { return !!T.leitung; }, _L: L, _werkzeug: werkzeug };
  })();
  let spaceAt = 0;
  window.addEventListener('keydown', (e) => {
    if (!isOn() || termPane || meetEl.style.display === 'flex' || takeEl.style.display === 'flex') return;
    if (e.key === 'Escape') {
      if (!E.menu.hidden) closeMenu(); else if (V.active()) { V.stopAll(); } else if (!E.modal.hidden) closeModal(); else if (T.busy) deck.zentraleCancel(); else if (typing(e.target)) e.target.blur(); else if (T.sel || (T.peek && root.classList.contains('side-off'))) { T.peek = false; select(null); } else return;
      e.preventDefault(); return;
    }
    if (typing(e.target) || !E.modal.hidden || e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.code === 'Space') { e.preventDefault(); if (e.repeat) return; spaceAt = Date.now(); V.talk(); return; }
    const c = e.target.closest?.('.card');
    if (e.key === 'Enter' && c?.dataset.key) { e.preventDefault(); return e.shiftKey && agent(c.dataset.key)?.ptyId ? openTerm(agent(c.dataset.key).ptyId) : select(c.dataset.key); }
    if (e.key === '/') { e.preventDefault(); E.input.focus(); }
    if (e.key === 'c' || e.key === 'C') { e.preventDefault(); side(); }
  });
  window.addEventListener('keyup', (e) => { if (e.code === 'Space' && spaceAt) { const held = Date.now() - spaceAt; spaceAt = 0; if (isOn() && held > 500) V.finish(); } }); // gedrückt halten = Sprechtaste

  // ---------- Ziehen: Karte → Karte (weitergeben), Karte → Abteilung (versetzen), Aufgabe → Karte (delegieren) ----------
  const cable = $('.w-cable', E.svg);
  // Was man zieht, hat Masse: Es hängt an einer Feder an der Hand und pendelt nach
  const hand = { x: 0, y: 0 };
  function swing(e) {
    Object.assign(hand, { x: e.clientX, y: e.clientY }); if (reduced.matches) return; let x = hand.x, y = hand.y, vx = 0, vy = 0, a = 0, va = 0, t0 = performance.now();
    const tick = (now) => {
      if (!drag?.on) return; const dt = Math.min(0.05, (now - t0) / 1000), n = Math.max(1, Math.ceil(dt / 0.004)), q = dt / n; t0 = now;
      for (let i = 0; i < n; i++) { const ax = (hand.x - x) * 420 - vx * 25, ay = (hand.y - y) * 420 - vy * 25; vx += ax * q; vy += ay * q; x += vx * q; y += vy * q; va += (-a * 95 - va * 7 - vx * 0.11) * q; a += va * q; }
      ghostEl.style.left = x + 'px'; ghostEl.style.top = y + 'px'; ghostEl.style.transform = `translate(-34px,-8px) rotate(${Math.max(-16, Math.min(16, a * 9)).toFixed(2)}deg)`; requestAnimationFrame(tick);
    }; requestAnimationFrame(tick);
  }
  root.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !E.modal.hidden || (e.target.closest('button,select,input,textarea') && !e.target.closest('.d-name'))) return;
    const c = e.target.closest('.card[data-key]'), t = e.target.closest('.task[data-task]'), dh = e.target.closest('.d-head');
    if (dh) drag = { lane: dh.parentElement.dataset.dept, el: dh.parentElement, x: e.clientX, y: e.clientY, on: false, id: e.pointerId };
    else if (c || (t && !t.classList.contains('st-done'))) drag = { key: c?.dataset.key, task: t?.dataset.task, el: c || t, x: e.clientX, y: e.clientY, on: false, id: e.pointerId };
  });
  const toText = (id) => (id === ALL.id ? 'für alle Abteilungen da' : `nach ${label(deptOf(id))} versetzen`);
  window.addEventListener('pointermove', (e) => {
    if (!drag) return;
    if (!drag.on) { if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 7) return; drag.on = true; root.classList.add('dragging'); if (drag.key) { root.classList.add('dragging-agent'); lanes.get(agent(drag.key)?.dept)?.el.classList.add('own'); } drag.el.classList.add('lifted'); getSelection()?.removeAllRanges(); ghostEl.classList.add('mass'); ghostEl.innerHTML = drag.lane ? `<i class="g-bar" style="background:${deptOf(drag.lane).color}"></i><b>${esc(deptOf(drag.lane).name)}</b>` : drag.key ? `${face(agent(drag.key), 'idle')}<b>${esc(agent(drag.key)?.name)}</b>` : `<b>${esc(cut($('b', drag.el)?.textContent, 60))}</b>`; if (drag.key) ghostEl.style.setProperty('--c', aColor(agent(drag.key))); ghostEl.style.display = 'flex'; swing(e); }
    hand.x = e.clientX; hand.y = e.clientY; if (reduced.matches) { ghostEl.style.left = hand.x + 14 + 'px'; ghostEl.style.top = hand.y + 14 + 'px'; }
    if (drag.lane) return laneOver(e);
    const under = document.elementFromPoint(e.clientX, e.clientY), gap = drag.key ? gapAt(under, e.clientX, e.clientY) : null; line(gap?.r);
    if (gap) { drag.over?.classList.remove('drop'); drag.over = null; drag.target = { gap }; ghostEl.dataset.hint = gap.dept === agent(drag.key)?.dept ? 'hier einordnen' : toText(gap.dept); cable.setAttribute('hidden', ''); return; }
    const c = under?.closest?.('.card[data-key]'), d = under?.closest?.('.dept');
    const src = agent(drag.key), okC = c && c.dataset.key !== drag.key && here(agent(c.dataset.key)) ? c : null, okD = !okC && d && (!src || d.dataset.dept !== src.dept) ? d : null;
    if (drag.over !== (okC || okD)) { drag.over?.classList.remove('drop'); drag.over = okC || okD; drag.over?.classList.add('drop'); }
    drag.target = okC ? { key: okC.dataset.key } : okD ? { dept: okD.dataset.dept } : null;
    ghostEl.dataset.hint = drag.target ? (drag.target.key ? `an ${agent(drag.target.key).name} ${drag.key ? 'weitergeben' : 'delegieren'}` : drag.key ? toText(drag.target.dept) : drag.target.dept === ALL.id ? 'neue Kraft für alle Abteilungen' : `neue Kraft in ${label(deptOf(drag.target.dept))}`) : '';
    if (drag.key) { const o = E.canvas.getBoundingClientRect(), r = drag.el.getBoundingClientRect(), x1 = r.left - o.left + 34, y1 = r.top - o.top + 30, x2 = e.clientX - o.left, y2 = e.clientY - o.top; cable.removeAttribute('hidden'); cable.setAttribute('d', `M${x1} ${y1}Q${(x1 + x2) / 2} ${Math.max(y1, y2) + 60} ${x2} ${y2}`); }
  });
  // Einfügestelle: eine schmale Linie zwischen den Karten oder Abteilungen
  const lineEl = Object.assign(document.createElement('div'), { className: 'drop-line', hidden: true }); E.canvas.append(lineEl);
  function line(r) { lineEl.hidden = !r; if (!r) return; const o = E.canvas.getBoundingClientRect(); Object.assign(lineEl.style, { left: r.x - o.left + 'px', top: r.y - o.top + 'px', width: r.w + 'px', height: r.h + 'px' }); }
  // Zwischen zwei Karten oder am Rand einer Karte: einordnen. Mitten auf der Karte: weitergeben.
  function gapAt(under, x, y) {
    const body = under?.closest?.('.d-body'), lane = body?.closest('.dept'); if (!body) return null; const c = under.closest('.card[data-key]');
    if (c) { const r = c.getBoundingClientRect(); if (lane === E.cross ? x > r.left + 26 && x < r.right - 26 : y > r.top + 13 && y < r.bottom - 13) return null; }
    const flat = lane === E.cross; // hier liegen die Karten nebeneinander
    const units = [...body.querySelectorAll(':scope > .unit')].filter((u) => u.querySelector('.card')?.dataset.key), at = units.findIndex((u) => { const r = u.querySelector('.card').getBoundingClientRect(); return flat ? y < r.bottom && x < r.left + r.width / 2 : y < r.top + r.height / 2; }), i = at < 0 ? units.length : at, keys = units.map((u) => u.querySelector('.card').dataset.key), own = keys.indexOf(drag.key);
    if (own >= 0 && (i === own || i === own + 1)) return null; if (!units.length) return null;
    const ref = (units[i] || units.at(-1)).querySelector('.card').getBoundingClientRect(), end = units.at(-1).getBoundingClientRect(), next = keys.filter((k) => k !== drag.key); next.splice(own >= 0 && own < i ? i - 1 : i, 0, drag.key);
    return { dept: lane.dataset.dept, keys: next, r: flat ? { x: units[i] ? ref.left - 9 : ref.right + 7, y: ref.top, w: 2, h: ref.height } : { x: ref.left, y: units[i] ? ref.top - 7 : end.bottom + 5, w: ref.width, h: 2 } };
  }
  // Abteilungen nebeneinander, Bereiche untereinander, in eine andere Abteilung oder auf den Kopf eines Bereichs, dann liegen sie darin
  function laneOver(e) {
    const me = deptOf(drag.lane), el = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.dept:not(.tm-cross)'); let t = null, r = null, hint = '';
    if (el && me.parent) {
      const sub = el.classList.contains('sub-dept'), d = deptOf(el.dataset.dept), hd = sub && !inside(d.id, me.id) && d.id !== me.parent && lanes.get(d.id).head.getBoundingClientRect(), into = hd && e.clientY > hd.top + hd.height * 0.3 && e.clientY < hd.top + hd.height * 0.7, up = sub && !into ? d.parent : d.id, l = kidsOf(up).filter((x) => x.id !== me.id), q = el.getBoundingClientRect();
      if (inside(d.id, me.id)) t = null; else if (into) { t = { before: null, parent: up }; r = { x: q.left + 14, y: hd.bottom, w: q.width - 28, h: 2 }; } else if (sub) { const low = e.clientY > q.top + q.height / 2, i = l.findIndex((x) => x.id === d.id) + (low ? 1 : 0); t = { before: l[i]?.id || null, parent: up }; r = { x: q.left, y: low ? q.bottom + 6 : q.top - 8, w: q.width, h: 2 }; } else if (!sub && up !== me.parent) { const h = lanes.get(up).subs.getBoundingClientRect(); t = { before: null, parent: up }; r = { x: h.left, y: h.top + 2, w: h.width, h: 2 }; }
      if (t) hint = up === me.parent ? 'hier einordnen' : `in ${label(deptOf(up))} einordnen`;
    } else if (el) {
      const top = lanes.get(upOf(el.dataset.dept).at(-1).id).el, l = topDepts().filter((x) => x.id !== me.id), q = top.getBoundingClientRect(), one = topDepts().every((x) => Math.abs(lanes.get(x.id).el.getBoundingClientRect().left - q.left) < 5);
      if (top.dataset.dept !== me.id) { const after = one ? e.clientY > q.top + q.height / 2 : e.clientX > q.left + q.width / 2, i = l.findIndex((x) => x.id === top.dataset.dept) + (after ? 1 : 0); t = { before: l[i]?.id || null, parent: null }; r = one ? { x: q.left, y: after ? q.bottom + 10 : q.top - 12, w: q.width, h: 2 } : { x: after ? q.right + 14 : q.left - 16, y: q.top, w: 2, h: Math.max(80, q.height) }; hint = 'hier einordnen'; }
    }
    drag.target = t && { lane: t }; line(r); ghostEl.dataset.hint = hint;
  }
  // Neu ordnen, und alles gleitet mit einer Feder an seinen Platz
  async function arrange(op, args) {
    const els = [...[...lanes.values()].map((l) => l.el), ...[...cards.values()].map((c) => c.el)], was = new Map(els.map((x) => [x, x.getBoundingClientRect()])); const r = await call(op, args); if (!r.ok) return false; draw(); if (reduced.matches) return true;
    const now = new Map(els.map((x) => [x, x.getBoundingClientRect()])), shift = (x) => { const a = was.get(x), b = now.get(x); return a && b ? [a.left - b.left, a.top - b.top] : [0, 0]; };
    for (const x of els) { let [dx, dy] = shift(x); for (let p = x.parentElement?.closest('.dept'); p; p = p.parentElement?.closest('.dept')) if (was.has(p)) { const [px, py] = shift(p); dx -= px; dy -= py; break; } if (Math.abs(dx) + Math.abs(dy) < 2) continue; x.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: 950, easing: SPRING }).onfinish = wires; }
    E.svg.animate([{ opacity: 0 }, { opacity: 0, offset: 0.6 }, { opacity: 1 }], { duration: 1000 }); setTimeout(wires, 1000); return true;
  }
  const endDrag = (go) => {
    const d = drag; drag = null; if (!d?.on) return;
    root.classList.remove('dragging', 'dragging-agent'); for (const l of lanes.values()) l.el.classList.remove('own'); d.el.classList.remove('lifted'); d.over?.classList.remove('drop'); ghostEl.style.display = 'none'; ghostEl.classList.remove('mass'); ghostEl.style.transform = ''; ghostEl.dataset.hint = ''; cable.setAttribute('hidden', ''); line(null);
    const eat = (ev) => { ev.stopPropagation(); ev.preventDefault(); }; window.addEventListener('click', eat, { capture: true, once: true }); setTimeout(() => window.removeEventListener('click', eat, true), 60); // Klick nach dem Loslassen zählt nicht
    if (d.late) draw();
    if (!go || !d.target) return;
    if (d.lane) arrange('dept-order', { id: d.lane, ...d.target.lane });
    else if (d.target.gap) { const from = agent(d.key)?.dept, to = d.target.gap.dept; arrange('order', { key: d.key, dept: to, keys: d.target.gap.keys }).then((k) => k && from !== to && undo(nowIn(agent(d.key)?.name, to), () => call('move', { key: d.key, dept: from }))); }
    else if (d.key && d.target.key) giveDialog(d.key, d.target.key);
    else if (d.key) moveTo(d.key, d.target.dept);
    else if (d.target.key) call('task-assign', { id: d.task, key: d.target.key }).then((r) => { if (r.ok) flash(`Delegiert an ${agent(d.target.key)?.name}`); });
    else hireDialog(d.target.dept, { taskId: d.task });
  };
  window.addEventListener('pointerup', () => endDrag(true)); window.addEventListener('pointercancel', () => endDrag(false)); window.addEventListener('blur', () => endDrag(false));

  // ---------- Stimme: zuhören, denken, sprechen ----------
  const V = (() => {
    let mode = 'idle', L = null, starting = null, ac = null, an = null, playing = null, queue = [], pumping = false, dictBusy = 0, hg = 0, tint = null, stream = null, after = null, level = 0, gen = 0, note = '';
    const api = { can: false, who: null };
    deck.sayAvailable().then((v) => { api.can = v; });
    // Zustand der Zentrale immer in Worten und mit eigenem Symbol
    const stateLine = () => { root.toggleAttribute('data-dict', mode === 'listen' && !!L?.field);
      const p = T.state?.paused && mode === 'idle', who = api.who && agent(api.who)?.name;
      const [t, sub, icon] = p ? ['Alles angehalten', '', 'stop'] : { listen: L?.field ? ['Diktat', L.key ? `für ${agent(L.key)?.name || ''}` : 'ins Textfeld', 'mic'] : ['Hört zu', 'Einfach sprechen', 'mic'], hear: ['Versteht', '', 'mic'], think: ['Denkt nach', '', 'dots'], speak: [who ? `${who} spricht` : 'Spricht', 'Antippen unterbricht', 'vol'] }[mode] || ['Mikrofon aus', 'Antippen oder Leertaste', 'micoff'];
      const says = mode === 'speak' && !p, sp = says && who && agent(api.who), nm = who || zn() || 'Zentrale';
      put($('.orb-st b', root), sp ? `<span class="orb-who" style="--c:${aColor(sp)}">${face(sp, sp.state)}<span>${esc(t)}</span></span>` : esc(t)); put($('.orb-st i', root), esc(sub));
      root.classList.toggle('says', says); if (says && !note) put(E.cmdState, `<button type="button" class="now-says" data-a="hush" title="Alle Ansagen stoppen" style="--c:${sp ? aColor(sp) : 'light-dark(#045a4d, #7fe3cd)'}">${EQ}<span>${esc(nm)} spricht</span><b>${ic('stop')}Stopp</b></button>`); else if ($('.now-says', E.cmdState)) put(E.cmdState, esc(note)); put($('.orb-ic', root), ic(icon)); { const em = $('.z-head em', E.side); if (em && T.state) put(em, restText()); }
    };
    const setMode = (m, n = '') => { mode = m; note = n; root.dataset.voice = m; stateLine(); E.cmdState.textContent = n || { listen: 'Ich höre zu …', hear: 'Verstehe …', think: `${die()} denkt nach …`, speak: '' }[m] || ''; if (!T.leitung && (m === 'listen' || m === 'hear')) { E.cmdState._h = null; put(E.cmdState, `<span class="rec-now"><span>${esc(E.cmdState.textContent)}</span><button type="button" data-a="rec-x" title="Aufnahme verwerfen, nichts abschicken (Esc)">${ic('x')}Abbrechen</button></span>`); } orbKick(); };
    // Spracheingabe verwerfen: beim Zuhören und auch noch, während das Gesagte erkannt wird
    api.discard = () => { if (L || starting) { const fld = L?.field; end(false); if (!fld) flash('Aufnahme verworfen, nichts abgeschickt.'); } else if (mode === 'hear') { hg++; setMode('idle'); flash('Aufnahme verworfen, nichts abgeschickt.'); } };
    const off = () => T.state?.settings.announce === false, why = () => (off() ? 'TARVI ist stumm geschaltet. Der durchgestrichene Lautsprecher oben schaltet die Stimmen wieder ein.' : 'Während der Meeting-Aufnahme bleibt TARVI stumm, sonst landet die Stimme im Protokoll.'), silent = () => off() || (!!meetState?.recording && !T.meet?.hear); // laufende Meeting-Aufnahme: zuhören ja, sprechen nein (es käme ins Protokoll)
    const muted = () => silent() || !!rec || !!voiceStarting || !!L?.field || dictBusy > 0;
    const setWho = (k) => { if (api.who === k) return; api.who = k; tint = k ? aColor(agent(k)) : null; root.classList.toggle('one-says', !!k); stateLine(); draw(); paintWho(); };
    deck.onLoopLevel((v) => { if (!L?.loop) return; L.lv = Math.max(L.lv * 0.82, Math.min(1, v * 3)); if (v > 0.02) { L.lvoiced += 80; L.last = performance.now(); } });

    // Aufnahme mit automatischem Ende nach einer Sprechpause
    async function listen({ quiet = 1300, wait = 7000, onDone, field, ta, key }) {
      if (L || starting) return;
      if (rec || voiceStarting) return flash('Es läuft schon eine Spracheingabe.');
      T.heard = new Map(waitsNow().map((w) => [w.key, w.id])); // eine Freigabe gilt nur für das, was beim Sprechen schon zu sehen war
      const st = starting = { cancel: false }; hush(); setMode('listen', 'Mikrofon startet …'); if (!conf()) calm(); deck.team('im-here').catch(() => {});
      let media = null, ctx = null, loop = false;
      const fail = (m) => { media?.getTracks().forEach((t) => t.stop()); ctx?.close(); if (loop) deck.loopStop(); starting = null; setMode('idle'); if (m) flash(m); field?.classList.remove('on'); };
      try {
        const p = await deck.voicePrepare(); if (!p.ok) return fail(p.error);
        media = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
        ctx = new AudioContext(); await ctx.audioWorklet.addModule('voice-worklet.js');
        if (meeting && !st.cancel) { const q = await deck.loopStart(); if (q.ok) { loop = true; quiet = Math.max(quiet, 2500); wait = Math.max(wait, 12000); } else flash(q.error + '. Ich höre nur dein Mikrofon.'); }
      } catch (e) { return fail('Kein Zugriff aufs Mikrofon: ' + e.message); }
      if (st.cancel) return fail();
      starting = null; setMode('listen');
      const src = ctx.createMediaStreamSource(media), node = new AudioWorkletNode(ctx, 'termdeck-capture'), z = ctx.createGain(); z.gain.value = 0; src.connect(node); node.connect(z); z.connect(ctx.destination);
      const l = L = { media, ctx, chunks: [], t0: performance.now(), floor: 0.004, voiced: 0, last: 0, onDone, field, ta, key, rate: ctx.sampleRate, loop, lv: 0, lvoiced: 0 }; E.meters.hidden = !loop; if (field) { stateLine(); E.cmdState.textContent = ''; }
      node.port.onmessage = (e) => {
        if (L !== l) return;
        const d = e.data; l.chunks.push(d); let s = 0; for (let i = 0; i < d.length; i++) s += d[i] * d[i]; const v = Math.sqrt(s / d.length), now = performance.now(), ms = (d.length / ctx.sampleRate) * 1000;
        level = Math.max(level * 0.88, Math.min(1, v * 7));
        // Grundrauschen mitlernen, damit laute Räume nicht als Sprache gelten
        if (v < l.floor * 2.2) l.floor += (v - l.floor) * 0.03; else l.floor = Math.min(0.02, l.floor * 1.0004);
        if (v > Math.max(0.011, l.floor * 3.2)) { l.voiced += ms; l.last = now; }
        if (l.field) { // Diktat: Nachdenkpausen sind erlaubt, beendet wird von Hand (oder nach langer Stille)
          const s = (now - l.t0) / 1000, heardAny = l.voiced > 180 || l.lvoiced > 300; strip(l, heardAny || s < 6 ? `Nimmt auf ${Math.floor(s / 60)}:${String(Math.floor(s) % 60).padStart(2, '0')}` : 'Ich höre noch nichts. Ist das richtige Mikrofon an?', level);
          if ((heardAny && now - l.last > 20000) || s > 300 || (!heardAny && s > 45)) end(true); return;
        }
        const spoke = l.voiced > 180 || l.lvoiced > 300;
        if ((spoke && now - l.last > quiet && !l.hold) || now - l.t0 > MAX_REC_MS) end(true); else if (!spoke && now - l.t0 > wait && !l.hold) end(false);
      };
      if (spaceAt) l.hold = true; // Leertaste gedrückt: erst beim Loslassen beenden
    }
    // ---------- Diktat in ein Textfeld: läuft unabhängig von den Ansagen und geht nie stillschweigend verloren ----------
    const nameList = () => `Frag mal ${(T.state?.agents || []).find((a) => !a.desk)?.name || 'die Zentrale'}, ob das schon fertig ist. Namen: ${[...(T.state?.agents || []).filter((a) => !a.desk).map((a) => a.name), ...(T.state?.depts || []).flatMap((d) => [d.name, ...(d.projects || []).map((p) => p.name)])].join(', ')}.`;
    const hostOf = (l) => (l.ta?.isConnected ? l.ta : l.key && T.sel === l.key ? $('.sd-compose textarea', E.side) : null); // das Feld kann inzwischen neu gezeichnet sein
    function strip(l, text, lv, again) {
      const ta = hostOf(l); if (l.strip && (!ta || l.strip.previousElementSibling !== (ta.closest('.fld-mic') || ta))) { l.strip.remove(); l.strip = null; } if (!ta || text === null) { l.strip?.remove(); l.strip = null; return; }
      if (!l.strip) { l.strip = Object.assign(document.createElement('div'), { className: 'dict-st' }); l.strip.innerHTML = '<i></i><span></span><button type="button" class="dict-x" title="Aufnahme verwerfen (Esc)">Abbrechen</button><button type="button"></button>'; $('.dict-x', l.strip).onclick = () => { if (L === l) return end(false); l.gone = true; l.guess = l.audio = null; l.send = false; strip(l, null); flash('Diktat verworfen'); }; (ta.closest('.fld-mic') || ta).after(l.strip); $('button:last-child', l.strip).onclick = () => (l.guess ? take(l) : l.audio ? recognize(l) : L === l ? end(true) : null); }
      const b = $('button:last-child', l.strip); $('span', l.strip).textContent = text; b.hidden = lv === undefined && !again; b.textContent = again ? again.label || 'Noch einmal' : 'Fertig'; $('i', l.strip).style.setProperty('--lv', lv || 0); l.strip.classList.toggle('bad', !!again);
    }
    async function endField(l, use) {
      L = null; level = 0; E.meters.hidden = true; l.media.getTracks().forEach((t) => t.stop()); l.ctx.close(); l.field.classList.remove('on'); if (mode === 'listen') setMode('idle');
      if (!use) { if (l.loop) deck.loopStop(); strip(l, null); if (l.voiced > 180) flash('Diktat verworfen'); return; }
      dictBusy++; strip(l, 'Wird erkannt …'); try { const sys = l.loop ? await deck.loopStop() : null; l.audio = mixIn(to16k(l.chunks, l.rate), sys); l.chunks = []; } catch { l.audio = to16k(l.chunks, l.rate); } dictBusy--; return l.gone ? undefined : recognize(l);
    }
    const take = (l) => { const t = l.guess; l.guess = l.audio = null; strip(l, null); l.onDone(t, l); };
    async function recognize(l) {
      if (l.run) return; l.run = true; dictBusy++; strip(l, 'Wird erkannt …'); let r = null; for (let i = 0; i < 2 && !r?.text; i++) { try { r = await deck.voiceTranscribe(l.audio, nameList()); } catch (e) { r = { error: String(e.message || e) }; } if (!r?.error || r.unclear) break; }
      dictBusy--; l.run = false; if (l.gone) return; const text = (r?.text || '').trim();
      if (r?.error) { console.warn('Spracherkennung:', r.error); strip(l, 'Das ließ sich nicht erkennen. Die Aufnahme ist noch da.', undefined, true); return; }
      if (r?.unclear) { l.audio = null; l.send = false; l.guess = r.guess || ''; if (!l.guess) { strip(l, null); return flash('Das war zu undeutlich, ich habe nichts eingefügt. Bitte sprich es noch einmal.'); } strip(l, `Undeutlich. Meintest du: „${r.guess}“?`, undefined, { label: 'Übernehmen' }); return; }
      l.audio = null; strip(l, null); if (!text) { l.send = false; return flash('Nichts verstanden. Prüfe, ob das richtige Mikrofon an ist.'); } l.onDone(text, l);
    }
    async function end(use) {
      const l = L; if (!l) { if (starting) starting.cancel = true; return; } if (l.field) return endField(l, use);
      L = null; level = 0; E.meters.hidden = true; l.media.getTracks().forEach((t) => t.stop()); l.ctx.close(); l.field?.classList.remove('on');
      const heard = l.voiced >= 120 || l.lvoiced >= 300; if (use && heard) setMode('hear');
      const g = ++hg, sys = l.loop ? await deck.loopStop() : null; if (g !== hg) return;
      if (!use || !heard) { setMode('idle'); return; }
      return understand(l, l.voiced >= 120 ? to16k(l.chunks, l.ctx.sampleRate) : null, l.lvoiced >= 300 && sys ? mixIn(new Float32Array(0), sys) : null, g);
    }
    // Scheitert die Erkennung, bleibt die Aufnahme erhalten: erst von selbst ein zweiter Versuch, dann ein Knopf dafür
    async function understand(l, mic, far, g) {
      let err = '', vague = null; const hear = async (x) => { for (let i = 0; i < 2; i++) { let r; try { r = await deck.voiceTranscribe(x, nameList()); } catch (e) { r = { error: String(e.message || e) }; } if (r.unclear) { vague = r; return ''; } if (!r.error) return (r.text || '').trim(); err = r.error; if (g !== hg) break; } return ''; };
      let text = '', other = ''; if (mic) text = await hear(mic); if (g === hg && far) other = await hear(far);
      if (g !== hg) return;
      setMode('idle');
      if (err && !text && !other) { console.warn('Spracherkennung:', err); const f = flash('Das ließ sich nicht erkennen. Deine Aufnahme ist noch da.', true), btn = (t, go) => f.append(Object.assign(document.createElement('button'), { className: 'undo', textContent: t, onclick: go })); btn('Noch einmal', () => { if (L || starting) return; f.remove(); setMode('hear'); understand(l, mic, far, ++hg); }); btn('Verwerfen', () => f.remove()); return; }
      if (!text && !other && vague) { const f = flash(vague.guess ? `Das war undeutlich. Meintest du: „${vague.guess}“?` : 'Das war zu undeutlich, ich habe nichts ausgeführt. Bitte sprich es noch einmal.', !!vague.guess); if (vague.guess) for (const [t, go] of [['Ja, genau', () => l.onDone(vague.guess, '')], ['Neu sprechen', () => api.talk()]]) f.append(Object.assign(document.createElement('button'), { className: 'undo', textContent: t, onclick: () => { f.remove(); go(); } })); return; }
      if (!text && !other) { return flash('Nichts verstanden'); }
      l.onDone(text, other);
    }

    // Wiedergabe: Sätze der Reihe nach, der nächste wird schon erzeugt, während der vorige läuft
    const synth = (t, o = {}) => { const x = { t, at: Date.now(), who: o.who || null, keep: o.keep, o, wav: (api._say || deck.say)(t, o.voice || T.state?.settings.voice).catch(() => null) }; x.wav.then(() => { x.da = true; }); return x; };
    // Wessen Stimme auf sich warten lässt: steht klein unter der letzten Nachricht, bis sie beginnt
    api.late = () => [...new Set([now, ...queue, ...lines.flatMap((l) => l.w)].filter((x) => x?.t && !x.da && Date.now() - x.at > 5000 && !dumb(x.who)).map((x) => x.who || ''))];
    api.again_ = () => { const m = T.missed; T.missed = null; drawSide(); if (m) push(m.t, m.o); };
    let stood = 0;
    // Nach einem Benutzer- oder Gerätewechsel kann die Tonausgabe hängen: dann eine neue öffnen, statt für immer still zu sein
    async function awake() {
      for (let i = 0; i < 3; i++) {
        ac = ac || new AudioContext(); const c = ac, t0 = c.currentTime; await Promise.race([c.resume().catch(() => {}), new Promise((r) => setTimeout(r, 1500))]);
        if (c.state === 'running') { if (c.currentTime > t0) return; for (let k = 0; k < 10; k++) { await new Promise((r) => setTimeout(r, 40)); if (c.currentTime > t0) return; } }
        if (ac === c) { ac = an = null; c.close().catch(() => {}); }
      }
      ac = ac || new AudioContext();
    }
    // Warum kommt kein Ton? Den Grund nennen und gleich den Weg zur Lösung zeigen
    async function noVoice() {
      const s = await deck.sayStatus().catch(() => null), e = s?.error || '', frei = /^(Kostenlose|Grenze)/.test(e), key = frei || /ungültig|403/.test(e), t = e.startsWith('Grenze') ? 'Dein Team ist gerade nicht zu hören: Die Grenze der kostenlosen Nutzung beim Stimmendienst Fish Audio ist erreicht. Die nächsten Sätze versucht TARVI von selbst wieder. Kosten entstehen nicht.' : frei ? 'Dein Team ist gerade nicht zu hören: Der Stimmendienst Fish Audio lehnt die kostenlose Fassung ab. TARVI weicht nicht auf die bezahlte aus. Sieh dort nach deinem Konto.' : key ? 'Dein Team ist gerade nicht zu hören: Der Stimmendienst Fish Audio nimmt den eingetragenen Schlüssel nicht an. Trag ihn bitte neu ein.' : 'Die Stimme ist gerade nicht erreichbar. Der Text steht im Chat.';
      const neu = key && told !== e; if (neu) { told = e; T.chat.push({ who: 'z', t: Date.now(), text: t, go: [frei ? { link: 1, fish: 2, label: 'Fish Audio öffnen' } : { link: 1, fish: 1, label: 'Schlüssel eintragen' }] }); drawSide(); }
      if (!key || ![...E.side.querySelectorAll('.msg')].some((m) => m.dataset.txt === t && m.getClientRects().length)) if (neu || Date.now() - mute > 60000) { mute = Date.now(); flash(t); } // steht es sichtbar im Chat, genügt das
    }
    let told = '', langsam = 0, warten = false; // warten: der Ton entsteht noch, andere Musik bleibt so lange normal laut
    const chatOpen = () => isOn() && !(root.classList.contains('side-off') && !root.classList.contains('side-peek'));
    async function pump() {
      if (pumping) return; pumping = true; const g = gen; let spoke;
      while (queue.length && g === gen) {
        const q = now = queue.shift(), spaet = setTimeout(() => { if (g === gen && !dumb(q.who) && !chatOpen() && Date.now() - langsam > 6e5) { langsam = Date.now(); flash(`${stimmeVon(q.who)} dauert gerade länger. Der Text steht schon im Chat.`); } }, 12000); warten = !q.da; const wav = await q.wav; warten = false; clearTimeout(spaet); if (g !== gen) break; if (dumb(q.who)) { now = null; q.o.done?.(); continue; } if (spoke !== undefined && spoke !== q.who) { await new Promise((r) => setTimeout(r, 550)); if (g !== gen) break; } spoke = q.who; if (!stood && !q.probe) { stood = 1; deck.sayStatus().then((x) => { if (x.ready || !T.state.voices.length || Date.now() - (+localStorage.getItem('termdeck.stimmen.hinweis') || 0) < 864e5) return; localStorage.setItem('termdeck.stimmen.hinweis', Date.now()); T.chat.push({ who: 'z', t: Date.now(), text: x.lost ? 'Der Schlüssel für die Stimmen lässt sich nicht mehr öffnen. Bis du ihn neu einträgst, spricht die Stimme dieses Rechners.' : 'Du hörst gerade die Stimme dieses Rechners. Die Stimmen deines Teams sprechen, sobald Fish Audio verbunden ist.', go: [{ link: 1, fish: 1, label: 'Stimmen freischalten' }] }); drawSide(); }).catch(() => {}); } if (!wav?.byteLength) { if (q.t) { T.missed = { who: q.who, t: q.t, o: { ...q.o, done: null }, at: Date.now() }; drawSide(); } noVoice(); q.o.done?.(); continue; }
        told = ''; if (T.missed) { T.missed = null; drawSide(); }
        try {
          await awake(); // immer: ein noch laufendes „suspend“ würde die Ausgabe sonst für alle anhalten
          if (!an) { an = ac.createAnalyser(); an.fftSize = 512; an.connect(ac.destination); }
          const buf = await ac.decodeAudioData(wav.buffer.slice(wav.byteOffset, wav.byteOffset + wav.byteLength)); if (g !== gen) break;
          await Promise.race([calm(), new Promise((r) => setTimeout(r, 330))]); if (g !== gen) break; // anderer Ton tritt zurück, dann kommt der Satz
          setMode('speak'); setWho(q.who); if (q.o?.done) setTimeout(() => { if (g === gen) q.o.done(); }, Math.max(0, buf.duration * 1000 - 450)); // der Ball ist da, wenn der andere anfängt
          await new Promise((res) => { const s = playing = ac.createBufferSource(); s.buffer = buf; s.connect(an); s.onended = res; s.start(); setTimeout(() => { try { s.stop(); } catch {} }, buf.duration * 1000 + 2900); /* hängt die Tonausgabe, darf der Rest nicht später dazwischenreden */ deck.raumVoice({ on: true, wav, name: T.state.agents.find((x) => x.key === q.who)?.name || T.state.settings.name || 'Zentrale', text: q.t, runde: !!q.o?.runde }); if (out) { const b = twin = out.createBufferSource(); b.buffer = buf; const v = out.createGain(); v.gain.value = 0.45; b.connect(v); v.connect(out.destination); b.start(); } setTimeout(res, buf.duration * 1000 + 3000); }); // Tonausgabe weg: nicht ewig blockieren
        } catch {}
        playing = null; if (g === gen) { now = null; if (!queue.length) deck.raumVoice({ on: false, runde: true }); }
      }
      pumping = false; quietAt = performance.now(); setWho(null);
      if (g !== gen) { if (queue.length) pump(); return; }
      if (stream) return void (mode === 'speak' && setMode('think'));
      if (mode === 'speak' || mode === 'think') setMode('idle');
      ac?.suspend(); const f = after; after = null; f?.();
    }
    // Kurze Sätze einzeln klingen jedes Mal etwas anders. Deshalb werden sie zusammen gesprochen
    // Anderer Ton bleibt leiser, solange gesprochen, zugehört oder an der Antwort gearbeitet wird. Hört der Gesprächsmodus den Systemton mit, bleibt der laut
    let calmT = 0, calmAt = 0, calmMe = false; const meTalks = () => !!((L && !L.loop) || (starting && !conf()) || (rec && !rec.loop)); /* sprichst du selbst, ist die Musik fast aus */ const quietPlease = () => !!(playing || (pumping && !warten) || (L && !L.loop) || (starting && !conf()) || (rec && !rec.loop) || ((mode === 'hear' || mode === 'think') && calmT && performance.now() - calmAt < 15000));
    function calm() {
      const p = deck.duck(6000, calmMe = meTalks()).catch(() => {}); calmAt = performance.now(); if (calmT) return p; let still = 0;
      calmT = setInterval(() => { if (quietPlease()) { still = 0; if (playing || L || rec) calmAt = performance.now(); if (Date.now() - last > 2500 || calmMe !== meTalks()) { last = Date.now(); deck.duck(6000, calmMe = meTalks()).catch(() => {}); } return; } if (++still * 200 < (lines.length ? 1400 : 600)) return; clearInterval(calmT); calmT = 0; deck.duck(0).catch(() => {}); }, 200); let last = Date.now(); return p;
    }
    const conf = () => !!meeting;
    setInterval(() => { const l = api.late(); if (l.join() !== (T.late || []).join() || l.length !== (T.late || []).length) { T.late = l; drawSide(); } }, 1000);
    setInterval(() => { if (rec && !rec.loop && !calmT) calm(); }, 250); // Diktat in die Kacheln
    let now = null; // was gerade gesprochen wird
    let mute = 0; const chunks = (t) => { const s = TeamIntent.sentences(t + ' '), out = [], fit = (x) => { const r = []; while (x.length > 600) { let i = Math.max(x.lastIndexOf(', ', 560), x.lastIndexOf('; ', 560), x.lastIndexOf('\n', 560)); if (i < 200) i = x.lastIndexOf(' ', 560); if (i < 200) i = 560; r.push(x.slice(0, i + 1)); x = x.slice(i + 1); } return [...r, x]; }; for (const x of [...s.out, s.rest.trim()].filter((y) => y.trim()).flatMap(fit)) { if (out.length && (out.at(-1) + x).length < 420) out[out.length - 1] += ' ' + x.trim(); else out.push(x.trim()); } if (out.length > 1 && out.at(-1).length < 60) { const l = out.pop(); out[out.length - 1] += ' ' + l; } return out; };
    // Zweite Ausgabe: dieselbe Stimme zusätzlich ins Meeting
    let out = null, twin = null;
    api.share = async (label) => {
      try { twin?.stop(); } catch {} twin = null; const old = out; out = null; old?.close().catch(() => {}); if (!label) return true;
      for (let i = 0; i < 20; i++) { const d = (await navigator.mediaDevices.enumerateDevices()).find((x) => x.kind === 'audiooutput' && x.label.includes(label)); if (d) try { const c = new AudioContext(); await c.setSinkId(d.deviceId); await c.resume(); out = c; return true; } catch (e) { flash('Die Stimmen kommen nicht ins Meeting: ' + e.message); return false; } await new Promise((r) => setTimeout(r, 200)); }
      flash('Die Stimmen kommen nicht ins Meeting: Ausgabe nicht gefunden.'); return false;
    };
    api.shared = () => !!out;
    const dumb = (k) => !!(k && agent(k)?.mute), push = (t, o) => { if (dumb(o?.who)) return o.done?.(); queue.push(synth(t, o)); pump(); };
    // Eine Kraft wird stumm: ihr Satz bricht ab, ihre wartenden Sätze entfallen, alle anderen sprechen weiter
    api.drop = (k) => { const gone = [...queue, ...lines].filter((x) => (x.o?.who ?? x.who) === k); queue = queue.filter((x) => x.who !== k); for (let i = lines.length - 1; i >= 0; i--) if (lines[i].o.who === k) lines.splice(i, 1); for (const x of gone) x.o?.done?.(); if (now?.who === k && playing) { deck.raumVoice({ on: false }); try { playing.stop(); } catch {} try { twin?.stop(); } catch {} twin = null; } };
    // Deine Anrede (Stift über der Kugel, sonst „Hey Boss“) steht nur am Anfang: wenn ein Gespräch neu beginnt oder jemand anderes dich
    // anspricht. Mitten im Gespräch bleibt sie weg. Was Kollegen untereinander sagen (keep) und was Gäste hören (guests), ist immer ohne
    const WARM = 5 * 60000, heardAt = new Map(); let lastWho = null;
    function boss(t, who, reply) {
      const h = hail(), k = who || 'z', now = Date.now(), on = now - (heardAt.get(k) || 0) < WARM && (reply || lastWho === k), n = h.replace(/[\s.,!?:–-]+$/, ''); heardAt.set(k, now); lastWho = k;
      let s = String(t).replace(/^\s*(?:hey|hallo|hi)[\s,]+(?:boss|chef(?:in)?)(?![\p{L}\d])\s*[,.!:–-]*\s*/iu, ''); if (n && s.toLowerCase().startsWith(n.toLowerCase()) && !/^[\p{L}\d]/u.test(s.slice(n.length))) s = s.slice(n.length).replace(/^[\s,.!:–-]+/, ''); // das Modell hat selbst schon gegrüßt
      if (s !== t) s = s.charAt(0).toUpperCase() + s.slice(1); return on || !h ? s : `${h}${/[.,!?:]$/.test(h) ? '' : '!'} ${s}`;
    }
    // Beiträge aus Gesprächen gehen nicht verloren: Kommt etwas dazwischen, geht es danach mit demselben Satz weiter. Nur ausdrückliches Anhalten verwirft sie
    // Spricht gerade eine Kraft, redet sie ihren Abschnitt zu Ende, dann kommt die Zentrale, danach der Rest der Kraft
    function turn() {
      const rest = (playing ? queue : [now, ...queue]).filter((x) => x?.who); if (!rest.length && !(playing && now?.who)) return hush();
      if (rest.length) { lines.unshift(...rest.map(back)); setTimeout(nextLine, 400); } queue = []; if (!playing) { now = null; return hush(); } after = null; stream = null;
    }
    // Was noch auf seinen Ton wartet, ist nicht verloren, wenn du zwischendurch sprichst: Es kommt danach, mit dem schon angeforderten Ton
    const back = (x) => ({ t: x.t, o: x.o, at: x.keep ? Date.now() : x.at || Date.now(), w: [x] });
    function hush(drop) { const rest = drop === true ? [] : [now, ...queue].filter((x) => x?.keep || (x?.who && x.t && !(x === now && playing))); now = null; if (drop === true) lines.length = 0; if (rest.length) { lines.unshift(...rest.map(back)); setTimeout(nextLine, 400); } gen++; setWho(null); queue = []; after = null; stream = null; deck.raumVoice({ on: false }); try { playing?.stop(); } catch {} try { twin?.stop(); } catch {} twin = null; if (mode === 'speak') setMode('idle'); }
    const follow = () => null; // Die Zentrale hört nur nach einem Klick zu, nie von selbst
    // Meldungen der Reihe nach; wer zuerst etwas sagt, wird nicht überholt. Nach zehn Minuten ist eine Meldung veraltet
    const lines = []; let lineT = 0, quietAt = -1e4;
    function nextLine() {
      clearTimeout(lineT); while (lines.length && Date.now() - lines[0].at > (lines[0].o.ack ? 20000 : lines[0].o.keep ? 3600000 : 600000)) lines.shift();
      if (!lines.length) return;
      if (!api.may(lines[0].o)) { for (const l of lines.splice(0)) l.o.done?.(); return; } // Ton aus oder Meeting-Aufnahme
      if (!(window.phoneUi?.busy() || rec || voiceStarting || performance.now() - quietAt < 650 || L || starting || T.busy || pumping || mode !== 'idle')) { const l = lines.shift(); if (dumb(l.o.who)) l.o.done?.(); else { queue.push(...l.w); pump(); } }
      if (lines.length) lineT = setTimeout(nextLine, 350);
    }
    api.active = () => !!(L || starting || playing || pumping || mode !== 'idle');
    Object.assign(api, {
      mode: setMode, active: () => !!L || !!starting || mode === 'speak' || mode === 'hear', hush() { if (mode === 'hear') { hg++; setMode('idle'); } hush(true); },
      dictating: (key) => !!L?.field && L.key === key, dictSend(key) { if (L?.field && L.key === key) { L.send = true; end(true); } },
      talk() { if (T.leitung) return Live.ende(); if (L) return end(true); if (starting) { starting.cancel = true; return; } if (T.busy) return flash(`${die()} antwortet gerade noch.`); listen({ onDone: (t, other) => ask(t, true, { other }) }); },
      silent, why, may: (o) => api.can && (!silent() || o?.runde && !off()) && T.state?.settings.announce !== false, can_: () => api.can && !muted() && T.state?.settings.announce !== false, again: () => follow('listen')?.(),
      _play(w) { queue.push({ wav: Promise.resolve(w) }); pump(); }, // Prüfstand
      async sample(id) { if (silent()) return flash(why()); const w = await deck.saySample(id || T.state.settings.voice); if (!w) return flash('Zu dieser Stimme gibt es keine Hörprobe.'); hush(); queue.push({ wav: Promise.resolve(w), probe: true, o: {} }); pump(); },
      play(w) { if (silent()) return flash(why()); hush(); queue.push({ wav: Promise.resolve(w), probe: true, o: {} }); pump(); },
      finish() { if (L?.hold) end(true); else if (starting) starting.cancel = true; },
      dictate(ta, b) {
        if (T.leitung) return flash('Beende zuerst das Live-Gespräch.');
        if (L) return end(true); if (starting) { starting.cancel = true; return; } b?.classList.add('on'); const key = ta.closest('.sd-compose') ? T.sel : null;
        listen({ field: b || ta, ta, key, onDone: (t, l) => {
          const f = hostOf(l), add = (v) => (v.trim() ? v.trimEnd() + ' ' : '') + t;
          if (f) { f.value = add(f.value); f.dispatchEvent(new Event('input', { bubbles: true })); f.focus(); if (l.send) f.form.requestSubmit(); return; }
          if (key) { T['d:' + key] = add(T['d:' + key] || ''); return flash(`Dein Diktat steht im Eingabefeld von ${agent(key)?.name || 'dieser Kraft'}, noch nicht abgeschickt.`); }
          deck.clipWrite(t); flash('Das Eingabefeld ist zu. Dein Diktat liegt in der Zwischenablage.');
        } });
      },
      speak(t, { then, force, voice, who, guests } = {}) { if (T.leitung) return Live.melde(who ? `${agent(who)?.name || 'Eine Kraft'}: ${t}` : t); if (!api.can || silent() || (!force && (muted() || T.state?.settings.announce === false))) return follow(then)?.(); if (dumb(who)) { if (force) flash(`${agent(who).name} ist stumm. Der Lautsprecher auf der Karte schaltet die Stimme wieder ein.`); return follow(then)?.(); } if (who) hush(); else turn(); after = follow(then); chunks(guests ? t : boss(t, who, true)).forEach((x) => push(x, { voice, who })); },
      // Meldung nur sprechen, wenn gerade nichts anderes läuft; sonst kurz warten
      announce(t, o = {}) { if (T.leitung) { if (t && !o.keep && !o.runde && !o.ack) Live.melde(o.who ? `${agent(o.who)?.name || 'Eine Kraft'}: ${t}` : t); return void o.done?.(); } if (!api.may(o) || !t) return void (o.runde && o.done?.()); if (T.meet?.still && !o.runde) return void o.done?.(); /* im Meeting melden sich die übrigen nur schriftlich */ if (o.keep) lastWho = null; else t = boss(t, o.who); if (o.last) for (let i = lines.length - 1; i >= 0; i--) if (lines[i].o.last && lines[i].o.who === o.who) lines.splice(i, 1); /* nur der neueste Bericht */ lines.push({ t, o, at: Date.now(), w: dumb(o.who) ? [] : chunks(t).map((x, i, c) => synth(x, i === c.length - 1 ? o : { ...o, done: null })) }); nextLine(); }, // der Ton wird sofort angefordert, nicht erst, wenn die Meldung an der Reihe ist
      dropTalk() { const weg = (x) => x?.o?.keep && !x.o.runde && !x.o.ack; for (let i = lines.length - 1; i >= 0; i--) if (weg(lines[i])) lines.splice(i, 1)[0].o.done?.(); },
      streamStart() { if (T.leitung || !api.can || silent()) return; turn(); stream = { said: 0, first: true }; if (!playing) setMode('think'); },
      streamFeed(t) { if (!stream) return; const s = TeamIntent.sentences(t.slice(stream.said)); if (!s.out.length) return;
        // Der erste Satz sofort, danach größere Stücke; der jüngste Satz wartet, damit am Ende kein Schnipsel übrig bleibt
        const all = s.out.join(' '); if (stream.first ? all.length < 25 : s.out.length < 2 || all.length < 160) return; const last = stream.first ? '' : s.out.at(-1), now = stream.first ? s.out : s.out.slice(0, -1);
        const cutAt = last ? t.lastIndexOf(last.trim(), t.length - s.rest.length) : t.length - s.rest.length; if (cutAt <= stream.said) return; const start = stream.first; stream.first = false; stream.said = cutAt; push(start ? boss(now.join(' '), null, true) : now.join(' ')); },
      streamEnd(t, { then } = {}) { if (!stream) { setMode('idle'); return follow(then)?.(); } const rest = (t || '').slice(stream.said).trim(), start = stream.first; stream = null; after = follow(then); if (rest) chunks(start ? boss(rest, null, true) : rest).forEach((x) => push(x)); else if (!pumping) pump(); },
      streamStop() { stream = null; },
      stopAll(keep) { if (L || starting) end(!!keep && !!L?.field); hg++; hush(!keep); setMode('idle'); },
    });

    // Kugel: atmet im Leerlauf langsam (nur im aktiven Fenster), lebt beim Zuhören, Denken und Sprechen
    const orb = window.makeSpace(E.space, () => { root.classList.toggle('no-gl', !orb.ok()); orbKick(); }); let raf = 0, bootAt = performance.now(), lit = 1;
let t = 20, amp = 0, lastF = 0, onF = 0; const spec = new Uint8Array(64), st = { listen: 0, think: 0, speak: 0 };
    const LIGHT = { listen: rgb('#e9edf6'), hear: rgb('#cdd6e8'), think: rgb('#9aa4ff'), speak: rgb('#58d8bd'), idle: rgb('#aeb6c4') }, K = [...LIGHT.idle];
    root.classList.toggle('no-gl', !orb.ok());
    let SW = 0, SH = 0; new ResizeObserver(() => { const r = E.stage.getBoundingClientRect(); if (!r.width) return; SW = r.width; SH = r.height; orb.size(SW, SH, orb.weich() ? 0.75 : Math.min(devicePixelRatio || 1, zaeh ? 1 : 1.5)); lastF = 0; orbKick(); }).observe(E.stage);
    // Kommt der Rechner nicht mit, zeichnet TARVI erst gröber, dann ruhig mit stehenden Bildern. Nach zehn Minuten oder einem anderen Design versucht es das volle Bild wieder
    let takt = 16, folge = 0, zaeh = 0, zaehAt = 0, zaehForm = ''; const bremse = (now, dt, voll) => { const f = window.thema.now.form + window.thema.kern(); if (zaeh && (now - zaehAt > 6e5 || f !== zaehForm)) { zaeh = 0; folge = 0; if (SW) orb.size(SW, SH, Math.min(devicePixelRatio || 1, 1.5)); } if (!voll || dt > 400 || !document.hasFocus()) { folge = 0; takt = 16; return; } takt += (dt - takt) * 0.04; if (++folge > 110 && takt > 62 && zaeh < 2) { zaeh++; zaehAt = now; zaehForm = f; folge = 0; takt = 16; if (SW) orb.size(SW, SH, 1); } }; api._bremse = (n, ms) => { let z = 0; for (let i = 0; i < n; i++) bremse(z += ms, ms, true); return zaeh; };
    // Mit der Hand: Wer über den Kreisel streicht, stößt ihn an; wer eine Faser streift, zupft sie
    let px = null; E.stage.addEventListener('pointermove', (e) => { const q = E.orb.getBoundingClientRect(), c = E.canvas.getBoundingClientRect(), d = Math.hypot(e.clientX - q.left - q.width / 2, e.clientY - q.top - q.height / 2); if (reduced.matches) return; if (d < q.width * 0.52) { orb.zeig([(e.clientX - q.left) / q.width * 2 - 1, 1 - (e.clientY - q.top) / q.height * 2]); orbKick(); } else orb.zeig(null); if (px && d < q.width * 0.52) { orb.push((e.clientX - px[0]) * 0.007, (e.clientY - px[1]) * 0.007); orbKick(); } px = [e.clientX, e.clientY]; if (!e.target.closest?.('.card, .tm-cmd') && orb.touch(e.clientX - c.left, e.clientY - c.top)) { lastF = 0; orbKick(); } });
    E.stage.addEventListener('pointerleave', () => { px = null; orb.zeig(null); }); api.strands = (l) => { orb.strands(l); orbKick(); };
    E.scroll.addEventListener('scroll', () => { lastF = 0; orbKick(); }, { passive: true });
    // Einschalten: Der Kern setzt sich aus dem Raum zusammen
    api.boot = () => { bootAt = Math.max(lastF, performance.now()); lastF = 0; orbKick(); };
    // Auftrag hin, Ergebnis zurück: ein Lichtpuls läuft durch die Faser
    api.flow = (key, home, col) => { if (!cards.has(key) || !isOn() || reduced.matches || document.hidden) return; orb.send(key, deep(rgb(col || aColor(agent(key)))), home); orbKick(); };
    let held = false, pruef = false, ruh = 0;
    function orbKick() { if (!raf) raf = requestAnimationFrame(paint); }
    const [mMic, mSys] = E.meters.querySelectorAll('i');
    function paint(now) {
      raf = 0; if (held) return; const boot = Math.min(1, (now - bootAt) / 1200), busy = mode !== 'idle' || amp > 0.02 || boot < 1 || orb.busy(), gap = busy ? 14 : document.hasFocus() ? 30 : 64, soll = pruef ? 0 : orb.weich() ? (busy ? 110 : 700) : zaeh > 1 ? 120 : gap;
      if (!isOn() || document.hidden) return;
      if (now - lastF < soll) { if (soll > 200) { clearTimeout(ruh); ruh = setTimeout(orbKick, soll - (now - lastF)); } else raf = requestAnimationFrame(paint); return; } // ohne Grafikkarte im Leerlauf gar nicht erst mitzählen
      bremse(now, now - lastF, gap < 64 && zaeh < 2); const dt = Math.min(0.08, (now - lastF) / 1000); lastF = now;
      let target = mode === 'listen' ? 0.14 + Math.max(level, L?.lv || 0) * 0.86 : mode === 'think' || mode === 'hear' ? 0.34 : 0;
      if (mode === 'speak' && an) { an.getByteFrequencyData(spec); let s = 0; for (let i = 2; i < 40; i++) s += spec[i]; target = 0.14 + (s / 38 / 255) * 1.6; }
      amp += /* folgt der Stimme weich, nicht Silbe für Silbe */ (Math.min(1, target) - amp) * (1 - Math.exp(-dt * 3.2)); lit += ((mode === 'idle' && T.state?.paused ? 0.45 : 1) - lit) * 0.05;
      const m = mode === 'hear' ? 'think' : mode, ease = 1 - Math.exp(-dt * 2.6); for (const k in st) st[k] += ((k === m ? 1 : 0) - st[k]) * ease; onF += ((mode === 'idle' ? 0.13 : mode === 'think' || mode === 'hear' ? 0.74 + 0.26 * Math.sin(t * 2.4) : mode === 'speak' ? 0.62 + 0.55 * amp : 0.86 + 0.1 * Math.sin(t * 1.05)) - onF) * ease; // ein Atemzug dauert sechs Sekunden
      { const s = api.who && cards.get(api.who)?.card; if (s) s.style.setProperty('--v', (reduced.matches ? 0.5 : amp).toFixed(2)); }
      const c = LIGHT[mode] || LIGHT.idle; for (let i = 0; i < 3; i++) K[i] += (c[i] - K[i]) * ease; t += dt;
      const calm = reduced.matches || zaeh > 1; if (document.documentElement.dataset.kern === 'flach') E.orb.style.setProperty('--v', (reduced.matches ? 0.5 : amp).toFixed(2));
      if (SW) { const q = E.orb.getBoundingClientRect(), o = E.stage.getBoundingClientRect(), cv0 = E.canvas.getBoundingClientRect(); orb.paint({ low: E.scroll.getBoundingClientRect().bottom - o.top, t, dt, t0: now / 1000, x: q.left - o.left + q.width / 2, y: q.top - o.top + q.height / 2, calm, H: (E.orb.offsetWidth / 2) * (1 - 0.05 * Math.pow(1 - boot, 3)), amp, lit: lit * (0.2 + 0.8 * boot), on: onF, K, st, form: window.thema.now.form, kern: kernOf(), plasma: window.thema.now.plasma, metal: window.thema.now.metall, rim: window.thema.now.streif, day: light() ? 1 : 0, ox: cv0.left - o.left, oy: cv0.top - o.top }); }
      if (L?.loop) { mMic.style.transform = `scaleX(${level.toFixed(3)})`; L.lv *= 0.97; mSys.style.transform = `scaleX(${L.lv.toFixed(3)})`; }
      if (!reduced.matches || busy) raf = requestAnimationFrame(paint);
    }
    addEventListener('focus', orbKick); document.addEventListener('visibilitychange', orbKick);
    api.repaint = orbKick; api.stateLine = stateLine; api._mode = setMode; api._who = (k) => { setMode(k ? 'speak' : 'idle'); setWho(k); }; api._level = (v) => { level = v; }; api._frames = (n, hold) => { let z = Math.max(lastF, performance.now()); held = false; pruef = true; for (let i = 0; i < n; i++) { cancelAnimationFrame(raf); paint(z += 33); } held = !!hold; pruef = false; }; // Prüfstand: unsichtbare Fenster zeichnen sonst kaum
    setMode('idle');
    return api;
  })();

  // ---------- Meldungen aus dem Hauptprozess ----------
  // Einführung: beim ersten Start von selbst, danach über die Hilfe
  async function tour() {
    show(true); if (Tour.now) return; if (!E.modal.hidden) closeModal(); const [r, pics] = await Promise.all([deck.team('packs'), deck.team('pack-pics')]), all = r.start.map((id) => r.packs.find((p) => p.id === id)).flatMap((p) => p.agents.filter((a) => a.on !== false).map((a) => ({ name: a.name, title: a.title, mail: a.mail, color: p.color, pic: pics?.[a.bild] })));
    const lead = [all.find((a) => /^Webdesign/.test(a.title)), all.find((a) => /^Video-Produktion/.test(a.title)), all.find((a) => a.mail)].filter(Boolean), crew = [...new Set([...lead, ...all.filter((a) => a.pic), ...all])].slice(0, 6).map((a) => ({ ...a, title: a.title.split(' und ')[0] }));
    Tour.open({ host: root, crew, satz: (s) => V.speak(s), andere: () => linksDialog(), last: T.state.first ? 'Team zusammenstellen' : 'Fertig', done: () => { localStorage.setItem('termdeck.einfuehrung', '1'); if (T.state.first) startDialog(); },
      status: async () => {
        const [x, st] = await Promise.all([deck.team('links'), deck.sayStatus()]), ki = (x.claude && x.login !== false) || x.codex.models > 0 || (x.opencode.on && x.opencode.providers.length > 0);
        return [{ ok: ki, name: 'KI', text: ki ? 'Verbunden. Dein Team kann arbeiten.' : 'Noch nicht verbunden. Ohne KI kann dein Team noch nichts tun.', act: ki ? [] : [['ki', 'Verbinden']] },
          { ok: !!x.hear?.in, name: 'Sprechen statt tippen', text: x.hear?.in ? 'Eingerichtet. Drück die Leertaste und rede los.' : 'Lädt einmal etwa 700 MB und läuft danach ohne Internet.', act: x.hear?.in ? [] : [['mic', 'Einrichten', 1]] },
          { ok: st.ready || (!T.state.voices.length && !!x.hear?.out), name: 'Stimmen', text: st.ready ? `${T.state.voices.length} Stimmen sind bereit.` : T.state.voices.length ? `${T.state.voices.length} Stimmen sind dabei. Zum Sprechen fehlt dein Zugang zu Fish Audio, bis dahin spricht dieser Rechner.` : 'Gesprochen wird mit der Stimme dieses Rechners.', act: T.state.voices.length ? [['hear', 'Anhören', 1], ...(st.ready ? [] : [['fish', 'Freischalten', 1]])] : [] }];
      },
      act: async (k) => { if (k === 'fish') return fishDialog(); if (k === 'hear') { const l = T.state.voices.filter((v) => !v.group); return V.sample((l.length ? l : T.state.voices)[Math.floor(Math.random() * (l.length || T.state.voices.length))].id); } if (k === 'mic') return kiDialog('voice'); } });
  }
  const welcome = () => { if (T.state?.first && !T.met) { T.met = true; show(true); if (localStorage.getItem('termdeck.einfuehrung')) startDialog(); else tour().catch((e) => { console.error('Einführung', e); Tour.close(); startDialog(); }); } };
  // Stummschaltung für alles: gilt sofort, auch mitten im Satz. Was gesagt worden wäre, steht im Gespräch und wird später nicht nachgeholt
  const bMute = document.getElementById('btn-mute'), isMute = () => T.state?.settings.announce === false;
  function paintMute() { if (!bMute || !T.state) return; const m = isMute(); if (bMute._m === m) return; bMute._m = m; bMute.classList.toggle('on', m); bMute.setAttribute('aria-pressed', m); bMute.title = m ? 'Niemand spricht. Klick: wieder sprechen lassen (Strg+Shift+M)' : 'Alle Agenten und die Zentrale stumm schalten (Strg+Shift+M)'; $('.ico', bMute)?.remove(); bMute.insertAdjacentHTML('afterbegin', ico(m ? 'mute' : 'vol')); }
  async function mute(on = !isMute()) { if (!T.state) return; T.state.settings.announce = !on; if (on) V.hush(true); paintMute(); paintWho(); const r = await call('settings', { patch: { announce: !on } }); return r; }
  window.teamUi.mute = mute; if (bMute) bMute.onclick = () => mute();
  // Nur eine Kraft: Solange sie spricht, steht oben neben dem Lautsprecher für alle ihr eigener, mit Gesicht, dazu auf ihrer Karte und an ihrer Kachel
  async function muteOne(key, on = true, tell) { // tell: auf Zuruf kurz bestätigen; beim Klick zeigt es der Knopf selbst
    const a = agent(key); if (!a) return { error: 'Diese Kraft gibt es nicht mehr.' }; a.mute = on || undefined; if (on) V.drop(key); if (seen.key === key) seen.key = null; draw(); paintWho();
    const r = await call('mute-set', { key, on }); if (r.ok && tell) flash(on ? `${a.name} ist stumm und arbeitet weiter.` : `${a.name} spricht wieder.`); return r;
  }
  const bWho = document.getElementById('btn-who'), seen = { key: null, was: null, at: 0, t: 0 };
  function paintWho() {
    const k = V.who || null; if (k) { clearTimeout(seen.t); seen.t = 0; if (seen.key !== k) Object.assign(seen, { was: seen.key, key: k, at: performance.now() }); } else if (seen.key && !seen.t) seen.t = setTimeout(() => { seen.t = 0; if (!V.who) { seen.key = null; paintWho(); } }, 1500); // bleibt kurz stehen, damit der Klick noch trifft
    const a = seen.key && !isMute() ? agent(seen.key) : null, on = a && !a.mute ? a : null;
    if (bWho) { bWho.hidden = !on; if (on) { put($('.w-f', bWho), `${face(on, on.state)}${ic('vol')}`); bWho.style.setProperty('--c', aColor(on)); bWho.title = `Nur ${on.name} stumm schalten`; bWho.setAttribute('aria-label', bWho.title); } }
    for (const p of panes.values()) { // Kacheln
      const h = p.el?.querySelector('.head'), x = p.ptyId && T.state?.agents.find((y) => y.ptyId === p.ptyId), show = h && x && (x.mute || V.who === x.key); let b = h?.querySelector('.b-who'); if (!show) { b?.remove(); continue; }
      if (!b) { b = document.createElement('button'); b.className = 'b-who'; b.onpointerdown = (e) => e.stopPropagation(); b.onclick = (e) => { e.stopPropagation(); const y = agent(b.dataset.key); if (y) muteOne(y.key, !y.mute); }; h.querySelector('.b-mic').before(b); }
      const sig = `${x.key}|${x.mute ? 1 : 0}|${x.name}`; if (b._s === sig) continue; b._s = sig; b.dataset.key = x.key; b.classList.toggle('on', !!x.mute); b.style.setProperty('--c', aColor(x)); b.title = x.mute ? `${x.name} ist stumm. Klick: wieder sprechen lassen` : `${x.name} stumm schalten`; b.setAttribute('aria-label', b.title); b.innerHTML = ic(x.mute ? 'mute' : 'vol');
    }
  }
  let hit = 0; if (bWho) bWho.onclick = () => { if (performance.now() - hit < 700) return; hit = performance.now(); /* Doppelklick: nicht gleich auch die nächste Stimme */ const k = seen.was && performance.now() - seen.at < 450 ? seen.was : seen.key; if (k) muteOne(k); }; // wechselt die Stimme im Moment des Klicks, zählt, wen man gemeint hat
  deck.onTeam((s) => { T.state = s; paintMute(); paintWho(); $('form.cx', E.modal)?._fresh(); draw(); V.repaint(); welcome(); sortOpen(); }); syncMeet();
  const quietHere = (k) => T.meet.hear && !T.meet.keys.has(k); // Hört das Meeting mit, melden sich nur die dort Beauftragten laut
  // Der Telefonassistent meldet sich zurück, eine Kraft legt einen Entwurf vor
  T.drafts = []; const loadDrafts = () => deck.phoneDo({ do: 'drafts' }).then((r) => { if (r?.list) { T.drafts = r.list; draw(); drawSide(); } }, () => {}); setTimeout(loadDrafts, 1500);
  deck.onPhoneAudio((m) => {
    if (m.a === 'call-done') { if (m.orders?.length) m.text += ` ${m.by || 'Das Team'} hat ${m.orders.length === 1 ? 'einen Auftrag' : `${m.orders.length} Aufträge`} von dir mitgenommen: ${m.orders.map((x) => cut(x, 160)).join('; ')}`; T.chat.push({ who: 'z', text: m.text, t: Date.now(), go: m.k ? [{ call: m.k, label: 'Protokoll ansehen' }] : undefined }); drawSide(); if (!isOn() || window.phoneUi?.isOn()) flash(cut(m.text, 160)); V.announce(T.meet.hear ? 'Ein Anruf ist erledigt. Das Ergebnis steht bei mir.' : m.text, { who: null }); }
    if (m.a === 'wa-neu') {
      // Fremder Text: wird gezeigt und vorgelesen, geht aber nie als Auftrag an die KI
      const w = T.state?.settings.wa || {}, h = new Date().getHours(), a = w.who && agent(w.who), l = m.items.filter((x) => !(window.phoneUi?.isOn() && document.hasFocus() && window.phoneUi.chatOn?.(x.chat))); if (!l.length) return;
      const who = (x) => (x.group ? `in der Gruppe ${x.name}` : `von ${x.name}`), kurz = (x) => `${x.n === 1 ? 'Neue WhatsApp' : `${x.n} neue WhatsApp-Nachrichten`} ${who(x)}`, voll = (x) => `${kurz(x)}: ${x.texts.join('. ')}`;
      T.chat.push({ who: 'z', text: l.map((x) => `${kurz(x)}${m.text ? `:\n${x.texts.map((t) => `„${t}“`).join('\n')}` : '.'}`).join('\n\n'), t: Date.now(), go: l.map((x) => ({ chat: x.chat, label: `Chat mit ${x.name}` })) }); T.chat = T.chat.slice(-40); drawSide(); if (!isOn() || window.phoneUi?.isOn()) flash(cut(l.map(kurz).join('. '), 160));
      if (T.meet.hear || meetState?.recording || (w.night && (h >= 22 || h < 7))) return; // im Meeting und nachts nur schriftlich
      return void V.announce(cut(l.map(m.text ? voll : kurz).join('. '), 900), a ? { voice: a.voice, who: a.key } : { who: null });
    }
    if (m.a === 'own-call') return void V.announce(T.meet.hear ? `${m.by} ruft dich an.` : `${m.by} ruft dich ${m.queued ? 'gleich' : 'jetzt'} an. Es geht um Folgendes: ${cut(m.goal, 160)}.`, { who: null });
    if (m.a === 'draft' && m.kind === 'call') { T.drafts = [...T.drafts.filter((y) => y.id !== m.id), { ...m }]; T.needOpen = 'c' + m.id; draw(); drawSide(); return void V.announce(T.meet.hear ? `${m.by} hat dir etwas vorbereitet.` : `${m.by} möchte ${m.to} anrufen${m.neu ? ', die Nummer ist nicht gespeichert' : ''}. Es geht um Folgendes: ${cut(m.goal, 160)}. Bestätige es mit einem Klick.`, { who: null }); }
    if (m.a === 'draft') { T.drafts.push({ id: m.id, to: m.to, cid: m.cid, chat: m.chat, phone: m.phone, text: m.text, by: m.by, sign: m.sign }); T.needOpen = 'c' + m.id; draw(); drawSide(); V.announce(T.meet.hear ? `${m.by} hat dir etwas vorbereitet.` : `${m.by} hat eine WhatsApp an ${m.to} vorbereitet. Soll sie raus, drück auf Senden.`, { who: null }); }
  });
  // Übergabe zum Zusehen, in jeder Ansicht: wer wem was gibt. Mehrere nacheinander, ein Klick öffnet das Gespräch
  const HOW = { schreibt: 'schreibt', fragt: 'fragt', antwortet: 'antwortet', auftrag: 'gibt einen Auftrag an', 'übergibt': 'übergibt an', sagt: 'spricht mit' }, ugQ = []; let ugEl = null, ugT = 0, ugAt = 0;
  function handover(e) { const a = agent(e.key), b = agent(e.to); if (!a || !b) return; const l = ugQ.findIndex((x) => x.key === e.key && x.to === e.to); if (l >= 0) ugQ.splice(l, 1); ugQ.push(e); if (ugQ.length > 5) ugQ.shift(); ugNext(); }
  // In der Team-Ansicht steht der Hinweis über der Eingabezeile, sonst oben: dort liegt nichts, was man gerade bedient
  const ugOrt = (el) => { const f = $('.tm-cmd', root)?.getBoundingClientRect(), p = $('.now-says', root)?.getBoundingClientRect(), oben = Math.min(f?.top ?? 0, p?.height ? p.top : 1e9), u = isOn() && !document.body.matches('.social-on, .buero-on') && f?.height > 0 && f.top > 160; el.classList.toggle('unten', !!u); el.style.bottom = u ? `${Math.round(innerHeight - oben + 12)}px` : ''; el.style.left = u ? `${Math.round(f.left + f.width / 2)}px` : ''; }; addEventListener('resize', () => ugEl && ugOrt(ugEl));
  new MutationObserver(() => ugEl && ugOrt(ugEl)).observe(E.cmdState, { childList: true }); new ResizeObserver(() => ugEl && ugOrt(ugEl)).observe($('.tm-cmd', root).parentElement); // ändert sich die Spalte, bleibt der Hinweis mittig; beginnt oder endet eine Ansage, rückt der Hinweis über die Anzeige „… spricht“
  function ugNext() {
    clearTimeout(ugT); if (ugEl?.matches(':hover, :focus-within')) { ugT = setTimeout(ugNext, 700); return; } const age = performance.now() - ugAt; if (ugEl && age < (ugQ.length ? 2600 : 7000)) { ugT = setTimeout(ugNext, (ugQ.length ? 2600 : 7000) - age); return; }
    if (ugQ.length >= 3) { const l = ugQ.splice(0), z = l.at(-1); ugQ.push({ ...z, viele: l }); } const e = ugQ.shift(), old = ugEl; ugEl = null; if (old) { old.classList.add('weg'); setTimeout(() => old.remove(), 260); } if (!e) return; const a = agent(e.key), b = agent(e.to); if (!a || !b) return ugNext();
    const el = document.createElement('button'); el.type = 'button'; el.className = 'ug'; el.dataset.id = e.id; el.style.setProperty('--c', aColor(a)); el.setAttribute('role', 'status'); el.title = 'Ganzes Gespräch öffnen';
    el.innerHTML = `<span class="ug-w"><span class="ug-f">${face(a, 'done')}</span><svg viewBox="0 0 64 34" aria-hidden="true"><path d="M3 27C18 2 46 2 61 27" pathLength="1"/><circle r="4"/></svg><span class="ug-f">${face(b, 'done')}</span></span><span class="ug-t"><b>${e.viele ? `${e.viele.length} Übergaben` : `${esc(a.name)} ${HOW[e.how] || 'schreibt'}${e.how === 'schreibt' || e.how === 'antwortet' ? ' an' : ''} ${esc(b.name)}`}</b><i>${esc(e.viele ? [...new Set(e.viele.map((x) => `${agent(x.key)?.name || '?'} an ${agent(x.to)?.name || '?'}`))].join(', ') : plainText(e.say))}</i></span>`;
    el.onclick = () => { el.blur(); if (!isOn() || document.body.matches('.social-on, .buero-on')) document.getElementById('view-team').click(); show(true); talkDialog(e.key, e.to, Date.now()); ugAt = -1e9; ugNext(); };
    document.body.append(el); ugOrt(el); ugEl = el; ugAt = performance.now(); ugT = setTimeout(ugNext, ugQ.length ? 2600 : 7000);
  }
  const talksOn = () => T.state?.settings.talks !== false; // Gespräche unter Agenten vorlesen? Was an die Leitung geht, kommt immer
  let talkLine = Promise.resolve(); // Reihenfolge der Gesprächsbeiträge
  deck.onTeamEvent((e) => {
    if (e.kind === 'sent') {
      if (!e.pass) { flight(e.from, e.key); if (!e.from) V.flow(e.key, false); }
      if (e.talk && talksOn() && V.may() && !quietHere(e.key)) talkLine = talkLine.then(() => deck.team('handoff-say', { id: e.talk })).then((r) => { if (talksOn()) for (const l of r?.lines || []) V.announce(l.text, { voice: l.voice, who: l.key, keep: true }); }, () => {});
      return;
    }
    if (e.kind === 'transfer') { handover(e); wires(); return; } // gesprochen wird es über „talk“, der Ball fliegt danach
    if (e.kind === 'talk') { // Wer ausgesprochen hat, wirft dem anderen den Ball zu. Ohne Ton fliegt er sofort
      const toss = () => { for (const k of e.to || []) flight(e.key, k); }; if (!talksOn() || quietHere(e.key) || !V.may()) return toss();
      talkLine = talkLine.then(() => (talksOn() ? V.announce(e.text, { voice: e.voice, who: e.key, keep: true, done: toss }) : toss()), () => {}); return;
    }
    if (e.kind === 'msg') { // Nachricht von einem anderen TARVI
      if (T.sel === e.key && isOn() && document.hasFocus()) return void loadDetail().then(() => deck.team('seen', { key: e.key }));
      T.chat.push({ who: 'z', text: `${e.name} schreibt: ${e.text}`, t: Date.now(), go: [{ link: 1, key: e.key, label: 'Antworten' }] }); T.chat = T.chat.slice(-40); drawSide(); flash(`${e.name}: ${cut(e.text, 160)}`); return void V.announce(`${e.name} hat dir geschrieben.`);
    }
    if (e.kind === 'link') { // Verbundene TARVI: Anfrage, Ankunft, Ergebnis bereit
      const go = e.ask ? [{ link: 1, ask: e.ask, mid: e.mid, no: 1, label: 'Ablehnen' }, { link: 1, ask: e.ask, mid: e.mid, yes: 1, label: 'Annehmen' }] : e.hand ? [{ link: 1, key: e.key, hand: 1, label: 'Ansehen und senden' }] : e.key ? [{ link: 1, key: e.key, label: 'Öffnen' }] : undefined;
      T.chat.push({ who: 'z', text: e.text, t: Date.now(), go }); T.chat = T.chat.slice(-40); drawSide(); if (!isOn()) flash(cut(e.text, 220)); return void V.announce(cut(e.text, 260));
    }
    if (e.kind === 'first') { hire(e.start).then((h) => { if (h.error) flash(h.error); }); return; } // erste Sitzung bei einem anderen Anbieter
    if (e.kind === 'wake') { // neues Terminal öffnen, ohne jemandem beim Tippen die Tastatur wegzunehmen
      const was = focusedId;
      return void newTerminal({ cwd: e.cwd, cmd: e.cmd }).then((id) => { setFocus(was && panes.has(was) ? was : null); return deck.team('woke', { key: e.key, ptyId: panes.get(id)?.ptyId }); });
    }
    if (e.kind === 'done' && !e.next) V.flow(e.key, true); else if (e.kind === 'wait' || e.kind === 'waiting') V.flow(e.key, true, '#ffc24b');
    if (e.kind === 'answer') { // Antwort auf eine Frage an die Zentrale: ins Gespräch und laut
      V.flow(e.key, true); const t = e.desk ? (e.soft ? e.error : e.error ? `„${cut(e.q, 90)}“ hat nicht geklappt. ${e.error}` : e.text) : e.error ? `Von ${e.name} habe ich keine Antwort bekommen. ${e.error}` : `${e.name}: ${e.text}`; T.chat.push({ who: 'z', text: t, t: Date.now() }); T.chat = T.chat.slice(-40); drawSide(); if (!isOn()) flash(cut(t, 220));
      return void V.announce(e.error || e.desk ? t : `Antwort von ${e.name}. ${e.text}`);
    }
    if (e.kind === 'trusted') { if (T.trustPty && termPane?.ptyId === T.trustPty) closeTerm(); T.trustPty = 0; return flash(`Ordner „${e.name}“ ist freigegeben und kommt bei der nächsten Ruhepause dazu.`); }
    if (e.kind === 'flow') { flash(`Ablauf „${e.name}“ blieb stehen: ${e.text}`); return; }
    if (e.kind === 'ack') { T.ack = { key: e.key, text: e.text, t: Date.now() }; draw(); setTimeout(draw, 4200); if (!quietHere(e.key)) V.announce(e.text, { voice: e.voice, who: e.key, ack: true }); return; }
    if (e.kind === 'stuck') { if (!quietHere(e.key)) V.announce(`${e.name} kommt nicht weiter. ${e.text}`, { who: e.key }); return; }
    if (e.kind === 'hold') return void V.announce(e.msg ? `${e.name} hat eine Nachricht an ${e.to} vorbereitet. Soll sie raus, drück auf Senden.` : `${e.name} möchte ${e.to} ${e.order ? 'einen Auftrag geben' : 'etwas fragen'}: ${cut(e.text, 200)} Darf das raus?`, { who: null });
    if (e.kind === 'failed') return flash(`Nicht zugestellt an ${e.name}: ${e.text}`);
    // Wer sein Terminal gerade vor sich hat, braucht keine Meldung
    const p = !isOn() || termPane ? panes.get(focusedId) : null, a = agent(e.key);
    if (p && document.hasFocus() && a?.ptyId === p.ptyId) { if (e.kind === 'done') deck.team('seen', { key: e.key }); return; }
    if (T.sel === e.key && isOn() && document.hasFocus()) { if (e.kind === 'done') deck.team('seen', { key: e.key }); }
    // Jeder meldet sich selbst, in der eigenen Stimme
    if (!V.may() || quietHere(e.key)) return;
    if (e.kind === 'done' && e.next) return; // die Übergabe sagt es gleich selbst
    if (e.kind === 'done' && a?.mute) return;
    if (e.kind === 'done') deck.team('brief', { key: e.key }).then((r) => V.announce(r.ok ? r.text : `${e.name} ist fertig: ${e.title}.`, { voice: r.voice, who: e.key, last: 1 }), () => {});
    else if (e.kind === 'wait') V.announce(e.why === 'permission prompt' ? `Hier ist ${e.name}. Ich brauche deine Erlaubnis: ${cut(e.text, 400)}` : `Hier ist ${e.name}. Ich brauche dich kurz. ${cut(e.text, 600)}`, { voice: a?.voice, who: e.key });
  });
  deck.onTeamOpen((key) => { show(true); select(key); });
  setInterval(() => { if (!isOn() || document.hidden) return; tickTimes(); syncMeet(); if (T.tab === 'verlauf' && !T.sel && T.log !== 'berichte' && Date.now() % 2000 < 1000) (T.log ? loadSteps : loadRuns)(); }, 1000);
  (async () => {
    T.state = await deck.team('state'); paintMute(); T.chat = (await deck.zentraleHistory()).map((h) => ({ who: h.who, text: h.text, t: h.t }));
    if (localStorage.getItem('termdeck.view') === 'team') show(true); else draw();
  })();
})();
