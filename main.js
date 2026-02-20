const { app, BrowserWindow, BrowserView, ipcMain, Menu, shell } = require('electron');
const path = require('path');
const Store = require('electron-store');

const store = new Store();
let mainWindow = null;
let currentView = null;

// Disable menu bar
Menu.setApplicationMenu(null);

// Better rendering for Linux
app.commandLine.appendSwitch('enable-features', 'VaapiVideoDecoder');
app.commandLine.appendSwitch('disable-software-rasterizer');
app.disableHardwareAcceleration(); // Sometimes helps on Linux

class BrowserApp {
  constructor() {
    this.tabs = [];
    this.activeTabId = null;
  }

  createWindow() {
    mainWindow = new BrowserWindow({
      width: 1400,
      height: 900,
      minWidth: 1000,
      minHeight: 600,
      frame: true, // Use native frame for real app feel
      backgroundColor: '#0a0014',
      icon: path.join(__dirname, 'assets', 'icon.png'),
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false
      }
    });

    mainWindow.loadFile('src/index.html');

    mainWindow.on('closed', () => {
      mainWindow = null;
      // Clean up all BrowserViews
      this.tabs.forEach(tab => {
        if (tab.view && !tab.view.webContents.isDestroyed()) {
          mainWindow.removeBrowserView(tab.view);
          tab.view.webContents.destroy();
        }
      });
    });

    // Open external links in default browser
    mainWindow.webContents.setWindowOpenHandler(({ url }) => {
      shell.openExternal(url);
      return { action: 'deny' };
    });
  }

  createBrowserView(url = '') {
    const view = new BrowserView({
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
        enableRemoteModule: false,
        webSecurity: true,
        allowRunningInsecureContent: false,
        plugins: true,
        webgl: true
      }
    });

    // Set bounds to fit below the UI (adjust these values based on your UI height)
    const bounds = mainWindow.getContentBounds();
    view.setBounds({
      x: 0,
      y: 180, // Height of your UI (titlebar + tabs + navbar)
      width: bounds.width,
      height: bounds.height - 180
    });

    view.setAutoResize({
      width: true,
      height: true,
      horizontal: false,
      vertical: false
    });

    // Navigation handlers
    view.webContents.on('did-start-navigation', (event, url) => {
      mainWindow.webContents.send('navigation-started', url);
    });

    view.webContents.on('did-finish-load', () => {
      const url = view.webContents.getURL();
      const title = view.webContents.getTitle();
      mainWindow.webContents.send('navigation-finished', { url, title });
    });

    view.webContents.on('did-fail-load', (event, errorCode, errorDescription, validatedURL) => {
      if (errorCode !== -3) { // Ignore aborted
        console.error('Load failed:', errorDescription);
        mainWindow.webContents.send('navigation-failed', { errorCode, errorDescription, url: validatedURL });
      }
    });

    view.webContents.on('page-title-updated', (event, title) => {
      mainWindow.webContents.send('title-updated', title);
    });

    view.webContents.on('new-window', (event, url) => {
      event.preventDefault();
      mainWindow.webContents.send('new-tab-requested', url);
    });

    // Handle external link clicks
    view.webContents.setWindowOpenHandler(({ url }) => {
      mainWindow.webContents.send('new-tab-requested', url);
      return { action: 'deny' };
    });

    if (url) {
      view.webContents.loadURL(url);
    }

    return view;
  }
}

const browserApp = new BrowserApp();

app.whenReady().then(() => {
  browserApp.createWindow();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    browserApp.createWindow();
  }
});

// Window resize handler
ipcMain.on('resize-view', () => {
  if (currentView && mainWindow) {
    const bounds = mainWindow.getContentBounds();
    currentView.setBounds({
      x: 0,
      y: 180,
      width: bounds.width,
      height: bounds.height - 180
    });
  }
});

// IPC Handlers
ipcMain.handle('create-tab', async (event, url) => {
  const view = browserApp.createBrowserView(url);
  const tabId = Date.now();
  
  browserApp.tabs.push({ id: tabId, view, url });
  
  if (currentView) {
    mainWindow.removeBrowserView(currentView);
  }
  
  mainWindow.addBrowserView(view);
  currentView = view;
  browserApp.activeTabId = tabId;
  
  return tabId;
});

ipcMain.handle('switch-tab', async (event, tabId) => {
  const tab = browserApp.tabs.find(t => t.id === tabId);
  if (!tab) return;
  
  if (currentView) {
    mainWindow.removeBrowserView(currentView);
  }
  
  mainWindow.addBrowserView(tab.view);
  currentView = tab.view;
  browserApp.activeTabId = tabId;
  
  return {
    url: tab.view.webContents.getURL(),
    title: tab.view.webContents.getTitle(),
    canGoBack: tab.view.webContents.canGoBack(),
    canGoForward: tab.view.webContents.canGoForward()
  };
});

ipcMain.handle('close-tab', async (event, tabId) => {
  const index = browserApp.tabs.findIndex(t => t.id === tabId);
  if (index === -1) return;
  
  const tab = browserApp.tabs[index];
  
  if (currentView === tab.view) {
    mainWindow.removeBrowserView(tab.view);
    currentView = null;
  }
  
  tab.view.webContents.destroy();
  browserApp.tabs.splice(index, 1);
  
  return true;
});

ipcMain.handle('navigate', async (event, url) => {
  if (!currentView) return;
  
  // Ensure proper URL format
  if (!url.startsWith('http://') && !url.startsWith('https://')) {
    if (url.includes('.') && !url.includes(' ')) {
      url = 'https://' + url;
    } else {
      url = 'https://www.google.com/search?q=' + encodeURIComponent(url);
    }
  }
  
  currentView.webContents.loadURL(url);
  return url;
});

ipcMain.handle('go-back', async () => {
  if (currentView && currentView.webContents.canGoBack()) {
    currentView.webContents.goBack();
  }
});

ipcMain.handle('go-forward', async () => {
  if (currentView && currentView.webContents.canGoForward()) {
    currentView.webContents.goForward();
  }
});

ipcMain.handle('reload', async () => {
  if (currentView) {
    currentView.webContents.reload();
  }
});

ipcMain.handle('stop', async () => {
  if (currentView) {
    currentView.webContents.stop();
  }
});

ipcMain.handle('get-current-url', async () => {
  if (currentView) {
    return currentView.webContents.getURL();
  }
  return '';
});

ipcMain.handle('get-current-title', async () => {
  if (currentView) {
    return currentView.webContents.getTitle();
  }
  return 'New Tab';
});

ipcMain.handle('can-go-back', async () => {
  return currentView ? currentView.webContents.canGoBack() : false;
});

ipcMain.handle('can-go-forward', async () => {
  return currentView ? currentView.webContents.canGoForward() : false;
});

ipcMain.handle('open-devtools', async () => {
  if (currentView) {
    currentView.webContents.openDevTools();
  }
});

ipcMain.handle('close-devtools', async () => {
  if (currentView) {
    currentView.webContents.closeDevTools();
  }
});

// Bookmarks
ipcMain.handle('get-bookmarks', () => store.get('bookmarks', []));
ipcMain.handle('add-bookmark', (e, bookmark) => {
  const bookmarks = store.get('bookmarks', []);
  if (!bookmarks.find(b => b.url === bookmark.url)) {
    bookmarks.unshift(bookmark);
    store.set('bookmarks', bookmarks);
  }
  return bookmarks;
});
ipcMain.handle('delete-bookmark', (e, url) => {
  const bookmarks = store.get('bookmarks', []).filter(b => b.url !== url);
  store.set('bookmarks', bookmarks);
  return bookmarks;
});

// History
ipcMain.handle('get-history', () => store.get('history', []));
ipcMain.handle('add-history', (e, entry) => {
  const history = store.get('history', []);
  history.unshift(entry);
  if (history.length > 500) history.length = 500;
  store.set('history', history);
  return history;
});
ipcMain.handle('clear-history', () => {
  store.set('history', []);
  return [];
});
