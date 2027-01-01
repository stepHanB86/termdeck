const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('ton', { send: (ch, a, d) => { if (/^ton:ton-\d+-\d+$/.test(ch)) ipcRenderer.send(ch, a, d); } });
