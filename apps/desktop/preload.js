const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('stockfishAPI', {
  analyze: (payload) => ipcRenderer.invoke('engine:analyze', payload),
  stop: () => ipcRenderer.invoke('engine:stop'),
  setOptions: (opts) => ipcRenderer.invoke('engine:set-options', opts),
  onReady: (cb) => ipcRenderer.on('engine:ready', (_e, data) => cb(data)),
  onInfo: (cb) => ipcRenderer.on('engine:info', (_e, data) => cb(data)),
  onBestMove: (cb) => ipcRenderer.on('engine:bestmove', (_e, data) => cb(data)),
  onError: (cb) => ipcRenderer.on('engine:error', (_e, msg) => cb(msg)),
});

contextBridge.exposeInMainWorld('progressAPI', {
  load: () => ipcRenderer.invoke('progress:load'),
  save: (data) => ipcRenderer.invoke('progress:save', data),
});
