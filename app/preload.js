// Digi Cam app: what the page may ask the main process for.
// osHost.cacheFile / startDrag have the same names as in gf.os, so photobooth.js' playback drag works unchanged.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('osHost', {
  cacheFile: (name, buf) => ipcRenderer.invoke('cache-file', name, buf),
  startDrag: (file, posterDataUrl) => ipcRenderer.send('start-drag', file, posterDataUrl),
});
contextBridge.exposeInMainWorld('dcHost', {
  platform: process.platform,
  close: () => ipcRenderer.send('dc:close'),
  minimize: () => ipcRenderer.send('dc:minimize'),
  ignore: on => ipcRenderer.send('dc:ignore', on),
  dragStart: (x, y) => ipcRenderer.send('dc:drag-start', x, y),
  dragMove: (x, y) => ipcRenderer.send('dc:drag-move', x, y),
  dragEnd: () => ipcRenderer.send('dc:drag-end'),
  save: (name, buf) => ipcRenderer.invoke('dc:save', name, buf),
  del: name => ipcRenderer.invoke('dc:delete', name),
  openFolder: name => ipcRenderer.invoke('dc:open-folder', name),
  requestMedia: kind => ipcRenderer.invoke('dc:request-media', kind),
  openPrivacy: () => ipcRenderer.send('dc:open-privacy'),
  getSettings: () => ipcRenderer.invoke('dc:get-settings'),
  setMaxSize: on => ipcRenderer.invoke('dc:set-max-size', on),
  chooseSaveDir: () => ipcRenderer.invoke('dc:choose-save-dir'),
  resetSaveDir: () => ipcRenderer.invoke('dc:reset-save-dir'),
  onFlushRec: cb => ipcRenderer.on('dc:flush-rec', cb),
  flushDone: () => ipcRenderer.send('dc:flush-done'),
});
