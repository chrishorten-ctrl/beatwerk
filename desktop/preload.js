const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('beatwerkApp', {
  lockState: () => ipcRenderer.invoke('lock:state'),
  setPassword: pw => ipcRenderer.invoke('lock:set', pw),
  unlock: pw => ipcRenderer.invoke('lock:check', pw),
  changePassword: (a, b) => ipcRenderer.invoke('lock:change', a, b),
  lock: () => ipcRenderer.invoke('app:lock'),
  info: () => ipcRenderer.invoke('app:info'),
  reload: () => ipcRenderer.invoke('app:reload'),
  onUpdate: cb => ipcRenderer.on('update:ready', (e, d) => cb(d))
});
