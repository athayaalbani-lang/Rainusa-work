'use strict';

const { app, BrowserWindow, Menu, dialog, ipcMain, protocol } = require('electron');
const { readFile, writeFile } = require('node:fs/promises');
const path = require('node:path');
const { syncDocuments } = require('./sync.cjs');

const origin = 'rainusa://studio';
const entry = `${origin}/index.html`;
const assetTypes = new Map([
  ['/index.html', 'text/html'],
  ['/style.css', 'text/css'],
  ['/studio.css', 'text/css'],
  ['/workspace.js', 'text/javascript'],
  ['/studio.js', 'text/javascript'],
  ['/letter.js', 'text/javascript'],
  ['/programs.js', 'text/javascript'],
  ...['approval','quotation','billing'].map(name => ['/assets/'+name+'.svg','image/svg+xml']),
  ['/tools.js', 'text/javascript'],
  ['/app.js', 'text/javascript'],
  ['/sync.js', 'text/javascript'],
  ['/templates.js', 'text/javascript'],
  ['/crc.wasm', 'application/wasm'],
  ['/word.js', 'text/javascript'],
  ['/assets/rainusa-logo.png', 'image/png'],
  ['/assets/rainusa-symbol.png', 'image/png'],
  ['/assets/overpass-latin.woff2', 'font/woff2'],
]);
for (const name of ['folder', 'receipt', 'clip', 'seal', 'star', 'ring']) {
  assetTypes.set('/assets/' + name + '.webp', 'image/webp');
}
const exportsByType = {
  docx: 'Dokumen Microsoft Word',
  pdf: 'Dokumen PDF',
  json: 'Cadangan Studio Dokumen',
};

protocol.registerSchemesAsPrivileged([{ scheme: 'rainusa', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

let window;
let lastFolder;

async function serveRenderer(request) {
  const url = new URL(request.url);
  const type = assetTypes.get(url.pathname);
  if (url.host !== 'studio' || !type) return new Response(null, { status: 404 });
  const body = await readFile(path.join(__dirname, 'renderer', url.pathname.slice(1)));
  return new Response(body, { headers: {
    'Content-Type': type.startsWith('text/') ? `${type}; charset=utf-8` : type,
    'Content-Security-Policy': "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; style-src 'self'; img-src 'self' blob:; font-src 'self'; base-uri 'none'; form-action 'none'",
  } });
}

async function exportFile(event, file) {
  if (event.sender !== window?.webContents || event.senderFrame?.url !== entry || !file || !Object.hasOwn(exportsByType, file.type)) throw new Error('Permintaan ekspor tidak valid');
  if (typeof file.name !== 'string' || !file.name || /[<>:"/\\|?*\x00-\x1f]/.test(file.name) || !file.name.endsWith(`.${file.type}`)) throw new Error('Nama file tidak valid');

  let bytes;
  if (file.type === 'docx' && file.data instanceof Uint8Array) bytes = file.data;
  else if (file.type === 'json' && typeof file.data === 'string') bytes = file.data;
  else if (file.type === 'pdf') bytes = await event.sender.printToPDF({ pageSize: 'A4', preferCSSPageSize: true, printBackground: true });
  else throw new Error('Isi file tidak valid');

  const destination = await dialog.showSaveDialog(window, {
    title: `Simpan ${exportsByType[file.type]}`,
    defaultPath: path.join(lastFolder || app.getPath('documents'), file.name),
    buttonLabel: 'Simpan',
    filters: [{ name: exportsByType[file.type], extensions: [file.type] }],
  });
  if (destination.canceled || !destination.filePath) return false;
  const destinationPath = destination.filePath.toLowerCase().endsWith(`.${file.type}`) ? destination.filePath : `${destination.filePath}.${file.type}`;
  await writeFile(destinationPath, bytes, { flag: destinationPath === destination.filePath ? 'w' : 'wx' });
  lastFolder = path.dirname(destinationPath);
  return true;
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => {
    if (window?.isMinimized()) window.restore();
    window?.focus();
  });
  app.whenReady().then(() => {
    protocol.handle('rainusa', serveRenderer);
    ipcMain.handle('rainusa:fullscreen', event => {
      if (event.sender === window?.webContents) window.setFullScreen(!window.isFullScreen());
    });
    ipcMain.handle('rainusa:export-file', exportFile);
    ipcMain.handle('rainusa:sync', (event, batch) => {
      if (event.sender !== window?.webContents || event.senderFrame?.url !== entry) throw new Error('Akses ditolak');
      return syncDocuments(path.join(app.getPath('userData'), 'connection.json'), batch);
    });
    Menu.setApplicationMenu(null);
    window = new BrowserWindow({
      title: 'Rainusa Studio Dokumen', width: 1330, height: 870,
      minWidth: 690, minHeight: 510, backgroundColor: '#f7f6f1', show: false,
      icon: path.join(__dirname, 'renderer', 'assets', 'rainusa.ico'),
      webPreferences: { preload: path.join(__dirname, 'preload.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false },
    });
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    window.webContents.on('will-navigate', event => event.preventDefault());
    window.once('ready-to-show', () => window.show());
    window.loadURL(entry);
  });
  app.on('window-all-closed', () => app.quit());
}
