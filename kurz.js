// termdeck – Was Kräfte einander sagen: kurz gesprochen, vollständig übermittelt.
// Antwort: erste Zeile „GESAGT: …“ für die Stimme, darunter der Rest als Text. Fehlt sie, wird das Wesentliche herausgezogen.
const MARK = /^[ \t>*_„"]*GESAGT[ \t*_]*:[ \t*_]*(.*)$/im, MAX = 230;
module.exports = ({ speakable = (t) => t } = {}) => {
  const seg = new Intl.Segmenter('de', { granularity: 'sentence' });
  function sentences(t) { // „z. B.“ und „Nr. 3“ trennen nicht
    const l = []; for (const { segment } of seg.segment(t)) { if (l.length && /(?:^|[\s(„])(?:\p{L}|\d{1,2}|Nr|ca|bzw|usw|etc|Dr|Abs|Art|inkl|ggf|evtl|vgl|max|min)\.\s*$/u.test(l.at(-1))) l[l.length - 1] += segment; else l.push(segment); } return l.map((x) => x.trim()).filter(Boolean);
  }
  const cut = (s, n = MAX) => { if (s.length <= n) return s; const c = s.slice(0, n), i = Math.max(c.lastIndexOf(', '), c.lastIndexOf('; '), c.lastIndexOf(': ')); return `${c.slice(0, i > n / 3 ? i : c.lastIndexOf(' ') > 0 ? c.lastIndexOf(' ') : n).replace(/[\s,;:–-]+$/, '')}.`; };
  // Höchstens zwei Sätze: der erste trägt die Antwort, eine Frage am Ende geht vor dem zweiten
  function gist(t) {
    const l = sentences(String(speakable(String(t || '')) || '').replace(/\s+/g, ' ').trim()); if (!l.length) return ''; const a = cut(l[0]), q = l.length > 1 && /\?["“]?$/.test(l.at(-1)) ? l.at(-1) : '', b = q || l[1] || '';
    return b && a.length + b.length < MAX ? `${a} ${b}` : q && q.length <= MAX ? q : a;
  }
  function split(res) {
    const s = String(res || '').trim(), m = MARK.exec(s); if (!m) return { say: gist(s), text: s };
    const rest = `${s.slice(0, m.index)}${s.slice(m.index + m[0].length)}`.trim(), said = m[1].replace(/[*_“"\s]+$/, '').trim(), say = gist(said || rest); return { say, text: [said, rest].filter(Boolean).join('\n\n') };
  }
  return { split, gist };
};
