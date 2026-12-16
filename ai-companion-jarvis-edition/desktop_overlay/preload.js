const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("jarvisDesktopOverlay", {
  toggleCornerMode: () => ipcRenderer.invoke("toggle-corner-mode"),
  setCornerMode: (enabled) => ipcRenderer.invoke("set-corner-mode", Boolean(enabled)),
  getCornerMode: () => ipcRenderer.invoke("get-corner-mode"),
});
