import { createZipBuffer } from "./androidZip.ts";

export function buildWindowsAppZip(appUrl: string): Buffer {
  const safeUrl = appUrl.replace(/["\\&|<>^]/g, "");

  return createZipBuffer([
    {
      path: "Kita-Marin-Windows/README_WINDOWS.txt",
      content: `Kita — Marin Kitagawa Companion for Windows
===========================================

Option 1: Instant Desktop App (No Install Needed)
-------------------------------------------------
Double-click "Launch-Kita-Windows.bat" to open Kita in a clean,
borderless Windows desktop app window with full camera & mic support.

Option 2: Pin Desktop Shortcut
------------------------------
Right-click "Create-Kita-Desktop-Shortcut.ps1" -> "Run with PowerShell"
to place a dedicated "Kita — Marin Kitagawa" icon on your Windows Desktop.

Option 3: Build Standalone .exe (Optional, Requires Node.js)
------------------------------------------------------------
Open PowerShell inside the "electron-source" folder and run:
  npm install
  npm run dist
This compiles a standalone Windows .exe inside electron-source\\dist\\.

Live App URL:
${safeUrl}
`,
    },
    {
      path: "Kita-Marin-Windows/Launch-Kita-Windows.bat",
      content: `@echo off
setlocal
set "TARGET_URL=${safeUrl}"

if exist "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" (
  start "" "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" --app="%TARGET_URL%"
  exit /b 0
)
if exist "%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe" (
  start "" "%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe" --app="%TARGET_URL%"
  exit /b 0
)
if exist "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" (
  start "" "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" --app="%TARGET_URL%"
  exit /b 0
)
if exist "%LOCALAPPDATA%\\Google\\Chrome\\Application\\chrome.exe" (
  start "" "%LOCALAPPDATA%\\Google\\Chrome\\Application\\chrome.exe" --app="%TARGET_URL%"
  exit /b 0
)

start "" "%TARGET_URL%"
`,
    },
    {
      path: "Kita-Marin-Windows/Create-Kita-Desktop-Shortcut.ps1",
      content: `$TargetUrl = "${safeUrl}"
$Candidates = @(
  "$env:ProgramFiles (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "$env:ProgramFiles\\Microsoft\\Edge\\Application\\msedge.exe",
  "$env:ProgramFiles\\Google\\Chrome\\Application\\chrome.exe",
  "$env:LOCALAPPDATA\\Google\\Chrome\\Application\\chrome.exe"
)
$Browser = $Candidates | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $Browser) {
  Write-Host "Opening Kita in your default browser..."
  Start-Process $TargetUrl
  exit
}
$Desktop = [Environment]::GetFolderPath("Desktop")
$ShortcutPath = Join-Path $Desktop "Kita - Marin Kitagawa.lnk"
$WshShell = New-Object -ComObject WScript.Shell
$Shortcut = $WshShell.CreateShortcut($ShortcutPath)
$Shortcut.TargetPath = $Browser
$Shortcut.Arguments = "--app=$TargetUrl"
$Shortcut.Description = "Kita - Marin Kitagawa 3D AI Companion"
$Shortcut.Save()
Write-Host "Shortcut created on Desktop: $ShortcutPath"
`,
    },
    {
      path: "Kita-Marin-Windows/electron-source/package.json",
      content: `{
  "name": "kita-marin-windows",
  "version": "1.0.0",
  "description": "Kita - Marin Kitagawa 3D Companion for Windows",
  "main": "main.js",
  "scripts": {
    "start": "electron .",
    "dist": "electron-builder --win nsis"
  },
  "devDependencies": {
    "electron": "^35.0.0",
    "electron-builder": "^25.1.8"
  },
  "build": {
    "appId": "com.kita.marin.windows",
    "productName": "Kita",
    "win": {
      "target": "nsis"
    }
  }
}
`,
    },
    {
      path: "Kita-Marin-Windows/electron-source/preload.js",
      content: `const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("kitaDesktop", {
  setCompactMode: (compact) => ipcRenderer.invoke("kita:set-compact", Boolean(compact)),
});
`,
    },
    {
      path: "Kita-Marin-Windows/electron-source/main.js",
      content: `const { app, BrowserWindow, desktopCapturer, ipcMain, screen, session } = require("electron");
const path = require("path");

const TARGET_URL = "${safeUrl}";
let mainWin = null;
let fullBounds = { width: 1180, height: 780 };

function createWindow() {
  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    if (permission === "media" || permission === "mediaKeySystem" || permission === "display-capture") {
      callback(true);
      return;
    }
    callback(false);
  });

  if (typeof session.defaultSession.setDisplayMediaRequestHandler === "function") {
    session.defaultSession.setDisplayMediaRequestHandler(async (_request, callback) => {
      try {
        const sources = await desktopCapturer.getSources({ types: ["screen", "window"] });
        callback({ video: sources[0] });
      } catch {
        callback({});
      }
    });
  }

  mainWin = new BrowserWindow({
    width: 1180,
    height: 780,
    minWidth: 320,
    minHeight: 420,
    title: "Kita — Marin Kitagawa",
    backgroundColor: "#09090d",
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWin.loadURL(TARGET_URL);
}

ipcMain.handle("kita:set-compact", (_event, compact) => {
  if (!mainWin || mainWin.isDestroyed()) return false;
  const workArea = screen.getPrimaryDisplay().workArea;
  if (compact) {
    fullBounds = mainWin.getBounds();
    const w = 340;
    const h = 470;
    mainWin.setAlwaysOnTop(true, "floating");
    mainWin.setBounds({
      x: Math.max(workArea.x + 12, workArea.x + workArea.width - w - 18),
      y: Math.max(workArea.y + 12, workArea.y + workArea.height - h - 18),
      width: w,
      height: h,
    });
  } else {
    mainWin.setAlwaysOnTop(false);
    mainWin.setBounds({
      x: fullBounds.x ?? workArea.x + Math.round((workArea.width - 1180) / 2),
      y: fullBounds.y ?? workArea.y + Math.round((workArea.height - 780) / 2),
      width: Math.max(920, fullBounds.width || 1180),
      height: Math.max(660, fullBounds.height || 780),
    });
  }
  return true;
});

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
`,
    },
  ]);
}
