'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('rainusaDesktop', {
  sync: batch => ipcRenderer.invoke('rainusa:sync', batch),
  saveFile: (name, type, data) => ipcRenderer.invoke('rainusa:export-file', { name, type, data }),
});
