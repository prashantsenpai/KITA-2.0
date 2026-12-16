"""Local loopback HTTP bridge for AI Companion - JARVIS Edition."""

from __future__ import annotations

import json
import os
import secrets
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

from desktop_tools import (
    capture_screen_base64,
    detect_capabilities,
    manage_file,
    mouse_keyboard_action,
    open_website,
    read_clipboard,
    run_browser_task,
)
from memory_store import JarvisMemoryStore
from safety import classify_action_risk

HOST = "127.0.0.1"
PORT = int(os.environ.get("JARVIS_AGENT_PORT", "8765"))

TOKEN_PATH = Path(__file__).resolve().parent / ".jarvis_agent_token"


def get_or_create_token() -> str:
    env_token = os.environ.get("JARVIS_AGENT_TOKEN", "").strip()
    if env_token:
        return env_token
    if TOKEN_PATH.exists():
        existing = TOKEN_PATH.read_text(encoding="utf-8").strip()
        if existing:
            return existing
    token = secrets.token_urlsafe(24)
    TOKEN_PATH.write_text(token, encoding="utf-8")
    return token


AGENT_TOKEN = get_or_create_token()
MEMORY_STORE = JarvisMemoryStore()


class JarvisAgentHandler(BaseHTTPRequestHandler):
    server_version = "JarvisDesktopAgent/1.0"

    def _send_cors_headers(self) -> None:
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, X-Jarvis-Token")

    def _send_json(self, status: int, payload: dict[str, Any]) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self._send_cors_headers()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _read_json(self) -> dict[str, Any]:
        length = int(self.headers.get("Content-Length", "0") or "0")
        if length <= 0:
            return {}
        raw = self.rfile.read(min(length, 4 * 1024 * 1024))
        return json.loads(raw.decode("utf-8"))

    def _is_authorized(self) -> bool:
        token = (self.headers.get("X-Jarvis-Token") or "").strip()
        return secrets.compare_digest(token, AGENT_TOKEN)

    def log_message(self, format: str, *args: Any) -> None:  # noqa: A003
        # Keep console output clean
        return

    def do_OPTIONS(self) -> None:  # noqa: N802
        self.send_response(HTTPStatus.NO_CONTENT)
        self._send_cors_headers()
        self.end_headers()

    def do_GET(self) -> None:  # noqa: N802
        parsed = urlparse(self.path)
        if parsed.path == "/health":
            self._send_json(
                HTTPStatus.OK,
                {
                    "ok": True,
                    "name": "AI Companion - JARVIS Desktop Agent",
                    "capabilities": detect_capabilities(),
                    "requiresToken": True,
                },
            )
            return

        if not self._is_authorized():
            self._send_json(HTTPStatus.UNAUTHORIZED, {"ok": False, "error": "Invalid or missing X-Jarvis-Token."})
            return

        if parsed.path == "/memory":
            self._send_json(
                HTTPStatus.OK,
                {
                    "ok": True,
                    "facts": MEMORY_STORE.list_facts(),
                    "tasks": MEMORY_STORE.list_tasks(),
                },
            )
            return

        if parsed.path == "/screen":
            self._send_json(HTTPStatus.OK, capture_screen_base64())
            return

        if parsed.path == "/clipboard":
            self._send_json(HTTPStatus.OK, read_clipboard())
            return

        self._send_json(HTTPStatus.NOT_FOUND, {"ok": False, "error": "Route not found."})

    def do_POST(self) -> None:  # noqa: N802
        if not self._is_authorized():
            self._send_json(HTTPStatus.UNAUTHORIZED, {"ok": False, "error": "Invalid or missing X-Jarvis-Token."})
            return

        parsed = urlparse(self.path)
        try:
            body = self._read_json()
        except Exception:
            self._send_json(HTTPStatus.BAD_REQUEST, {"ok": False, "error": "Invalid JSON body."})
            return

        if parsed.path == "/memory/fact":
            fact = str(body.get("fact", ""))
            category = str(body.get("category", "general"))
            try:
                saved = MEMORY_STORE.add_fact(fact, category=category)
                self._send_json(HTTPStatus.OK, {"ok": True, "fact": saved})
            except ValueError as exc:
                self._send_json(HTTPStatus.BAD_REQUEST, {"ok": False, "error": str(exc)})
            return

        if parsed.path == "/execute":
            action_type = str(body.get("actionType", "")).strip()
            params = body.get("params") if isinstance(body.get("params"), dict) else {}
            confirmed = bool(body.get("confirmed", False))
            goal = str(body.get("goal", action_type))

            needs_confirm, reason = classify_action_risk(action_type, params)
            if needs_confirm and not confirmed:
                self._send_json(
                    HTTPStatus.OK,
                    {
                        "ok": False,
                        "requiresConfirmation": True,
                        "reason": reason,
                        "actionType": action_type,
                        "params": params,
                    },
                )
                return

            result: dict[str, Any]
            if action_type == "open_website":
                result = open_website(
                    str(params.get("url", "")),
                    browser=str(params.get("browser", "default")),
                )
            elif action_type == "browser_task":
                result = run_browser_task(
                    url=str(params.get("url", "")),
                    browser=str(params.get("browser", "default")),
                    search_query=str(params.get("searchQuery", "")),
                    selector_to_click=str(params.get("selector", "")),
                    extract_summary=bool(params.get("extractSummary", False)),
                )
            elif action_type == "manage_file":
                result = manage_file(
                    action=str(params.get("action", "read")),
                    file_path=str(params.get("filePath", "")),
                    content=str(params.get("content", "")),
                )
            elif action_type == "mouse_keyboard":
                result = mouse_keyboard_action(
                    action=str(params.get("action", "")),
                    params=params,
                )
            elif action_type == "capture_screen":
                result = capture_screen_base64()
            elif action_type == "read_clipboard":
                result = read_clipboard()
            else:
                result = {"ok": False, "error": f"Unknown actionType '{action_type}'."}

            MEMORY_STORE.record_task(
                goal=goal,
                action_type=action_type,
                status="completed" if result.get("ok") else "failed",
                summary=str(result.get("summary") or result.get("error") or action_type),
                details={"params": params},
            )
            self._send_json(HTTPStatus.OK, result)
            return

        self._send_json(HTTPStatus.NOT_FOUND, {"ok": False, "error": "Route not found."})


def main() -> None:
    server = ThreadingHTTPServer((HOST, PORT), JarvisAgentHandler)
    print("============================================================")
    print("AI Companion - JARVIS Desktop Agent (Loopback Only)")
    print(f"Listening on: http://{HOST}:{PORT}")
    print(f"Pairing Token: {AGENT_TOKEN}")
    print("Paste this pairing token in Settings -> JARVIS Desktop Agent.")
    print("Press Ctrl+C to stop.")
    print("============================================================")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopping JARVIS Desktop Agent...")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
