const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('desk', {
  pdf: (html, options) => ipcRenderer.invoke('pdf', html, options),
  screens: () => ipcRenderer.invoke('screens'),
  pickScreen: (id) => ipcRenderer.invoke('pick-screen', id),
  brotli: (bytes) => ipcRenderer.invoke('brotli', bytes),
  menu: (on) => ipcRenderer.invoke('menu', on),
  update: (what) => ipcRenderer.invoke('update', what),
  titlebar: (color, symbol) => ipcRenderer.invoke('titlebar', color, symbol),
  // The Video Editor hands in the files of its edit and gets them back the next time. Gives true for each one that is on the disk.
  // The page must not name a place itself, so nothing of what it hands in is called.
  keep: async (files) => { const paths = Array.from(files, (f) => webUtils.getPathForFile(f)); await ipcRenderer.invoke('keep', paths); return paths.map(Boolean); },
  kept: () => ipcRenderer.invoke('kept'),
});
