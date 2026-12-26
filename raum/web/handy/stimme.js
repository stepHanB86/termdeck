// TermDeck am Handy – Hören und Sprechen. Auf dem iPhone gehen dabei gern Dinge schief, jede bekannte Stelle ist hier abgefangen:
// · Ton startet nur aus einer Berührung heraus: Beide Tonwege werden deshalb sofort beim Antippen geöffnet, vor jedem Warten
// · Ein Anruf, die Sperre oder Siri hält den Ton an („interrupted“): Das bis dahin Gesagte bleibt erhalten und wird verwendet
// · Ein unterbrochener Tonweg wacht oft nie wieder auf: Er wird deshalb beim nächsten Antippen neu gebaut, nicht geweckt
// · Das Mikrofon meldet manchmal „bereit“ und liefert nur Stille oder gar nichts: Es wird dann in drei Stufen von selbst neu geöffnet
// · Bei offenem Mikrofon spielt das iPhone leise ab: Das Mikrofon ist nur an, solange du wirklich sprichst
'use strict';
const Stimme = (() => {
  const RATE = 16000, SLICE = 8000, AC = window.AudioContext || window.webkitAudioContext, wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const sort = (t) => { try { if (navigator.audioSession) navigator.audioSession.type = t; } catch {} };
  let out = null, an = null, tag = null, now = null, gen = 0, queue = [], playing = false, lock = null, L = null; const hooks = { mode() {}, level() {} };
  const SILENT = (() => { const b = new Uint8Array(44 + 800), v = new DataView(b.buffer), s = (o, t) => [...t].forEach((c, i) => { b[o + i] = c.charCodeAt(0); }); s(0, 'RIFF'); v.setUint32(4, 836, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 16000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, 800, true); return b; })();
  const awake = async (on) => { try { if (on && !lock) { lock = await navigator.wakeLock?.request('screen'); lock?.addEventListener('release', () => { lock = null; }); } else if (!on) { await lock?.release(); lock = null; } } catch { lock = null; } };
  let old = false; // der Tonweg war unterbrochen oder die App im Hintergrund: beim nächsten Antippen neu bauen
  const drop = () => { const c = out; out = an = spec = null; if (c && c.state !== 'closed') try { c.close().catch(() => {}); } catch {} if (tag) { try { tag.pause(); } catch {} tag = null; } };
  const build = () => { if (!out || out.state === 'closed') { out = new AC(); an = out.createAnalyser(); an.fftSize = 256; an.connect(out.destination); const me = out; out.onstatechange = () => { if (me === out && me.state === 'interrupted') old = true; }; } };
  // Muss direkt in einer Berührung laufen
  function unlock() {
    if ((old || out?.state === 'interrupted') && !now && !queue.length && !L) { drop(); old = false; }
    try { build(); if (out.state !== 'running') out.resume().catch(() => {}); const s = out.createBufferSource(); s.buffer = out.createBuffer(1, 1, 22050); s.connect(out.destination); s.start(); } catch {}
    if (!tag) { tag = new Audio(); tag.setAttribute('playsinline', ''); tag.src = URL.createObjectURL(new Blob([SILENT], { type: 'audio/wav' })); tag.play().catch(() => { tag = null; }); }
  }

  // ---------- Hören ----------
  const WHY = { NotAllowedError: 'Das Mikrofon ist für TermDeck gesperrt. Erlaube es in den Einstellungen deines Handys unter „Apps“ bei TermDeck oder Safari.', SecurityError: 'Das Mikrofon ist auf diesem Handy gesperrt.', NotFoundError: 'Dieses Gerät hat kein Mikrofon.', still: 'Das Mikrofon liefert gerade keinen Ton. Tippe noch einmal, ich baue es dann ganz neu auf. Läuft nebenbei ein Anruf, beende ihn zuerst.', NotReadableError: 'Das Mikrofon wird gerade von etwas anderem benutzt, zum Beispiel von einem Telefonat.' };
  const fail = (e) => Object.assign(new Error(WHY[e?.name] || 'Das Mikrofon ließ sich nicht öffnen. Tippe noch einmal.'), { name: e?.name, blocked: e?.name === 'NotAllowedError', still: e?.name === 'still' });
  let good = 0, known = false; // Stufe, die zuletzt funktioniert hat; ob das Mikrofon schon einmal erlaubt war
  // onPart(n, bytes): alle halbe Sekunde ein Stück, 16 kHz, 16 Bit. Ergebnis: { n, parts, heard, secs, cut }
  function listen({ onPart = () => {}, quiet = 1500, wait: patience = 8000, max = 120000, manual = false } = {}) {
    if (L) return null; stop(); unlock(); sort('play-and-record'); hooks.mode('start'); awake(true);
    let ctx = null, media = null, node = null, dog = 0, ended = false, mine = null, tries = 0, step = good, done; const parts = [], result = new Promise((r) => { done = r; });
    const st = { heard: false, voiced: 0, last: 0, t0: 0, floor: 0.004, frames: 0, sound: false, acc: 0, k: 0, buf: new Int16Array(SLICE), fill: 0 };
    const close = () => { clearInterval(dog); try { node?.disconnect(); if (node?.port) node.port.onmessage = null; } catch {} media?.getTracks().forEach((t) => { t.onended = t.onmute = null; t.stop(); }); const c = ctx; ctx = media = node = null; if (c && c !== out && c.state !== 'closed') c.close().catch(() => {}); };
    const push = () => { if (!st.fill) return; const b = new Uint8Array(st.buf.slice(0, st.fill).buffer); st.fill = 0; parts.push(b); onPart(parts.length - 1, b); };
    function finish(use, cut) { if (ended) return; ended = true; L = null; push(); close(); awake(false); sort('playback'); hooks.level(0); hooks.mode('off'); done({ use: use && (st.heard || manual || st.voiced > 90), n: parts.length, parts, heard: st.heard, secs: st.t0 ? (performance.now() - st.t0) / 1000 : 0, cut: !!cut }); }
    function broke(e) { if (ended) return; ended = true; L = null; old = true; close(); awake(false); sort('playback'); hooks.mode('off'); done({ error: fail(e) }); }
    const frame = (d) => {
      if (ended) return; const rate = ctx?.sampleRate || 48000, ratio = rate / RATE; let s = 0; for (let i = 0; i < d.length; i++) { const x = d[i]; s += x * x; st.acc += x; st.k++; st.pos = (st.pos || 0) + 1; if (st.pos >= ratio) { st.pos -= ratio; const y = Math.max(-1, Math.min(1, st.acc / st.k)); st.acc = st.k = 0; st.buf[st.fill++] = y * 32767; if (st.fill === SLICE) push(); } }
      const v = Math.sqrt(s / d.length), t = performance.now(), ms = (d.length / rate) * 1000; st.frames++; st.lastFrame = t; if (v > 1e-5 && !st.sound) { st.sound = true; good = step; if (navigator.vibrate) try { navigator.vibrate(12); } catch {} hooks.mode('listen'); } // erst jetzt hört es wirklich zu hooks.level(Math.min(1, v * 7));
      if (v < st.floor * 2.2) st.floor += (v - st.floor) * 0.03; else st.floor = Math.min(0.02, st.floor * 1.0004); if (v > Math.max(0.011, st.floor * 3.2)) { st.voiced += ms; st.last = t; } if (st.voiced > 180) st.heard = true;
      if (t - st.t0 > max) finish(true); else if (!manual && st.heard && t - st.last > quiet) finish(true); else if (!manual && !st.heard && t - st.t0 > patience) finish(false);
    };
    async function open() {
      const me = (mine = {}); clearInterval(dog); st.frames = 0; st.sound = false; st.lastFrame = 0;
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('fehlt'), { name: 'NotFoundError' }); const plain = step < 2, ask = async () => { // schon erlaubt, aber keine Antwort: Das iPhone hängt dann, Warten hilft nicht
          const g = navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: plain, noiseSuppression: plain, autoGainControl: true } }); if (!known) return g; let late = false;
          const r = await Promise.race([g, wait(4500).then(() => { late = true; })]); if (!late) return r; g.then((x) => x.getTracks().forEach((t) => t.stop()), () => {}); throw Object.assign(new Error('hängt'), { name: 'still' }); };
        let m; try { m = await ask(); } catch (e) { if (['NotAllowedError', 'NotFoundError', 'SecurityError', 'still'].includes(e.name) || ended) throw e; await wait(450); m = await ask(); } // gleich nach dem Abspielen ist das Mikrofon manchmal noch belegt
        if (ended || mine !== me) return m.getTracks().forEach((t) => t.stop()); media = m; known = true; if (ctx && ctx !== out) ctx.close().catch(() => {}); ctx = new AC(); /* erst nach dem Öffnen: Ein älterer Tonweg liefert nach dem Umschalten auf das Mikrofon oft nur Stille */ if (ctx.state !== 'running') await Promise.race([ctx.resume().catch(() => {}), wait(900)]); if (ended || mine !== me) return; if (ctx.state !== 'running' && out?.state === 'running') { ctx.close().catch(() => {}); ctx = out; }
        const src = ctx.createMediaStreamSource(m), mute = ctx.createGain(); mute.gain.value = 0;
        try { if (!ctx.audioWorklet) throw 0; await ctx.audioWorklet.addModule('aufnahme.js'); if (ended) return; node = new AudioWorkletNode(ctx, 'handy-aufnahme'); node.port.onmessage = (e) => frame(e.data); } catch { if (ended) return; node = ctx.createScriptProcessor(2048, 1, 1); node.onaudioprocess = (e) => frame(new Float32Array(e.inputBuffer.getChannelData(0))); }
        src.connect(node); node.connect(mute); mute.connect(ctx.destination); if (!st.t0) st.t0 = performance.now(); st.open = performance.now(); build(); if (out !== ctx && out.state !== 'running') out.resume().catch(() => {}); // solange das Mikrofon offen ist, darf der Ton auch ohne Berührung starten
        const tr = m.getAudioTracks()[0]; tr.onended = () => (st.heard ? finish(true, true) : again()); tr.onmute = () => setTimeout(() => { if (!ended && tr.muted) (st.heard ? finish(true, true) : again()); }, 1200);
        clearInterval(dog); dog = setInterval(() => { if (ended) return; const t = performance.now(); if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {}); const since = t - (st.lastFrame || st.open); if (since > 1500 || (!st.sound && t - st.open > 1700)) (st.heard ? finish(true, true) : again()); }, 300);
      } catch (e) { if (mine !== me || ended) return; if (e?.name === 'still' || (e?.name !== 'NotAllowedError' && known && tries < 2)) again(); else broke(e); }
    }
    // Stufe 1: Mikrofon, Tonweg und Tonart des iPhones frisch. Stufe 2: zusätzlich ohne Klangfilter, an denen es manchmal hängt
    async function again() { if (ended) return; mine = {}; if (tries++ > 1) return broke({ name: 'still' }); step = tries === 1 ? (good === 2 ? 0 : 1) : 2; clearInterval(dog); close(); drop(); st.t0 = 0; hooks.mode('start'); sort('auto'); await wait(300); if (ended) return; sort('play-and-record'); await wait(80); if (!ended) open(); }
    L = { stop: (use = true) => finish(use), result, get on() { return !ended; } }; open(); return L;
  }

  // ---------- Sprechen ----------
  async function sound(bytes, g) {
    sort('playback'); const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    if (out && out.state !== 'running') await Promise.race([out.resume().catch(() => {}), wait(700)]); if (g !== gen) return; let dead = false;
    if (out?.state === 'running') {
      const a = await out.decodeAudioData(buf.slice(0)); if (g !== gen) return; hooks.mode('speak');
      await new Promise((ok) => { const c0 = out.currentTime, t0 = performance.now(), c = out, s = out.createBufferSource(); s.buffer = a; s.connect(an); now = { stop: () => { try { s.stop(); } catch {} ok(); } }; s.onended = ok; s.start(); const end = performance.now() + a.duration * 1000 + 1500; const t = setInterval(() => { if (performance.now() - t0 > 700 && c.currentTime <= c0) dead = true; if (dead || performance.now() > end || g !== gen) { clearInterval(t); if (dead) try { s.stop(); } catch {} ok(); } }, 250); }); if (!dead || g !== gen) return; // läuft angeblich, die Zeit steht aber: über den zweiten Weg
    }
    old = true;
    if (!tag) throw new Error('stumm'); const url = URL.createObjectURL(new Blob([buf], { type: 'audio/wav' })); tag.src = url; try { await tag.play(); hooks.mode('speak'); await new Promise((ok) => { tag.onended = tag.onerror = tag.onpause = ok; now = { stop: () => { tag.pause(); ok(); } }; }); } finally { URL.revokeObjectURL(url); }
  }
  async function pump() { if (playing) return; playing = true; const g = gen; awake(true); while (queue.length && g === gen) { const x = queue.shift(); let w = null; try { w = await x.wav; } catch {} if (g !== gen) break; if (w) { x.start?.(); try { await sound(w, g); } catch { hooks.blocked?.(w); } } now = null; } playing = false; if (g !== gen) { if (queue.length) pump(); return; } awake(false); hooks.mode('off'); const f = after; after = null; f?.(); }
  let after = null; const say = (wav, start) => { queue.push({ wav, start }); pump(); }; // wav: Promise auf Bytes; die Reihenfolge bleibt, auch wenn ein späterer Satz früher fertig ist
  function stop() { gen++; queue = []; after = null; const n = now; now = null; n?.stop(); if (playing) hooks.mode('off'); }
  let spec = null; const loud = () => { if (!an || !now) return 0; spec ||= new Uint8Array(an.frequencyBinCount); an.getByteFrequencyData(spec); let s = 0; for (let i = 2; i < 40; i++) s += spec[i]; return Math.min(1, (s / 38 / 255) * 1.6); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) { L?.stop(true); stop(); old = true; } });
  return { listen, say, stop, unlock, loud, hooks, afterwards: (f) => { if (!playing && !queue.length) f(); else after = f; }, get busy() { return playing || queue.length > 0; }, get recording() { return L; } };
})();
