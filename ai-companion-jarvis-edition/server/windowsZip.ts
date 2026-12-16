import { createZipBuffer } from "./androidZip.ts";

export function buildWindowsAppZip(appUrl: string): Buffer {
  const safeUrl = appUrl.replace(/["\\&|<>^]/g, "");
  const sep = safeUrl.includes("?") ? "&" : "?";
  const cornerUrl = `${safeUrl}${sep}corner=1`;

  return createZipBuffer([
    {
      path: "JARVIS-Marin-Windows/README_WINDOWS.txt",
      content: `AI Companion – JARVIS Edition (Marin Kitagawa) for Windows
==========================================================

Option 1: Full Companion Window
-------------------------------
Double-click "Launch-JARVIS-Full.bat" to open Marin in a clean
desktop app window with voice, camera, screen sharing, and JARVIS controls.

Option 2: Small Desktop Corner Companion ("Small Place on Desktop")
-------------------------------------------------------------------
Double-click "Launch-JARVIS-Corner.bat" to launch Marin in a compact
340x480 window tucked in the corner of your desktop while you code or browse.

Option 3: Standalone Electron Desktop Overlay (.exe builder)
------------------------------------------------------------
Inside desktop_overlay/, run:
  npm install
  npm start        (or npm run dist for a Windows installer .exe)
Press Ctrl+Shift+M anytime to toggle Always-On-Top Corner Mode!

Live App URL:
${safeUrl}
`,
    },
    {
      path: "JARVIS-Marin-Windows/Launch-JARVIS-Full.bat",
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
      path: "JARVIS-Marin-Windows/Launch-JARVIS-Corner.bat",
      content: `@echo off
setlocal
set "CORNER_URL=${cornerUrl}"

if exist "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" (
  start "" "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" --app="%CORNER_URL%" --window-size=340,480
  exit /b 0
)
if exist "%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe" (
  start "" "%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe" --app="%CORNER_URL%" --window-size=340,480
  exit /b 0
)
if exist "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" (
  start "" "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" --app="%CORNER_URL%" --window-size=340,480
  exit /b 0
)
if exist "%LOCALAPPDATA%\\Google\\Chrome\\Application\\chrome.exe" (
  start "" "%LOCALAPPDATA%\\Google\\Chrome\\Application\\chrome.exe" --app="%CORNER_URL%" --window-size=340,480
  exit /b 0
)
start "" "%CORNER_URL%"
`,
    },
  ]);
}
