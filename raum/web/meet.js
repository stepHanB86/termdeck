// termdeck – Räume: Bild und Ton. Die Bühne, die Kacheln, das Präsentieren und die Leiste. Alles Ende-zu-Ende verschlüsselt (LiveKit).
'use strict';
window.makeMeet = ({ h, ic, flash, client, nameOf, deck, onChange, base, asset, initials, hue }) => {
  const LK = window.LivekitClient, P = {}; let room = null, worker = null, on = false, busy = false, pin = null, layout = 'auto', speakers = [], pv = { audio: null, video: null, err: '' }, agent = null, recBy = '', agentPub = null;
  const store = (k, v) => { try { if (v === undefined) return localStorage.getItem('raum:' + k) || ''; localStorage.setItem('raum:' + k, v); } catch { return ''; } };
  const want = { mic: store('mic') !== '0', cam: store('cam') !== '0' };
  const why = (e) => (/NotAllowed|Permission/i.test(e.name + e.message) ? 'Der Zugriff ist blockiert. Klicke links neben der Adresse auf das Symbol und erlaube Kamera und Mikrofon.' : /NotFound|Overconstrained/i.test(e.name) ? 'Es ist kein Gerät angeschlossen.' : /NotReadable|Abort|Starting/i.test(e.name + e.message) ? 'Das Gerät wird gerade von einem anderen Programm benutzt.' : e.message);
  const AUDIO = () => ({ deviceId: store('dev-audioinput') || undefined, echoCancellation: true, noiseSuppression: true, autoGainControl: true }), VIDEO = () => ({ deviceId: store('dev-videoinput') || undefined, resolution: { width: 1280, height: 720, frameRate: 30 } });
  // ---------- Vorschau vor dem Beitreten ----------
  async function preview() {
    pv.err = ''; pv.miss = {};
    for (const [k, f] of [['audio', () => LK.createLocalAudioTrack(AUDIO())], ['video', () => LK.createLocalVideoTrack(VIDEO())]]) if ((k === 'audio' ? want.mic : want.cam) && !pv[k]) try { pv[k] = await f(); } catch (e) { pv.miss[k] = why(e); if (k === 'audio') want.mic = false; else want.cam = false; }
    onChange(); return pv;
  }
  const dropPv = () => { for (const k of ['audio', 'video']) { pv[k]?.stop(); pv[k] = null; } };
  async function set(k, v) { // Mikrofon oder Kamera, vor und im Meeting derselbe Schalter
    want[k] = v; store(k, v ? '1' : '0'); const kind = k === 'mic' ? 'audio' : 'video';
    try {
      if (on) await (k === 'mic' ? room.localParticipant.setMicrophoneEnabled(v, AUDIO()) : room.localParticipant.setCameraEnabled(v, VIDEO()));
      else if (v) { await preview(); if (pv.miss[kind]) flash(pv.miss[kind]); } else { pv[kind]?.stop(); pv[kind] = null; }
    } catch (e) { want[k] = false; flash(`${k === 'mic' ? 'Mikrofon' : 'Kamera'}: ${why(e)}`); } paint(); onChange();
  }
  const devices = async (k) => (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === k && d.deviceId && d.label);
  async function choose(kind, id) { store('dev-' + kind, id); if (on) await room.switchActiveDevice(kind, id).catch((e) => flash(why(e))); else if (kind !== 'audiooutput') { const k = kind === 'audioinput' ? 'audio' : 'video'; pv[k]?.stop(); pv[k] = null; await preview(); } }
  // ---------- Beitreten und Verlassen ----------
  async function join() {
    if (on || busy) return; busy = true; onChange();
    try {
      const { token } = await client.media(), K = await client.keys(), kp = new LK.ExternalE2EEKeyProvider(); await kp.setKey(K.media); worker = new Worker(asset('vendor/livekit-client.e2ee.worker.js'));
      room = new LK.Room({ adaptiveStream: { pixelDensity: 'screen', pauseVideoInBackground: false }, dynacast: true, e2ee: { keyProvider: kp, worker }, disconnectOnPageLeave: true, publishDefaults: { simulcast: true, videoCodec: 'vp8', dtx: true, red: false, screenShareSimulcastLayers: [] }, audioOutput: store('dev-audiooutput') ? { deviceId: store('dev-audiooutput') } : undefined }); wire(room);
      await room.setE2EEEnabled(true); await room.connect(base.replace(/^http/, 'ws'), token, { autoSubscribe: true, rtcConfig: { iceServers: [] } }); /* der Server ist direkt erreichbar: keine fremden Vermittler fragen */ on = true; const lp = room.localParticipant;
      if (pv.audio && want.mic) await lp.publishTrack(pv.audio, { source: LK.Track.Source.Microphone }).catch((e) => flash(why(e))); else { pv.audio?.stop(); if (want.mic) await lp.setMicrophoneEnabled(true, AUDIO()).catch((e) => { want.mic = false; flash(`Mikrofon: ${why(e)}`); }); }
      if (pv.video && want.cam) await lp.publishTrack(pv.video, { source: LK.Track.Source.Camera }).catch((e) => flash(why(e))); else { pv.video?.stop(); if (want.cam) await lp.setCameraEnabled(true, VIDEO()).catch((e) => { want.cam = false; flash(`Kamera: ${why(e)}`); }); }
      pv = { audio: null, video: null, miss: {} }; if (!room.canPlaybackAudio) onChange(); await agents(); try { P.lock = await navigator.wakeLock?.request('screen'); } catch {}
    } catch (e) { flash(`Das Meeting ließ sich nicht öffnen: ${/could not establish|ice|pc connection|signal/i.test(e.message) ? 'Die Verbindung für Bild und Ton kommt nicht zustande. Vielleicht sperrt eine Firewall sie; ein anderes Netz oder ein Handy-Hotspot hilft.' : e.message}`); await leave(true); } finally { busy = false; paint(); onChange(); }
  }
  async function leave(quiet) { listen(false); const r = room; room = null; on = false; pin = null; speakers = []; agent = null; recBy = ''; agentPub = null; mini(false); P.lock?.release?.().catch(() => {}); P.lock = null; dropPv(); await r?.disconnect().catch(() => {}); worker?.terminate(); worker = null; for (const t of tiles.values()) t.el.remove(); tiles.clear(); if (!quiet) onChange(); }
  function wire(r) {
    const E = LK.RoomEvent, again = () => paint();
    for (const e of ['ParticipantConnected', 'ParticipantDisconnected', 'TrackSubscribed', 'TrackUnsubscribed', 'TrackMuted', 'TrackUnmuted', 'LocalTrackPublished', 'LocalTrackUnpublished', 'TrackStreamStateChanged', 'ConnectionQualityChanged']) r.on(E[e], again); for (const e of ['ParticipantConnected', 'ParticipantDisconnected']) r.on(E[e], () => onChange()); // sofort: davon hängt ab, wer nach dem Einverständnis gefragt wird
    r.on(E.TrackSubscribed, (t) => { if (t.kind === 'audio') { const a = t.attach(); a.hidden = true; document.body.append(a); } }); r.on(E.TrackUnsubscribed, (t) => { if (t.kind === 'audio') t.detach().forEach((x) => x.remove()); });
    r.on(E.ActiveSpeakersChanged, (l) => { speakers = l.map((p) => p.identity); for (const t of tiles.values()) t.el.classList.toggle('talks', !t.screen && speakers.includes(t.mid)); drawMini(); if (l[0] && l[0] !== r.localParticipant) P.last = l[0].identity; if (tiles.size > cap()) paint(); });
    r.on(E.TrackMuted, (p, w) => { if (w === r.localParticipant && p.source === LK.Track.Source.Microphone && want.mic) { want.mic = false; flash('Dein Mikrofon wurde stummgeschaltet.'); onChange(); } });
    r.on(E.Reconnecting, () => { P.weak = true; onChange(); }); r.on(E.Reconnected, () => { P.weak = false; onChange(); }); r.on(E.AudioPlaybackStatusChanged, () => onChange()); r.on(E.EncryptionError, (e) => console.warn('Verschlüsselung', e?.message));
    r.on(E.LocalTrackUnpublished, (p) => { if (p.source === LK.Track.Source.ScreenShare) { if (M.auto) mini(false); onChange(); } }); r.on(E.Disconnected, (why2) => { if (room !== r) return; leave(); if (why2 === LK.DisconnectReason.DUPLICATE_IDENTITY) flash('Du bist dem Meeting an einem anderen Gerät beigetreten.'); else if (why2 !== LK.DisconnectReason.CLIENT_INITIATED) flash('Die Verbindung zum Meeting ist abgebrochen.'); });
  }
  // ---------- Präsentieren ----------
  const sharing = () => !!room?.localParticipant.getTrackPublication(LK.Track.Source.ScreenShare);
  async function share(mode = 'scharf') {
    if (!on) return; if (sharing()) { await room.localParticipant.setScreenShareEnabled(false); return onChange(); }
    try { if (deck) { const c = await deck.pickScreen(); if (!c) return; mode = c.mode || mode; } const sharp = mode !== 'fluessig'; await room.localParticipant.setScreenShareEnabled(true, { audio: !deck, contentHint: sharp ? 'detail' : 'motion', resolution: { width: 2560, height: 1440, frameRate: sharp ? 15 : 30 }, selfBrowserSurface: 'exclude', surfaceSwitching: 'include', systemAudio: 'include' }, { simulcast: false, degradationPreference: sharp ? 'maintain-resolution' : 'balanced', screenShareEncoding: { maxBitrate: sharp ? 5e6 : 7e6, maxFramerate: sharp ? 15 : 30, priority: 'high' } }); } catch (e) { if (!/NotAllowed|Permission|Abort/i.test(e.name + e.message)) flash('Der Bildschirm ließ sich nicht teilen: ' + why(e)); } if (sharing() && !M.w && (deck || 'documentPictureInPicture' in window)) { if (deck) mini(true, true); else flash('Dein Bildschirm ist für alle zu sehen.', [['Kleines Fenster öffnen', () => mini(true, true), 'pri']], 12000); } onChange();
  }
  // Stimmen der Agenten als eigene Tonspur (nur in TermDeck)
  async function agents() { if (!deck?.agentTrack || !on || agentPub) return; const t = await deck.agentTrack(); if (t && on) agentPub = await room.localParticipant.publishTrack(t, { name: 'agenten', source: LK.Track.Source.Unknown, dtx: true, audioPreset: LK.AudioPresets.musicHighQuality }).catch(() => null); }
  // Zuhören für Agenten: je Mikrofon ein eigener Weg, damit klar ist, wer spricht. Ton bleibt auf diesem Rechner und wird nicht aufgehoben
  const O = { on: false, ac: null, m: new Map(), t: 0 };
  async function listen(want) {
    if (want === O.on) return; O.on = want; if (!want) { clearInterval(O.t); for (const x of O.m.values()) x.off(); O.m.clear(); O.ac?.close().catch(() => {}); O.ac = null; return; }
    const ac = O.ac = new AudioContext({ sampleRate: 16000 }); try { await ac.audioWorklet.addModule('/lauscher.js'); await ac.resume(); } catch (e) { O.on = false; O.ac = null; return flash('Deine Agenten können gerade nicht zuhören: ' + e.message); } if (O.ac !== ac) return; const sink = ac.createGain(); sink.gain.value = 0; sink.connect(ac.destination);
    const look = () => { if (!room || O.ac !== ac) return; const seen = new Set(); for (const p of [room.localParticipant, ...room.remoteParticipants.values()]) { const pub = p.getTrackPublication(LK.Track.Source.Microphone), t = pub?.track?.mediaStreamTrack; if (!t || pub.isMuted) continue; seen.add(p.identity); const o = O.m.get(p.identity); if (o?.t === t) continue; o?.off(); const s = ac.createMediaStreamSource(new MediaStream([t])), w = new AudioWorkletNode(ac, 'lauscher', { channelCount: 1, channelCountMode: 'explicit' }), me = p === room.localParticipant, mid = p.identity; w.port.onmessage = (e) => deck.hoer(mid, nameOf(mid, me), e.data); s.connect(w); w.connect(sink); O.m.set(mid, { t, off: () => { w.port.onmessage = null; s.disconnect(); w.disconnect(); } }); } for (const [k, o] of O.m) if (!seen.has(k)) { o.off(); O.m.delete(k); } };
    look(); O.t = setInterval(look, 700);
  }
  // ---------- Bühne ----------
  const tiles = new Map(), stage = h('div', { class: 'stage' }), film = h('div', { class: 'film' }), main = h('div', { class: 'main' }), more = h('div', { class: 'tile rest' }), sub = h('div', { class: 'sub', hidden: true }), eck = h('div', { class: 'eck', hidden: true, title: 'Verschieben: in eine andere Ecke ziehen' }), haupt = h('div', { class: 'haupt' }, main, eck); stage.append(haupt, film, sub);
  // Das Kamerabild in der Ecke lässt sich in jede Ecke ziehen und bleibt dort
  const corner = (c) => { eck.dataset.c = c; }; corner(/^[ou][lr]$/.test(store('ecke')) ? store('ecke') : 'ur');
  eck.onpointerdown = (e) => { if (e.button || e.target.closest('button')) return; const x = e.clientX, y = e.clientY; let moved = false; eck.setPointerCapture(e.pointerId); eck.onpointermove = (m) => { const dx = m.clientX - x, dy = m.clientY - y; if (!moved && Math.hypot(dx, dy) < 5) return; moved = true; eck.classList.add('zieht'); eck.style.translate = `${dx}px ${dy}px`; }; eck.onpointerup = eck.onpointercancel = () => { eck.onpointermove = eck.onpointerup = eck.onpointercancel = null; if (!moved) return; const b = haupt.getBoundingClientRect(), r = eck.getBoundingClientRect(), c = (r.y + r.height / 2 < b.y + b.height / 2 ? 'o' : 'u') + (r.x + r.width / 2 < b.x + b.width / 2 ? 'l' : 'r'); eck.classList.remove('zieht'); eck.style.translate = ''; corner(c); const n = eck.getBoundingClientRect(); eck.animate([{ translate: `${r.x - n.x}px ${r.y - n.y}px` }, { translate: '0 0' }], { duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 260, easing: 'cubic-bezier(.2,.8,.3,1)' }); store('ecke', c); }; };
  const cap = () => (innerWidth < 700 ? 6 : 16);
  function tileOf(key, mid, screen) {
    let t = tiles.get(key); if (t) return t; const el = h('div', { class: 'tile' + (screen ? ' screen' : ''), tabindex: 0 }), v = h('video', { autoplay: true, playsinline: true, muted: true }), a = h('div', { class: 'av' }), n = h('div', { class: 'nm' }), x = h('div', { class: 'tx' }); v.muted = true;
    const act = h('div', { class: 'ta' }, h('button', { title: 'Groß anzeigen', 'aria-label': 'Groß anzeigen', onclick: () => { pin = pin === key ? null : key; paint(); } }, ic('pin')), screen ? h('button', { title: 'Vollbild', 'aria-label': 'Vollbild', onclick: () => (document.fullscreenElement ? document.exitFullscreen() : el.requestFullscreen()) }, ic('full')) : null);
    el.append(a, v, x, n, act); el.ondblclick = () => { pin = pin === key ? null : key; paint(); }; t = { key, mid, screen, el, v, a, n, x, track: null }; tiles.set(key, t); return t;
  }
  const S = () => LK.Track.Source;
  function list() {
    if (!room) return []; const out = []; for (const p of [...room.remoteParticipants.values(), room.localParticipant]) { const me = p === room.localParticipant; out.push({ key: p.identity, mid: p.identity, p, me, pub: p.getTrackPublication(S().Camera), mic: p.getTrackPublication(S().Microphone) }); const s = p.getTrackPublication(S().ScreenShare); if (s && (me || s.track)) out.push({ key: p.identity + ':s', mid: p.identity, p, me, screen: true, pub: s }); } return out;
  }
  function paint() {
    if (!on || !room) return; const l = list(), keys = new Set(l.map((x) => x.key)); for (const [k, t] of tiles) if (!keys.has(k)) { if (t.track) t.track.detach(t.v); t.el.remove(); tiles.delete(k); } if (pin && !keys.has(pin)) pin = null;
    for (const x of l) {
      const t = tileOf(x.key, x.mid, x.screen), tr = x.pub?.track && !x.pub.isMuted ? x.pub.track : null; if (t.track !== tr) { t.track?.detach(t.v); t.track = tr; tr?.attach(t.v); } const nm = nameOf(x.mid, x.me);
      t.el.classList.toggle('dark', !tr); t.el.classList.toggle('mirror', x.me && !x.screen && x.pub?.track?.constraints?.facingMode !== 'environment'); if (t.a._n !== nm) { t.a._n = nm; t.a.textContent = initials(nm); t.a.style.setProperty('--h', hue(nm)); }
      const muted = !x.screen && (!x.mic || x.mic.isMuted), hand = P.hands?.has(x.mid), weak = x.p.connectionQuality === 'poor' || x.p.connectionQuality === 'lost', sig = [nm, x.me, muted, hand, weak, x.screen, pin === x.key].join('|'); if (t.n._s !== sig) { t.n._s = sig; t.n.replaceChildren(...[hand && !x.screen ? h('b', { class: 'hd' }, ic('hand')) : null, muted ? ic('micoff') : null, h('span', {}, x.screen ? (x.me ? 'Dein Bildschirm' : `Bildschirm von ${nm}`) : x.me ? 'Du' : nm), weak && !x.screen ? h('em', { title: 'Schwache Verbindung' }, ic('weak')) : null].filter(Boolean)); t.el.classList.toggle('hand', !!hand && !x.screen); t.el.setAttribute('aria-label', t.n.textContent); }
    }
    place(l); drawMini();
  }
  // Raster mit möglichst großen Kacheln, oder eine große mit Streifen: beim Präsentieren, Anheften und in der Sprecher-Ansicht
  function place(l) {
    const cams = l.filter((x) => !x.screen), mine = l.find((x) => x.screen && x.me), scr = l.find((x) => x.screen && !x.me) || (cams.length < 2 ? mine : null); // den eigenen Bildschirm sieht man nur klein, sonst spiegelt er sich endlos
    const big = (pin && l.find((x) => x.key === pin)) || scr || (layout === 'sprecher' && l.length > 1 && (cams.find((x) => x.mid === P.last) || cams[0])) || (cams.length === 2 && layout === 'auto' ? cams.find((x) => !x.me) : null) || null;
    // Zu zweit liegt das eigene Bild in der Ecke. Neben einem geteilten Bildschirm steht alles in einer eigenen Spalte oder Zeile, damit es nichts verdeckt
    const inEck = big && !big.screen && cams.length === 2 ? l.filter((x) => x !== big) : [];
    stage.classList.toggle('focus', !!big); eck.classList.toggle('zwei', inEck.length > 1); const W = stage.clientWidth, H = stage.clientHeight; if (!W || !H) return;
    const sort = [...l].sort((a, b) => (b.me ? -1 : 0) - (a.me ? -1 : 0) || (P.hands?.has(b.mid) ? 1 : 0) - (P.hands?.has(a.mid) ? 1 : 0)), put = (box, arr) => { arr.forEach((x, i) => { const e = x.el || tiles.get(x.key).el; if (box.children[i] !== e) box.insertBefore(e, box.children[i] || null); }); while (box.children.length > arr.length) box.lastChild.remove(); };
    eck.hidden = !inEck.length; put(eck, inEck);
    if (big) { put(main, [big]); const o = sort.filter((x) => x !== big && !inEck.includes(x)), hoch = W <= H * 1.15, fw = hoch ? Math.min(108, Math.floor((W - 16) / 3)) : Math.max(84, Math.min(210, Math.max(112, W * .2), ((H + 10) / 3 - 10) * 16 / 9)); /* mindestens drei Kacheln: wer zeigt, das eigene Bild, die übrigen */ if (big.screen) { const v = (x) => (x.screen ? 0 : x.mid === big.mid ? 3 : x.me ? 2 : speakers.includes(x.mid) ? 1 : 0); o.sort((x, y) => v(y) - v(x)); } stage.classList.toggle('hoch', hoch); film.style.setProperty('--fw', fw + 'px'); const max = Math.max(1, hoch ? Math.floor((W + 8) / (fw + 8)) : Math.floor((H + 10) / (fw * 9 / 16 + 10))), show = o.length > max ? o.slice(0, max - 1) : o; more.textContent = `+${o.length - show.length}`; put(film, [...show, ...(o.length > show.length ? [{ el: more }] : [])]); film.hidden = !o.length; main.style.removeProperty('--tw'); return; }
    film.hidden = true; const n = Math.min(sort.length, cap()), show = sort.length > n ? sort.slice(0, n - 1) : sort, G = 10; let best = 0, w = 0; for (let c = 1; c <= n; c++) { const r = Math.ceil(n / c), a = Math.min((W - G * (c - 1)) / c, (((H - G * (r - 1)) / r) * 16) / 9); if (a > best) { best = a; w = a; } } main.style.setProperty('--tw', Math.floor(w) + 'px'); more.textContent = `+${sort.length - show.length}`; put(main, [...show, ...(sort.length > show.length ? [{ el: more }] : [])]);
  }
  new ResizeObserver(() => on && paint()).observe(stage);
  // ---------- Kleines Fenster: bleibt im Vordergrund, während man in anderen Programmen arbeitet ----------
  const M = { w: null, auto: false };
  async function mini(want = !M.w, auto = false) {
    if (!want) { const w = M.w; M.w = null; M.auto = false; try { w?.close(); } catch {} return; } if (!on) return; if (M.w && !M.w.closed) return; M.auto = auto;
    try { M.w = deck ? window.open('about:blank', 'kleinesfenster', 'width=340,height=262') : 'documentPictureInPicture' in window ? await window.documentPictureInPicture.requestWindow({ width: 340, height: 262 }) : null; } catch (e) { M.w = null; }
    if (!M.w) { const v = [...tiles.values()].find((t) => t.track && t.mid !== room.localParticipant.identity)?.v || [...tiles.values()].find((t) => t.track)?.v; return v?.requestPictureInPicture ? v.requestPictureInPicture().catch(() => flash('Dein Browser erlaubt das kleine Fenster gerade nicht.')) : flash('Dein Browser kennt kein kleines Fenster. In Chrome oder Edge klappt es.'); }
    const d = M.w.document, w = M.w; d.title = 'Meeting'; d.documentElement.lang = 'de'; d.head.append(Object.assign(d.createElement('link'), { rel: 'stylesheet', href: new URL('/app.css', location.href).href })); d.body.className = 'mini in-meet' + (deck ? ' deck' : ''); w.addEventListener('pagehide', () => { if (M.w === w) { M.w = null; M.auto = false; onChange(); } });
    const b = (k, l, f) => { const x = h('button', { type: 'button', title: l, 'aria-label': l, onclick: f }, ic(k)); return x; }; M.st = h('div', { class: 'mst' }); M.mic = b('mic', 'Mikrofon', () => set('mic', !want_('mic'))); M.cam = b('cam', 'Kamera', () => set('cam', !want_('cam'))); M.stop = h('button', { type: 'button', class: 'stopp', onclick: () => share() }, 'Teilen beenden');
    d.body.append(M.st, h('div', { class: 'mbar' }, M.mic, M.cam, M.stop, h('i', { class: 'zug' }), b('full', 'Zum Meeting zurück', () => (deck ? deck.front() : window.focus()))), M.zu = h('button', { type: 'button', class: 'mzu', onclick: () => { mini(false); onChange(); } }, ic('x'))); M.v = new Map(); drawMini(); onChange();
  }
  const want_ = (k) => want[k];
  function drawMini() {
    if (!M.w || M.w.closed || !room || !M.st) return; const l = list().filter((x) => !x.screen), o = l.filter((x) => !x.me).sort((a, b) => (speakers.indexOf(b.mid) >= 0) - (speakers.indexOf(a.mid) >= 0) || (b.mid === P.last) - (a.mid === P.last)).slice(0, 4), me = l.find((x) => x.me), show = o.length ? [...o, me] : [me], keys = new Set(show.map((x) => x.key));
    for (const [k, t] of M.v) if (!keys.has(k)) { t.el.remove(); M.v.delete(k); }
    show.forEach((x, i) => { let t = M.v.get(x.key); if (!t) { const v = h('video', { autoplay: true, playsinline: true, muted: true }), a = h('div', { class: 'av' }), n = h('div', { class: 'nm' }); v.muted = true; t = { v, a, n, el: h('div', { class: 'tile' }, a, v, n), tr: null }; M.v.set(x.key, t); }
      const tr = x.pub?.track && !x.pub.isMuted ? x.pub.track.mediaStreamTrack : null, nm = nameOf(x.mid, x.me); if (t.tr !== tr) { t.tr = tr; t.v.srcObject = tr ? new MediaStream([tr]) : null; if (tr) t.v.play?.().catch(() => {}); } t.el.classList.toggle('dark', !tr); t.el.classList.toggle('mirror', x.me); t.el.classList.toggle('ich', x.me && o.length > 0); t.el.classList.toggle('talks', speakers.includes(x.mid)); t.a.textContent = initials(nm); t.a.style.setProperty('--h', hue(nm)); t.n.textContent = x.me ? 'Du' : nm; if (M.st.children[i] !== t.el) M.st.insertBefore(t.el, M.st.children[i] || null); });
    M.st.dataset.n = o.length || 1; for (const [k, b, i] of [['mic', M.mic, 'mic'], ['cam', M.cam, 'cam']]) { b.classList.toggle('no', !want[k]); b.replaceChildren(ic(want[k] ? i : i + 'off')); b.title = `${k === 'mic' ? 'Mikrofon' : 'Kamera'} ${want[k] ? 'ausschalten' : 'einschalten'}`; b.setAttribute('aria-label', b.title); } M.stop.hidden = !sharing(); M.zu.title = sharing() ? 'Fenster schließen, das Teilen läuft weiter' : 'Kleines Fenster schließen'; M.zu.setAttribute('aria-label', M.zu.title);
  }
  // Chrome öffnet das kleine Fenster von selbst, wenn man im Meeting den Reiter wechselt
  if (!deck) try { navigator.mediaSession.setActionHandler('enterpictureinpicture', () => on && mini(true, true)); } catch {}
  // Emojis steigen über der Kachel auf, die sie geschickt hat
  function react(mid, e) { const t = tiles.get(mid); if (!t || !on) return; const x = h('span', { class: 'fly' }, e); x.style.left = 30 + Math.random() * 40 + '%'; t.el.append(x); setTimeout(() => x.remove(), 2600); }
  // Spricht ein Agent, erscheint er als Untertitel mit Namen
  let subT = 0; function speak(o) { clearTimeout(subT); agent = o?.on ? o : null; sub.hidden = !agent; if (agent) { sub.replaceChildren(h('b', {}, ic('bot'), agent.name), h('span', {}, agent.text || '')); subT = setTimeout(() => speak(null), 90000); } }
  async function level(cb) { const t = pv.audio || room?.localParticipant.getTrackPublication(S().Microphone)?.track; if (!t) return () => {}; const c = new AudioContext(), a = c.createAnalyser(); a.fftSize = 512; c.createMediaStreamSource(new MediaStream([t.mediaStreamTrack])).connect(a); const b = new Float32Array(512), i = setInterval(() => { a.getFloatTimeDomainData(b); cb(Math.min(1, Math.sqrt(b.reduce((n, x) => n + x * x, 0) / 512) * 7)); }, 70); return () => { clearInterval(i); c.close().catch(() => {}); }; }
  return { el: stage, mini, preview, dropPv, adopt: (o) => { const p = o.stat().pv; pv = { ...p }; p.audio = null; p.video = null; }, set, devices, choose, join, leave, share, sharing, paint, react, speak, level, agents, listen, stat: () => ({ on, busy, mic: want.mic, cam: want.cam, sharing: on && sharing(), mini: !!M.w && !M.w.closed, weak: P.weak, quiet: on && !room.canPlaybackAudio, layout, n: on ? room.remoteParticipants.size + 1 : 0, pv }), hear: () => room?.startAudio(), setLayout: (x) => { layout = x; pin = null; paint(); onChange(); }, hands: (s) => { P.hands = s; paint(); }, inside: () => (room ? [...room.remoteParticipants.keys(), room.localParticipant.identity] : []), micOf: (mid) => { const p = room && (mid === room.localParticipant.identity ? room.localParticipant : room.remoteParticipants.get(mid)), t = p?.getTrackPublication(S().Microphone); return p ? !!t && !t.isMuted : null; }, lk: () => room };
};
