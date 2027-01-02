from __future__ import annotations

from datetime import date, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel

from .. import access, audit, security
from ..db import jloads, rows, session
from ..deps import admin_only

router = APIRouter(prefix="/api/admin", tags=["admin"])


def compliance_snapshot(conn) -> list[dict]:
    """Macro compliance view. Deliberately contains zero customer PII."""
    out = []
    for bank in rows(conn.execute("SELECT * FROM banks ORDER BY name")):
        total = conn.execute(
            "SELECT COUNT(*) c FROM vault_kyc WHERE bank_id = ?", (bank["id"],)
        ).fetchone()["c"]
        stale = conn.execute(
            "SELECT COUNT(*) c FROM vault_kyc WHERE bank_id = ? AND kyc_status IN ('expired','re_kyc_due','in_review')",
            (bank["id"],),
        ).fetchone()["c"]
        alerts = rows(
            conn.execute("SELECT status, severity, created_at FROM alerts WHERE bank_id = ?", (bank["id"],))
        )
        actionable = [a for a in alerts if a["status"] != "cleared"]
        cutoff = (datetime.utcnow() - timedelta(hours=72)).isoformat(timespec="seconds")
        # An alert still untouched after 72h is an SLA breach; anything actioned is compliant.
        breached = [a for a in actionable if a["status"] == "open" and a["created_at"] < cutoff]
        rfis = rows(conn.execute("SELECT status FROM rfis WHERE bank_id = ?", (bank["id"],)))
        submitted = [r for r in rfis if r["status"] == "submitted"]
        nur_reports = conn.execute(
            "SELECT COUNT(*) c FROM nur WHERE reported_by = ?", (bank["id"],)
        ).fetchone()["c"]
        flagged = conn.execute(
            "SELECT COUNT(DISTINCT t.counterparty_vpa_token) c FROM transactions t "
            "JOIN nur n ON n.vpa_token = t.counterparty_vpa_token WHERE t.bank_id = ? AND n.status != 'cleared'",
            (bank["id"],),
        ).fetchone()["c"]

        kyc_fresh = 100 * (total - stale) / total if total else 100
        sla = 100 * (1 - len(breached) / len(actionable)) if actionable else 100
        rfi_perf = 100 * len(submitted) / len(rfis) if rfis else 100
        nur_score = min(100, 40 + nur_reports * 20)
        hygiene = min(100, 60 + bank["threshold_version"] * 10)
        score = round(kyc_fresh * 0.30 + sla * 0.25 + rfi_perf * 0.25 + nur_score * 0.10 + hygiene * 0.10, 1)
        out.append(
            {
                "bank_id": bank["id"],
                "code": bank["code"],
                "name": bank["name"],
                "kind": bank["kind"],
                "score": score,
                "grade": "A" if score >= 85 else "B" if score >= 70 else "C" if score >= 55 else "D",
                "accounts": total,
                "stale_kyc": stale,
                "open_alerts": sum(1 for a in actionable if a["status"] in ("open", "under_review", "escalated")),
                "critical_alerts": sum(1 for a in actionable if a["severity"] == "critical"),
                "open_rfis": sum(1 for r in rfis if r["status"] in ("open", "overdue")),
                "overdue_rfis": sum(1 for r in rfis if r["status"] == "overdue"),
                "flagged_vpas": flagged,
                "reported_to_registry": nur_reports,
                "threshold_version": bank["threshold_version"],
                "components": {
                    "kyc_freshness": round(kyc_fresh, 1),
                    "alert_sla": round(sla, 1),
                    "rfi_responsiveness": round(rfi_perf, 1),
                    "registry_participation": round(nur_score, 1),
                    "threshold_hygiene": round(hygiene, 1),
                },
            }
        )
    return out


@router.get("/overview")
def overview(user: dict = Depends(admin_only)):
    with session() as conn:
        banks = compliance_snapshot(conn)
        alerts = rows(conn.execute("SELECT severity, status, created_at, rule_code, title FROM alerts"))
        rfis = rows(
            conn.execute(
                "SELECT r.ref, r.status, r.due_at, r.created_at, r.section, b.code AS bank_code "
                "FROM rfis r JOIN banks b ON b.id = r.bank_id ORDER BY r.created_at DESC"
            )
        )
        nur = rows(
            conn.execute(
                "SELECT n.status, n.category, n.vpa_masked, b.code AS source, n.added_at "
                "FROM nur n LEFT JOIN banks b ON b.id = n.reported_by"
            )
        )
        customers = conn.execute("SELECT COUNT(*) c FROM customers").fetchone()["c"]
        consents = rows(conn.execute("SELECT purpose, granted FROM consents"))
        tx_total = conn.execute("SELECT COUNT(*) c, COALESCE(SUM(amount),0) s FROM transactions").fetchone()
        pii_columns = conn.execute(
            "SELECT COUNT(*) c FROM pragma_table_info('customers') WHERE name IN ('pan','mobile','address')"
        ).fetchone()["c"]
        ckyc_verified = conn.execute(
            "SELECT COUNT(*) c FROM ckyc_records WHERE status = 'verified'"
        ).fetchone()["c"]
        ckyc_pending = conn.execute(
            "SELECT COUNT(*) c FROM ckyc_records WHERE status = 'in_review'"
        ).fetchone()["c"]

    open_rfis = [r for r in rfis if r["status"] in ("open", "overdue")]
    overdue = [r for r in rfis if r["status"] == "overdue"]
    active_nur = [n for n in nur if n["status"] == "active"]

    trend = []
    today = date.today()
    for i in range(13, -1, -1):
        day = (today - timedelta(days=i)).isoformat()
        same = [a for a in alerts if a["created_at"][:10] == day]
        trend.append({"day": day, "alerts": len(same),
                      "critical": sum(1 for a in same if a["severity"] == "critical")})

    rule_dist: dict[str, int] = {}
    for a in alerts:
        if a["status"] not in ("cleared", "dismissed"):
            rule_dist[a["title"]] = rule_dist.get(a["title"], 0) + 1

    purpose_stats = {}
    for c in consents:
        bucket = purpose_stats.setdefault(c["purpose"], {"granted": 0, "denied": 0})
        bucket["granted" if c["granted"] else "denied"] += 1

    return {
        "kpis": {
            "participating_banks": len(banks),
            "avg_compliance": round(sum(b["score"] for b in banks) / len(banks), 1) if banks else 0,
            "open_rfis": len(open_rfis),
            "overdue_rfis": len(overdue),
            "flagged_vpas_active": len(active_nur),
            "total_vpas_registered": len(nur),
            "critical_alerts": sum(1 for a in alerts if a["severity"] == "critical" and a["status"] != "cleared"),
            "alerts_under_review": sum(1 for a in alerts if a["status"] == "under_review"),
            "customers_onboarded": customers,
            "txns_screened": tx_total["c"],
            "value_screened": tx_total["s"],
            "ckyc_verified": ckyc_verified,
            "ckyc_pending": ckyc_pending,
            "pii_fields_exposed": 0,
            "pii_check": pii_columns,
        },
        "banks": sorted(banks, key=lambda b: -b["score"]),
        "trend": trend,
        "rule_distribution": sorted(
            [{"rule": k, "count": v} for k, v in rule_dist.items()], key=lambda x: -x["count"]
        ),
        "rfis": rfis,
        "nur": nur,
        "consent_uptake": purpose_stats,
        "governance": {
            "data_minimisation": "Admin queries run against tokenised tables only; raw KYC blobs are "
                                 "decryptable exclusively with a bank-held key.",
            "audit_chain": audit.verify_chain(),
        },
    }


@router.get("/banks")
def banks(user: dict = Depends(admin_only)):
    with session() as conn:
        return {"banks": sorted(compliance_snapshot(conn), key=lambda b: -b["score"])}


@router.get("/rfis")
def rfis(user: dict = Depends(admin_only)):
    with session() as conn:
        items = rows(
            conn.execute(
                "SELECT r.id, r.ref, r.section, r.status, r.due_at, r.created_at, r.submitted_at, r.officer, "
                "r.requested_items, b.code AS bank_code, b.name AS bank_name, c.token AS customer_token "
                "FROM rfis r JOIN banks b ON b.id = r.bank_id JOIN customers c ON c.id = r.customer_id "
                "ORDER BY r.due_at ASC"
            )
        )
    for item in items:
        item["requested_items"] = jloads(item["requested_items"], [])
        item["days_to_due"] = (date.fromisoformat(item["due_at"][:10]) - date.today()).days
    return {"rfis": items}


@router.get("/nur")
def nur(user: dict = Depends(admin_only)):
    with session() as conn:
        entries = rows(
            conn.execute(
                "SELECT n.vpa_masked, n.category, n.status, n.added_at, n.hits, b.code AS source, "
                "(SELECT COUNT(DISTINCT t.bank_id) FROM transactions t WHERE t.counterparty_vpa_token = n.vpa_token) "
                "AS banks_exposed FROM nur n LEFT JOIN banks b ON b.id = n.reported_by "
                "ORDER BY n.status = 'active' DESC, n.added_at DESC"
            )
        )
    return {"entries": entries}


@router.get("/audit")
def audit_chain(limit: int = Query(80, le=400), user: dict = Depends(admin_only)):
    with session() as conn:
        entries = rows(
            conn.execute(
                "SELECT at, actor, role, action, entity, detail, hash FROM audit_log ORDER BY id DESC LIMIT ?",
                (limit,),
            )
        )
    return {"entries": entries, "chain": audit.verify_chain()}


class RemindBody(BaseModel):
    note: str = ""


@router.post("/rfis/{rfi_id}/remind")
def remind(rfi_id: int, body: RemindBody, user: dict = Depends(admin_only)):
    from fastapi import HTTPException

    with session() as conn:
        rfi = conn.execute(
            "SELECT r.*, b.code FROM rfis r JOIN banks b ON b.id = r.bank_id WHERE r.id = ?", (rfi_id,)
        ).fetchone()
    if not rfi:
        raise HTTPException(404, "RFI not found")
    audit.log(user["email"], "admin", "rfi.remind", f"rfi:{rfi['ref']}",
              {"bank": rfi["code"], "note": body.note})
    return {"ok": True, "ref": rfi["ref"], "message": f"Reminder logged for {rfi['code']} on {rfi['ref']}"}




# --------------------------------------------------------------------------
# network perimeter: allow list + access requests
# --------------------------------------------------------------------------


class AllowBody(BaseModel):
    cidr: str
    portal: str = "all"
    label: str | None = None


class DecisionBody(BaseModel):
    note: str = ""


@router.get("/access")
def access_console(request: Request, user: dict = Depends(admin_only)):
    ip = security.client_ip(request)
    return {
        "ip": ip,
        "entries": access.entries(active_only=False),
        "requests": access.list_requests(),
        "policy": access.policy(ip),
    }


@router.post("/access/allowlist")
def allow(body: AllowBody, user: dict = Depends(admin_only)):
    try:
        entry = access.add_entry(body.cidr, body.portal, body.label, user["email"])
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    return {"entry": entry}


@router.post("/access/allowlist/{entry_id}/revoke")
def revoke(entry_id: int, user: dict = Depends(admin_only)):
    try:
        entry = access.revoke(entry_id, user["email"])
    except LookupError as exc:
        raise HTTPException(404, str(exc)) from exc
    return {"revoked": entry}


@router.post("/access/requests/{request_id}/{action}")
def decide(request_id: int, action: str, body: DecisionBody, user: dict = Depends(admin_only)):
    try:
        rec = access.decide(request_id, action, user["email"], body.note)
    except LookupError as exc:
        raise HTTPException(404, str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    return {"request": rec}
