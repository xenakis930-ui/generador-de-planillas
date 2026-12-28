const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  appInfo: () => ipcRenderer.invoke('app:info'),

  loadData: () => ipcRenderer.invoke('data:load'),
  saveData: (data) => ipcRenderer.invoke('data:save', data),
  setupAdmin: (username, passwordHash, salt) => ipcRenderer.invoke('auth:setup', { username, passwordHash, salt }),
  login: (username, password) => ipcRenderer.invoke('auth:login', { username, password }),
  logout: () => ipcRenderer.invoke('auth:logout'),
  setCurrentUser: (user) => ipcRenderer.invoke('auth:setCurrentUser', user),
  resetData: () => ipcRenderer.invoke('data:reset'),
  openDataFolder: () => ipcRenderer.invoke('data:openFolder'),
  openBackupsFolder: () => ipcRenderer.invoke('data:openBackupsFolder'),
  backupData: () => ipcRenderer.invoke('data:backup'),
  restoreData: () => ipcRenderer.invoke('data:restore'),

  toDataUrl: (filePath) => ipcRenderer.invoke('file:toDataUrl', filePath),

  importPlanilla: () => ipcRenderer.invoke('excel:importPlanilla'),
  importWorkers: () => ipcRenderer.invoke('excel:importWorkers'),
  importFolder: () => ipcRenderer.invoke('excel:importFolder'),

  previewPdf: (payload) => ipcRenderer.invoke('pdf:preview', payload),
  generatePdf: (payload) => ipcRenderer.invoke('pdf:generate', payload),
  pdfFromHtml: (payload) => ipcRenderer.invoke('pdf:fromHtml', payload),
  exportExcel: (payload) => ipcRenderer.invoke('excel:export', payload),
  exportPlame: (payload) => ipcRenderer.invoke('excel:exportPlame', payload),

  openPath: (targetPath) => ipcRenderer.invoke('shell:openPath', targetPath),
  showItem: (targetPath) => ipcRenderer.invoke('shell:showItem', targetPath)
});
