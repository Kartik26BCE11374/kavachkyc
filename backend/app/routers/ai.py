from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from .. import ai
from ..db import jloads, rows, session
from ..deps import admin_only, bank_only, current_user

router = APIRouter(prefix="/api/ai", tags=["ai"])


def _bank_customer_ids(conn, bank_id: int) -> set[int]:
    return {r["customer_id"] for r in rows(
        conn.execute("SELECT customer_id FROM vault_kyc WHERE bank_id = ?", (bank_id,))
    )}


@router.get("/model")
def model_card(user: dict = Depends(bank_only)):
    with session() as conn:
        data = ai.scores(conn)
    return data["model"]


@router.get("/scores")
def scores(user: dict = Depends(bank_only)):
    with session() as conn:
        data = ai.scores(conn)
        allowed = _bank_customer_ids(conn, user["bank_id"])
    data["scores"] = [s for s in data["scores"] if s["customer_id"] in allowed]
    return data


@router.get("/alert/{alert_id}")
def alert_case(alert_id: int, user: dict = Depends(bank_only)):
    with session() as conn:
        alert = conn.execute(
            "SELECT a.*, c.token AS customer_token, c.pan_masked, c.display_name AS customer_name "
            "FROM alerts a JOIN customers c ON c.id = a.customer_id WHERE a.id = ? AND a.bank_id = ?",
            (alert_id, user["bank_id"]),
        ).fetchone()
        if not alert:
            raise HTTPException(404, "Alert not found")
        alert = dict(alert)
        alert["evidence"] = jloads(alert["evidence"], [])
        case = ai.case_summary(conn, alert)
        case["draft_rfi"] = ai.draft_rfi(conn, alert)
    return case


class ChatBody(BaseModel):
    message: str = Field(min_length=2, max_length=400)


@router.post("/chat")
def chat(body: ChatBody, user: dict = Depends(current_user)):
    if user["role"] == "customer":
        raise HTTPException(403, "The analyst copilot is available to officers and oversight only")
    with session() as conn:
        reply = ai.chat(conn, body.message, user.get("bank_id"))
    return reply


@router.get("/macro")
def macro(user: dict = Depends(admin_only)):
    with session() as conn:
        data = ai.scores(conn)
        banks = rows(conn.execute("SELECT id, code, name FROM banks"))
        bank_stats = []
        for b in banks:
            ids = _bank_customer_ids(conn, b["id"])
            subset = [s for s in data["scores"] if s["customer_id"] in ids]
            bank_stats.append(
                {
                    "code": b["code"],
                    "name": b["name"],
                    "subjects": len(subset),
                    "avg_ai": round(sum(s["ai_score"] for s in subset) / len(subset), 1) if subset else 0,
                    "avg_composite": round(sum(s["composite"] for s in subset) / len(subset), 1) if subset else 0,
                    "high_risk": sum(1 for s in subset if s["band"] in ("high", "critical")),
                }
            )
        top = data["scores"][:5]
        patterns = rows(
            conn.execute(
                "SELECT title, COUNT(*) n FROM alerts WHERE status NOT IN ('cleared','dismissed') "
                "GROUP BY title ORDER BY n DESC"
            )
        )
    insights = []
    if top:
        insights.append(
            f"Highest blended risk is {top[0]['name']} at {top[0]['composite']}, driven by "
            f"{top[0]['top_factors'][0]['label'] if top[0]['top_factors'] else 'rule evidence'}."
        )
    if patterns:
        insights.append(
            f"Most common live pattern across the consortium is '{patterns[0]['title']}' "
            f"({patterns[0]['n']} cases)."
        )
    spread = max((b["avg_ai"] for b in bank_stats), default=0) - min((b["avg_ai"] for b in bank_stats), default=0)
    insights.append(
        f"Institution-level anomaly spread is {spread:.1f} points — a widening gap usually means one "
        f"onboarding cohort is drifting from the consortium baseline."
    )
    return {
        "model": data["model"],
        "banks": bank_stats,
        "top_subjects": top,
        "patterns": patterns,
        "insights": insights,
    }
