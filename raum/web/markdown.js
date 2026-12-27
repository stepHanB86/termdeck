// termdeck – kleiner Markdown-Renderer (in der App und für E-Mails im Hauptprozess)
// Kleiner Markdown-Renderer für Protokolle (Überschriften, Listen, Aufgaben, Zitate, Code, Tabellen)
// chat: Links lassen sich anklicken, fertige Texte aus einem Kasten bleiben sichtbar und kopierbar, „Das machst du als Nächstes“ wird hervorgehoben
const NEXT = /^\s*(?:#{1,4}\s+)?[*_]*(?:Das machst du (?:jetzt|als Nächstes)|Das ist für dich zu tun|Für dich zu tun)[*_:\s]*$/i;
// Ein Kasten ohne Sprachangabe ist fast immer ein fertiger Text (Antwort, Titel, Nachricht). Programmcode erkennt man an seinen Zeilen
const CODE = /[;{}]\s*$|=>|\s&&\s|^\s*(?:\$ |#!|@@|sudo |git |cd |npm |npx |node |python3? |pip |ssh |scp |rsync |curl |docker |apt |bash |claude |\.{0,2}\/[\w.]|~\/|<\/?[a-z!]|import |const |let |var |function |def |return |if \(|SELECT |[+-]{3} )|^\s*[\w.-]+\s*=\s*\S|^\s*"[^"]+":|[│├└┌─]{2}/;
function isProse(lang, body) { if (/^(text|txt|markdown|md|plain|plaintext)$/i.test(lang)) return true; const l = String(body).split('\n').filter((x) => x.trim()); return !lang && l.length > 0 && l.filter((x) => CODE.test(x)).length * 2 < l.length; }
function mdToHtml(md, { chat = false } = {}) {
  const esc = (x) => String(x ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const link = (u, t) => `<a class="lk" href="${u}" title="${u}" target="_blank" rel="noopener noreferrer">${t}</a>`, URL_ = /(^|[^\w/"=])(https?:\/\/(?:(?!&quot;|&lt;|&gt;)[^\s<„“”`|])+)/g;
  const bare = (h, put = (x) => x, name = (x) => x) => h.replace(URL_, (m, a, u) => { let e = /[.,;:!?*_'’]+$/.exec(u)?.[0] || ''; if (/\)$/.test(u.slice(0, u.length - e.length)) && !u.includes('(')) e = ')' + e; u = u.slice(0, u.length - e.length); return a + put(link(u, name(u))) + e; });
  // In den Schritten zählt, wohin ein Link führt. Die volle Adresse steht im Hinweis, im Kasten zum Kopieren immer ganz
  const short = (u) => { const m = /^https?:\/\/(?:www\.)?([^/?#]+)(\/[^/?#]+)?/.exec(u); return next && u.length > 44 && m ? `<span data-voll="${u}">${m[1]}${m[2] && m[2].length < 25 ? m[2] : ''}/…</span>` : u; };
  const inline = (s) => { if (!chat) return style(esc(s)); const L = [], put = (h) => `\u0001${L.push(h) - 1}\u0002`; s = esc(String(s).replace(/[\u0001\u0002]/g, '')).replace(/\[([^\]\n]+)\]\(((?:https?:\/\/|mailto:)[^\s)]+(?:\([^\s)]*\)[^\s)]*)?)\)/g, (m, t, u) => put(link(u, style(t)))); return style(bare(s, put, short)).replace(/\u0001(\d+)\u0002/g, (m, i) => L[i]); };
  const style = (s) => s
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
    .replace(/(^|[\s(])[*_]([^*_\n]+)[*_](?=[\s).,:;!?]|$)/g, '$1<i>$2</i>');
  let next; const out = []; let list = null, para = [], code = null, table = null;
  const endPara = () => { if (para.length) { out.push(`<p>${inline(para.join(' '))}</p>`); para = []; } };
  const endList = () => { if (list) { out.push(`</${list}>`); list = null; } };
  const endTable = () => { if (table) { out.push(`<table>${table.map((r, i) => `<tr>${r.map((c) => `<${i ? 'td' : 'th'}>${inline(c)}</${i ? 'td' : 'th'}>`).join('')}</tr>`).join('')}</table>`); table = null; } };
  const endAll = () => { endPara(); endList(); endTable(); };
  let lang = '', pad = 0; next = false;
  const block = () => { const t = code.map((x) => x.slice(Math.min(pad, x.length - x.trimStart().length))).join('\n').replace(/^\n+|\s+$/g, ''), text = isProse(lang, t); out.push(chat && t && (text || next) ? `<figure class="kopie${text ? '' : ' bef'}"><figcaption>${text ? 'Text zum Kopieren' : 'Befehl zum Kopieren'}<button type="button" data-kopie>Kopieren</button></figcaption><div>${bare(esc(t))}</div></figure>` : `<pre>${esc(chat ? t : code.join('\n'))}</pre>`); code = null; };
  for (const line of md.split('\n')) {
    if (code !== null) { if (/^\s*```\s*$/.test(line) || (!chat && /^```/.test(line))) block(); else code.push(line); continue; }
    let m;
    if ((m = /^(\s*)```\s*([\w+#-]*)[^`]*$/.exec(line))) { endAll(); code = []; lang = m[2]; pad = m[1].length; continue; }
    if (chat && NEXT.test(line)) { endAll(); if (next) out.push('</section>'); out.push('<section class="next"><h4>Das machst du als Nächstes</h4>'); next = true; continue; }
    if (next && /^(#{1,4}\s|[\s*]*(?:AUFTRAG|(?:RÜCK)?FRAGE) AN )/.test(line)) { endAll(); out.push('</section>'); next = false; }
    if (/^\s*\|.*\|\s*$/.test(line)) {
      endPara(); endList();
      if (/^\s*\|[\s:|-]+\|\s*$/.test(line)) continue;
      (table = table || []).push(line.trim().slice(1, -1).split('|').map((c) => c.trim()));
      continue;
    }
    endTable();
    if ((m = /^(#{1,4})\s+(.*)$/.exec(line))) { endAll(); out.push(`<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`); continue; }
    if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) { endAll(); out.push('<hr>'); continue; }
    if ((m = /^\s*>\s?(.*)$/.exec(line))) { endPara(); endList(); out.push(`<blockquote>${inline(m[1])}</blockquote>`); continue; }
    if ((m = /^(\s*)([-*]|\d+\.)\s+(.*)$/.exec(line))) {
      endPara();
      const type = /\d/.test(m[2]) ? 'ol' : 'ul';
      if (list !== type) { endList(); const n = parseInt(m[2], 10); out.push(`<${type}${n > 1 ? ` start="${n}"` : ''}>`); list = type; }
      const task = /^\[( |x|X)\]\s+(.*)$/.exec(m[3]);
      out.push(task ? `<li class="task${task[1] !== ' ' ? ' done' : ''}${m[1].length ? ' sub' : ''}"><span class="box">${task[1] !== ' ' ? '✓' : ''}</span>${inline(task[2])}</li>` : `<li${m[1].length ? ' class="sub"' : ''}>${inline(m[3])}</li>`);
      continue;
    }
    if (!line.trim()) { endAll(); continue; }
    if (/^ {4}/.test(line) && !para.length) { endList(); out.push(`<pre>${esc(line.slice(4))}</pre>`); continue; }
    endList(); para.push(line.trim());
  }
  if (code !== null) block();
  endAll(); if (next) out.push('</section>');
  return out.join('');
}
if (typeof module !== 'undefined') module.exports = { mdToHtml, isProse, NEXT };
