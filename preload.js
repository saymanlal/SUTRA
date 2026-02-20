const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  // Tab management
  createTab: (url) => ipcRenderer.invoke('create-tab', url),
  switchTab: (tabId) => ipcRenderer.invoke('switch-tab', tabId),
  closeTab: (tabId) => ipcRenderer.invoke('close-tab', tabId),
  
  // Navigation
  navigate: (url) => ipcRenderer.invoke('navigate', url),
  goBack: () => ipcRenderer.invoke('go-back'),
  goForward: () => ipcRenderer.invoke('go-forward'),
  reload: () => ipcRenderer.invoke('reload'),
  stop: () => ipcRenderer.invoke('stop'),
  
  // State
  getCurrentUrl: () => ipcRenderer.invoke('get-current-url'),
  getCurrentTitle: () => ipcRenderer.invoke('get-current-title'),
  canGoBack: () => ipcRenderer.invoke('can-go-back'),
  canGoForward: () => ipcRenderer.invoke('can-go-forward'),
  
  // DevTools
  openDevTools: () => ipcRenderer.invoke('open-devtools'),
  closeDevTools: () => ipcRenderer.invoke('close-devtools'),
  
  // Bookmarks
  getBookmarks: () => ipcRenderer.invoke('get-bookmarks'),
  addBookmark: (bookmark) => ipcRenderer.invoke('add-bookmark', bookmark),
  deleteBookmark: (url) => ipcRenderer.invoke('delete-bookmark', url),
  
  // History
  getHistory: () => ipcRenderer.invoke('get-history'),
  addHistory: (entry) => ipcRenderer.invoke('add-history', entry),
  clearHistory: () => ipcRenderer.invoke('clear-history'),
  
  // Events
  onNavigationStarted: (callback) => ipcRenderer.on('navigation-started', (e, url) => callback(url)),
  onNavigationFinished: (callback) => ipcRenderer.on('navigation-finished', (e, data) => callback(data)),
  onNavigationFailed: (callback) => ipcRenderer.on('navigation-failed', (e, data) => callback(data)),
  onTitleUpdated: (callback) => ipcRenderer.on('title-updated', (e, title) => callback(title)),
  onNewTabRequested: (callback) => ipcRenderer.on('new-tab-requested', (e, url) => callback(url)),
  
  resizeView: () => ipcRenderer.send('resize-view')
});
