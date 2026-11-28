'use strict';
// 冒烟测试：隐藏窗口加载洛谷首页，检查 HTTP 状态 / 标题 / 渲染结果，然后退出
const { app, BrowserWindow } = require('electron');

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) ' +
  'Chrome/138.0.0.0 Safari/537.36';

app.userAgentFallback = UA;

app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 1280, height: 860 });
  let status = 0;

  win.webContents.on('did-navigate', (e, url, httpResponseCode) => {
    status = httpResponseCode;
    console.log('[navigate]', httpResponseCode, url);
  });

  try {
    await win.loadURL('https://www.luogu.com.cn/', { userAgent: UA });
    const info = await win.webContents.executeJavaScript(`(() => ({
      title: document.title,
      url: location.href,
      bodyLen: document.body ? document.body.innerText.trim().length : 0,
      hasElectron: navigator.userAgent.includes('Electron'),
      ua: navigator.userAgent
    }))()`);
    console.log('[status]', status);
    console.log('[info]', JSON.stringify(info, null, 2));
    const text = await win.webContents.executeJavaScript('document.body.innerText.slice(0, 300)');
    console.log('[text]', JSON.stringify(text));
    console.log('[result]', status === 200 && info.bodyLen > 50 ? 'PASS' : 'FAIL');
  } catch (err) {
    console.error('[error]', err && err.message);
    console.log('[result] FAIL');
  } finally {
    app.exit(0);
  }
});
