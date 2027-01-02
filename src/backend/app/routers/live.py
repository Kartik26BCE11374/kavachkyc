from __future__ import annotations

import asyncio
import json
import queue
from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from .. import crypto, live
from ..db import rows, session
from ..deps import bank_only, officer_or_admin, session_user

router = APIRouter(prefix="/api/live", tags=["live"])


@router.post("/ticket")
def ticket(user: dict = Depends(session_user)):
    """Short-lived, single-purpose credential so the stream URL carries no session."""
    claims = {
        "role": user["role"],
        "sub": user["sub"],
        "bank_code": user.get("bank_code"),
        "scope": "live-stream",
    }
    return {"ticket": crypto.issue_session(claims, ttl=120), "expires_in": 120}


@router.get("/state")
def state(user: dict = Depends(officer_or_admin)):
    with session() as conn:
        running = conn.execute("SELECT value FROM live_state WHERE key='running'").fetchone()
        since = (datetime.utcnow() - timedelta(minutes=15)).isoformat(timespec="seconds")
        recent_tx = conn.execute(
            "SELECT COUNT(*) c FROM transactions WHERE ts >= ?", (since,)
        ).fetchone()["c"]
        recent_alerts = conn.execute(
            "SELECT COUNT(*) c FROM alerts WHERE updated_at >= ?", (since,)
        ).fetchone()["c"]
    return {
        "running": (running["value"] == "1") if running else True,
        "interval_seconds": live.INTERVAL_SECONDS,
        "subscribers": live.bus.subscriber_count,
        "published": live.bus.stats["published"],
        "txns_last_15m": recent_tx,
        "alerts_touched_last_15m": recent_alerts,
        "server_time": datetime.utcnow().isoformat(timespec="seconds"),
    }


class ToggleBody(BaseModel):
    running: bool


@router.post("/toggle")
def toggle(body: ToggleBody, user: dict = Depends(bank_only)):
    live.set_running(body.running)
    from .. import audit

    audit.log(user["email"], "bank", "live.toggle", f"bank:{user['bank_code']}",
              {"running": body.running})
    live.bus.publish({"type": "control", "running": body.running, "by": user["name"]})
    return {"ok": True, "running": body.running}


class InjectBody(BaseModel):
    scenario: str = "structuring"
    customer_id: int | None = None


@router.post("/inject")
def inject(body: InjectBody, user: dict = Depends(bank_only)):
    with session() as conn:
        if body.customer_id:
            cust = conn.execute(
                "SELECT customer_id FROM vault_kyc WHERE bank_id = ? AND customer_id = ?",
                (user["bank_id"], body.customer_id),
            ).fetchone()
            if not cust:
                raise HTTPException(404, "Customer not linked to this institution")
            cid = body.customer_id
        else:
            row = conn.execute(
                "SELECT customer_id FROM vault_kyc WHERE bank_id = ? ORDER BY RANDOM() LIMIT 1",
                (user["bank_id"],),
            ).fetchone()
            if not row:
                raise HTTPException(404, "No customers linked")
            cid = row["customer_id"]
    events = live.inject(cid, user["bank_id"], body.scenario)
    from .. import audit

    audit.log(user["email"], "bank", "live.inject", f"bank:{user['bank_code']}",
              {"scenario": body.scenario, "customer_id": cid, "txns": len(events)})
    return {"ok": True, "ingested": len(events), "scenario": body.scenario, "events": events}


def _visible(event: dict, claims: dict) -> bool:
    role = claims.get("role")
    if role == "admin":
        return True
    if role == "bank":
        return event.get("bank_code") in (None, claims.get("bank_code"))
    if role == "customer":
        return event.get("customer_id") == claims.get("sub")
    return False


@router.get("/stream")
async def stream(ticket: str = Query(...)):
    claims = crypto.read_session(ticket)
    if not claims or claims.get("scope") != "live-stream":
        raise HTTPException(401, "Invalid or expired stream ticket")

    async def generator():
        q = live.bus.subscribe()
        yield f"data: {json.dumps({'type': 'hello', 'role': claims['role']})}\n\n"
        try:
            while True:
                try:
                    event = await asyncio.get_running_loop().run_in_executor(None, q.get, True, 12)
                except queue.Empty:
                    yield ": keepalive\n\n"
                    continue
                if not _visible(event, claims):
                    continue
                yield f"data: {json.dumps(event, default=str)}\n\n"
        finally:
            live.bus.unsubscribe(q)

    return StreamingResponse(
        generator(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no", "Connection": "keep-alive"},
    )


@router.get("/feed")
def feed(limit: int = Query(40, le=120), user: dict = Depends(session_user)):
    with session() as conn:
        if user["role"] == "bank":
            events = rows(
                conn.execute(
                    "SELECT * FROM ingest_events WHERE bank_id = ? ORDER BY id DESC LIMIT ?",
                    (user["bank_id"], limit),
                )
            )
        elif user["role"] == "customer":
            events = rows(
                conn.execute(
                    "SELECT * FROM ingest_events WHERE customer_id = ? ORDER BY id DESC LIMIT ?",
                    (user["sub"], limit),
                )
            )
        else:
            events = rows(
                conn.execute("SELECT * FROM ingest_events ORDER BY id DESC LIMIT ?", (limit,))
            )
    out = []
    for e in events:
        detail = json.loads(e["detail"]) if e["detail"] else {}
        out.append(
            {
                "id": e["id"],
                "at": e["at"],
                "kind": e["kind"],
                "amount": e["amount"],
                "channel": e["channel"],
                "bank_code": detail.get("bank_code"),
                "customer_name": detail.get("customer_name"),
                "direction": detail.get("direction"),
                "counterparty": detail.get("counterparty"),
                "purpose": detail.get("purpose"),
                "rule_code": detail.get("rule_code"),
                "severity": detail.get("severity"),
                "score": detail.get("score"),
            }
        )
    return {"events": out}
