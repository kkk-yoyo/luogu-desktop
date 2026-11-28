# 洛谷桌面客户端（Electron）

把 `www.luogu.com.cn` 封装成 Windows 桌面程序的 Electron 外壳。不修改、不代理任何页面内容，本质是一个专用的浏览器窗口。

## 安装

双击 `dist/Luogu-Setup-1.1.0.exe`：

- 可选安装位置（默认 `%LOCALAPPDATA%\Programs\luogu-desktop`，不需要管理员权限）
- 自动创建桌面快捷方式与开始菜单项（名称「洛谷」）
- 在「设置 → 应用 / 控制面板 → 程序和功能」里可以正常卸载

安装包没有代码签名，首次运行 Windows SmartScreen 会提示，点「更多信息 → 仍要运行」即可。

## 界面

窗口没有系统标题栏，改成自绘的 40px 工具栏：

```
[洛谷标记] [←][→][⟳] │ 首页 · 洛谷                        [—][□][✕]
```

- 左边官方图形标记点击回首页，右边三个是前进/后退/刷新
- 中间的标题取自网页标题，并去掉「- 洛谷 | 计算机科学教育新生态」这类冗余后缀
- 最右侧是最小化 / 最大化 / 关闭，关闭按钮悬停变红
- 页面加载时标题栏底部有一条进度动画
- 首次启动有品牌闪屏（官方字标 + 进度条），页面就绪后淡出
- 标题栏跟随系统深浅色

## 功能

| 功能 | 说明 |
| --- | --- |
| 链接策略 | 默认**所有链接（含站外）都在客户端内打开**；想用系统浏览器可在「视图」菜单勾选「站外链接用系统浏览器打开」 |
| 登录状态 | 持久化保存在 `%APPDATA%\洛谷`，关掉再开仍在 |
| 快捷键 | `F5` 刷新、`Alt+←/→` 前进后退、`Ctrl+±/0` 缩放、`F11` 全屏、`F12` 调试、`Ctrl+H` 回首页 |
| 右键菜单 | 复制/粘贴、在客户端中打开链接、刷新、检查元素 |
| 断网兜底 | 加载失败显示本地提示页，可一键重试 |
| 数据清理 | 菜单「帮助 → 清除缓存 / 退出登录并清除数据」 |

## 开发

```bash
npm install        # 装依赖
npm start          # 开发模式运行
npm run dist       # 打 NSIS 安装包 -> dist/
npm run pack       # 打免安装绿色版 -> dist-portable/
```

> 如果终端里存在环境变量 `ELECTRON_RUN_AS_NODE=1`（WorkBuddy 等 Electron 宿主会预设），启动前要清掉，否则 Electron 会退化成纯 Node 执行、窗口不出现：
> `env -u ELECTRON_RUN_AS_NODE -u NODE_OPTIONS npm start`

## 目录结构

```
luogu-desktop/
├─ src/
│  ├─ main.js              # 主进程：BaseWindow + 三个 WebContentsView、菜单、UA、链接策略
│  ├─ titlebar.html        # 自绘标题栏
│  ├─ splash.html          # 启动闪屏
│  ├─ offline.html         # 断网兜底页
│  ├─ preload-titlebar.js  # 标题栏 IPC 桥
│  ├─ preload-splash.js
│  └─ assets/              # 官方 logo（标记 + 字标）
├─ build/
│  ├─ icon.ico / icon.png  # 应用图标（由官方 logo 生成）
│  ├─ make_icon.py         # 图标生成脚本（自动从洛谷 CDN 抓官方 logo）
│  └─ pack.js              # 免安装版打包脚本
├─ test/
│  ├─ smoke.js             # 隐藏窗口加载首页并断言 200 + 有内容
│  ├─ splash_shot.js       # 渲染闪屏并截图
│  └─ icon_probe.js        # 探测站点官方图标地址
└─ dist/                   # 打包产物（安装包 + win-unpacked），git 忽略
```

## 实现要点

1. **官方素材**：图标与界面里的 logo 来自 `fecdn.luogu.com.cn` 的 `logo-full.png`，切出「久」形标记后按 66% 画布居中，生成 1024 母版与 16~256 多尺寸 ico。
2. **界面架构**：`BaseWindow` + 三个 `WebContentsView`（标题栏 / 网页 / 闪屏）。标题栏是本地页面，不会被网站 CSS 干扰；拖动靠标题栏的 `-webkit-app-region: drag`。
3. **UA 去标识**：站点风控会拒绝含 `Electron` 的 User-Agent，统一覆写为正常 Chrome UA（`app.userAgentFallback` + `webRequest.onBeforeSendHeaders` 双保险）。
4. **安全默认值**：`nodeIntegration: false`、`contextIsolation: true`、`sandbox: true`，网页拿不到 Node 能力，IPC 只暴露窗口/导航几个动作。
5. **单实例**：重复双击只聚焦已有窗口。

## 说明

非官方客户端，页面内容与账号数据都在洛谷服务器上。若站点前端大改导致交互异常，通常是 UA 或跨域策略变化，可先用 `F12` 看控制台报错。
