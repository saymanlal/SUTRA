class SUTRABrowser {
  constructor() {
    this.tabs = [];
    this.activeTabId = null;
    this.showingHome = true;
    this.init();
  }

  async init() {
    console.log('🚀 SUTRA Browser starting...');
    
    // Setup event listeners
    this.setupEventListeners();
    
    // Create first tab
    await this.createTab();
    
    // Setup navigation events
    window.electronAPI.onNavigationStarted((url) => this.handleNavigationStarted(url));
    window.electronAPI.onNavigationFinished((data) => this.handleNavigationFinished(data));
    window.electronAPI.onTitleUpdated((title) => this.handleTitleUpdated(title));
    window.electronAPI.onNewTabRequested((url) => this.createTab(url));
    
    // Update UI periodically
    setInterval(() => this.updateNavButtons(), 500);
    
    console.log('✅ Browser ready!');
  }

  setupEventListeners() {
    // Navigation buttons
    document.getElementById('backBtn').onclick = () => window.electronAPI.goBack();
    document.getElementById('forwardBtn').onclick = () => window.electronAPI.goForward();
    document.getElementById('reloadBtn').onclick = () => window.electronAPI.reload();
    document.getElementById('homeBtn').onclick = () => this.showHome();
    
    // URL bar
    const urlInput = document.getElementById('urlInput');
    urlInput.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') this.navigate(urlInput.value);
    });
    document.getElementById('goBtn').onclick = () => this.navigate(urlInput.value);
    
    // Home search
    const homeInput = document.getElementById('homeSearchInput');
    homeInput.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') this.navigate(homeInput.value);
    });
    document.getElementById('homeSearchBtn').onclick = () => this.navigate(homeInput.value);
    
    // Quick links
    document.querySelectorAll('.quick-link').forEach(link => {
      link.onclick = () => this.navigate(link.dataset.url);
    });
    
    // New tab
    document.getElementById('newTabBtn').onclick = () => this.createTab();
    
    // Menu
    document.getElementById('menuBtn').onclick = () => this.showMenu();
    document.getElementById('bookmarkBtn').onclick = () => this.addBookmark();
    document.getElementById('closePanelBtn').onclick = () => this.closePanel();
    
    // Window resize
    window.addEventListener('resize', () => {
      window.electronAPI.resizeView();
    });
  }

  async createTab(url = '') {
    const tabId = await window.electronAPI.createTab(url);
    
    const tabElement = document.createElement('div');
    tabElement.className = 'tab';
    tabElement.dataset.tabId = tabId;
    tabElement.innerHTML = `
      <span class="tab-title">New Tab</span>
      <button class="tab-close">✕</button>
    `;
    
    tabElement.onclick = (e) => {
      if (!e.target.classList.contains('tab-close')) {
        this.switchTab(tabId);
      }
    };
    
    tabElement.querySelector('.tab-close').onclick = (e) => {
      e.stopPropagation();
      this.closeTab(tabId);
    };
    
    document.getElementById('tabsContainer').appendChild(tabElement);
    
    this.tabs.push({ id: tabId, element: tabElement, url, title: 'New Tab' });
    this.switchTab(tabId);
    
    if (url) {
      this.showingHome = false;
      document.getElementById('homeScreen').classList.remove('active');
    }
  }

  async switchTab(tabId) {
    // Update UI
    this.tabs.forEach(tab => {
      tab.element.classList.toggle('active', tab.id === tabId);
    });
    
    this.activeTabId = tabId;
    
    const data = await window.electronAPI.switchTab(tabId);
    if (data) {
      document.getElementById('urlInput').value = data.url;
      document.getElementById('currentSite').textContent = data.url ? new URL(data.url).hostname : '';
      this.showingHome = !data.url;
      document.getElementById('homeScreen').classList.toggle('active', this.showingHome);
    }
  }

  async closeTab(tabId) {
    if (this.tabs.length === 1) return;
    
    await window.electronAPI.closeTab(tabId);
    
    const index = this.tabs.findIndex(t => t.id === tabId);
    this.tabs[index].element.remove();
    this.tabs.splice(index, 1);
    
    if (this.activeTabId === tabId) {
      const newTab = this.tabs[Math.min(index, this.tabs.length - 1)];
      this.switchTab(newTab.id);
    }
  }

  async navigate(query) {
    if (!query.trim()) return;
    
    this.showingHome = false;
    document.getElementById('homeScreen').classList.remove('active');
    
    const url = await window.electronAPI.navigate(query);
    document.getElementById('urlInput').value = url;
    document.getElementById('homeSearchInput').value = '';
    
    // Add to history
    await window.electronAPI.addHistory({
      url,
      title: new URL(url).hostname,
      timestamp: Date.now()
    });
  }

  showHome() {
    this.showingHome = true;
    document.getElementById('homeScreen').classList.add('active');
    document.getElementById('urlInput').value = '';
    document.getElementById('currentSite').textContent = '';
  }

  async updateNavButtons() {
    const canGoBack = await window.electronAPI.canGoBack();
    const canGoForward = await window.electronAPI.canGoForward();
    
    document.getElementById('backBtn').disabled = !canGoBack;
    document.getElementById('forwardBtn').disabled = !canGoForward;
  }

  handleNavigationStarted(url) {
    console.log('Navigation started:', url);
    document.getElementById('reloadBtn').textContent = '✕';
  }

  async handleNavigationFinished(data) {
    console.log('Navigation finished:', data);
    document.getElementById('reloadBtn').textContent = '↻';
    document.getElementById('urlInput').value = data.url;
    document.getElementById('currentSite').textContent = new URL(data.url).hostname;
    
    // Update active tab title
    const activeTab = this.tabs.find(t => t.id === this.activeTabId);
    if (activeTab) {
      activeTab.title = data.title || 'Page';
      activeTab.element.querySelector('.tab-title').textContent = data.title || 'Page';
    }
  }

  handleTitleUpdated(title) {
    const activeTab = this.tabs.find(t => t.id === this.activeTabId);
    if (activeTab) {
      activeTab.title = title;
      activeTab.element.querySelector('.tab-title').textContent = title;
    }
  }

  async addBookmark() {
    const url = await window.electronAPI.getCurrentUrl();
    const title = await window.electronAPI.getCurrentTitle();
    
    if (!url) return;
    
    await window.electronAPI.addBookmark({ url, title, timestamp: Date.now() });
    alert('Bookmark added! ⭐');
  }

  async showMenu() {
    const panel = document.getElementById('sidePanel');
    const content = document.getElementById('panelContent');
    
    document.getElementById('panelTitle').textContent = 'Menu';
    
    content.innerHTML = `
      <div class="menu-item" onclick="browser.showBookmarks()">⭐ Bookmarks</div>
      <div class="menu-item" onclick="browser.showHistory()">🕐 History</div>
      <div class="menu-item" onclick="browser.clearHistory()">🗑️ Clear History</div>
      <div class="menu-item" onclick="window.electronAPI.openDevTools()">🔧 DevTools</div>
    `;
    
    panel.classList.add('active');
  }

  async showBookmarks() {
    const bookmarks = await window.electronAPI.getBookmarks();
    const content = document.getElementById('panelContent');
    
    document.getElementById('panelTitle').textContent = 'Bookmarks';
    
    if (bookmarks.length === 0) {
      content.innerHTML = '<div class="empty-state">No bookmarks yet</div>';
    } else {
      content.innerHTML = bookmarks.map(b => `
        <div class="list-item" onclick="browser.navigate('${b.url}')">
          <div class="list-item-title">${b.title}</div>
          <div class="list-item-url">${b.url}</div>
        </div>
      `).join('');
    }
  }

  async showHistory() {
    const history = await window.electronAPI.getHistory();
    const content = document.getElementById('panelContent');
    
    document.getElementById('panelTitle').textContent = 'History';
    
    if (history.length === 0) {
      content.innerHTML = '<div class="empty-state">No history yet</div>';
    } else {
      content.innerHTML = history.slice(0, 50).map(h => `
        <div class="list-item" onclick="browser.navigate('${h.url}')">
          <div class="list-item-title">${h.title}</div>
          <div class="list-item-url">${h.url}</div>
        </div>
      `).join('');
    }
  }

  async clearHistory() {
    if (confirm('Clear all browsing history?')) {
      await window.electronAPI.clearHistory();
      alert('History cleared!');
    }
  }

  closePanel() {
    document.getElementById('sidePanel').classList.remove('active');
  }
}

// Initialize browser
const browser = new SUTRABrowser();

// Show home screen on start
document.getElementById('homeScreen').classList.add('active');
