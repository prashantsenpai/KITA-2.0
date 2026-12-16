"""Desktop, browser, file, mouse/keyboard, and screen capture tools for JARVIS Agent."""

from __future__ import annotations

import base64
import io
import os
import platform
import shutil
import subprocess
import webbrowser
from pathlib import Path
from typing import Any

from safety import get_default_allowed_roots, resolve_safe_path, validate_url


def _optional_import(module_name: str) -> Any:
    try:
        return __import__(module_name)
    except Exception:
        return None


def detect_capabilities() -> dict[str, Any]:
    pyautogui = _optional_import("pyautogui")
    mss = _optional_import("mss")
    pyperclip = _optional_import("pyperclip")
    playwright = _optional_import("playwright")
    pil = _optional_import("PIL")
    return {
        "platform": platform.system(),
        "desktopPath": str(Path.home() / "Desktop"),
        "mouseKeyboard": bool(pyautogui),
        "screenCapture": bool(mss or pil),
        "clipboard": bool(pyperclip),
        "playwrightBrowser": bool(playwright),
        "browserOpen": True,
        "fileManagement": True,
    }


def _find_browser_executable(browser: str) -> str | None:
    choice = (browser or "default").strip().lower()
    if choice in ("", "default", "system"):
        return None

    system = platform.system().lower()
    candidates: dict[str, list[str]] = {
        "chrome": [
            "google-chrome",
            "chromium",
            "chromium-browser",
            r"C:\Program Files\Google\Chrome\Application\chrome.exe",
            r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
            os.path.expandvars(r"%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe"),
            "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        ],
        "edge": [
            "msedge",
            "microsoft-edge",
            r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
            r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
            "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
        ],
        "firefox": [
            "firefox",
            r"C:\Program Files\Mozilla Firefox\firefox.exe",
            r"C:\Program Files (x86)\Mozilla Firefox\firefox.exe",
            "/Applications/Firefox.app/Contents/MacOS/firefox",
        ],
        "brave": [
            "brave-browser",
            "brave",
            r"C:\Program Files\BraveSoftware\Brave-Browser\Application\brave.exe",
            "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
        ],
    }

    for key, paths in candidates.items():
        if key in choice:
            for p in paths:
                if os.path.isabs(p) and os.path.exists(p):
                    return p
                found = shutil.which(p)
                if found:
                    return found
            if system == "darwin" and os.path.exists(paths[-1]):
                return paths[-1]
    return None


def open_website(url: str, browser: str = "default") -> dict[str, Any]:
    ok, normalized_or_err = validate_url(url)
    if not ok:
        return {"ok": False, "error": normalized_or_err}

    target_url = normalized_or_err
    exe = _find_browser_executable(browser)

    try:
        if exe:
            subprocess.Popen([exe, target_url], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            used_browser = os.path.basename(exe)
        else:
            webbrowser.open_new_tab(target_url)
            used_browser = "default browser"
        return {
            "ok": True,
            "url": target_url,
            "browser": used_browser,
            "summary": f"Opened {target_url} in {used_browser}.",
        }
    except Exception as exc:
        return {"ok": False, "error": f"Failed to open browser: {exc}"}


def run_browser_task(
    url: str,
    browser: str = "default",
    search_query: str = "",
    selector_to_click: str = "",
    extract_summary: bool = False,
) -> dict[str, Any]:
    """
    Use Playwright when available for interactive browser automation (open, search, click, read text).
    Falls back cleanly to opening the URL in the user's preferred browser.
    """
    ok, normalized_or_err = validate_url(url)
    if not ok:
        return {"ok": False, "error": normalized_or_err}

    target_url = normalized_or_err

    if not search_query and not selector_to_click and not extract_summary:
        return open_website(target_url, browser=browser)

    try:
        from playwright.sync_api import sync_playwright  # type: ignore
    except Exception:
        opened = open_website(target_url, browser=browser)
        if opened.get("ok"):
            opened["note"] = "Playwright is not installed; opened URL directly in your browser."
        return opened

    try:
        with sync_playwright() as p:
            channel = "msedge" if "edge" in (browser or "").lower() else "chrome" if "chrome" in (browser or "").lower() else None
            launch_kwargs: dict[str, Any] = {"headless": False}
            if channel:
                launch_kwargs["channel"] = channel
            try:
                browser_inst = p.chromium.launch(**launch_kwargs)
            except Exception:
                browser_inst = p.chromium.launch(headless=False)

            page = browser_inst.new_page()
            page.goto(target_url, wait_until="domcontentloaded", timeout=20000)

            if search_query:
                search_box = page.locator("input[type='search'], input[name='q'], input[name='search_query'], textarea[name='q']").first
                if search_box.count() > 0:
                    search_box.fill(search_query)
                    search_box.press("Enter")
                    page.wait_for_load_state("domcontentloaded", timeout=10000)

            if selector_to_click:
                target = page.locator(selector_to_click).first
                if target.count() > 0:
                    target.click(timeout=5000)

            title = page.title()
            snippet = ""
            if extract_summary:
                snippet = page.inner_text("body")[:2000]

            return {
                "ok": True,
                "url": page.url,
                "title": title,
                "extractedText": snippet,
                "summary": f"Automated browser task on {page.url} ({title}).",
            }
    except Exception as exc:
        opened = open_website(target_url, browser=browser)
        opened["automationNote"] = f"Fallback open after Playwright error: {exc}"
        return opened


def manage_file(
    action: str,
    file_path: str,
    content: str = "",
    allowed_roots: list[Path] | None = None,
) -> dict[str, Any]:
    roots = allowed_roots or get_default_allowed_roots()
    ok, resolved, err = resolve_safe_path(file_path, allowed_roots=roots)
    if not ok or resolved is None:
        return {"ok": False, "error": err}

    act = (action or "read").strip().lower()
    try:
        if act in ("create", "write"):
            resolved.parent.mkdir(parents=True, exist_ok=True)
            resolved.write_text(content, encoding="utf-8")
            return {
                "ok": True,
                "path": str(resolved),
                "bytes": len(content.encode("utf-8")),
                "summary": f"Saved file {resolved}.",
            }
        if act == "append":
            resolved.parent.mkdir(parents=True, exist_ok=True)
            with resolved.open("a", encoding="utf-8") as fh:
                fh.write(content)
            return {
                "ok": True,
                "path": str(resolved),
                "summary": f"Appended to {resolved}.",
            }
        if act == "read":
            if not resolved.exists():
                return {"ok": False, "error": f"File not found: {resolved}"}
            if resolved.is_dir():
                entries = sorted(p.name for p in resolved.iterdir())[:100]
                return {"ok": True, "path": str(resolved), "isDir": True, "entries": entries}
            text = resolved.read_text(encoding="utf-8", errors="replace")[:32000]
            return {
                "ok": True,
                "path": str(resolved),
                "content": text,
                "summary": f"Read {resolved} ({len(text)} chars).",
            }
        if act == "list":
            target_dir = resolved if resolved.is_dir() else resolved.parent
            if not target_dir.exists():
                return {"ok": False, "error": f"Directory not found: {target_dir}"}
            items = [
                {
                    "name": entry.name,
                    "isDir": entry.is_dir(),
                    "size": entry.stat().st_size if entry.is_file() else 0,
                }
                for entry in sorted(target_dir.iterdir(), key=lambda p: (not p.is_dir(), p.name.lower()))[:120]
            ]
            return {
                "ok": True,
                "path": str(target_dir),
                "items": items,
                "summary": f"Listed {len(items)} items in {target_dir}.",
            }
        if act == "delete":
            if not resolved.exists():
                return {"ok": False, "error": f"File not found: {resolved}"}
            if resolved.is_dir():
                return {"ok": False, "error": "Deleting directories is disabled for safety."}
            resolved.unlink()
            return {"ok": True, "path": str(resolved), "summary": f"Deleted {resolved}."}
        return {"ok": False, "error": f"Unsupported file action: {act}"}
    except Exception as exc:
        return {"ok": False, "error": f"File operation failed: {exc}"}


def mouse_keyboard_action(action: str, params: dict[str, Any] | None = None) -> dict[str, Any]:
    params = params or {}
    pyautogui = _optional_import("pyautogui")
    if not pyautogui:
        return {
            "ok": False,
            "error": "pyautogui is not installed. Run: pip install -r requirements.txt",
        }

    pyautogui.FAILSAFE = True
    pyautogui.PAUSE = 0.08
    act = (action or "").strip().lower()

    try:
        if act == "move":
            x, y = int(params.get("x", 0)), int(params.get("y", 0))
            pyautogui.moveTo(x, y, duration=float(params.get("duration", 0.25)))
            return {"ok": True, "summary": f"Moved mouse to ({x}, {y})."}
        if act == "click":
            x, y = params.get("x"), params.get("y")
            button = str(params.get("button", "left"))
            if x is not None and y is not None:
                pyautogui.click(int(x), int(y), button=button)
                return {"ok": True, "summary": f"Clicked {button} at ({int(x)}, {int(y)})."}
            pyautogui.click(button=button)
            return {"ok": True, "summary": f"Clicked {button} at current cursor."}
        if act == "double_click":
            x, y = params.get("x"), params.get("y")
            if x is not None and y is not None:
                pyautogui.doubleClick(int(x), int(y))
            else:
                pyautogui.doubleClick()
            return {"ok": True, "summary": "Double-clicked."}
        if act == "scroll":
            clicks = int(params.get("amount", -300))
            pyautogui.scroll(clicks)
            return {"ok": True, "summary": f"Scrolled {clicks} units."}
        if act == "type_text":
            text = str(params.get("text", ""))
            pyautogui.write(text, interval=float(params.get("interval", 0.015)))
            return {"ok": True, "summary": f"Typed {len(text)} characters."}
        if act == "press_key":
            key = str(params.get("key", "enter"))
            pyautogui.press(key)
            return {"ok": True, "summary": f"Pressed key '{key}'."}
        if act == "hotkey":
            keys = params.get("keys")
            if isinstance(keys, str):
                keys = [k.strip() for k in keys.split("+") if k.strip()]
            if not isinstance(keys, list) or not keys:
                return {"ok": False, "error": "Hotkey requires a non-empty list of keys."}
            pyautogui.hotkey(*[str(k).lower() for k in keys])
            return {"ok": True, "summary": f"Pressed hotkey {'+'.join(str(k) for k in keys)}."}
        return {"ok": False, "error": f"Unknown mouse/keyboard action '{act}'."}
    except Exception as exc:
        return {"ok": False, "error": f"Automation error: {exc}"}


def capture_screen_base64() -> dict[str, Any]:
    """Capture primary desktop monitor as base64 JPEG for Gemini vision / code inspection."""
    mss = _optional_import("mss")
    pil_image = None
    try:
        from PIL import Image  # type: ignore
        pil_image = Image
    except Exception:
        pil_image = None

    if mss and pil_image:
        try:
            with mss.mss() as sct:
                monitor = sct.monitors[1] if len(sct.monitors) > 1 else sct.monitors[0]
                raw = sct.grab(monitor)
                img = pil_image.frombytes("RGB", raw.size, raw.bgra, "raw", "BGRX")
                img.thumbnail((1440, 900))
                buf = io.BytesIO()
                img.save(buf, format="JPEG", quality=78)
                b64 = base64.b64encode(buf.getvalue()).decode("ascii")
                return {
                    "ok": True,
                    "imageBase64": b64,
                    "mimeType": "image/jpeg",
                    "width": img.width,
                    "height": img.height,
                }
        except Exception as exc:
            return {"ok": False, "error": f"Screen capture failed: {exc}"}

    try:
        from PIL import ImageGrab  # type: ignore

        img = ImageGrab.grab()
        img.thumbnail((1440, 900))
        buf = io.BytesIO()
        img.save(buf, format="JPEG", quality=78)
        b64 = base64.b64encode(buf.getvalue()).decode("ascii")
        return {
            "ok": True,
            "imageBase64": b64,
            "mimeType": "image/jpeg",
            "width": img.width,
            "height": img.height,
        }
    except Exception as exc:
        return {
            "ok": False,
            "error": f"Screen capture requires 'mss' and 'pillow' ({exc}).",
        }


def read_clipboard() -> dict[str, Any]:
    pyperclip = _optional_import("pyperclip")
    if not pyperclip:
        return {"ok": False, "error": "pyperclip is not installed."}
    try:
        text = pyperclip.paste()
        return {"ok": True, "text": text[:16000]}
    except Exception as exc:
        return {"ok": False, "error": f"Clipboard read failed: {exc}"}
