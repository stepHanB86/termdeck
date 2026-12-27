// termdeck – Merkzeilen am Ende einer Antwort: WISSEN, ENTSCHIEDEN, VERALTET, OFFEN. termdeck nimmt sie heraus und legt sie in Wissen und Chronik ab.
const LINE = /^[\s>*•-]*\**(WISSEN|ENTSCHIEDEN|VERALTET|OFFEN)\**[ \t]*(?:\[([a-z0-9]{4,14})\])?\**[ \t]*:\**[ \t]*(\S.*)$/;
const ART = { WISSEN: 'w', ENTSCHIEDEN: 'e', VERALTET: 'x', OFFEN: 'o' };
function parse(raw) {
  const text = String(raw || ''); if (!/WISSEN|ENTSCHIEDEN|VERALTET|OFFEN/.test(text)) return { text, notes: [] };
  const notes = [], keep = []; let code = false;
  for (const l of text.split('\n')) {
    if (/^\s*```/.test(l)) code = !code; const m = !code && LINE.exec(l); if (!m) { keep.push(l); continue; }
    const [t, why = ''] = m[3].replace(/\*\*/g, '').split(/\s*\|\s*WEIL:\s*/i); if (t.trim().length < 6) { keep.push(l); continue; }
    notes.push({ art: ART[m[1]], ...(m[2] ? { id: m[2] } : {}), text: t.trim().slice(0, 800), ...(why.trim() ? { why: why.trim().slice(0, 500) } : {}) });
  }
  return { text: notes.length ? keep.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() : text, notes: notes.slice(0, 12) };
}
module.exports = { parse };
