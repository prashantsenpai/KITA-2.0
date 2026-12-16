import fs from "node:fs";
import path from "node:path";
import { createZipBuffer } from "./androidZip.ts";

export function buildJarvisDesktopKitZip(projectRoot: string, appUrl: string): Buffer {
  const safeUrl = appUrl.replace(/["\\&|<>^]/g, "");
  const entries: Array<{ path: string; content: string | Buffer }> = [
    {
      path: "JARVIS-Desktop-Kit/README_JARVIS_DESKTOP.md",
      content: `# AI Companion – JARVIS Edition: Python Desktop Agent & Corner Overlay

This kit gives Marin Kitagawa secure, local desktop control on your PC/Mac/Linux machine
and docks her in a small always-on-top corner window while you work or code.

## Quick Start (Python Desktop Agent + Corner Window)
1. Open a terminal inside \`python_desktop_agent/\`:
   \`\`\`bash
   pip install -r requirements.txt
   python launch_corner_companion.py "${safeUrl}"
   \`\`\`
   (On Windows, you can also edit or double-click \`Start-JARVIS-Desktop-Agent.bat\`.)
2. The Python agent listens on \`http://127.0.0.1:8765\` and opens Marin in a small
   340x480 corner window already paired with your session token!
3. Ask Marin by voice or chat to:
   - Open any website in Chrome, Edge, or Firefox ("Open GitHub in Chrome and check trending repos")
   - Create or edit files on your Desktop ("Make a Python file todo.py on my Desktop")
   - Watch your screen and explain code or terminal errors while you code!
   - Control mouse & keyboard with safety confirmation for sensitive actions.

## Quick Start (Electron Always-On-Top Overlay)
Inside \`desktop_overlay/\`:
\`\`\`bash
npm install
JARVIS_APP_URL="${safeUrl}&corner=1" npm start
\`\`\`
Press \`Ctrl+Shift+M\` anytime to toggle between Full Window and Mini Corner Mode.
`,
    },
  ];

  const includeDir = (diskDir: string, zipPrefix: string, excludeFiles: Set<string> = new Set()) => {
    if (!fs.existsSync(diskDir)) return;
    for (const name of fs.readdirSync(diskDir)) {
      if (excludeFiles.has(name) || name === "__pycache__" || name === "node_modules" || name.endsWith(".db")) {
        continue;
      }
      const full = path.join(diskDir, name);
      if (fs.statSync(full).isFile()) {
        let content: string | Buffer = fs.readFileSync(full);
        if (name === "Start-JARVIS-Desktop-Agent.bat") {
          content = `@echo off\r\nsetlocal\r\ncd /d "%~dp0"\r\npython launch_corner_companion.py "${safeUrl}"\r\npause\r\n`;
        } else if (name === "Start-JARVIS-Desktop-Agent.sh") {
          content = `#!/usr/bin/env bash\nset -euo pipefail\ncd "$(dirname "$0")"\npython3 launch_corner_companion.py "\${1:-${safeUrl}}"\n`;
        }
        entries.push({ path: `${zipPrefix}/${name}`, content });
      }
    }
  };

  includeDir(
    path.join(projectRoot, "python_desktop_agent"),
    "JARVIS-Desktop-Kit/python_desktop_agent",
    new Set([".jarvis_agent_token"])
  );
  includeDir(path.join(projectRoot, "desktop_overlay"), "JARVIS-Desktop-Kit/desktop_overlay");

  return createZipBuffer(entries);
}
