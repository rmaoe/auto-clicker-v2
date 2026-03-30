const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  minimize: () => {
    ipcRenderer.send('minimize-window');
  },
  moveAndClick: (x, y) => {
    ipcRenderer.send('move-and-click', x, y);
  },
  moveMouse: (x, y) => {
    ipcRenderer.send('move-mouse', x, y);
  },
  doClick: () => {
    ipcRenderer.send('do-click');
  },
  testMouse: (x, y) => {
    ipcRenderer.send('test-mouse', x, y);
  },
  captureScreen: () => {
    return ipcRenderer.sendSync('capture-screen');
  },
  findImageOnScreen: (targetImageData) => {
    return ipcRenderer.sendSync('find-image-on-screen', targetImageData);
  }
});