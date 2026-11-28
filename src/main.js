'use strict';

const {
  app,
  BaseWindow,
  WebContentsView,
  Menu,
  shell,
  dialog,
  session,
  ipcMain,
  nativeTheme
} = require('electron');
const path = require('path');
const fs = require('fs');

const HOME_URL = 'https://www.luogu.com.cn/';
const BAR_H = 40;
// 打包后 exe 自带图标，开发模式才需要显式指定
const devIcon = path.join(__dirname, '..', 'build', 'icon.ico');
const ICON = fs.existsSync(devIcon) ? devIcon : undefined;

// 去掉 UA 里的 Electron 字样：站点风控会拒绝非常规 UA
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) ' +
  'Chrome/138.0.0.0 Safari/537.36';

app.userAgentFallback = UA;
app.setAppUserModelId('cn.luogu.desktop');

/** @type {BaseWindow|null} */
let win = null;
/** @type {WebContentsView|null} 自绘标题栏 */
let barView = null;
/** @type {WebContentsView|null} 网页主体 */
let pageView = null;
/** @type {WebContentsView|null} 启动闪屏 */
let splashView = null;

let splashClosed = false;
let splashTimer = null;
// 站外链接默认在客户端内加载；开启后交给系统浏览器
let externalInBrowser = false;

let uiState = {
  title: '洛谷',
  maximized: false,
  theme: nativeTheme.shouldUseDarkColors ? 'dark' : 'light',
  canGoBack: false,
  canGoForward: false,
  loading: true
};

const isLuogu = (url) => {
  try {
    const { hostname, protocol } = new URL(url);
    return (
      /^https?:$/.test(protocol) &&
      (hostname === 'luogu.com.cn' || hostname.endsWith('.luogu.com.cn'))
    );
  } catch {
    return false;
  }
};

const isWebUrl = (url) => /^https?:\/\//i.test(url || '');

// 站点标题形如「首页 - 洛谷 | 计算机科学教育新生态」，标题栏里只留主体
function prettyTitle(raw) {
  const t = (raw || '').trim();
  if (!t) return '洛谷';
  const cut = t.split(/\s+-\s+/)[0].split(/\s+\|\s+/)[0].trim();
  if (!cut || cut === '洛谷') return '洛谷';
  return `${cut} · 洛谷`;
}

function sendBar(channel, payload) {
  if (barView && !barView.webContents.isDestroyed()) {
    barView.webContents.send(channel, payload);
  }
}

function pushState(patch) {
  uiState = Object.assign({}, uiState, patch || {});
  sendBar('ui:state', uiState);
}

function navApi() {
  const wc = pageView && pageView.webContents;
  if (!wc || wc.isDestroyed()) return null;
  return wc.navigationHistory || wc;
}

function updateNavState() {
  const n = navApi();
  pushState({
    canGoBack: !!(n && n.canGoBack()),
    canGoForward: !!(n && n.canGoForward())
  });
}

function loadHome() {
  if (pageView && !pageView.webContents.isDestroyed()) {
    pageView.webContents.loadURL(HOME_URL, { userAgent: UA });
  }
}

function layout() {
  if (!win || win.isDestroyed()) return;
  const [w, h] = win.getContentSize();
  const bar = { x: 0, y: 0, width: w, height: BAR_H };
  const body = { x: 0, y: BAR_H, width: w, height: Math.max(0, h - BAR_H) };
  if (barView) barView.setBounds(bar);
  if (pageView) pageView.setBounds(body);
  if (splashView) splashView.setBounds(body);
}

function hideSplash() {
  if (splashClosed || !splashView) return;
  splashClosed = true;
  if (splashTimer) {
    clearTimeout(splashTimer);
    splashTimer = null;
  }
  try {
    splashView.webContents.send('splash:hide');
  } catch {
    /* 已销毁则忽略 */
  }
  setTimeout(() => {
    if (!win || win.isDestroyed() || !splashView) return;
    try {
      win.contentView.removeChildView(splashView);
      splashView.webContents.close();
    } catch {
      /* ignore */
    }
    splashView = null;
  }, 420);
}

function wirePage() {
  const wc = pageView.webContents;

  wc.on('page-title-updated', (event, title) => {
    event.preventDefault();
    const t = prettyTitle(title);
    pushState({ title: t });
    if (win && !win.isDestroyed()) win.setTitle(t);
  });

  wc.on('did-start-loading', () => pushState({ loading: true }));
  wc.on('did-stop-loading', () => {
    pushState({ loading: false });
    updateNavState();
  });
  wc.on('did-navigate', () => updateNavState());
  wc.on('did-navigate-in-page', () => updateNavState());
  wc.once('did-finish-load', hideSplash);

  // 新窗口：站内/站外统一在客户端内打开（可在「视图」菜单切回系统浏览器）
  wc.setWindowOpenHandler(({ url }) => {
    if (!isWebUrl(url)) return { action: 'deny' };
    if (externalInBrowser && !isLuogu(url)) {
      shell.openExternal(url).catch(() => {});
    } else {
      wc.loadURL(url, { userAgent: UA });
    }
    return { action: 'deny' };
  });

  wc.on('will-navigate', (event, url) => {
    if (isWebUrl(url) && externalInBrowser && !isLuogu(url)) {
      event.preventDefault();
      shell.openExternal(url).catch(() => {});
    }
  });

  // 断网 / 加载失败 -> 本地兜底页
  wc.on('did-fail-load', (event, errorCode, errorDesc, validatedURL, isMainFrame) => {
    if (!isMainFrame || errorCode === -3) return;
    wc.loadFile(path.join(__dirname, 'offline.html'));
  });

  wc.on('render-process-gone', () => {
    dialog
      .showMessageBox(win, {
        type: 'error',
        title: '页面异常',
        message: '页面进程意外退出，是否重新加载？',
        buttons: ['重新加载', '退出'],
        defaultId: 0,
        cancelId: 1
      })
      .then(({ response }) => {
        if (response === 0) loadHome();
        else app.quit();
      });
  });

  wc.on('context-menu', (event, params) => {
    const items = [];
    if (params.selectionText) items.push({ label: '复制', role: 'copy' });
    if (params.isEditable) {
      items.push({ label: '剪切', role: 'cut' });
      items.push({ label: '粘贴', role: 'paste' });
    }
    if (isWebUrl(params.linkURL)) {
      items.push({
        label: '在客户端中打开链接',
        click: () => wc.loadURL(params.linkURL, { userAgent: UA })
      });
    }
    if (items.length) items.push({ type: 'separator' });
    items.push({ label: '刷新', click: () => wc.reload() });
    items.push({ label: '检查元素', click: () => wc.inspectElement(params.x, params.y) });
    Menu.buildFromTemplate(items).popup({ window: win });
  });
}

function createWindow() {
  win = new BaseWindow({
    width: 1280,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    frame: false,
    show: false,
    backgroundColor: uiState.theme === 'dark' ? '#1f2126' : '#ffffff',
    title: '洛谷',
    icon: ICON
  });

  barView = new WebContentsView({
    webPreferences: {
      preload: path.join(__dirname, 'preload-titlebar.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      devTools: false,
      spellcheck: false
    }
  });
  win.contentView.addChildView(barView);
  barView.webContents.loadFile(path.join(__dirname, 'titlebar.html'));
  barView.webContents.once('did-finish-load', () => {
    sendBar('ui:state', uiState);
    if (win && !win.isDestroyed() && !win.isVisible()) win.show();
  });

  pageView = new WebContentsView({
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      backgroundThrottling: false
    }
  });
  win.contentView.addChildView(pageView);
  wirePage();
  loadHome();

  splashView = new WebContentsView({
    webPreferences: {
      preload: path.join(__dirname, 'preload-splash.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      devTools: false
    }
  });
  win.contentView.addChildView(splashView);
  splashView.webContents.loadFile(path.join(__dirname, 'splash.html'));

  layout();
  win.on('resize', layout);
  win.on('maximize', () => pushState({ maximized: true }));
  win.on('unmaximize', () => pushState({ maximized: false }));
  win.on('focus', () => updateNavState());
  win.on('closed', () => {
    win = null;
    barView = null;
    pageView = null;
    splashView = null;
  });

  // 兜底：标题栏异常也不至于没有窗口
  setTimeout(() => {
    if (win && !win.isDestroyed() && !win.isVisible()) win.show();
  }, 1600);
  splashTimer = setTimeout(hideSplash, 20000);

  // 开发用：设置 LUOGU_SHOT=<目录> 时自动截图（标题栏 + 页面）后退出，便于核对界面
  if (process.env.LUOGU_SHOT) {
    setTimeout(async () => {
      const fs = require('fs');
      const dir = process.env.LUOGU_SHOT;
      const shot = async (wc, file) => {
        try {
          if (!wc.debugger.isAttached()) wc.debugger.attach('1.3');
          const { data } = await wc.debugger.sendCommand('Page.captureScreenshot', { format: 'png' });
          fs.writeFileSync(file, Buffer.from(data, 'base64'));
          wc.debugger.detach();
        } catch (err) {
          console.error('shot failed', file, err && err.message);
        }
      };
      if (barView) await shot(barView.webContents, path.join(dir, 'titlebar.png'));
      if (pageView) await shot(pageView.webContents, path.join(dir, 'page.png'));
      if (splashView) await shot(splashView.webContents, path.join(dir, 'splash.png'));
      app.exit(0);
    }, Number(process.env.LUOGU_SHOT_DELAY || 9000));
  }
}

function clearSession(kind) {
  const ses = session.defaultSession;
  const notify = (msg) =>
    dialog.showMessageBox(win, { type: 'info', title: '完成', message: msg, buttons: ['好'] });

  if (kind === 'cache') {
    ses
      .clearCache()
      .then(() => ses.clearStorageData({ storages: ['cachestorage', 'serviceworkers', 'shadercache'] }))
      .then(() => pageView && pageView.webContents.reload())
      .then(() => notify('缓存已清除'));
  } else {
    ses
      .clearStorageData()
      .then(() => ses.clearCache())
      .then(() => loadHome())
      .then(() => notify('登录信息与缓存已清除'));
  }
}

function buildMenu() {
  const template = [
    {
      label: '文件',
      submenu: [
        { label: '回到首页', accelerator: 'CmdOrCtrl+H', click: loadHome },
        { type: 'separator' },
        { label: '退出', role: 'quit', accelerator: 'CmdOrCtrl+Q' }
      ]
    },
    {
      label: '编辑',
      submenu: [
        { label: '撤销', role: 'undo' },
        { label: '重做', role: 'redo' },
        { type: 'separator' },
        { label: '剪切', role: 'cut' },
        { label: '复制', role: 'copy' },
        { label: '粘贴', role: 'paste' },
        { label: '全选', role: 'selectAll' }
      ]
    },
    {
      label: '视图',
      submenu: [
        {
          label: '后退',
          accelerator: 'Alt+Left',
          click: () => {
            const n = navApi();
            if (n && n.canGoBack()) n.goBack();
          }
        },
        {
          label: '前进',
          accelerator: 'Alt+Right',
          click: () => {
            const n = navApi();
            if (n && n.canGoForward()) n.goForward();
          }
        },
        { label: '刷新', role: 'reload', accelerator: 'F5' },
        { label: '强制刷新', role: 'forceReload', accelerator: 'CmdOrCtrl+F5' },
        { type: 'separator' },
        { label: '放大', role: 'zoomIn', accelerator: 'CmdOrCtrl+=' },
        { label: '缩小', role: 'zoomOut', accelerator: 'CmdOrCtrl+-' },
        { label: '实际大小', role: 'resetZoom', accelerator: 'CmdOrCtrl+0' },
        { type: 'separator' },
        { label: '全屏', role: 'togglefullscreen', accelerator: 'F11' },
        {
          label: '开发者工具',
          accelerator: 'F12',
          click: () => pageView && pageView.webContents.toggleDevTools()
        },
        { type: 'separator' },
        {
          label: '站外链接用系统浏览器打开',
          type: 'checkbox',
          checked: externalInBrowser,
          click: (item) => {
            externalInBrowser = item.checked;
          }
        }
      ]
    },
    {
      label: '帮助',
      submenu: [
        { label: '打开洛谷官网', click: () => shell.openExternal(HOME_URL).catch(() => {}) },
        { type: 'separator' },
        { label: '清除缓存', click: () => clearSession('cache') },
        { label: '退出登录并清除数据', click: () => clearSession('all') },
        { type: 'separator' },
        {
          label: '关于',
          click: () =>
            dialog.showMessageBox(win, {
              type: 'info',
              title: '关于',
              message: '洛谷桌面客户端',
              detail:
                `版本 ${app.getVersion()}\n` +
                '基于 Electron 封装的非官方客户端，页面内容来自 www.luogu.com.cn。\n' +
                `Electron ${process.versions.electron} / Chromium ${process.versions.chrome}`,
              buttons: ['好']
            })
        }
      ]
    }
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// ---------------- 启动 ----------------

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (win && !win.isDestroyed()) {
      if (win.isMinimized()) win.restore();
      win.show();
      win.focus();
    }
  });

  app.whenReady().then(() => {
    session.defaultSession.setUserAgent(UA);
    session.defaultSession.webRequest.onBeforeSendHeaders((details, callback) => {
      const headers = details.requestHeaders;
      Object.keys(headers).forEach((k) => {
        if (k.toLowerCase() === 'user-agent') headers[k] = UA;
      });
      callback({ requestHeaders: headers });
    });

    ipcMain.on('ui:ready', () => sendBar('ui:state', uiState));
    ipcMain.on('win:minimize', () => win && !win.isDestroyed() && win.minimize());
    ipcMain.on('win:toggle-maximize', () => {
      if (!win || win.isDestroyed()) return;
      if (win.isMaximized()) win.unmaximize();
      else win.maximize();
    });
    ipcMain.on('win:close', () => win && !win.isDestroyed() && win.close());
    ipcMain.on('nav:back', () => {
      const n = navApi();
      if (n && n.canGoBack()) n.goBack();
    });
    ipcMain.on('nav:forward', () => {
      const n = navApi();
      if (n && n.canGoForward()) n.goForward();
    });
    ipcMain.on('nav:reload', () => pageView && pageView.webContents.reload());
    ipcMain.on('nav:home', loadHome);

    nativeTheme.on('updated', () => {
      const theme = nativeTheme.shouldUseDarkColors ? 'dark' : 'light';
      pushState({ theme });
      if (splashView && !splashView.webContents.isDestroyed()) {
        splashView.webContents.send('splash:theme', theme);
      }
    });

    buildMenu();
    createWindow();
  });

  app.on('window-all-closed', () => app.quit());
}
