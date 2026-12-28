// termdeck – schmale Brücke zwischen der Raum-Seite und TermDeck. Mehr als diese Befehle kann die Seite nicht.
const { contextBridge, ipcRenderer } = require('electron');
const on = { rooms: [], do: [], voice: [], given: [], recs: [], runde: [] }; ipcRenderer.on('raum-an-seite', (_e, k, d) => { for (const f of on[k] || []) f(d); });
const call = (op) => (...a) => ipcRenderer.invoke('raum-seite', op, ...a);
contextBridge.exposeInMainWorld('raumBruecke', { ...Object.fromEntries(['room', 'create', 'add', 'forget', 'keep', 'seen', 'copy', 'sources', 'choose', 'status', 'record', 'agents', 'toAgent', 'draft', 'given', 'ready', 'sent', 'info', 'setup', 'front', 'recs', 'recText', 'recDone', 'runde', 'hoer'].map((k) => [k, call(k)])), on: (k, f) => { if (on[k]) on[k].push(f); } });
