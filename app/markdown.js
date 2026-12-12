// termdeck – kleiner Markdown-Renderer (in der App und für E-Mails im Hauptprozess)
// Kleiner Markdown-Renderer für Protokolle (Überschriften, Listen, Aufgaben, Zitate, Code, Tabellen)
function mdToHtml(md) {
  const esc = (x) => String(x ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const inline = (s) => esc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
    .replace(/(^|[\s(])[*_]([^*_\n]+)[*_](?=[\s).,:;!?]|$)/g, '$1<i>$2</i>');
  const out = []; let list = null, para = [], code = null, table = null;
  const endPara = () => { if (para.length) { out.push(`<p>${inline(para.join(' '))}</p>`); para = []; } };
  const endList = () => { if (list) { out.push(`</${list}>`); list = null; } };
  const endTable = () => { if (table) { out.push(`<table>${table.map((r, i) => `<tr>${r.map((c) => `<${i ? 'td' : 'th'}>${inline(c)}</${i ? 'td' : 'th'}>`).join('')}</tr>`).join('')}</table>`); table = null; } };
  const endAll = () => { endPara(); endList(); endTable(); };
  for (const line of md.split('\n')) {
    if (code !== null) { if (/^```/.test(line)) { out.push(`<pre>${esc(code.join('\n'))}</pre>`); code = null; } else code.push(line); continue; }
    if (/^```/.test(line)) { endAll(); code = []; continue; }
    let m;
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
      if (list !== type) { endList(); out.push(`<${type}>`); list = type; }
      const task = /^\[( |x|X)\]\s+(.*)$/.exec(m[3]);
      out.push(task ? `<li class="task${task[1] !== ' ' ? ' done' : ''}${m[1].length ? ' sub' : ''}"><span class="box">${task[1] !== ' ' ? '✓' : ''}</span>${inline(task[2])}</li>` : `<li${m[1].length ? ' class="sub"' : ''}>${inline(m[3])}</li>`);
      continue;
    }
    if (!line.trim()) { endAll(); continue; }
    if (/^ {4}/.test(line) && !para.length) { endList(); out.push(`<pre>${esc(line.slice(4))}</pre>`); continue; }
    endList(); para.push(line.trim());
  }
  if (code !== null) out.push(`<pre>${esc(code.join('\n'))}</pre>`);
  endAll();
  return out.join('');
}
if (typeof module !== 'undefined') module.exports = { mdToHtml };
