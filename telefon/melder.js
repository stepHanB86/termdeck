// Neue WhatsApp-Nachrichten von selbst melden. Liest nur, markiert nichts als gelesen und antwortet nie.
// Gemeldet wird, was nach dem Einschalten kommt, jede Nachricht genau einmal, auch über einen Neustart hinweg
'use strict';
const fs = require('fs');
module.exports = ({ get, spoken, send, want, file, every = 15000, now = Date.now }) => {
  let S = { on: '', seen: {} }, timer = 0, busy = false; try { const x = JSON.parse(fs.readFileSync(file, 'utf8')); if (x && x.seen) S = x; } catch {}
  const keep = () => { try { fs.writeFileSync(file, JSON.stringify(S), { mode: 0o600 }); } catch {} }, active = (w) => w && (w.mode === 'name' || w.mode === 'text');
  async function look() {
    let w; try { w = want(); } catch { return []; } /* Team lädt noch */ if (!active(w)) { if (S.on) { S = { on: '', seen: {} }; keep(); } return []; } if (!S.on) { S.on = new Date(now()).toISOString(); keep(); } if (busy) return []; busy = true;
    try {
      const since = (c) => S.seen[c.id] || S.on, { chats } = await get('/whatsapp/chats'), l = chats.filter((c) => c.unread && !c.muted && !c.archived && (!c.group || w.groups) && Date.parse(c.last?.at) > Date.parse(since(c))), items = [];
      for (const c of l.slice(0, 5)) {
        const ms = (await get('/whatsapp/chat', { chat: c.id, limit: Math.min(12, Math.max(c.unread, 1)) })).messages.filter((m) => !m.me && Date.parse(m.at) > Date.parse(since(c))); if (!ms.length) { S.seen[c.id] = c.last.at; continue; }
        S.seen[c.id] = ms.at(-1).at; items.push({ chat: c.id, name: String(c.name || 'Unbekannt').slice(0, 80), group: !!c.group, n: ms.length, texts: ms.slice(-6).map((m) => `${c.group && m.name ? `${m.name}: ` : ''}${spoken(m)}`.slice(0, 600)) });
      }
      if (l.length) keep(); if (items.length) send({ a: 'wa-neu', items, text: w.mode === 'text' }); return items;
    } catch { return []; } finally { busy = false; } // ohne Verbindung: beim nächsten Mal
  }
  return { look, start() { clearInterval(timer); timer = setInterval(look, every); timer.unref?.(); }, stop() { clearInterval(timer); } };
};
