// TARVI – Fachanleitungen (Skills): mitgelieferte Anleitungen in skills/<id>/SKILL.md, je Kraft zugeordnet.
// Claude Code bekommt sie als echte Skills (eigener Zusatzordner je Kraft), andere Modelle den Pfad, abgeschottete Kräfte den Text direkt in der Rolle.
const fs = require('fs'), path = require('./pfad.js');
const LIB = path.join(__dirname, 'skills'), ID = /^[a-z0-9][a-z0-9-]{0,60}$/;
let all = null;
function list() {
  if (all) return all; let l = []; try { l = fs.readdirSync(LIB); } catch {}
  return all = l.filter((x) => ID.test(x)).flatMap((id) => { try { const file = path.join(LIB, id, 'SKILL.md'), raw = fs.readFileSync(file, 'utf8'), body = raw.replace(/^---[^]*?\n---\s*/, ''); return [{ id, title: /^# (.+)/m.exec(body)[1].trim(), about: /^description:\s*(.+)$/m.exec(raw)[1].trim(), body, raw, file }]; } catch { return []; } }).sort((a, b) => a.title.localeCompare(b.title, 'de'));
}
const pick = (ids) => (Array.isArray(ids) ? ids : []).map((x) => list().find((s) => s.id === x)).filter(Boolean);
const names = () => list().map(({ id, title, about }) => ({ id, title, about }));
module.exports = function skills({ dir }) {
  const root = path.join(dir, 'skills'), of = (key) => path.join(root, String(key).replace(/[^\w-]/g, '_'));
  // Zusatzordner einer Kraft; bei jedem Start frisch, damit neue Fassungen ankommen
  function folder(key, ids) {
    const d = of(key), l = pick(ids), want = path.join(d, '.claude', 'skills'); fs.rmSync(d, { recursive: true, force: true }); if (!l.length) return null;
    for (const s of l) { fs.mkdirSync(path.join(want, s.id), { recursive: true, mode: 0o700 }); fs.writeFileSync(path.join(want, s.id, 'SKILL.md'), s.raw, { mode: 0o600 }); } return d;
  }
  const text = (ids, closed) => { const l = pick(ids); return !l.length ? '' : closed ? l.map((s) => `Fachanleitung: ${s.body.replace(/^# /, '').replace(/^## /gm, '### ')}`).join('\n\n') : `Für dein Fach hast du diese Anleitungen (Skills):\n${l.map((s) => `- ${s.id}: ${s.about}`).join('\n')}\nLade vor einer passenden Arbeit die zugehörige Anleitung und halte dich daran. Vorgaben der Leitung und des Projekts gehen immer vor.`; };
  const paths = (ids) => { const l = pick(ids); return !l.length ? '' : `Lies vor einer passenden Arbeit deine Fachanleitung:\n${l.map((s) => `- ${s.title}: ${s.file}`).join('\n')}`; };
  const strip = (cmd) => cmd.replace(/ ('--add-dir=[^']*'|--add-dir=\S+)/g, (m, f) => (f.replace(/^'|'$/g, '').startsWith(`--add-dir=${root}/`) ? '' : m));
  return { folder, text, paths, strip, drop: (key) => fs.rmSync(of(key), { recursive: true, force: true }) };
};
Object.assign(module.exports, { list, names, pick });
