'use strict';
// 单独渲染 splash.html 并截图，用于核对闪屏视觉
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

const OUT = process.argv[2] || path.join(__dirname, '..', '.shots', 'splash.png');

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    show: false,
    webPreferences: { preload: path.join(__dirname, '..', 'src', 'preload-splash.js'), contextIsolation: true }
  });
  await win.loadFile(path.join(__dirname, '..', 'src', 'splash.html'));
  await new Promise((r) => setTimeout(r, 800));
  const wc = win.webContents;
  wc.debugger.attach('1.3');
  const { data } = await wc.debugger.sendCommand('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(OUT, Buffer.from(data, 'base64'));
  app.exit(0);
});
