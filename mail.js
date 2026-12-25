// termdeck – E-Mail-Versand über SMTP (z. B. Meeting-Protokolle verschicken).
// Einstellungen: ~/.config/termdeck/mail.json. Das Passwort wird mit dem System-Schlüsselbund verschlüsselt
// (Electron safeStorage) und nie an die Oberfläche gegeben.
const fs = require('fs');
const path = require('path');
const nodemailer = require('nodemailer');

const ADDR = /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[^\s@<>(),;:"]+$/;

module.exports = function setupMail({ ipcMain, baseDir, safeStorage }) {
  const FILE = path.join(baseDir, 'mail.json');
  const load = () => { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { return {}; } };
  const store = (c) => fs.writeFileSync(FILE, JSON.stringify(c, null, 1), { mode: 0o600 });

  // Echte Verschlüsselung nur mit Schlüsselbund (GNOME Keyring/KWallet); sonst nur verschleiert
  const keyring = () => {
    try { return safeStorage.isEncryptionAvailable() && safeStorage.getSelectedStorageBackend?.() !== 'basic_text'; } catch { return false; }
  };
  const encrypt = (p) => (safeStorage.isEncryptionAvailable() ? { pass: safeStorage.encryptString(p).toString('base64'), passEnc: 'safe' } : { pass: Buffer.from(p).toString('base64'), passEnc: 'b64' });
  const decrypt = (c) => {
    if (!c.pass) return '';
    try { return c.passEnc === 'safe' ? safeStorage.decryptString(Buffer.from(c.pass, 'base64')) : Buffer.from(c.pass, 'base64').toString(); } catch { return ''; }
  };

  const view = (c = load()) => ({
    host: c.host || '', port: c.port || 587, security: c.security || 'starttls', user: c.user || '',
    from: c.from || '', fromName: c.fromName || '', hasPassword: !!c.pass, recent: c.recent || [],
    configured: !!(c.host && ADDR.test(c.from || '')), keyring: keyring(),
  });

  function clean(draft, old) {
    const c = {
      host: String(draft.host || '').trim(), port: Math.max(1, Math.min(65535, +draft.port || 587)),
      security: ['ssl', 'starttls', 'none'].includes(draft.security) ? draft.security : 'starttls',
      user: String(draft.user || '').trim(), from: String(draft.from || '').trim(), fromName: String(draft.fromName || '').trim().slice(0, 80),
      recent: old.recent || [],
    };
    if (typeof draft.password === 'string' && draft.password) Object.assign(c, encrypt(draft.password));
    else if (draft.password === null) { /* Passwort löschen */ } else if (old.pass) Object.assign(c, { pass: old.pass, passEnc: old.passEnc });
    return c;
  }
  function check(c) {
    if (!c.host) return 'SMTP-Server fehlt';
    if (!ADDR.test(c.from)) return 'Absendeadresse ist ungültig';
    return null;
  }
  const transport = (c) => nodemailer.createTransport({
    host: c.host, port: c.port, secure: c.security === 'ssl', requireTLS: c.security === 'starttls', ignoreTLS: c.security === 'none',
    auth: c.user ? { user: c.user, pass: decrypt(c) } : undefined,
    connectionTimeout: 15000, greetingTimeout: 15000, socketTimeout: 30000,
  });
  const nice = (err) => {
    const m = String(err?.message || err);
    if (err?.code === 'EAUTH') return 'Anmeldung am SMTP-Server fehlgeschlagen – Benutzer/Passwort prüfen (bei manchen Anbietern ist ein App-Passwort bzw. die Freischaltung von SMTP nötig)';
    if (err?.code === 'ESOCKET' || err?.code === 'ECONNECTION' || err?.code === 'ETIMEDOUT') return 'SMTP-Server nicht erreichbar – Server, Port und Verschlüsselung prüfen (' + m + ')';
    return m;
  };

  function parseRecipients(to) {
    const list = String(to || '').split(/[,;\s]+/).map((x) => x.trim()).filter(Boolean);
    const bad = list.filter((x) => !ADDR.test(x));
    if (!list.length) return { error: 'Keine Empfängeradresse angegeben' };
    if (bad.length) return { error: 'Ungültige Adresse: ' + bad.join(', ') };
    return { list: [...new Set(list)] };
  }

  // fromName: Name aus termdeck (z. B. „Dein Name“ im Meeting); sonst der optionale Absendername der Einstellungen
  async function send({ to, subject, text, html, attachments, fromName }) {
    const c = load();
    const err = check(c);
    if (err) return { ok: false, error: 'E-Mail-Versand ist nicht eingerichtet: ' + err };
    const r = parseRecipients(to);
    if (r.error) return { ok: false, error: r.error };
    try {
      await transport(c).sendMail({
        from: (fromName || c.fromName) ? { name: fromName || c.fromName, address: c.from } : c.from,
        to: r.list, subject, text, html, attachments,
        disableFileAccess: true, disableUrlAccess: true,
      });
    } catch (e) { return { ok: false, error: nice(e) }; }
    c.recent = [...new Set([...r.list, ...(c.recent || [])])].slice(0, 8);
    store(c);
    return { ok: true, to: r.list };
  }

  ipcMain.handle('mail:config', () => view());
  ipcMain.handle('mail:save', (_e, draft) => {
    const c = clean(draft || {}, load());
    const err = check(c);
    if (err) return { ok: false, error: err };
    store(c);
    return { ok: true, config: view(c) };
  });
  // Testmail an die Absendeadresse – mit den (noch nicht gespeicherten) Eingaben
  ipcMain.handle('mail:test', async (_e, draft) => {
    const c = clean(draft || {}, load());
    const err = check(c);
    if (err) return { ok: false, error: err };
    try {
      await transport(c).sendMail({
        from: c.fromName ? { name: c.fromName, address: c.from } : c.from, to: c.from,
        subject: 'termdeck: Test-E-Mail', text: 'Der E-Mail-Versand von termdeck funktioniert. Meeting-Protokolle können jetzt verschickt werden.',
      });
      return { ok: true };
    } catch (e) { return { ok: false, error: nice(e) }; }
  });

  return { seal: encrypt, unseal: decrypt, login: () => { const c = load(); return c.user && c.pass ? { user: c.user, pass: decrypt(c) } : null; }, send, parseRecipients, configured: () => view().configured, sender: () => { const c = view(); return { name: c.fromName, from: c.from }; } };
};
