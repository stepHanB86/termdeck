// termdeck – liest die Rückfrage, die Claude Code gerade im Terminal zeigt. Im Protokoll steht sie erst, wenn sie beantwortet ist.
// Ergebnis: { kind: 'ask' | 'perm' | 'list', q, options: [{ n, label, d, on }], … } oder null, wenn dort keine Rückfrage steht
const TermDialog = (() => {
  const clean = (t) => t.replace(/^\s*│\s?/, '').trim(), join = (l) => l.map(clean).filter(Boolean).join(' ');
  const FOOT = /esc to cancel|enter to (select|confirm|submit)/i, FREE = /^(type something|chat about|other\b)/i;
  function read(rows, cols = 80) {
    let end = rows.length - 1; while (end >= 0 && !rows[end].trim()) end--; while (end >= 0 && !FOOT.test(rows[end])) { if (rows.length - end > 60 || /^\s*[─━]{12,}\s*$/.test(rows[end])) return null; end--; }
    if (end < 0) return null; while (end > 0 && FOOT.test(rows[end - 1])) end--;
    const full = (t) => /^\s?[─━]+\s*$/.test(t) && t.trim().length >= Math.max(12, cols * 0.8); let top = end; while (top >= 0 && !full(rows[top])) top--;
    const b = rows.slice(top + 1, end), foot = rows.slice(end).join(' '); let at = -1; const options = [];
    b.forEach((t, i) => { const m = /^\s*([❯›]\s*)?(\d)\.\s+(?:\[(.)\](?:\s+|$))?(.*)$/.exec(t); if (!m) return; if (+m[2] === 1) { options.length = 0; at = i; } if (+m[2] !== options.length + 1) return; options.push({ n: +m[2], label: m[4].replace(/\s{2,}[│┌└├].*$/, '').trim(), d: '', at: i, long: t.length > cols - 12, ...(m[3] === undefined ? {} : { on: m[3] !== ' ' }), ...(m[1] ? { cur: true } : {}) }); });
    const first = b.findIndex((t) => t.trim()), head = (b[first] || '').trim();
    if (!options.length) { // Auswahl ohne Nummern: nur mit den Pfeiltasten
      const c = b.findLastIndex((t) => /^\s*[❯›]\s+\S/.test(t)); if (c < 0) return null; const col = b[c].search(/[❯›]/), row = (t) => t !== undefined && t.trim() && t.slice(0, col + 2).trim().replace(/[❯›]/, '') === '' && /\S/.test(t[col + 2] || ''); let a = c, z = c; while (row(b[a - 1]) && a - 1 > first) a--; while (row(b[z + 1])) z++;
      const l = b.slice(a, z + 1).map((t, i) => ({ n: i + 1, label: t.slice(col + 2).trim(), d: '', ...(a + i === c ? { cur: true } : {}) })); return l.length > 1 && l.length < 10 ? { kind: 'list', title: head, q: head, detail: b.slice(first + 1, a).map((t) => t.trim()).filter(Boolean).join('\n'), options: l } : null;
    }
    let next = null; for (const [i, o] of options.entries()) { const more = b.slice(o.at + 1, options[i + 1]?.at ?? b.length).filter((t) => t.trim()); if (i === options.length - 1) { const k = more.findIndex((t) => /^\s*[❯›]?\s*(Next|Submit)\s*$/.test(t)); if (k >= 0) { next = { label: more[k].replace(/[❯›]/, '').trim(), cur: /[❯›]/.test(more[k]) }; more.length = k; } } if (o.long && more.length) o.label = `${o.label} ${more.shift().trim()}`; o.d = join(more.map((t) => t.replace(/\s{2,}[│┌└├].*$/, ''))); }
    for (const o of options) { delete o.at; delete o.long; }
    if (/^Ask(\s{2,}|\s·\s|$)/.test(head)) {
      const single = /^Ask · /.test(head), tabs = single ? [{ h: head.slice(6).trim(), done: false }] : head.split(/\s{2,}/).slice(1).filter((t) => t !== 'Submit').map((t) => ({ h: t.replace(/\s*[✔✓☑]\s*$/, ''), done: /[✔✓☑]\s*$/.test(t) }));
      const mid = b.slice(first + 1, at); if (/^Submit/i.test(options[0].label)) { const sum = []; for (const t of mid) { const m = /^\s{0,4}(\S.*?):\s+(\S.*)$/.exec(t); if (m && tabs.some((x) => x.h === m[1])) sum.push({ h: m[1], a: m[2].trim() }); else if (t.trim() && sum.length) sum.at(-1).a += ' ' + t.trim(); } return { kind: 'ask', tabs, review: sum, q: 'Antworten abschicken?', options }; }
      const free = options.find((o) => FREE.test(o.label)); return { kind: 'ask', tabs, q: join(mid), multi: options.some((o) => o.on !== undefined), options: options.filter((o) => o !== free), free: free?.n || 0, next, typing: /enter to submit|enter to confirm/i.test(foot) };
    }
    const mid = b.slice(first + 1, at), dash = mid.map((t, i) => (/^\s?╌{8,}\s*$/.test(t) ? i : -1)).filter((i) => i >= 0), cut = dash.length ? [mid.slice(0, dash[0]), mid.slice(dash[0] + 1, dash.at(-1)).filter((t) => !/^\s?╌{8,}\s*$/.test(t)), mid.slice(dash.at(-1) + 1)] : [[], mid.slice(0, -1), mid.slice(-1)];
    const lines = (l) => { const x = l.map((t) => t.replace(/\s+$/, '')), pad = Math.min(...x.filter((t) => t.trim()).map((t) => t.search(/\S/)), 9); return x.map((t) => t.slice(pad === 9 ? 0 : pad)).join('\n').replace(/\n{3,}/g, '\n\n').replace(/^\n+|\s+$/g, ''); };
    return { kind: 'perm', title: head, text: join(cut[0]), detail: lines(cut[1]), q: join(cut[2]), options };
  }
  const sig = (d) => d && JSON.stringify([d.kind, d.title, d.text, d.detail, d.q, d.review, d.multi, d.options.map((o) => o.label)]);
  const TITLES = [[/^bash|^command/i, 'einen Befehl ausführen'], [/^create|^write/i, 'eine Datei anlegen'], [/^overwrite/i, 'eine Datei überschreiben'], [/^edit|^update/i, 'eine Datei ändern'], [/^fetch|^web ?fetch/i, 'eine Webseite abrufen'], [/^web ?search/i, 'im Netz suchen'], [/^read/i, 'eine Datei lesen'], [/plan/i, 'mit diesem Plan loslegen'], [/^trust/i, 'in diesem Ordner arbeiten']];
  const title = (d) => TITLES.find(([r]) => r.test(d?.title || ''))?.[1] || '';
  return { read, sig, title, FREE };
})();
if (typeof module !== 'undefined') module.exports = TermDialog;
