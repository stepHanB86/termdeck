// TARVI – Räume in TARVI: Brücke, Stimmen der Agenten als eigene Tonspur. Im Browser eines Gastes tut diese Datei nichts.
'use strict';
(() => {
  const B = window.raumBruecke; if (!B) return; let ac = null, out = null, playing = null, ag = [], giv = {};
  const D = window.raumDeck = { ...['room', 'create', 'add', 'forget', 'keep', 'seen', 'copy', 'sources', 'choose', 'status', 'record', 'toAgent', 'draft', 'ready', 'sent', 'info', 'setup', 'front', 'recs', 'recText', 'recDone', 'runde', 'hoer'].reduce((o, k) => ({ ...o, [k]: B[k] }), {}), get agents() { return ag; }, get given() { return giv; }, onRecs: (f) => B.on('recs', f), onRunde: (f) => B.on('runde', f), onRooms: (f) => B.on('rooms', f), onDo: (f) => B.on('do', f), onGiven: (f) => B.on('given', (g) => { giv = g; f(g); }),
    async agentTrack() { ac ||= new AudioContext({ sampleRate: 48000 }); await ac.resume(); out ||= ac.createMediaStreamDestination(); return out.stream.getAudioTracks()[0].clone(); }, onSpeak: null };
  B.on('voice', async (m) => { try { playing?.stop(); } catch {} playing = null; if (!m.on || !out) return D.onSpeak?.({ on: false }); try { const b = await ac.decodeAudioData(m.wav.buffer.slice(m.wav.byteOffset, m.wav.byteOffset + m.wav.byteLength)), s = playing = ac.createBufferSource(); s.buffer = b; s.connect(out); s.onended = () => { if (playing === s) { playing = null; D.onSpeak?.({ on: false }); } }; s.start(); D.onSpeak?.({ on: true, name: m.name, text: m.text }); } catch (e) { console.warn('Stimme', e.message); } });
  // Gewähltes Design: neue Farben laden und erst dann die alten wegnehmen, damit nichts aufblitzt
  let farben = ''; B.on('do', (d) => { if (d.a !== 'look') return; const href = `/app.css?d=${encodeURIComponent(d.id)}&h=${d.light ? 1 : 0}`; if (href === farben) return; farben = href; const old = [...document.querySelectorAll('link[rel=stylesheet]')], n = document.createElement('link'); n.rel = 'stylesheet'; n.href = href; n.onload = () => old.forEach((x) => x.remove()); old.at(-1).after(n); });
  const load = async () => { ag = await B.agents(); giv = await B.given(); }; load(); setInterval(load, 15000);
})();
