// TARVI – Meeting-Protokoll als hochwertiges PDF (A4) über Chromiums Druckfunktion.
// Schriften werden eingebettet; JavaScript und Netzwerk sind im Druckfenster abgeschaltet.
const { BrowserWindow } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('./pfad.js');
const { mdToHtml } = require('./app/markdown.js');

const esc = (x) => String(x ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const inline = (s) => esc(s).replace(/\*\*([^*]+)\*\*/g, '$1').replace(/`([^`]+)`/g, '$1');

const CSS = `
@page { size: A4; margin: 18mm 18mm 20mm 18mm; }
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; font-family: Lato, 'Noto Sans', 'Liberation Sans', 'DejaVu Sans', sans-serif; font-size: 10.5pt; line-height: 1.5; color: #1d2433; }
.kicker { font-size: 8pt; font-weight: 700; letter-spacing: .18em; text-transform: uppercase; color: #2f5bd3; margin-bottom: 6pt; }
h1.title { font-size: 21pt; line-height: 1.2; font-weight: 700; margin: 0 0 12pt; color: #121826; }
.bar { height: 3pt; width: 46pt; background: #2f5bd3; border-radius: 2pt; margin-bottom: 14pt; }
.meta { display: flex; flex-wrap: wrap; gap: 0; background: #f3f5fa; border: 1px solid #e3e7f0; border-radius: 6pt; margin-bottom: 16pt; }
.meta div { flex: 1 1 0; min-width: 120pt; padding: 9pt 12pt; border-right: 1px solid #e3e7f0; }
.meta div:last-child { border-right: none; }
.meta b { display: block; font-size: 7.5pt; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; color: #6b7489; margin-bottom: 2pt; }
.meta span { font-size: 10pt; color: #1d2433; }
h2 { font-size: 12.5pt; font-weight: 700; color: #2f5bd3; margin: 16pt 0 6pt; padding-bottom: 3pt; border-bottom: 1px solid #e3e7f0; break-after: avoid; page-break-after: avoid; }
h2 + p { font-size: 10.5pt; }
h3 { font-size: 11pt; font-weight: 700; margin: 14pt 0 5pt; color: #121826; break-after: avoid; }
h4 { font-size: 10.5pt; font-weight: 700; margin: 10pt 0 4pt; break-after: avoid; }
p { margin: 0 0 7pt; orphans: 3; widows: 3; }
ul, ol { margin: 0 0 8pt; padding-left: 15pt; }
li { margin: 0 0 3pt; break-inside: avoid; }
li::marker { color: #2f5bd3; }
li.sub { margin-left: 14pt; }
li.task { list-style: none; margin-left: -15pt; padding-left: 17pt; position: relative; }
li.task .box { position: absolute; left: 0; top: 3pt; width: 10pt; height: 10pt; border: 1.2pt solid #8a93a8; border-radius: 2.5pt; font-size: 7.5pt; line-height: 8pt; text-align: center; color: #2e9a4d; }
li.task.done { color: #8a93a8; text-decoration: line-through; }
b { font-weight: 700; color: #121826; }
code { font-family: 'DejaVu Sans Mono', monospace; font-size: 8.8pt; background: #f3f5fa; padding: .5pt 3pt; border-radius: 2pt; }
pre { font-family: 'DejaVu Sans Mono', monospace; font-size: 8.5pt; background: #f3f5fa; border: 1px solid #e3e7f0; padding: 6pt 9pt; border-radius: 4pt; white-space: pre-wrap; break-inside: avoid; }
blockquote { margin: 0 0 8pt; padding: 2pt 10pt; border-left: 3pt solid #c9d3ea; color: #4a5368; }
table { border-collapse: collapse; width: 100%; margin: 4pt 0 10pt; font-size: 9.5pt; break-inside: avoid; }
th, td { border: 1px solid #e3e7f0; padding: 4pt 7pt; text-align: left; vertical-align: top; }
th { background: #f3f5fa; font-weight: 700; }
hr { border: none; border-top: 1px solid #e3e7f0; margin: 12pt 0; }
`;

// Titel (# …) und Kopfzeile (**Datum:** … · **Teilnehmer:** …) aus dem Protokoll lösen
function split(md, fallbackTitle) {
  const lines = md.replace(/\r/g, '').split('\n');
  let title = fallbackTitle, meta = [], i = 0;
  while (i < lines.length && !lines[i].trim()) i++;
  const h = /^#\s+(.+)$/.exec(lines[i] || '');
  if (h) { title = h[1].trim(); i++; }
  while (i < lines.length && !lines[i].trim()) i++;
  if (/^\*\*[^*]+:\*\*/.test(lines[i] || '')) {
    meta = lines[i].split(/\s+·\s+/).map((part) => /^\*\*([^*]+):\*\*\s*(.*)$/.exec(part.trim())).filter(Boolean).map((m) => [m[1], m[2]]);
    i++;
  }
  return { title, meta, body: lines.slice(i).join('\n') };
}

async function protocolPdf(md, { fallbackTitle = 'Meeting-Protokoll', kicker = 'Meeting-Protokoll' } = {}) {
  const { title, meta, body } = split(md, fallbackTitle);
  const html = `<!doctype html><html lang="de"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; font-src 'self' data:">
<title>${esc(title)}</title><style>${CSS}</style></head><body>
<div class="kicker">${esc(kicker)}</div>
<h1 class="title">${esc(title)}</h1>
<div class="bar"></div>
${meta.length ? `<div class="meta">${meta.map(([k, v]) => `<div><b>${esc(k)}</b><span>${inline(v)}</span></div>`).join('')}</div>` : ''}
${mdToHtml(body)}
</body></html>`;
  const win = new BrowserWindow({ show: false, width: 900, height: 1200, webPreferences: { javascript: false, sandbox: true, contextIsolation: true, nodeIntegration: false, partition: 'termdeck-pdf' } }); // eigene Sitzung, CSP sperrt jedes Nachladen
  // Über eine temporäre Datei laden (lange data:-URLs lehnt Chromium ab); danach sofort löschen
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'termdeck-pdf-'));
  const file = path.join(dir, 'protokoll.html');
  fs.writeFileSync(file, html);
  try {
    win.webContents.on('will-navigate', (e) => e.preventDefault());
    await win.loadFile(file);
    await new Promise((r) => setTimeout(r, 150)); // Schriften fertig laden
    const foot = `<div style="width:100%;font-family:Lato,'Liberation Sans',sans-serif;font-size:7.5pt;color:#8a93a8;padding:0 18mm;display:flex;justify-content:space-between;">
      <span>${esc(title)}</span><span>Seite <span class="pageNumber"></span> von <span class="totalPages"></span></span></div>`;
    return await win.webContents.printToPDF({
      pageSize: 'A4', printBackground: true, preferCSSPageSize: true,
      displayHeaderFooter: true, headerTemplate: '<div></div>', footerTemplate: foot,
      generateDocumentOutline: true,
    });
  } finally {
    win.destroy();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// Fertiges HTML (Rechnung, Mahnung, Bericht) als PDF; das Blatt bringt Ränder und Schriften selbst mit
async function druck(html, { titel = '' } = {}) {
  const win = new BrowserWindow({ show: false, width: 900, height: 1200, webPreferences: { javascript: false, sandbox: true, contextIsolation: true, nodeIntegration: false, partition: 'termdeck-pdf' } }), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'termdeck-pdf-')), file = path.join(dir, 'blatt.html');
  fs.writeFileSync(file, html, { mode: 0o600 });
  try {
    win.webContents.on('will-navigate', (e) => e.preventDefault()); await win.loadFile(file); await new Promise((r) => setTimeout(r, 200));
    return await win.webContents.printToPDF({ pageSize: 'A4', printBackground: true, preferCSSPageSize: true, generateDocumentOutline: true, displayHeaderFooter: true, headerTemplate: '<div></div>', footerTemplate: `<div style="width:100%;font-family:'Liberation Sans',sans-serif;font-size:7pt;color:#6b7280;padding:0 18mm;display:flex;justify-content:space-between"><span>${esc(titel)}</span><span>Seite <span class="pageNumber"></span> von <span class="totalPages"></span></span></div>` });
  } finally { win.destroy(); fs.rmSync(dir, { recursive: true, force: true }); }
}

module.exports = { protocolPdf, druck };
