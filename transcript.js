// TARVI – liest Sitzungsprotokolle (Claude Code, Codex) fortlaufend und macht daraus verständliche Aktivität
const { peer } = require('./mandat.js'), { parse: merk } = require('./merk.js');
const fs = require('fs');
const path = require('./pfad.js');
const os = require('os');

const HOME = path.home();
const clip = (s, n) => { s = String(s ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s; };
const base = (p) => path.basename(String(p || '')) || String(p || '');
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return clip(u, 40); } };

// Werkzeugaufruf → [Symbol, kurzer deutscher Satz]
function describeTool(name, i = {}) {
  i = i || {};
  if (/^(Edit|MultiEdit|NotebookEdit)$/.test(name)) return ['edit', `Bearbeitet ${base(i.file_path || i.notebook_path)}`];
  if (name === 'Write') return ['edit', `Schreibt ${base(i.file_path)}`];
  if (name === 'Read') return ['read', `Liest ${base(i.file_path)}`];
  if (name === 'Bash') return ['run', clip(i.description || (i.command || '').split('\n')[0], 110) || 'Führt einen Befehl aus'];
  if (/^(Grep|Glob|LSP|ToolSearch)$/.test(name)) return ['search', `Sucht ${clip(i.pattern || i.query || '', 60)}`.trim()];
  if (name === 'WebSearch') return ['web', `Sucht im Web: ${clip(i.query, 80)}`];
  if (name === 'WebFetch') return ['web', `Liest ${host(i.url)}`];
  if (/^(Agent|Task)$/.test(name)) return ['team', `Beauftragt: ${clip(i.description || i.subagent_type || 'Unteragent', 80)}`];
  if (name === 'Workflow') return ['team', 'Startet einen Arbeitsablauf mit mehreren Agenten'];
  if (name === 'SendMessage') return ['team', `Schreibt einem Agenten: ${clip(i.summary || (typeof i.message === 'string' ? i.message : ''), 70)}`];
  if (name === 'AskUserQuestion') return ['ask', `Fragt dich: ${clip(i.questions?.[0]?.question, 120)}`];
  if (name === 'ExitPlanMode') return ['ask', 'Legt dir einen Plan vor'];
  if (/^Task(Create|Update|List|Get)$|^TodoWrite$/.test(name)) return ['plan', 'Aktualisiert den Plan'];
  if (/^(Monitor|TaskOutput|TaskStop|KillShell|BashOutput)$/.test(name)) return ['run', 'Beobachtet einen Hintergrundlauf'];
  if (name === 'Skill') return ['plan', `Nutzt Anleitung „${clip(i.skill, 40)}“`];
  if (name === 'SubagentHandback') return ['done', 'Liefert das Ergebnis ab'];
  if (/^mcp__claude-in-chrome/.test(name)) {
    const u = i.url || i.actions?.find?.((a) => a.input?.url)?.input?.url;
    return ['web', u ? `Öffnet ${host(u)} im Browser` : 'Bedient den Browser'];
  }
  const m = /^mcp__(.+?)__(.+)$/.exec(name);
  if (m) return ['tool', `${m[1].replace(/^(plugin_|claude_ai_)/, '').replace(/[_-]+/g, ' ')}: ${m[2].replace(/_/g, ' ')}`];
  return ['tool', name];
}

// Von Claude Code erzeugte Zusätze aus einem Auftragstext entfernen
function cleanPrompt(t) {
  t = String(t || '').replace(/\n*\[(Firmenwissen|Neues im Teamwissen)\]\n[\s\S]*?\[Ende (Firmenwissen|Teamwissen)\]/g, '').replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, '').replace(/<\/?pasted_content[^>]*>/g, '');
  const cmd = /<command-name>([^<]*)<\/command-name>/.exec(t);
  if (cmd) return `${cmd[1]} ${(/<command-args>([^<]*)/.exec(t) || [])[1] || ''}`.trim();
  t = t.trim();
  if (/^<(local-command|task-notification|bash-|command-|user-memory|teammate-message|cross-session)/.test(t) || /^Caveat:|^This session is being continued from/.test(t)) return '';
  return t;
}

const FIRST_READ = 4e6, MORE_READ = 24e6; // Protokolle können mehrere hundert MB groß sein: nur das Ende lesen
const MAX_TOOLS = 90, MAX_TALK = 500; // Gesagtes bleibt, auch wenn dazwischen Hunderte Arbeitsschritte lagen
const isTool = (e) => e.k === 'tool' && !e.mail && !e.questions;
// Nachricht einer anderen Sitzung oder Bericht eines Unteragenten
function peerMsg(raw) {
  const m = /<(cross-session-message|agent-message|teammate-message)\b([^>]*)>\n?([\s\S]*?)(?:<\/\1>|$)/.exec(String(raw || '')); if (!m) return null;
  const at = (k) => (new RegExp(`\\b${k}="([^"]*)"`).exec(m[2]) || [])[1] || '', sub = m[1] === 'agent-message';
  const body = (sub ? m[3].replace(/^\s*\[Subagent hand-back\][\s\S]*?The report follows:\s*\n/, '').replace(/^ {2}/gm, '') : m[3]).trim(); if (!body) return null;
  return { k: 'mail', dir: 'in', icon: 'say', sub, from: at('from'), who: sub ? 'Unteragent' : at('from-name') || at('teammate_id'), text: clip(body.replace(/[*#`]/g, ''), 400), full: body.slice(0, 6000) };
}
// Was du bei einer Rückfrage angeklickt hast
function picked(o, s) { const l = []; for (const q of o.questions || []) { const i = s.indexOf(`"${q.q}"="`); if (i < 0) continue; const m = /^([\s\S]*?)"(?=[,.\s]|$)/.exec(s.slice(i + q.q.length + 4)); if (m) l.push({ q: q.q, a: m[1] }); } return l; }

// Ausgabe eines Werkzeugs, gekürzt wie im Terminal: Anfang und Ende
function outText(c) {
  const s = (typeof c === 'string' ? c : Array.isArray(c) ? c.map((y) => y.text || (y.type === 'image' ? '[Bild]' : '')).join('\n') : '').replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, '').trimEnd();
  const l = s.split('\n'); return (l.length > 9 ? [...l.slice(0, 4), `… ${l.length - 8} weitere Zeilen`, ...l.slice(-4)] : l).map((x) => (x.length > 220 ? x.slice(0, 219) + '…' : x)).join('\n');
}
const diffText = (i) => { const f = (s, p) => String(s || '').split('\n').slice(0, 6).map((x) => p + ' ' + x.slice(0, 200)).join('\n'); return i.old_string !== undefined ? `${i.old_string ? f(i.old_string, '-') + '\n' : ''}${i.new_string ? f(i.new_string, '+') : ''}`.trimEnd() : ''; };

class Tail {
  constructor(file, kind = 'claude') {
    this.file = file; this.kind = kind; this.offset = null; this.rest = Buffer.alloc(0);
    this.first = 0; this.old = []; this.show = 120; this.reset();
  }
  reset() {
    Object.assign(this, { events: [], nTool: 0, open: new Map(), todos: [], todoSeq: 0, prompt: '', promptAt: 0, result: '', resultAt: 0, model: null, ctx: 0, cwd: null, title: null, lastAt: 0, peerAt: 0, peers: [], files: [], notes: [], interrupted: false, thinking: false, msgId: null, handback: false, alarmAt: 0, orders: [], fault: null });
  }
  // Die letzten Aufträge im Wortlaut; re = womit der Agent zuletzt aufgehört hat, damit ein bloßes „Ja“ verständlich bleibt
  order(text, t) { this.orders.push({ t, text: text.slice(0, 4000), re: this.result.slice(-900) }); if (this.orders.length > 12) this.orders.shift(); }
  poll() {
    let size; try { size = fs.statSync(this.file).size; } catch { return false; }
    if (this.offset !== null && size < this.offset) { this.offset = null; this.rest = Buffer.alloc(0); this.reset(); }
    if (this.offset === size) return false;
    if (this.offset === null) {
      this.read(Math.max(0, size - FIRST_READ), size);
      if (!this.prompt && size > FIRST_READ) { this.reset(); this.read(Math.max(0, size - MORE_READ), size); }
    } else this.read(this.offset, size, true);
    return true;
  }
  read(from, to, cont) {
    let buf = Buffer.alloc(to - from);
    const fd = fs.openSync(this.file, 'r');
    try { let n = 0; while (n < buf.length) { const r = fs.readSync(fd, buf, n, buf.length - n, from + n); if (!r) break; n += r; } buf = buf.subarray(0, n); } finally { fs.closeSync(fd); }
    this.offset = from + buf.length;
    if (cont && this.rest.length) buf = Buffer.concat([this.rest, buf]);
    let start = 0;
    if (!cont && from > 0) { start = buf.indexOf(10) + 1; if (!start) start = buf.length; } // angeschnittene erste Zeile
    if (!cont) this.first = from + start;
    let i;
    while ((i = buf.indexOf(10, start)) >= 0) {
      const line = buf.toString('utf8', start, i); start = i + 1;
      if (!line) continue;
      try { this.kind === 'codex' ? this.codex(line) : this.claude(line); } catch {}
    }
    this.rest = Buffer.from(buf.subarray(start)); // unvollständige Zeile (Bytes, damit Umlaute nicht zerreißen)
  }
  push(e) {
    this.events.push(e);
    if (isTool(e) && ++this.nTool > MAX_TOOLS) { const l = this.events, i = l.findIndex(isTool); this.nTool--; if (l[i - 1]?.k === 'gone') { l[i - 1].n++; l.splice(i, 1); } else l[i] = { t: l[i].t, k: 'gone', icon: 'done', n: 1, text: '' }; }
    if (this.events.length > MAX_TALK + MAX_TOOLS) { this.old.push(this.events.shift()); if (isTool(this.old.at(-1))) this.nTool--; if (this.old.length > 2000) this.old.shift(); }
  }
  // Weiter zurück im Gespräch: liest das Stück davor nach
  older() {
    this.show += 80; let all = [...this.old, ...this.events], n = all.filter((e) => e.k !== 'tool' && e.k !== 'gone').length;
    for (let i = 0; i < 3 && this.first > 0 && n < this.show; i++) { const t = new Tail(this.file, this.kind); t.read(Math.max(0, this.first - 8e6), this.first); this.old = [...t.old, ...t.events, ...this.old].slice(-2000); n += t.events.filter((e) => e.k !== 'tool' && e.k !== 'gone').length; this.first = t.first >= this.first ? Math.max(0, this.first - 8e6) : t.first; }
    return this.view().more;
  }
  // Der Ausschnitt fürs Gespräch: die letzten Äußerungen und alles, was dazwischen geschah
  view() { const all = [...(this.old || []), ...this.events]; let i = all.length, n = 0; while (i > 0 && n < this.show) { i--; if (all[i].k !== 'tool' && all[i].k !== 'gone') n++; } return { list: all.slice(i), more: i > 0 || this.first > 0 }; }
  claude(line) {
    if (line.startsWith('{"type":"ai-title"')) { this.title = JSON.parse(line).aiTitle || this.title; return; }
    // Nachricht, während der Agent arbeitet: steht nur als Anhang im Protokoll
    if (line.includes('"queued_command"') && line.includes('"type":"attachment"')) {
      const d = JSON.parse(line), a = d.attachment; if (a?.origin?.kind === 'peer') { this.peerAt = Date.parse(d.timestamp) || Date.now(); this.peers.push(peer(a.origin, this.peerAt)); const pm = !d.isSidechain && peerMsg(typeof a.prompt === 'string' ? a.prompt : (a.prompt || []).map?.((x) => x.text || '').join('\n')); if (pm) this.push({ t: this.peerAt, ...pm }); } if (d.type !== 'attachment' || a?.type !== 'queued_command' || a.commandMode !== 'prompt' || a.isMeta || d.isSidechain || (a.origin && a.origin.kind !== 'human')) return;
      const p = cleanPrompt(typeof a.prompt === 'string' ? a.prompt : (a.prompt || []).map?.((x) => x.text || '').join('\n')), t = Date.parse(d.timestamp) || Date.now(); if (!p) return;
      this.order(p, t); this.push({ t, k: 'prompt', icon: 'user', text: clip(p, 400), full: p.slice(0, 3000) }); return;
    }
    if (!line.includes('"type":"user"') && !line.includes('"type":"assistant"')) return;
    const d = JSON.parse(line);
    if (d.type !== 'user' && d.type !== 'assistant') return;
    const t = Date.parse(d.timestamp) || Date.now();
    this.lastAt = Math.max(this.lastAt, t);
    if (d.cwd) this.cwd = path.slash(d.cwd);
    const c = d.message?.content;
    if (d.type === 'user') {
      if (Array.isArray(c)) for (const x of c) if (x.type === 'tool_result') {
        const o = this.open.get(x.tool_use_id);
        if (o) { o.out = outText(x.content); o.done = true; o.err = !!x.is_error; if (o.mail && /^\s*\{\s*"success":\s*false/.test(o.out)) o.mail.lost = /is reachable|Failed to send|ENOENT|ECONNREFUSED|not running/i.test(typeof x.content === 'string' ? x.content : JSON.stringify(x.content)) ? 'weg' : 'nein'; o.t2 = t; this.open.delete(x.tool_use_id); if (o.questions && !x.is_error) { const l = picked(o, typeof x.content === 'string' ? x.content : (x.content || []).map((y) => y.text || '').join('\n')); if (l.length) this.push({ t, k: 'answer', icon: 'user', text: clip(l.map((y) => y.a).join('; '), 400), qa: l }); } }
        if (o?.todo) { const id = /#(\d+)/.exec(typeof x.content === 'string' ? x.content : x.content?.map?.((y) => y.text || '').join(' ') || ''); if (id) o.todo.id = id[1]; }
      }
      const raw = typeof c === 'string' ? c : Array.isArray(c) ? c.filter((x) => x.type === 'text').map((x) => x.text).join('\n') : '';
      if (/^\[Request interrupted by user/.test(raw.trim())) { this.interrupted = true; this.open.clear(); this.push({ t, k: 'stop', icon: 'stop', text: 'Angehalten' }); return; }
      if (d.origin?.kind === 'peer') { this.peerAt = t; this.peers.push(peer(d.origin, t)); const pm = !d.isSidechain && peerMsg(raw); if (pm) { this.push({ t, ...pm }); return; } } // Nachricht einer anderen Sitzung: kein Auftrag der Leitung
      if (d.isMeta || (Array.isArray(c) && c.some((x) => x.type === 'tool_result'))) return;
      const p = cleanPrompt(raw);
      if (!p) { if (/<task-notification>/.test(raw)) this.push({ t, k: 'note', icon: 'team', text: 'Rückmeldung aus dem Hintergrund' }); return; }
      if (d.isSidechain && this.prompt) return; // bei Unteragenten zählt nur der erste Auftrag
      this.order(p, t); Object.assign(this, { prompt: p.slice(0, 12000), promptAt: t, interrupted: false, thinking: true }); this.peers = this.peers.filter((x) => x.t > t); this.files = []; this.notes = [];
      this.push({ t, k: 'prompt', icon: 'user', text: clip(p, 400), full: p.slice(0, 3000) });
      if (this.todos.length && this.todos.every((x) => x.status === 'completed')) this.todos = [];
      return;
    }
    const m = d.message || {};
    this.fault = d.isApiErrorMessage ? { t, kind: d.error || 'error', text: clip((Array.isArray(c) ? c : []).map((x) => x.text || '').join(' ') || 'Unbekannter Fehler', 300) } : null; if (this.fault) { this.thinking = false; this.push({ t, k: 'note', icon: 'ask', text: this.fault.text }); return; }
    if (m.model && m.model !== '<synthetic>') {
      this.model = m.model;
      const u = m.usage; if (u) this.ctx = (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0);
    }
    if (!Array.isArray(c)) return;
    for (const x of c) {
      if (x.type === 'thinking') this.thinking = true;
      else if (x.type === 'text' && x.text.trim()) {
        this.thinking = false; { const mk = merk(x.text); if (mk.notes.length) { x.text = mk.text; for (const y of mk.notes) if (this.notes.length < 40) this.notes.push({ ...y, t }); if (!x.text.trim()) { this.resultAt = t; continue; } } } // Merkzeilen gehen ins Teamwissen, nicht in den Chat
        this.result = m.id && m.id === this.msgId ? `${this.result}\n${x.text}` : x.text; this.msgId = m.id; this.resultAt = t;
        this.push({ t, k: 'text', icon: 'say', text: clip(x.text.replace(/[*#`]/g, ''), 400), full: x.text.slice(0, 6000) });
      } else if (x.type === 'tool_use') {
        this.thinking = false;
        const [icon, text] = describeTool(x.name, x.input);
        const e = { t, k: 'tool', icon, text, tool: x.name, diff: diffText(x.input || {}) };
        if (this.files.length < 3000) { if (x.input?.file_path) this.files.push({ t, f: path.slash(x.input.file_path), ...(x.name === 'Read' ? { r: 1 } : {}) }); else if (x.name === 'Bash') this.files.push({ t, c: String(x.input?.command || '').slice(0, 1500), w: d.cwd || this.cwd || '' }); } // für die Chronik: welche Stellen, welcher Bereich
        if (x.name === 'Bash') e.detail = String(x.input?.command || '').slice(0, 1500);
        else if (x.name === 'AskUserQuestion') e.questions = (x.input?.questions || []).slice(0, 4).map((q) => ({ q: q.question, options: (q.options || []).map((o) => ({ label: o.label, d: o.description })), multi: !!q.multiSelect }));
        else if (x.input?.file_path) e.detail = String(x.input.file_path).replace(HOME, '~');
        if (x.name === 'SendMessage' && x.input?.to && typeof x.input.message === 'string') e.mail = { id: x.id, to: String(x.input.to), text: x.input.message.slice(0, 16000) };
        if (x.name === 'SubagentHandback' && x.input?.message) { this.result = String(x.input.message); this.resultAt = t; this.handback = true; }
        if (x.name === 'TodoWrite' && Array.isArray(x.input?.todos)) this.todos = x.input.todos.map((y, n) => ({ id: String(n + 1), text: clip(y.content, 160), status: y.status }));
        if (x.name === 'TaskCreate') { const td = { id: String(++this.todoSeq), text: clip(x.input?.subject, 160), status: 'pending' }; this.todos.push(td); e.todo = td; }
        if (x.name === 'TaskUpdate') {
          const td = this.todos.find((y) => y.id === String(x.input?.taskId));
          if (td && x.input.status === 'deleted') this.todos = this.todos.filter((y) => y !== td);
          else if (td && x.input.status) td.status = x.input.status;
        }
        if (/^(CronCreate|Monitor)$/.test(x.name) || (x.name === 'ScheduleWakeup' && !x.input?.stop)) this.alarmAt = t; else if (x.name === 'CronDelete' || x.name === 'ScheduleWakeup') this.alarmAt = 0;
        this.push(e); this.open.set(x.id, e);
      }
    }
  }
  codex(line) {
    if (!/"(item_completed|task_started|task_complete|turn_aborted|session_meta|turn_context|token_count|custom_tool_call|custom_tool_call_output|function_call|function_call_output)"/.test(line.slice(0, 400))) return;
    const d = JSON.parse(line), pl = d.payload || {}, it = pl.item || {}, t = Date.parse(d.timestamp) || Date.now();
    this.lastAt = Math.max(this.lastAt, t);
    if (d.type === 'session_meta') { this.cwd = path.slash(pl.cwd || '') || this.cwd; return; }
    if (d.type === 'turn_context') { this.model = pl.model || this.model; this.cwd = path.slash(pl.cwd || '') || this.cwd; return; }
    if (pl.type === 'token_count') { this.ctx = pl.info?.last_token_usage?.input_tokens || this.ctx; return; }
    if (pl.type === 'task_started') { this.interrupted = false; this.thinking = true; return; }
    if (pl.type === 'turn_aborted') { this.interrupted = true; this.open.clear(); this.push({ t, k: 'stop', icon: 'stop', text: 'Angehalten' }); return; }
    if (pl.type === 'task_complete') { this.open.clear(); if (pl.last_agent_message) { this.result = pl.last_agent_message; this.resultAt = t; } return; }
    // Laufender Aufruf: nur für „Gerade“ und Rückfragen. In die Mitschrift kommt, was danach wirklich gelaufen ist.
    if (pl.type === 'custom_tool_call' || pl.type === 'function_call') {
      const src = String(pl.input || pl.arguments || ''), str = (k) => { const m = new RegExp(`"?\\b${k}"?\\s*:\\s*("(?:[^"\\\\]|\\\\.)*")`).exec(src); try { return m ? JSON.parse(m[1]) : ''; } catch { return ''; } };
      const steps = [...src.matchAll(/"?step"?\s*:\s*"((?:[^"\\]|\\.)*)"\s*,\s*"?status"?\s*:\s*"(\w+)"/g)];
      if (/update_plan/.test(pl.name + src) && steps.length) this.todos = steps.map((m, n) => ({ id: String(n + 1), text: clip(m[1].replace(/\\(.)/g, '$1'), 160), status: m[2] }));
      const cmd = str('cmd') || str('command'), why = str('justification');
      if (pl.name !== 'wait') this.open.set(pl.call_id, { t, k: 'tool', icon: cmd || !/patch/.test(src) ? 'run' : 'edit', text: why ? clip(why, 300) : cmd ? clip(cmd, 110) : /apply_patch/.test(src) ? 'Bearbeitet Dateien' : /web/.test(src) ? 'Sucht im Web' : 'Führt einen Schritt aus', detail: cmd.slice(0, 1500), tool: cmd ? 'Bash' : '' });
      return;
    }
    if (pl.type === 'custom_tool_call_output' || pl.type === 'function_call_output') { this.open.delete(pl.call_id); return; }
    if (pl.type !== 'item_completed') return;
    const txt = (it.content || []).map((x) => x.text || '').join('\n').replace(/\n*\[(Firmenwissen|Neues im Teamwissen)\]\n[\s\S]*?\[Ende (Firmenwissen|Teamwissen)\]/g, '').trim(), file = (p) => decodeURIComponent(String(p || '').replace(/^file:\/\//, ''));
    const bad = /^(failed|declined)$/.test(it.status || ''), tool = (icon, text, more) => this.push({ t, k: 'tool', icon, text, done: !bad, err: bad, ...more });
    if (it.type === 'UserMessage' && txt) { this.order(txt, t); Object.assign(this, { prompt: txt.slice(0, 12000), promptAt: t, interrupted: false }); this.push({ t, k: 'prompt', icon: 'user', text: clip(txt, 400), full: txt.slice(0, 3000) }); if (this.todos.every((x) => x.status === 'completed')) this.todos = []; }
    else if (it.type === 'AgentMessage' && txt) { this.result = txt; this.resultAt = t; this.push({ t, k: 'text', icon: 'say', text: clip(txt.replace(/[*#`]/g, ''), 400), full: txt.slice(0, 6000) }); }
    else if (it.type === 'CommandExecution') { const c = it.parsed_cmd?.map((x) => x.cmd).filter(Boolean).join('; ') || (Array.isArray(it.command) ? it.command.at(-1) : it.command) || ''; tool('run', clip(c.split('\n')[0], 110) || 'Führt einen Befehl aus', { tool: 'Bash', detail: c.slice(0, 1500), out: bad && it.status === 'declined' ? 'abgelehnt' : outText(it.aggregated_output || '') }); }
    else if (it.type === 'FileChange') { for (const [p, c] of Object.entries(it.changes || {}).slice(0, 6)) tool('edit', `${c.type === 'add' ? 'Schreibt' : c.type === 'delete' ? 'Löscht' : 'Bearbeitet'} ${base(p)}`, { tool: 'Edit', detail: p.replace(HOME, '~'), diff: String(c.unified_diff || '').split('\n').filter((l) => /^[-+](?![-+]{2})/.test(l) && l.length > 1).slice(0, 12).map((l) => `${l[0]} ${l.slice(1, 200)}`).join('\n') }); }
    else if (it.type === 'Extension' && /web/.test(it.kind || '')) tool('web', `Sucht im Web: ${clip(it.query, 80)}`);
    else if (it.type === 'McpToolCall') tool('tool', `${String(it.appName || it.server || '').replace(/[_-]+/g, ' ')}: ${String(it.actionName || it.tool || '').replace(/[_.]+/g, ' ')}`);
    else if (it.type === 'ImageView') tool('read', `Sieht sich ${base(file(it.path))} an`);
    else if (it.type === 'ContextCompaction') tool('plan', 'Fasst den bisherigen Verlauf zusammen');
  }
  // Was passiert gerade?
  activity() {
    let last = null; for (const e of this.open.values()) last = e;
    if (last) return { icon: last.icon, text: last.text, t: last.t };
    const e = this.events.at(-1);
    if (!e) return null;
    if (e.k === 'prompt') return { icon: 'think', text: 'Liest den Auftrag', t: e.t };
    if (e.k === 'text') return { icon: 'say', text: clip(e.text, 140), t: e.t };
    return { icon: 'think', text: 'Denkt nach', t: e.t2 || e.t };
  }
}
module.exports = { peerMsg, outText, Tail, clip, describeTool, cleanPrompt };
