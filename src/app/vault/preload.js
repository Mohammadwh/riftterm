const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld('riftMaster', {
  status: () => ipcRenderer.invoke('rift-vault-startup', { action: 'status' }),
  unlock: (password, confirmation) => ipcRenderer.invoke('rift-vault-startup', { action: 'unlock', password, confirmation })
})
