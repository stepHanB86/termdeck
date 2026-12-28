// termdeck – E-Mails vorab auf diesem Rechner aufbereiten: Die Kräfte bekommen nur geschwärzten Text, Anhänge nur als erkannten und geschwärzten Text.
// Das Original holt sich auf Wunsch die Leitung selbst (Büro, „Aus E-Mail“) oder es bleibt im Postfach.
'use strict';
const path = require('path'), { schleier } = require('./schwaerzen.js');
module.exports = ({ schleier: s = schleier({ max: 30000 }), lesen = async () => '' } = {}) => {
  s ||= schleier({ max: 30000 });
  // Absender bleiben als Name erkennbar, sonst kann niemand sagen, wer geschrieben hat; ihre Adresse nicht
  const kopf = (s, t) => { const x = /^\s*"?([^"<]*?)"?\s*<([^>]+)>/.exec(String(t || '')); return x ? `${x[1].trim() || s.marke('EMAIL', x[2])} <${s.marke('EMAIL', x[2])}>` : s.zu(t); };
  const zeile = (s, x) => ({ ...x, from: kopf(s, x.from), subject: s.zu(x.subject) });
  async function antwort(r, hart, telefon) {
    if (!r || r.error) return r; if (telefon) return typeof r.text === 'string' ? { ...r, text: s.zu(r.text, hart) } : r; if (r.many) return { ...r, many: await Promise.all(r.many.map((x) => antwort(x))) }; if (r.list) return { ...r, list: r.list.map((x) => zeile(s, x)) };
    if (r.mail) return { ...r, mail: { ...zeile(s, r.mail), to: s.zu(r.mail.to), text: s.zu(r.mail.text), files: (r.mail.files || []).map((f) => ({ ...f, name: s.zu(f.name) })) } };
    if (r.data) { const b = Buffer.from(r.data, 'base64'), t = await lesen({ name: r.file, content: b }).catch(() => ''), n = path.basename(s.zu(r.file), path.extname(r.file)).replace(/[[\]]/g, ''); return { file: `${n} geschwärzt.txt`, data: Buffer.from(String(t).trim() ? `${s.zu(t)}\n` : 'termdeck hat in diesem Anhang keinen Text erkannt. Das Original bleibt im Postfach; die Leitung kann es dort oder im Büro ansehen.\n').toString('base64') }; } return r;
  }
  return { antwort, auf: s.auf };
};
