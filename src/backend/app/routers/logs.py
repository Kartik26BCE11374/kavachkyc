from __future__ import annotations

import json
from datetime import datetime

from fastapi import APIRouter, Depends, Query

from .. import audit, security
from ..db import rows, session
from ..deps import admin_only, session_user

router = APIRouter(prefix="/api", tags=["logs"])


def _officer_emails(conn, bank_id: int) -> set[str]:
    return {r["email"] for r in rows(conn.execute("SELECT email FROM officers WHERE bank_id = ?", (bank_id,)))}


@router.get("/logs")
def logs(
    limit: int = Query(150, le=500),
    source: str = "all",
    q: str | None = None,
    user: dict = Depends(session_user),
):
    with session() as conn:
        bank_code = user.get("bank_code")
        officers = _officer_emails(conn, user["bank_id"]) if user["role"] == "bank" else set()
        audit_rows = rows(conn.execute("SELECT * FROM audit_log ORDER BY id DESC LIMIT 400"))
        sec_rows = rows(conn.execute("SELECT * FROM security_events ORDER BY id DESC LIMIT 400"))
        ing_rows = rows(conn.execute("SELECT * FROM ingest_events ORDER BY id DESC LIMIT 400"))

    entries: list[dict] = []
    for r in audit_rows:
        entries.append(
            {
                "key": f"audit-{r['id']}",
                "at": r["at"],
                "source": "audit",
                "kind": r["action"],
                "severity": "info",
                "actor": r["actor"],
                "role": r["role"],
                "entity": r["entity"],
                "detail": r["detail"],
                "hash": r["hash"],
                "prev_hash": r["prev_hash"],
            }
        )
    for r in sec_rows:
        entries.append(
            {
                "key": f"sec-{r['id']}",
                "at": r["at"],
                "source": "security",
                "kind": r["kind"],
                "severity": r["severity"],
                "actor": r["actor"],
                "role": "system",
                "entity": r["ip"],
                "detail": r["detail"],
            }
        )
    for r in ing_rows:
        detail = json.loads(r["detail"]) if r["detail"] else {}
        entries.append(
            {
                "key": f"ing-{r['id']}",
                "at": r["at"],
                "source": "ingest",
                "kind": r["kind"],
                "severity": "medium" if r["kind"] == "alert.raised" else "info",
                "actor": "live-ingest",
                "role": "system",
                "entity": detail.get("bank_code", ""),
                "detail": r["detail"],
                "bank_id": r["bank_id"],
            }
        )

    if user["role"] == "bank":
        # Fail closed: an officer with no bank code sees nothing rather than everything.
        code = (bank_code or "").upper()
        tag = f"bank:{code}"
        entries = [
            e
            for e in entries
            if (
                e["source"] == "ingest"
                and e.get("bank_id") == user["bank_id"]
            )
            or (
                e["source"] == "audit"
                and code
                and (tag in (e["entity"] or "").upper() or tag in (e["detail"] or "").upper())
            )
            or (
                e["source"] == "security"
                and e["actor"] in officers
            )
        ]
    elif user["role"] == "customer":
        # A data principal sees the audit rows written against their own subject or by
        # their own account — never a row that merely mentions someone else.
        token = (user.get("token") or "")[:12]
        subject = f"customer:{user['sub']}"
        email = (user.get("email") or "").lower()
        entries = [
            e
            for e in entries
            if e["source"] == "audit"
            and (
                (token and token in (e["entity"] or ""))
                or subject == (e["entity"] or "")
                or (email and (e["actor"] or "").lower() == email)
            )
        ]
    else:
        entries = [e for e in entries if e["source"] != "security" or user["role"] == "admin"]

    if source != "all":
        entries = [e for e in entries if e["source"] == source]
    if q:
        needle = q.lower()
        entries = [
            e for e in entries
            if any(needle in str(e.get(k) or "").lower() for k in ("kind", "actor", "entity", "detail"))
        ]

    entries.sort(key=lambda e: e["at"], reverse=True)
    entries = entries[:limit]
    return {
        "entries": entries,
        "counts": {
            "audit": sum(1 for e in entries if e["source"] == "audit"),
            "security": sum(1 for e in entries if e["source"] == "security"),
            "ingest": sum(1 for e in entries if e["source"] == "ingest"),
        },
        "chain": audit.verify_chain(),
        "traffic": security.traffic_snapshot() if user["role"] != "customer" else None,
    }


@router.get("/security/posture")
def posture(user: dict = Depends(admin_only)):
    return security.posture()


@router.get("/security/traffic")
def traffic(user: dict = Depends(admin_only)):
    return security.traffic_snapshot()


@router.get("/logs/verify")
def verify(user: dict = Depends(admin_only)):
    return audit.verify_chain()
