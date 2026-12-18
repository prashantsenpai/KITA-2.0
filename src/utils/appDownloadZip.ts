export interface ZipTextEntry {
  path: string;
  content: string;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function crc32Bytes(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

export function createZipUint8Array(entries: ZipTextEntry[]): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const cleanPath = entry.path.replace(/^\/+/, "");
    const nameBytes = encoder.encode(cleanPath);
    const dataBytes = encoder.encode(entry.content);
    const crc = crc32Bytes(dataBytes);

    const localHeader = new Uint8Array(30);
    const lView = new DataView(localHeader.buffer);
    lView.setUint32(0, 0x04034b50, true); // Local file header signature
    lView.setUint16(4, 20, true); // Version needed
    lView.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lView.setUint16(8, 0, true); // Compression: 0 (STORE - universally supported)
    lView.setUint16(10, 0, true); // Mod time
    lView.setUint16(12, 0x5421, true); // Mod date
    lView.setUint32(14, crc, true); // CRC-32
    lView.setUint32(18, dataBytes.length, true); // Compressed size
    lView.setUint32(22, dataBytes.length, true); // Uncompressed size
    lView.setUint16(26, nameBytes.length, true); // Filename length
    lView.setUint16(28, 0, true); // Extra field length

    localParts.push(localHeader, nameBytes, dataBytes);

    const centralHeader = new Uint8Array(46);
    const cView = new DataView(centralHeader.buffer);
    cView.setUint32(0, 0x02014b50, true); // Central directory signature
    cView.setUint16(4, 20, true); // Version made by
    cView.setUint16(6, 20, true); // Version needed
    cView.setUint16(8, 0x0800, true); // UTF-8 filename flag
    cView.setUint16(10, 0, true); // Compression: 0 (STORE)
    cView.setUint16(12, 0, true); // Mod time
    cView.setUint16(14, 0x5421, true); // Mod date
    cView.setUint32(16, crc, true); // CRC-32
    cView.setUint32(20, dataBytes.length, true); // Compressed size
    cView.setUint32(24, dataBytes.length, true); // Uncompressed size
    cView.setUint16(28, nameBytes.length, true); // Filename length
    cView.setUint16(30, 0, true); // Extra length
    cView.setUint16(32, 0, true); // Comment length
    cView.setUint16(34, 0, true); // Disk start
    cView.setUint16(36, 0, true); // Internal attrs
    cView.setUint32(38, 0, true); // External attrs
    cView.setUint32(42, offset, true); // Relative offset of local header

    centralParts.push(centralHeader, nameBytes);
    offset += localHeader.length + nameBytes.length + dataBytes.length;
  }

  let centralSize = 0;
  for (const part of centralParts) centralSize += part.length;

  const eocd = new Uint8Array(22);
  const eView = new DataView(eocd.buffer);
  eView.setUint32(0, 0x06054b50, true); // End of central directory signature
  eView.setUint16(4, 0, true);
  eView.setUint16(6, 0, true);
  eView.setUint16(8, entries.length, true);
  eView.setUint16(10, entries.length, true);
  eView.setUint32(12, centralSize, true);
  eView.setUint32(16, offset, true);
  eView.setUint16(20, 0, true);

  const totalLength = offset + centralSize + eocd.length;
  const output = new Uint8Array(totalLength);
  let cursor = 0;
  for (const p of localParts) {
    output.set(p, cursor);
    cursor += p.length;
  }
  for (const p of centralParts) {
    output.set(p, cursor);
    cursor += p.length;
  }
  output.set(eocd, cursor);
  return output;
}

export function resolveDownloadTargetUrl(options?: {
  href?: string;
  customBackendUrl?: string;
}): string {
  const rawHref =
    options?.href ?? (typeof window !== "undefined" ? window.location.href : "");

  if (!rawHref) {
    return "https://ais-pre-fanaylsp2cszkn2er5uwgn-603667951743.asia-east1.run.app/?app=1";
  }

  try {
    const parsed = new URL(rawHref);
    parsed.hash = "";
    const backendParam =
      options?.customBackendUrl?.trim() || parsed.searchParams.get("backend") || "";
    parsed.search = "";
    parsed.searchParams.set("app", "1");
    if (backendParam) {
      parsed.searchParams.set("backend", backendParam);
    }
    return parsed.toString();
  } catch {
    return "https://ais-pre-fanaylsp2cszkn2er5uwgn-603667951743.asia-east1.run.app/?app=1";
  }
}

export function buildWindowsPackageEntries(appUrl: string): ZipTextEntry[] {
  const safeUrl = appUrl.replace(/["\\&|<>^]/g, "");

  return [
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
  ];
}

export function buildAndroidPackageEntries(appUrl: string): ZipTextEntry[] {
  const safeUrl = appUrl.replace(/["\\]/g, "");

  return [
    {
      path: "Kita-Marin-Android/README_BUILD_APK.md",
      content: `# Kita — Marin Kitagawa Android APK Project

This archive contains a complete, pre-configured Kotlin Android WebView + WebRTC wrapper targeting your live Kita deployment:
${safeUrl}

## Option 1: Build APK in Android Studio (2 minutes)
1. Unzip this folder and open \`Kita-Marin-Android\` in Android Studio (Ladybug or newer).
2. Let Gradle sync once.
3. Click **Build -> Build Bundle(s) / APK(s) -> Build APK(s)**.
4. Copy \`app/build/outputs/apk/debug/app-debug.apk\` to your Android phone and install!

## Option 2: Zero-Setup Instant Mobile App (No Computer Needed)
1. Open ${safeUrl} in Chrome on Android.
2. Tap **Install App** (or Chrome menu -> **Add to Home screen / Install app**).
3. To generate a standalone Play-ready APK in the cloud without Android Studio, paste ${safeUrl} into https://www.pwabuilder.com and click **Package for Stores -> Android**.
`,
    },
    {
      path: "Kita-Marin-Android/settings.gradle.kts",
      content: `pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}
rootProject.name = "KitaMarin"
include(":app")
`,
    },
    {
      path: "Kita-Marin-Android/build.gradle.kts",
      content: `plugins {
    id("com.android.application") version "8.7.3" apply false
    id("org.jetbrains.kotlin.android") version "2.0.21" apply false
}
`,
    },
    {
      path: "Kita-Marin-Android/gradle.properties",
      content: `org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
android.useAndroidX=true
kotlin.code.style=official
android.nonTransitiveRClass=true
`,
    },
    {
      path: "Kita-Marin-Android/app/build.gradle.kts",
      content: `plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.kita.marin"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.kita.marin"
        minSdk = 24
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.activity:activity-ktx:1.9.3")
}
`,
    },
    {
      path: "Kita-Marin-Android/app/proguard-rules.pro",
      content: `# Keep WebView JS interfaces if added later
`,
    },
    {
      path: "Kita-Marin-Android/app/src/main/AndroidManifest.xml",
      content: `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.CAMERA" />
    <uses-permission android:name="android.permission.RECORD_AUDIO" />
    <uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />

    <uses-feature android:name="android.hardware.camera" android:required="false" />
    <uses-feature android:name="android.hardware.microphone" android:required="false" />

    <application
        android:allowBackup="true"
        android:hardwareAccelerated="true"
        android:label="@string/app_name"
        android:supportsRtl="true"
        android:theme="@style/Theme.KitaMarin"
        android:usesCleartextTraffic="false">

        <activity
            android:name=".MainActivity"
            android:configChanges="orientation|screenSize|keyboardHidden|smallestScreenSize|screenLayout"
            android:exported="true"
            android:launchMode="singleTask">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>
`,
    },
    {
      path: "Kita-Marin-Android/app/src/main/res/values/strings.xml",
      content: `<resources>
    <string name="app_name">Kita</string>
</resources>
`,
    },
    {
      path: "Kita-Marin-Android/app/src/main/res/values/themes.xml",
      content: `<resources>
    <style name="Theme.KitaMarin" parent="Theme.AppCompat.DayNight.NoActionBar">
        <item name="android:statusBarColor">#09090D</item>
        <item name="android:navigationBarColor">#09090D</item>
        <item name="android:windowBackground">#09090D</item>
    </style>
</resources>
`,
    },
    {
      path: "Kita-Marin-Android/app/src/main/java/com/kita/marin/MainActivity.kt",
      content: `package com.kita.marin

import android.Manifest
import android.annotation.SuppressLint
import android.content.pm.PackageManager
import android.media.AudioManager
import android.os.Bundle
import android.webkit.PermissionRequest
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private var pendingWebPermissionRequest: PermissionRequest? = null

    private val requestMediaPermissions =
        registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { results ->
            val request = pendingWebPermissionRequest
            pendingWebPermissionRequest = null
            if (request != null) {
                val allGranted = results.values.all { it }
                if (allGranted) {
                    request.grant(request.resources)
                } else {
                    request.deny()
                }
            }
        }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val audioManager = getSystemService(AUDIO_SERVICE) as AudioManager
        audioManager.mode = AudioManager.MODE_IN_COMMUNICATION

        webView = WebView(this)
        setContentView(webView)

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            allowFileAccess = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            useWideViewPort = true
            loadWithOverviewMode = true
        }

        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(
                view: WebView?,
                request: WebResourceRequest?
            ): Boolean = false
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onPermissionRequest(request: PermissionRequest) {
                val needed = mutableListOf<String>()
                for (res in request.resources) {
                    when (res) {
                        PermissionRequest.RESOURCE_VIDEO_CAPTURE -> {
                            if (ContextCompat.checkSelfPermission(this@MainActivity, Manifest.permission.CAMERA)
                                != PackageManager.PERMISSION_GRANTED
                            ) {
                                needed.add(Manifest.permission.CAMERA)
                            }
                        }
                        PermissionRequest.RESOURCE_AUDIO_CAPTURE -> {
                            if (ContextCompat.checkSelfPermission(this@MainActivity, Manifest.permission.RECORD_AUDIO)
                                != PackageManager.PERMISSION_GRANTED
                            ) {
                                needed.add(Manifest.permission.RECORD_AUDIO)
                            }
                        }
                    }
                }

                runOnUiThread {
                    if (needed.isEmpty()) {
                        request.grant(request.resources)
                    } else {
                        pendingWebPermissionRequest?.deny()
                        pendingWebPermissionRequest = request
                        requestMediaPermissions.launch(needed.toTypedArray())
                    }
                }
            }
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) {
                    webView.goBack()
                } else {
                    finish()
                }
            }
        })

        webView.loadUrl("${safeUrl}")
    }

    override fun onDestroy() {
        webView.destroy()
        super.onDestroy()
    }
}
`,
    },
  ];
}

export function triggerClientZipDownload(
  platform: "windows" | "android",
  appUrl: string
): { filename: string; byteLength: number } {
  const filename =
    platform === "windows"
      ? "Kita-Marin-Windows-App.zip"
      : "Kita-Marin-Android-APK-Studio.zip";
  const entries =
    platform === "windows"
      ? buildWindowsPackageEntries(appUrl)
      : buildAndroidPackageEntries(appUrl);
  const bytes = createZipUint8Array(entries);
  const arrayBuffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(arrayBuffer).set(bytes);
  const blob = new Blob([arrayBuffer], { type: "application/zip" });
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = blobUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 8000);
  return { filename, byteLength: bytes.byteLength };
}
