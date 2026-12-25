// termdeck – Anschluss an OpenCode 2: Universalanschluss für lokale Modelle und viele weitere Anbieter.
// Der Hintergrunddienst von OpenCode führt die Sitzungen; gelesen und beauftragt wird über seine Schnittstelle, nicht über den Bildschirm.
const fs = require('fs'), path = require('path'), os = require('os');
const { execFile } = require('child_process');
const { clip, outText } = require('./transcript.js');
const { strip } = require('./wissen.js');
const HOME = os.homedir();

function describe(name, i = {}) {
  const f = path.basename(String(i.filePath || i.path || i.file_path || ''));
  if (/^(shell|bash)$/.test(name)) return ['run', clip(i.description || i.command, 110) || 'Führt einen Befehl aus'];
  if (/^(edit|patch|apply_patch|multiedit)$/.test(name)) return ['edit', `Bearbeitet ${f || 'Dateien'}`];
  if (name === 'write') return ['edit', `Schreibt ${f}`];
  if (name === 'read') return ['read', `Liest ${f}`];
  if (/^(grep|glob|list)$/.test(name)) return ['search', `Sucht ${clip(i.pattern || '', 60)}`.trim()];
  if (/web/.test(name)) return ['web', `Sucht im Web: ${clip(i.query || i.url || '', 80)}`];
  if (/^(task|subagent)$/.test(name)) return ['team', `Beauftragt: ${clip(i.description || 'Unteragent', 80)}`];
  if (name === 'question') return ['ask', 'Fragt dich'];
  if (/todo/.test(name)) return ['plan', 'Aktualisiert den Plan'];
  return ['tool', String(name).replace(/_/g, ' ')];
}

module.exports = function opencode({ which }) {
  const STATE = path.join(process.env.XDG_STATE_HOME || path.join(HOME, '.local', 'state'), 'opencode', 'service.json');
  const CONF = path.join(process.env.XDG_CONFIG_HOME || path.join(HOME, '.config'), 'opencode', 'opencode.json');
  const bin = () => which('opencode');
  const service = () => { try { const s = JSON.parse(fs.readFileSync(STATE, 'utf8')); return /^http:\/\/(127\.0\.0\.1|localhost|\[::1\]):\d+$/.test(s.url) && require('./proz.js').alive(s.pid) ? s : null; } catch { return null; } };
  const run = (args, ms = 20000) => new Promise((resolve) => { const b = bin(); if (!b) return resolve(null); const p = execFile(b, args, { timeout: ms, maxBuffer: 4e6, cwd: HOME }, (e, out) => resolve(e ? null : String(out))); p.stdin?.end(); });
  // Nur den Dienst beenden, den termdeck selbst gestartet hat
  let mine = 0;
  const own = async (f) => { const had = !!service(), r = await f(); if (!had) { const s = service(); if (s) mine = s.pid; } return r; };
  async function down() { const s = service(); if (!mine || s?.pid !== mine) return; mine = 0; try { if (Object.keys((await req('GET', '/api/session/active')).data || {}).length) { mine = s.pid; return; } } catch {} await run(['service', 'stop'], 8000); }
  const up = () => own(up0);
  async function up0() { if (service()) return true; await run(['service', 'start']); for (let i = 0; i < 40 && !service(); i++) await new Promise((r) => setTimeout(r, 150)); return !!service(); }
  async function req(method, p, body, ms = 8000) {
    const s = service(); if (!s) throw new Error('OpenCode läuft nicht');
    const r = await fetch(s.url + p, { method, signal: AbortSignal.timeout(ms), headers: { authorization: 'Basic ' + Buffer.from(`opencode:${s.password || ''}`).toString('base64'), ...(body ? { 'content-type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
    if (!r.ok) throw new Error(`OpenCode meldet Fehler ${r.status}`);
    const t = await r.text(); return t ? JSON.parse(t) : {};
  }
  // Modelle kennt OpenCode selbst; die Liste ist schnell, aber nicht bei jedem Öffnen nötig
  let cache = { at: 0, list: [] };
  async function models(force) {
    if (!bin()) return [];
    if (!force && Date.now() - cache.at < 60000) return cache.list;
    const cold = !service(); let out = await own(() => run(['models'])); if (cold) { await new Promise((r) => setTimeout(r, 2000)); out = await run(['models']) ?? out; } // nach dem ersten Start füllt sich die Liste erst nach und nach
    if (out !== null) cache = { at: Date.now(), list: out.split('\n').map((x) => x.replace(/\x1b\[[0-9;]*m/g, '').trim()).filter((x) => /^[\w.-]+\/[\w.:/@+-]+$/.test(x)).map((x) => ({ id: x, provider: x.split('/')[0], name: x.slice(x.indexOf('/') + 1) })) };
    return cache.list;
  }

  // ---------- Sitzungen ----------
  const tails = new Map(); // Sitzung -> Stand, gleiche Felder wie beim Protokollleser
  const blank = () => ({ events: [], open: new Map(), todos: [], prompt: '', promptAt: 0, result: '', resultAt: 0, model: null, ctx: 0, cwd: null, title: null, lastAt: 0, interrupted: false, alarmAt: 0, raw: 'idle', wait: null, sig: '',
    activity() { const o = [...this.open.values()].at(-1); if (o) return { icon: o.icon, text: o.text, t: o.t }; const e = this.events.at(-1); return !e ? null : e.k === 'prompt' ? { icon: 'think', text: 'Liest den Auftrag', t: e.t } : e.k === 'text' ? { icon: 'say', text: clip(e.text, 140), t: e.t } : { icon: 'think', text: 'Denkt nach', t: e.t2 || e.t }; } });
  const tail = (id) => { let t = tails.get(id); if (!t) tails.set(id, t = blank()); return t; };
  function digest(t, msgs) {
    t.events = []; t.open = new Map(); t.interrupted = false;
    for (const m of msgs) {
      const at = m.time?.created || Date.now(); t.lastAt = Math.max(t.lastAt, m.time?.completed || at);
      if (m.type === 'user') { const x = strip(m.text || ''); if (!x.trim()) continue; Object.assign(t, { prompt: x.slice(0, 12000), promptAt: at, interrupted: false }); t.events.push({ t: at, k: 'prompt', icon: 'user', text: clip(x, 400), full: x.slice(0, 3000) }); }
      else if (m.type === 'idle') { if (m.outcome === 'interrupted') { t.interrupted = true; t.events.push({ t: at, k: 'stop', icon: 'stop', text: 'Angehalten' }); } }
      else if (m.type === 'assistant') {
        if (m.model?.id) t.model = `${m.model.providerID}/${m.model.id}`; const k = m.tokens; if (k) t.ctx = (k.input || 0) + (k.cache?.read || 0) + (k.cache?.write || 0) || t.ctx;
        for (const c of m.content || []) {
          if (c.type === 'text' && c.text?.trim()) { t.result = c.text; t.resultAt = m.time?.completed || at; t.events.push({ t: at, k: 'text', icon: 'say', text: clip(c.text.replace(/[*#`]/g, ''), 400), full: c.text.slice(0, 6000) }); }
          else if (c.type === 'tool') {
            const s = c.state || {}, i = s.input && typeof s.input === 'object' ? s.input : {}, [icon, text] = describe(c.name, i), sh = /^(shell|bash)$/.test(c.name), live = /^(streaming|running|pending)$/.test(s.status);
            const e = { t: c.time?.created || at, t2: c.time?.completed, k: 'tool', icon, text, tool: sh ? 'Bash' : c.name === 'read' ? 'Read' : c.name, detail: sh ? String(i.command || '').slice(0, 1500) : String(i.filePath || i.path || '').replace(HOME, '~'), out: live ? '' : outText(s.content || s.error?.message || ''), done: !live, err: s.status === 'error',
              diff: i.oldString !== undefined ? [...String(i.oldString).split('\n').slice(0, 6).map((x) => '- ' + x), ...String(i.newString || '').split('\n').slice(0, 6).map((x) => '+ ' + x)].join('\n') : '' };
            t.events.push(e); if (live) t.open.set(c.id, e);
          }
        }
        if (m.error) { const x = `Fehler vom Modell: ${clip(m.error.message || m.error.type, 300)}`; t.result = x; t.resultAt = m.time?.completed || at; t.events.push({ t: at, k: 'text', icon: 'x', text: x, full: x, err: true }); }
      }
    }
    t.events = t.events.slice(-80);
  }
  let polling = false;
  async function poll(ids) {
    if (polling || !ids.length || !service()) return; polling = true;
    try {
      const live = (await req('GET', '/api/session/active')).data || {};
      for (const id of ids) {
        const t = tail(id), on = !!live[id];
        try {
          if (on || t.raw !== 'idle' || !t.sig || Date.now() - (t.seen || 0) > 8000) {
            const info = (await req('GET', `/api/session/${id}`)).data || {}, sig = `${info.time?.updated}|${info.time?.idle}`;
            if (on || sig !== t.sig) { digest(t, ((await req('GET', `/api/session/${id}/message?limit=60`)).data || []).reverse()); t.sig = sig; }
            t.title = info.title || t.title; t.cwd = info.location?.directory || t.cwd; if (info.model?.id) t.model = `${info.model.providerID}/${info.model.id}`; t.seen = Date.now();
          }
          t.wait = null;
          if (on) {
            const p = (await req('GET', `/api/session/${id}/permission`)).data?.[0], f = p ? null : (await req('GET', `/api/session/${id}/form`)).data?.[0];
            if (p) t.wait = { why: 'permission prompt', id: p.id, kind: 'permission', text: { shell: 'Einen Befehl ausführen', edit: 'Dateien ändern', external_directory: 'Auf einen Ordner außerhalb des Projekts zugreifen', webfetch: 'Eine Webseite lesen' }[p.action] || p.action, detail: (p.resources || []).join('\n'), options: [{ n: 1, label: 'Ja, dieses Mal' }, { n: 2, label: `Ja, immer erlauben${p.save?.length ? `: ${clip(p.save.join(', '), 80)}` : ''}` }, { n: 3, label: 'Nein' }] };
            else if (f) { const q = f.fields?.[0], one = f.fields?.length === 1 && q.options?.length; t.wait = { why: 'question', id: f.id, kind: 'form', key: q?.key, text: q?.description || q?.title || f.title, detail: '', values: one ? q.options.map((o) => o.value) : [], options: one ? q.options.slice(0, 9).map((o, n) => ({ n: n + 1, label: o.label || String(o.value) })) : [] }; }
          }
          t.raw = t.wait ? 'waiting' : on ? 'busy' : 'idle'; t.fresh = Date.now();
        } catch { /* einzelne Sitzung nicht lesbar: beim nächsten Mal */ }
      }
    } catch {} finally { polling = false; }
  }
  async function answer(id, choice) {
    const w = tail(id).wait; if (!w) return { error: 'Die Frage ist schon beantwortet.' };
    if (w.kind === 'permission') { const d = { 1: 'once', 2: 'always', 3: 'reject', esc: 'reject' }[choice]; if (!d) return { error: 'Ungültige Auswahl' }; await req('POST', `/api/session/${id}/permission/${w.id}/reply`, { decision: d }); }
    else if (choice === 'esc') await req('DELETE', `/api/session/${id}/form/${w.id}`);
    else { const v = w.values[choice - 1]; if (v === undefined) return { error: 'Bitte im Terminal antworten.' }; await req('POST', `/api/session/${id}/form/${w.id}/reply`, { answer: { [w.key]: v } }); }
    return { ok: true };
  }
  async function create({ cwd, model }) {
    if (!(await up())) return { error: 'OpenCode ließ sich nicht starten.' };
    const i = model ? model.indexOf('/') : -1, r = await req('POST', '/api/session', { agent: 'build', ...(i > 0 ? { model: { providerID: model.slice(0, i), id: model.slice(i + 1) } } : {}), location: { directory: cwd } });
    return r.data?.id ? { id: r.data.id } : { error: 'OpenCode hat keine Sitzung angelegt.' };
  }
  const send = async (id, text) => { await up(); await req('POST', `/api/session/${id}/prompt`, { text }); const t = tail(id); t.raw = 'busy'; return { ok: true }; };
  const ref = (m) => ({ providerID: m.slice(0, m.indexOf('/')), id: m.slice(m.indexOf('/') + 1) });
  const setModel = async (id, m) => { await up(); await req('POST', `/api/session/${id}/model`, { model: ref(m) }); return { ok: true }; };
  // Reine Textantwort ohne Sitzung und ohne Werkzeuge
  const generate = async (prompt, m) => { if (!(await up())) throw new Error('OpenCode ließ sich nicht starten'); const r = await req('POST', '/api/experimental/generate', { prompt, model: ref(m) }, 120000); return String(r.data?.text ?? r.data ?? ''); };
  // Sitzung zu einem von Hand gestarteten OpenCode: die zuletzt benutzte in diesem Ordner seit dem Start
  const newest = async (cwd, since) => { try { return ((await req('GET', '/api/session?limit=30')).data || []).filter((s) => !s.parentID && s.location?.directory === cwd && s.time?.updated >= since).sort((a, b) => b.time.updated - a.time.updated)[0]?.id || null; } catch { return null; } };

  // ---------- Lokale Modellserver ----------
  const LOCAL = [['ollama', 'Ollama', 'http://127.0.0.1:11434/v1'], ['lmstudio', 'LM Studio', 'http://127.0.0.1:1234/v1'], ['vllm', 'vLLM', 'http://127.0.0.1:8000/v1'], ['llamacpp', 'llama.cpp', 'http://127.0.0.1:8080/v1']];
  async function probe(url) {
    try { const r = await fetch(url.replace(/\/+$/, '') + '/models', { signal: AbortSignal.timeout(2500) }); if (!r.ok) return null; const l = (await r.json())?.data; return Array.isArray(l) ? l.map((m) => String(m.id || '')).filter((x) => /^[\w.:/@+-]{1,120}$/.test(x)).slice(0, 60) : null; } catch { return null; }
  }
  const readConf = () => { if (fs.existsSync(CONF + 'c')) throw new Error('Es gibt schon eine opencode.jsonc mit Kommentaren. Bitte den Server dort eintragen.'); try { return JSON.parse(fs.readFileSync(CONF, 'utf8')); } catch (e) { if (fs.existsSync(CONF)) throw new Error('Die vorhandene opencode.json lässt sich nicht lesen und bleibt unverändert.'); return { $schema: 'https://opencode.ai/config.json' }; } };
  async function connect({ name, url }) {
    if (!bin()) return { error: 'Dafür muss OpenCode installiert sein.' };
    url = String(url || '').trim().replace(/\/+$/, ''); if (!/^https?:\/\/[\w.[\]:-]+(\/[\w./-]*)?$/.test(url)) return { error: 'Bitte eine Adresse wie http://192.168.1.20:11434 angeben.' };
    if (!/\/v\d+$/.test(url)) url += '/v1';
    const l = await probe(url); if (!l) return { error: `Unter ${url} antwortet kein Modellserver.` }; if (!l.length) return { error: 'Der Server läuft, hat aber noch kein Modell geladen.' };
    const known = LOCAL.find((x) => x[2] === url), id = known?.[0] || (String(name || '').toLowerCase().replace(/[äöüß]/g, (c) => ({ ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' })[c]).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || new URL(url).hostname.replace(/\W+/g, '-'));
    const c = readConf(); c.providers = c.providers || {}; const old = c.providers[id]; if (old && old.settings?.baseURL && old.settings.baseURL !== url) return { error: `„${id}“ gibt es schon mit einer anderen Adresse. Bitte einen anderen Namen wählen.` };
    c.providers[id] = { ...old, name: String(name || known?.[1] || id).slice(0, 40), package: '@opencode/ai/providers/openai-compatible', settings: { ...old?.settings, baseURL: url }, models: { ...Object.fromEntries(l.map((m) => [m, { capabilities: { tools: true, input: ['text'], output: ['text'] } }])), ...old?.models } };
    fs.mkdirSync(path.dirname(CONF), { recursive: true }); if (fs.existsSync(CONF)) fs.copyFileSync(CONF, CONF + '.vor-termdeck'); fs.writeFileSync(CONF + '.neu', JSON.stringify(c, null, 2) + '\n', { mode: 0o600 }); fs.renameSync(CONF + '.neu', CONF);
    if (service()) await run(['reload'], 8000); let have = 0; for (let i = 0; i < 5 && !have; i++) { if (i) await new Promise((r) => setTimeout(r, 1200)); have = (await models(true)).filter((m) => m.provider === id).length; }
    return { ok: true, id, n: have || l.length };
  }
  const found = async () => (await Promise.all(LOCAL.map(async ([id, name, url]) => ({ id, name, url, models: await probe(url) })))).filter((x) => x.models);
  return { down, bin, models, tail, poll, answer, setModel, generate, create, send, newest, connect, found, interrupt: (id) => req('POST', `/api/session/${id}/interrupt`), up, _digest: digest, _blank: blank };
};
