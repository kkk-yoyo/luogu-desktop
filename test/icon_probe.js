'use strict';
// 探测洛谷官方图标资源：找出 link[rel=icon] / og:image / 页头 logo 图片
const { app, BrowserWindow } = require('electron');
const UB =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) ' +
  'Chrome/138.0.0.0 Safari/537.36';
app.userAgentFallback = UB;

app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 1280, height: 900 });
  await win.loadURL('https://www.luogu.com.cn/', { userAgent: UB });
  await new Promise((r) => setTimeout(r, 2500));
  const out = await win.webContents.executeJavaScript(`(() => {
    const icons = [...document.querySelectorAll('link[rel*="icon" i]')].map(l => ({ rel: l.rel, href: l.href, sizes: l.sizes && l.sizes.value, type: l.type }));
    const og = document.querySelector('meta[property="og:image"]');
    const apple = document.querySelector('link[rel="apple-touch-icon"]');
    const imgs = [...document.querySelectorAll('img')].map(i => ({ src: i.currentSrc || i.src, w: i.naturalWidth, h: i.naturalHeight, alt: i.alt, cls: i.className }))
      .filter(i => i.src && /logo|luogu|brand|header/i.test(i.src + ' ' + i.cls + ' ' + i.alt)).slice(0, 15);
    const svgs = [...document.querySelectorAll('svg')].slice(0, 5).map(s => s.outerHTML.slice(0, 400));
    return { icons, og: og && og.content, apple: apple && apple.href, imgs, svgCount: document.querySelectorAll('svg').length, svgs };
  })()`);
  console.log(JSON.stringify(out, null, 2));
  app.exit(0);
});
