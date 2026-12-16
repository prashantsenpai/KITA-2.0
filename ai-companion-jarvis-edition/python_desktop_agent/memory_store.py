"""SQLite persistent memory store for AI Companion - JARVIS Edition."""

from __future__ import annotations

import json
import sqlite3
import time
from pathlib import Path
from typing import Any


class JarvisMemoryStore:
    def __init__(self, db_path: str | Path | None = None) -> None:
        base_dir = Path(__file__).resolve().parent
        self.db_path = Path(db_path) if db_path else base_dir / "jarvis_memory.db"
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._init_db()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(str(self.db_path))
        conn.row_factory = sqlite3.Row
        return conn

    def _init_db(self) -> None:
        with self._connect() as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS memory_facts (
                    id TEXT PRIMARY KEY,
                    fact TEXT NOT NULL UNIQUE,
                    category TEXT DEFAULT 'general',
                    created_at TEXT NOT NULL
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS task_history (
                    id TEXT PRIMARY KEY,
                    goal TEXT NOT NULL,
                    action_type TEXT NOT NULL,
                    status TEXT NOT NULL,
                    summary TEXT NOT NULL,
                    details_json TEXT,
                    created_at INTEGER NOT NULL
                )
                """
            )

    def list_facts(self, limit: int = 50) -> list[dict[str, Any]]:
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT id, fact, category, created_at FROM memory_facts ORDER BY created_at DESC LIMIT ?",
                (limit,),
            ).fetchall()
            return [dict(row) for row in rows]

    def add_fact(self, fact: str, category: str = "general") -> dict[str, Any]:
        clean = fact.strip()
        if not clean:
            raise ValueError("Memory fact cannot be empty.")
        fact_id = f"mem-{int(time.time() * 1000)}"
        created_at = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
        with self._connect() as conn:
            existing = conn.execute(
                "SELECT id, fact, category, created_at FROM memory_facts WHERE LOWER(fact) = LOWER(?)",
                (clean,),
            ).fetchone()
            if existing:
                return dict(existing)
            conn.execute(
                "INSERT INTO memory_facts (id, fact, category, created_at) VALUES (?, ?, ?, ?)",
                (fact_id, clean, category, created_at),
            )
        return {"id": fact_id, "fact": clean, "category": category, "created_at": created_at}

    def delete_fact(self, fact_id: str) -> bool:
        with self._connect() as conn:
            cur = conn.execute("DELETE FROM memory_facts WHERE id = ?", (fact_id,))
            return cur.rowcount > 0

    def record_task(
        self,
        goal: str,
        action_type: str,
        status: str,
        summary: str,
        details: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        task_id = f"task-{int(time.time() * 1000)}"
        ts = int(time.time() * 1000)
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO task_history (id, goal, action_type, status, summary, details_json, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (task_id, goal, action_type, status, summary, json.dumps(details or {}), ts),
            )
        return {
            "id": task_id,
            "goal": goal,
            "action_type": action_type,
            "status": status,
            "summary": summary,
            "details": details or {},
            "created_at": ts,
        }

    def list_tasks(self, limit: int = 30) -> list[dict[str, Any]]:
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT id, goal, action_type, status, summary, details_json, created_at FROM task_history ORDER BY created_at DESC LIMIT ?",
                (limit,),
            ).fetchall()
            out = []
            for row in rows:
                item = dict(row)
                raw_json = item.pop("details_json", "{}")
                try:
                    item["details"] = json.loads(raw_json or "{}")
                except Exception:
                    item["details"] = {}
                out.append(item)
            return out
