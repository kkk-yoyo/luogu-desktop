'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('splash', {
  onHide: (cb) => ipcRenderer.on('splash:hide', () => cb()),
  onTheme: (cb) => ipcRenderer.on('splash:theme', (_event, theme) => cb(theme))
});
