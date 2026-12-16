const { app, BrowserWindow, globalShortcut, ipcMain, screen, session } = require("electron");
const path = require("path");

const TARGET_URL = process.env.JARVIS_APP_URL || "http://localhost:3000/?app=1";

let mainWin = null;
let isCornerMode = false;

function positionCornerWindow(win) {
  const { workArea } = screen.getPrimaryDisplay();
  const width = 340;
  const height = 470;
  const margin = 16;
  win.setAlwaysOnTop(true, "floating");
  win.setMinimumSize(280, 360);
  win.setBounds({
    x: workArea.x + workArea.width - width - margin,
    y: workArea.y + workArea.height - height - margin,
    width,
    height,
  });
}

function positionFullWindow(win) {
  win.setAlwaysOnTop(false);
  win.setMinimumSize(420, 680);
  win.setSize(1200, 800);
  win.center();
}

function applyCornerMode(enabled) {
  if (!mainWin) return false;
  isCornerMode = Boolean(enabled);
  if (isCornerMode) {
    positionCornerWindow(mainWin);
  } else {
    positionFullWindow(mainWin);
  }
  return isCornerMode;
}

function createWindow() {
  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    if (permission === "media" || permission === "mediaKeySystem" || permission === "display-capture") {
      callback(true);
      return;
    }
    callback(false);
  });

  mainWin = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 280,
    minHeight: 360,
    title: "AI Companion – JARVIS Edition",
    backgroundColor: "#100d1a",
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, "preload.js"),
    },
  });

  mainWin.loadURL(TARGET_URL);
}

ipcMain.handle("toggle-corner-mode", () => applyCornerMode(!isCornerMode));
ipcMain.handle("set-corner-mode", (_e, enabled) => applyCornerMode(enabled));
ipcMain.handle("get-corner-mode", () => isCornerMode);

app.whenReady().then(() => {
  createWindow();
  globalShortcut.register("CommandOrControl+Shift+M", () => {
    applyCornerMode(!isCornerMode);
  });

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("will-quit", () => {
  globalShortcut.unregisterAll();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
