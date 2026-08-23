const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  getDirectories: () => ipcRenderer.invoke('get-directories'),
  getAvailableAgents: () => ipcRenderer.invoke('get-available-agents'),
  getConfigRoot: () => ipcRenderer.invoke('get-config-root'),
  setConfigRoot: () => ipcRenderer.invoke('set-config-root'),
  addDirectory: () => ipcRenderer.invoke('add-directory'),
  removeDirectory: (dir) => ipcRenderer.invoke('remove-directory', dir),
  switchDirectory: (dir) => ipcRenderer.invoke('switch-directory', dir),
  sendMessage: (msg) => ipcRenderer.invoke('send-message', msg),
  sendRawInput: (seq) => ipcRenderer.invoke('send-raw-input', seq),
  interruptCopilot: () => ipcRenderer.invoke('interrupt-copilot'),
  resizePty: (cols, rows) => ipcRenderer.invoke('resize-pty', cols, rows),

  // Provider / Model configuration
  getProviderConfig: () => ipcRenderer.invoke('get-provider-config'),
  setProviderMode: (mode) => ipcRenderer.invoke('set-provider-mode', mode),
  setCopilotModel: (model) => ipcRenderer.invoke('set-copilot-model', model),
  setCustomProvider: (provider) => ipcRenderer.invoke('set-custom-provider', provider),

  onPtyData: (callback) => ipcRenderer.on('pty-data', (_, data) => callback(data)),
  onPtyExit: (callback) => ipcRenderer.on('pty-exit', (_, code) => callback(code)),

  writeClipboard: (text) => ipcRenderer.invoke('clipboard-copy', text),
  openDevTools: () => ipcRenderer.invoke('open-devtools'),

  removeAllListeners: (channel) => ipcRenderer.removeAllListeners(channel),
});
