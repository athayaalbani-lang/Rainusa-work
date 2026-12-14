'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('rainusaDesktop', {
  saveFile: (name, type, data) => ipcRenderer.invoke('rainusa:export-file', { name, type, data }),
});
