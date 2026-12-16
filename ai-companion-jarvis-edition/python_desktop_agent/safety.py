"""Safety validation and path confinement helpers for JARVIS Desktop Agent."""

from __future__ import annotations

import os
from pathlib import Path
from typing import Iterable, Tuple
from urllib.parse import urlparse

ALLOWED_URL_SCHEMES = {"http", "https"}

BLOCKED_SYSTEM_PREFIXES = (
    "/etc",
    "/bin",
    "/sbin",
    "/usr/bin",
    "/usr/sbin",
    "/System",
    "/Library",
    "C:\\Windows",
    "C:\\Program Files",
    "C:\\Program Files (x86)",
)

HIGH_RISK_ACTIONS = {
    "delete_file",
    "run_command",
    "hotkey_system",
}

SENSITIVE_HOTKEYS = {
    "alt+f4",
    "ctrl+alt+del",
    "ctrl+alt+delete",
    "win+l",
    "cmd+q",
    "super+q",
}


def validate_url(raw_url: str) -> Tuple[bool, str]:
    """Ensure a URL is a valid http/https address before opening a browser."""
    cleaned = (raw_url or "").strip()
    if not cleaned:
        return False, "URL cannot be empty."

    if "://" not in cleaned and "." in cleaned and not cleaned.startswith("/"):
        cleaned = f"https://{cleaned}"

    try:
        parsed = urlparse(cleaned)
    except Exception:
        return False, "Malformed URL."

    if parsed.scheme.lower() not in ALLOWED_URL_SCHEMES:
        return False, f"Blocked URL scheme '{parsed.scheme}'. Only http and https are allowed."

    if not parsed.netloc:
        return False, "URL must include a valid domain or host."

    return True, cleaned


def get_default_allowed_roots() -> list[Path]:
    """Return safe user directories (Desktop, Documents, Downloads, and Agent workspace)."""
    home = Path.home()
    roots = [
        home / "Desktop",
        home / "Documents",
        home / "Downloads",
        Path.cwd(),
    ]
    unique: list[Path] = []
    for r in roots:
        resolved = r.resolve()
        if resolved not in unique:
            unique.append(resolved)
    return unique


def resolve_safe_path(
    target_path: str,
    allowed_roots: Iterable[Path] | None = None,
    default_root: Path | None = None,
) -> Tuple[bool, Path | None, str]:
    """
    Resolve a user-supplied path and verify it stays inside allowed user roots
    and never touches sensitive OS directories.
    """
    raw = (target_path or "").strip()
    if not raw:
        return False, None, "File path cannot be empty."

    roots = [Path(r).resolve() for r in (allowed_roots or get_default_allowed_roots())]
    base = (default_root or roots[0]).resolve()

    # Expand ~ or shortcut prefixes like Desktop/...
    expanded = os.path.expanduser(raw)
    candidate = Path(expanded)
    if not candidate.is_absolute():
        lower = raw.replace("\\", "/").lower()
        home = Path.home().resolve()
        if lower.startswith("desktop/"):
            candidate = home / "Desktop" / raw[8:]
        elif lower.startswith("documents/"):
            candidate = home / "Documents" / raw[10:]
        elif lower.startswith("downloads/"):
            candidate = home / "Downloads" / raw[10:]
        else:
            candidate = base / candidate

    try:
        resolved = candidate.resolve()
    except Exception as exc:
        return False, None, f"Invalid file path: {exc}"

    resolved_str = str(resolved)
    for blocked in BLOCKED_SYSTEM_PREFIXES:
        if resolved_str.lower().startswith(blocked.lower()):
            return False, None, f"Access to system path '{blocked}' is blocked."

    for root in roots:
        root_str = str(root)
        if resolved == root or resolved_str.startswith(root_str + os.sep):
            return True, resolved, ""

    return False, None, (
        f"Path '{resolved}' is outside permitted folders "
        f"({', '.join(str(r) for r in roots)})."
    )


def classify_action_risk(action_type: str, params: dict | None = None) -> Tuple[bool, str]:
    """Return (requires_confirmation, reason) for a requested desktop action."""
    params = params or {}
    kind = (action_type or "").strip().lower()

    if kind in HIGH_RISK_ACTIONS:
        return True, f"Action '{kind}' modifies system state and requires your confirmation."

    if kind == "mouse_keyboard":
        sub = str(params.get("action", "")).lower()
        keys = "+".join(str(k).lower() for k in params.get("keys", [])) if isinstance(params.get("keys"), list) else str(params.get("hotkey", "")).lower()
        if sub == "hotkey" and keys in SENSITIVE_HOTKEYS:
            return True, f"Hotkey '{keys}' can close or lock applications and requires confirmation."

    if kind == "manage_file":
        sub = str(params.get("action", "")).lower()
        if sub == "delete":
            return True, "Deleting a file requires your confirmation."

    return False, ""
