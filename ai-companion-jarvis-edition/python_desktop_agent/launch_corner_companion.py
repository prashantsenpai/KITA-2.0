"""
Launches the local JARVIS Python Desktop Agent AND opens Marin in a small
always-on-top corner desktop window ("small place in the desktop") while you work.
"""

from __future__ import annotations

import os
import subprocess
import sys
import threading
import time
from urllib.parse import quote

from agent_server import AGENT_TOKEN, HOST, PORT, main as run_agent_server


def open_corner_window(app_url: str) -> None:
    sep = "&" if "?" in app_url else "?"
    corner_url = f"{app_url}{sep}app=1&corner=1&agentUrl={quote(f'http://{HOST}:{PORT}')}&agentToken={quote(AGENT_TOKEN)}"

    try:
        import webview  # type: ignore

        window = webview.create_window(
            "AI Companion – JARVIS Edition",
            corner_url,
            width=340,
            height=480,
            resizable=True,
            on_top=True,
        )
        webview.start()
        return
    except Exception:
        pass

    # Fallback: launch Edge or Chrome in compact --app window mode
    candidates = [
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        os.path.expandvars(r"%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe"),
        "google-chrome",
        "chromium",
    ]
    for browser in candidates:
        if os.path.exists(browser) or (not os.path.isabs(browser)):
            try:
                subprocess.Popen(
                    [
                        browser,
                        f"--app={corner_url}",
                        "--window-size=340,480",
                    ],
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                )
                return
            except Exception:
                continue

    print(f"Open this Corner Companion URL in your browser:\n{corner_url}")


def main() -> None:
    default_url = os.environ.get("JARVIS_APP_URL", "http://localhost:3000")
    app_url = sys.argv[1] if len(sys.argv) > 1 else default_url

    agent_thread = threading.Thread(target=run_agent_server, daemon=True)
    agent_thread.start()
    time.sleep(0.6)
    open_corner_window(app_url)

    # Keep daemon alive if browser fallback returned immediately
    try:
        while agent_thread.is_alive():
            time.sleep(1.0)
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
