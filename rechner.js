// TARVI – der Rechner auf Zuruf: Musik und Videos starten, Wiedergabe steuern, Programme und Webseiten öffnen.
// Gesucht wird nur, was gesagt wurde, und ohne Anmeldung: Songs über die iTunes-Suche und ListenBrainz (Spotify-Nummer), Videos über die YouTube-Suche.
const fs = require('fs'), path = require('./pfad.js'), os = require('os');
const { execFile, spawn } = require('child_process');
const MAC = process.platform === 'darwin', mac = require('./mac.js'), WIN = path.win, win = WIN ? require('./win.js') : null;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, ' ').trim();

module.exports = function rechner({ which, openUrl, dry = false, onMac = MAC, get = (u, h) => fetch(u, { headers: h, signal: AbortSignal.timeout(9000) }) }) {
  const run = (cmd, args) => (dry ? (console.log('RECHNER', cmd, args.join(' ')), Promise.resolve('')) : new Promise((r) => execFile(cmd, args, { timeout: 5000 }, (e, out) => r(e ? null : String(out)))));
  const start = (cmd, args = []) => { if (dry) { console.log('RECHNER', cmd, args.join(' ')); return; } const env = { ...process.env }; for (const k of Object.keys(env)) if (/^(ELECTRON_|TERMDECK_|CLAUDE)/.test(k)) delete env[k]; const p = spawn(cmd, args, { detached: true, stdio: 'ignore', cwd: path.home(), env }); p.on('error', () => {}); p.unref(); };
  const BUS = ['call', '--session', '--dest'], PL = 'org.mpris.MediaPlayer2.Player', OBJ = ['--object-path', '/org/mpris/MediaPlayer2', '--method'];
  const players = async () => [...String(await run('gdbus', [...BUS, 'org.freedesktop.DBus', '--object-path', '/org/freedesktop/DBus', '--method', 'org.freedesktop.DBus.ListNames']) || '').matchAll(/'(org\.mpris\.MediaPlayer2\.[^']+)'/g)].map((m) => m[1]);
  const state = async (p) => /'(Playing|Paused|Stopped)'/.exec(await run('gdbus', [...BUS, p, ...OBJ, 'org.freedesktop.DBus.Properties.Get', PL, 'PlaybackStatus']) || '')?.[1] || '';

  async function song(query) {
    const r = await get(`https://itunes.apple.com/search?${new URLSearchParams({ term: query.replace(/\s+von\s+/i, ' '), country: 'DE', entity: 'song', limit: '5' })}`).then((x) => x.json());
    const t = r.results?.[0]; if (!t) return null;
    const l = await get(`https://labs.api.listenbrainz.org/spotify-id-from-metadata/json?${new URLSearchParams({ artist_name: t.artistName, release_name: '', track_name: t.trackName })}`).then((x) => x.json()).catch(() => []);
    const id = l?.[0]?.spotify_track_ids?.[0]; return { title: t.trackName, artist: t.artistName, id: /^[A-Za-z0-9]{22}$/.test(id || '') ? id : null };
  }
  async function spotify(query) {
    if (WIN ? !dry && !win.apps(norm).some((x) => x.names[0] === 'spotify') && !which('Spotify', [path.join(path.slash(process.env.APPDATA || ''), 'Spotify')]) : onMac ? !dry && !mac.installed('Spotify') : !which('spotify')) return { error: 'Spotify ist auf diesem Rechner nicht installiert.' };
    const s = await song(query).catch(() => null), name = 'org.mpris.MediaPlayer2.spotify', uri = s?.id ? `spotify:track:${s.id}` : `spotify:search:${encodeURIComponent(query)}`;
    if (onMac && !dry) { if (!s?.id) { openUrl(uri); return { ok: true, text: `Den Titel habe ich nicht eindeutig gefunden. Spotify zeigt dir die Suche nach „${query}“.` }; } return { ok: true, text: `${s.title} von ${s.artist} ${(await mac.spotify(uri)) ? 'läuft.' : 'ist in Spotify gewählt, spielt aber noch nicht.'}` }; }
    if (WIN && !dry) { openUrl(uri); return { ok: true, text: s?.id ? `${s.title} von ${s.artist} ist in Spotify geöffnet.` : `Den Titel habe ich nicht eindeutig gefunden. Spotify zeigt dir die Suche nach „${query}“.` }; }
    if (!dry && !(await players()).includes(name)) { start('spotify'); let up = false; for (let i = 0; i < 50 && !up; i++) { await sleep(400); up = (await players()).includes(name); } if (!up) return { error: 'Spotify ist nicht gestartet.' }; await sleep(1800); }
    if (!s?.id) { openUrl(uri); return { ok: true, text: `Den Titel habe ich nicht eindeutig gefunden. Spotify zeigt dir die Suche nach „${query}“.` }; }
    await run('gdbus', [...BUS, name, ...OBJ, `${PL}.OpenUri`, uri]);
    if (!dry) { let on = ''; for (let i = 0; i < 12 && on !== 'Playing'; i++) { await sleep(400); on = await state(name); } if (on !== 'Playing') return { ok: true, text: `${s.title} von ${s.artist} ist in Spotify geöffnet, spielt aber noch nicht.` }; }
    return { ok: true, text: `${s.title} von ${s.artist} läuft.` };
  }
  async function youtube(query) {
    const page = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`; let v = null;
    try { const t = await (await get(page, { 'accept-language': 'de', cookie: 'SOCS=CAI', 'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36' })).text(); const m = /"videoRenderer":\{"videoId":"([\w-]{11})"/.exec(t); if (m) v = { id: m[1], title: JSON.parse(`"${/"title":\{"runs":\[\{"text":"((?:[^"\\]|\\.)*)"/.exec(t.slice(m.index))?.[1] || ''}"`) }; } catch {}
    openUrl(v ? `https://www.youtube.com/watch?v=${v.id}` : page);
    return { ok: true, text: v ? `${v.title ? `„${v.title.slice(0, 90)}“` : 'Das erste Video'} öffnet sich auf YouTube.` : `YouTube zeigt dir die Suche nach „${query}“.` };
  }
  // Fernseher: eigenes Projekt „fernseher-remote“ mit dem Befehl „tv“; ohne ihn gibt es hier keinen Fernseher
  let onTv = 0; // zuletzt auf dem Fernseher gestartet: „Pause“ und „lauter“ meinen dann ihn, solange am Rechner nichts läuft
  const TV = { pause: ['pause', 'Fernseher pausiert.'], play: ['weiter', 'Läuft auf dem Fernseher weiter.'], stop: ['stopp', 'Auf dem Fernseher gestoppt.'], louder: ['lauter', 'Fernseher lauter.'], quieter: ['leiser', 'Fernseher leiser.'], mute: ['stumm', 'Fernseher stumm.'], unmute: ['ton', 'Fernseher wieder mit Ton.'], off: ['aus', 'Fernseher ist aus.'] };
  const tvBin = () => { const f = which('tv'); if (dry) return f; try { return /fernseher-remote/.test(fs.realpathSync(f)) ? f : null; } catch { return null; } };
  function tv(args) {
    const bin = tvBin(); if (!bin) return Promise.resolve({ error: 'Auf diesem Rechner ist kein Fernseher eingerichtet.' }); if (dry) { console.log('FERNSEHER', args.join(' ')); return Promise.resolve({ out: '' }); }
    const env = { ...process.env, TV_SCHNELL: '1' }; for (const k of Object.keys(env)) if (/^(ELECTRON_|TERMDECK_|CLAUDE)/.test(k)) delete env[k];
    return new Promise((r) => execFile(bin, args, { timeout: 90000, env }, (e, out, err) => r(e ? { error: String(err || '').trim().split('\n')[0].slice(0, 200) || 'Der Fernseher hat nicht reagiert.' } : { out: String(out).trim() })));
  }
  async function tvPlay(where, query) {
    const r = await tv([/you/i.test(where) ? 'youtube' : /mediathek/i.test(where) ? 'mediathek' : 'spiele', query]); if (r.error) return r; onTv = Date.now();
    return { ok: true, text: `${r.out.replace(/ – [^–]*$/, '') || query} startet auf dem Fernseher.` };
  }
  async function tvControl(what) { if (what === 'on') return { error: 'Einschalten kann ich den Fernseher noch nicht. Ist er an, übernehme ich den Rest.' }; const c = Object.hasOwn(TV, what) && TV[what]; if (!c) return { error: 'Das kann ich am Fernseher nicht steuern.' }; const r = await tv([c[0]]); if (r.error) return r; if (what === 'off' || what === 'stop') onTv = 0; return { ok: true, text: c[1] }; }
  async function control(what, where) {
    if (/fern|tv/i.test(where || '') || ['stop', 'mute', 'unmute', 'on', 'off'].includes(what)) return tvControl(what);
    if (onTv && Date.now() - onTv < 4 * 3600e3 && TV[what] && (onMac || WIN || !(await Promise.all((await players()).map(state))).includes('Playing'))) return tvControl(what);
    if (WIN && !dry) return win.control(what);
    if (onMac && !dry) return mac.control(what);
    if (what === 'louder' || what === 'quieter') { await run('wpctl', ['set-volume', '-l', '1.0', '@DEFAULT_AUDIO_SINK@', what === 'louder' ? '10%+' : '10%-']); return { ok: true, text: what === 'louder' ? 'Lauter.' : 'Leiser.' }; }
    const m = { pause: 'Pause', play: 'Play', next: 'Next', previous: 'Previous' }[what]; if (!m) return { error: 'Das kann ich nicht steuern.' };
    const l = await players(), st = await Promise.all(l.map(state)), at = l[st.indexOf('Playing')] || l[st.indexOf('Paused')] || l[0]; if (!at && !dry) return { error: 'Es läuft gerade nichts, was ich steuern könnte.' };
    await run('gdbus', [...BUS, at || 'keiner', ...OBJ, `${PL}.${m}`]); return { ok: true, text: { pause: 'Pausiert.', play: 'Läuft weiter.', next: 'Nächster Titel.', previous: 'Voriger Titel.' }[what] };
  }
  function apps() {
    if (WIN) return win.apps(norm);
    if (onMac) return mac.apps(norm);
    const o = new Map(), dirs = [path.join(path.home(), '.local/share/applications'), ...(process.env.XDG_DATA_DIRS || '/usr/local/share:/usr/share').split(':').map((d) => path.join(d, 'applications')), '/var/lib/flatpak/exports/share/applications'];
    for (const d of dirs) { let l = []; try { l = fs.readdirSync(d); } catch {} for (const f of l) if (f.endsWith('.desktop') && !o.has(f)) try { const t = fs.readFileSync(path.join(d, f), 'utf8').split(/\n\[/)[0], v = (k) => new RegExp(`^${k}=(.*)$`, 'm').exec(t)?.[1] || ''; if (v('Type') === 'Application' && v('NoDisplay') !== 'true' && v('Hidden') !== 'true') o.set(f, { id: f.slice(0, -8), name: v('Name\\[de\\]') || v('Name'), names: [v('Name'), v('Name\\[de\\]'), v('GenericName\\[de\\]')].filter(Boolean).map(norm) }); } catch {} }
    return [...o.values()];
  }
  function open(name) {
    const raw = String(name || '').trim().replace(/[.!?]+$/, '');
    if (/^(https?:\/\/)?([\w-]+\.)+[a-z]{2,12}(\/[^\s]*)?$/i.test(raw)) { const u = /^https?:/i.test(raw) ? raw : `https://${raw}`; openUrl(u); return { ok: true, text: `${new URL(u).hostname} öffnet sich.` }; }
    const n = norm(raw.replace(/^(das |den |die |mein(en|e)? )?(programm |app )?/i, '')); if (n.length < 2) return { none: true };
    const l = apps(), a = l.find((x) => x.names[0] === n || x.names[1] === n) || l.find((x) => x.names.includes(n)) || l.find((x) => n.length > 3 && x.names.some((y) => y.split(' ').includes(n))); if (!a) return { none: true };
    if (WIN && !dry) { win.oeffne(a.id); return { ok: true, text: `${a.name} startet.` }; }
    start(onMac ? 'open' : 'gtk-launch', onMac ? ['-a', a.id] : [a.id]); return { ok: true, text: `${a.name} startet.` };
  }
  return { play: ({ where, query }) => { query = String(query || '').replace(/\s+/g, ' ').trim().slice(0, 160); return !query ? { error: 'Was soll laufen?' } : /fern|tv|mediathek/i.test(where || '') ? tvPlay(where, query) : /you/i.test(where || '') ? youtube(query) : spotify(query); }, control, open, _song: song };
};
