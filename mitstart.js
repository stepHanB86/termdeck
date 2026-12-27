// termdeck – beim Anmelden von selbst starten. Nur auf Klick; ausschalten entfernt den Eintrag wieder.
const fs = require('fs'), os = require('os'), path = require('path');
module.exports = function mitstart({ app, dir = path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'autostart'), test = false }) {
  const linux = process.platform === 'linux' || test, FILE = path.join(dir, 'termdeck.desktop'), q = (s) => `"${String(s).replace(/([\\"`$])/g, '\\$1').replace(/%/g, '%%')}"`;
  const get = () => (linux ? fs.existsSync(FILE) : !!app.getLoginItemSettings().openAtLogin);
  function set(on) {
    if (!linux) { if (!app.isPackaged) throw new Error('Das geht nur mit dem installierten TermDeck.'); app.setLoginItemSettings({ openAtLogin: !!on }); return get(); }
    if (!on) { fs.rmSync(FILE, { force: true }); return false; }
    fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(FILE, ['[Desktop Entry]', 'Type=Application', 'Name=termdeck', `Exec=${[process.execPath, ...(app.isPackaged ? [] : [app.getAppPath()])].map(q).join(' ')}`, 'Icon=termdeck', 'Terminal=false', 'X-GNOME-Autostart-enabled=true', ''].join('\n')); return true;
  }
  return { get, set };
};
