'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('rainusaDesktop', {
  fullscreen: () => ipcRenderer.invoke('rainusa:fullscreen'),
  editor: [process.env.USERNAME,process.env.COMPUTERNAME].filter(Boolean).join(' · ').slice(0,120) || 'Pengguna',
  sync: batch => ipcRenderer.invoke('rainusa:sync', batch),
  saveFile: (name, type, data) => ipcRenderer.invoke('rainusa:export-file', { name, type, data }),
});
