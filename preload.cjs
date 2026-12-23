const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desk', {
  pdf: (html, options) => ipcRenderer.invoke('pdf', html, options),
  screens: () => ipcRenderer.invoke('screens'),
  pickScreen: (id) => ipcRenderer.invoke('pick-screen', id),
  brotli: (bytes) => ipcRenderer.invoke('brotli', bytes),
  menu: (on) => ipcRenderer.invoke('menu', on),
  titlebar: (color, symbol) => ipcRenderer.invoke('titlebar', color, symbol),
});
