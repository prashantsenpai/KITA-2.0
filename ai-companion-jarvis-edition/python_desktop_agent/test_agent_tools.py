"""Unit tests for JARVIS Python Desktop Agent safety, file management, and memory."""

from __future__ import annotations

import tempfile
import unittest
from pathlib import Path

from desktop_tools import manage_file
from memory_store import JarvisMemoryStore
from safety import classify_action_risk, resolve_safe_path, validate_url


class TestJarvisAgentSafety(unittest.TestCase):
    def test_validate_url_allows_http_https_and_normalizes_domain(self) -> None:
        ok, url = validate_url("github.com/trending")
        self.assertTrue(ok)
        self.assertEqual(url, "https://github.com/trending")

        ok_http, url_http = validate_url("http://localhost:3000")
        self.assertTrue(ok_http)
        self.assertEqual(url_http, "http://localhost:3000")

    def test_validate_url_blocks_dangerous_schemes(self) -> None:
        ok_js, _ = validate_url("javascript:alert(1)")
        self.assertFalse(ok_js)
        ok_file, _ = validate_url("file:///etc/passwd")
        self.assertFalse(ok_file)

    def test_resolve_safe_path_blocks_traversal(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            ok, resolved, _ = resolve_safe_path("notes/todo.py", allowed_roots=[root], default_root=root)
            self.assertTrue(ok)
            self.assertIsNotNone(resolved)
            self.assertTrue(str(resolved).startswith(str(root.resolve())))

            ok_escape, _, _ = resolve_safe_path("../../etc/passwd", allowed_roots=[root], default_root=root)
            self.assertFalse(ok_escape)

    def test_manage_file_create_read_list(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            res = manage_file("create", "hello.py", "print('hi marin')\n", allowed_roots=[root])
            self.assertTrue(res["ok"])
            read_res = manage_file("read", "hello.py", allowed_roots=[root])
            self.assertTrue(read_res["ok"])
            self.assertIn("print('hi marin')", read_res["content"])
            list_res = manage_file("list", ".", allowed_roots=[root])
            self.assertTrue(list_res["ok"])
            self.assertEqual(len(list_res["items"]), 1)

    def test_classify_action_risk(self) -> None:
        needs, _ = classify_action_risk("manage_file", {"action": "delete"})
        self.assertTrue(needs)
        needs_hotkey, _ = classify_action_risk("mouse_keyboard", {"action": "hotkey", "keys": ["alt", "f4"]})
        self.assertTrue(needs_hotkey)
        safe, _ = classify_action_risk("open_website", {"url": "https://example.com"})
        self.assertFalse(safe)

    def test_memory_store_deduplicates_and_logs_tasks(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            store = JarvisMemoryStore(Path(tmp) / "test.db")
            f1 = store.add_fact("User prefers Python and VS Code")
            f2 = store.add_fact("user prefers python and vs code")
            self.assertEqual(f1["id"], f2["id"])
            self.assertEqual(len(store.list_facts()), 1)

            task = store.record_task("Open GitHub", "open_website", "completed", "Opened github.com")
            self.assertEqual(task["status"], "completed")
            self.assertEqual(len(store.list_tasks()), 1)


if __name__ == "__main__":
    unittest.main()
