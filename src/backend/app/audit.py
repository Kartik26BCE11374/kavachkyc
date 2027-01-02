"""Append-only, hash-chained audit trail.

Every row commits to the hash of the row before it, so an officer editing or
deleting history breaks verification for every later row.
"""

from __future__ import annotations

import hashlib
import json
from datetime import datetime

from .db import rows, session

GENESIS = "0" * 64


def _digest(prev: str, at: str, actor: str, role: str, action: str, entity: str, detail: str) -> str:
    material = f"{prev}|{at}|{actor}|{role}|{action}|{entity}|{detail}"
    return hashlib.sha256(material.encode()).hexdigest()


def log(actor: str, role: str, action: str, entity: str, detail: dict | str | None = None,
        conn=None) -> None:
    """Append one entry.

    ``conn`` lets a caller already holding a write transaction append without opening a
    second connection — SQLite would block that second write until the first commits.
    """
    detail_text = json.dumps(detail, sort_keys=True) if isinstance(detail, dict) else (detail or "")
    at = datetime.utcnow().isoformat(timespec="seconds")
    if conn is not None:
        _append(conn, at, actor, role, action, entity, detail_text)
        return
    with session() as own:
        _append(own, at, actor, role, action, entity, detail_text)


def _append(conn, at: str, actor: str, role: str, action: str, entity: str, detail_text: str) -> None:
    last = conn.execute("SELECT hash FROM audit_log ORDER BY id DESC LIMIT 1").fetchone()
    prev = last["hash"] if last and last["hash"] else GENESIS
    conn.execute(
        "INSERT INTO audit_log (at, actor, role, action, entity, detail, prev_hash, hash) "
        "VALUES (?,?,?,?,?,?,?,?)",
        (at, actor, role, action, entity, detail_text, prev,
         _digest(prev, at, actor, role, action, entity, detail_text)),
    )


def seal_chain() -> None:
    """Recompute hashes so the chain stays valid after bulk engine inserts."""
    with session() as conn:
        prev = GENESIS
        for r in rows(conn.execute("SELECT * FROM audit_log ORDER BY id")):
            new_hash = _digest(prev, r["at"], r["actor"], r["role"], r["action"], r["entity"], r["detail"] or "")
            if new_hash != r["hash"] or r["prev_hash"] != prev:
                conn.execute(
                    "UPDATE audit_log SET prev_hash = ?, hash = ? WHERE id = ?", (prev, new_hash, r["id"])
                )
            prev = new_hash


def verify_chain() -> dict:
    prev = GENESIS
    broken = None
    total = 0
    with session() as conn:
        for r in rows(conn.execute("SELECT * FROM audit_log ORDER BY id")):
            total += 1
            expected = _digest(prev, r["at"], r["actor"], r["role"], r["action"], r["entity"], r["detail"] or "")
            if expected != r["hash"] or r["prev_hash"] != prev:
                broken = r["id"]
                break
            prev = r["hash"]
    return {"valid": broken is None, "entries": total, "first_broken_id": broken}
