from __future__ import annotations

import hashlib
import json
import math
from datetime import date, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field

from .. import audit, crypto, mules
from ..db import jloads, rows, session
from ..deps import bank_only
from ..risk import DEFAULT_THRESHOLDS, SENSITIVITY_PRESETS, rebuild_alerts

router = APIRouter(prefix="/api/bank", tags=["bank"])

STATUSES = {"open", "under_review", "escalated", "held", "blocked", "dismissed", "sar_filed", "cleared"}
SEVERITY_ORDER = {"critical": 0, "high": 1, "medium": 2, "low": 3}


# --------------------------------------------------------------------------- #
# helpers
# --------------------------------------------------------------------------- #
def _alert(row: dict) -> dict:
    return {
        "id": row["id"],
        "customer_id": row["customer_id"],
        "customer_name": row.get("display_name"),
        "customer_token": row.get("token"),
        "pan_masked": row.get("pan_masked"),
        "rule_code": row["rule_code"],
        "title": row["title"],
        "severity": row["severity"],
        "score": row["score"],
        "status": row["status"],
        "narrative": row["narrative"],
        "evidence": jloads(row["evidence"], []),
        "metrics": jloads(row.get("metrics"), {}),
        "recommended_action": row["recommended_action"],
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
        "threshold_version": row["threshold_version"],
    }


def _alert_rows(conn, bank_id: int, where: str = "", params: tuple = ()):
    return rows(
        conn.execute(
            "SELECT a.*, c.display_name, c.token, c.pan_masked FROM alerts a "
            "JOIN customers c ON c.id = a.customer_id "
            f"WHERE a.bank_id = ? {where} ORDER BY a.score DESC, a.updated_at DESC",
            (bank_id, *params),
        )
    )


def _thresholds(conn, bank_id: int) -> tuple[dict, int]:
    b = conn.execute("SELECT thresholds, threshold_version FROM banks WHERE id = ?", (bank_id,)).fetchone()
    return {**DEFAULT_THRESHOLDS, **jloads(b["thresholds"], {})}, b["threshold_version"]


# --------------------------------------------------------------------------- #
# dashboard
# --------------------------------------------------------------------------- #
@router.get("/dashboard")
def dashboard(user: dict = Depends(bank_only)):
    bank_id = user["bank_id"]
    with session() as conn:
        bank = conn.execute("SELECT * FROM banks WHERE id = ?", (bank_id,)).fetchone()
        alerts = _alert_rows(conn, bank_id)
        cfg, version = _thresholds(conn, bank_id)
        monitored = conn.execute(
            "SELECT COUNT(DISTINCT customer_id) c FROM transactions WHERE bank_id = ?", (bank_id,)
        ).fetchone()["c"]
        txs = conn.execute("SELECT COUNT(*) c, COALESCE(SUM(amount),0) s FROM transactions WHERE bank_id = ?",
                           (bank_id,)).fetchone()
        remit = conn.execute(
            "SELECT COUNT(*) c FROM transactions WHERE bank_id = ? AND is_cross_border = 1", (bank_id,)
        ).fetchone()["c"]
        suppressed = conn.execute(
            "SELECT COUNT(*) c FROM vault_kyc v JOIN consents k ON k.customer_id = v.customer_id "
            "AND k.purpose = 'cross_bank_risk_scoring' WHERE v.bank_id = ? AND k.granted = 0",
            (bank_id,),
        ).fetchone()["c"]
        nur_active = conn.execute("SELECT COUNT(*) c FROM nur WHERE status = 'active'").fetchone()["c"]
        rfis_open = conn.execute(
            "SELECT COUNT(*) c FROM rfis WHERE bank_id = ? AND status IN ('open','overdue')", (bank_id,)
        ).fetchone()["c"]
        enforcement = rows(
            conn.execute(
                "SELECT * FROM enforcement WHERE bank_id = ? AND active = 1 ORDER BY created_at DESC LIMIT 6",
                (bank_id,),
            )
        )
        mule_rows = mules.detect(conn, bank_id)
        limit_rows = mules.account_limits(conn, bank_id)
        nur = mules.nur_watch(conn, bank_id)

    today = date.today()
    trend = []
    for i in range(6, -1, -1):
        day = today - timedelta(days=i)
        same_day = [a for a in alerts if a["created_at"][:10] == day.isoformat()]
        trend.append(
            {
                "day": day.strftime("%d %b"),
                "critical": sum(1 for a in same_day if a["severity"] == "critical"),
                "high": sum(1 for a in same_day if a["severity"] == "high"),
                "medium": sum(1 for a in same_day if a["severity"] == "medium"),
                "low": sum(1 for a in same_day if a["severity"] == "low"),
            }
        )

    by_rule: dict[str, int] = {}
    for a in alerts:
        if a["status"] not in ("cleared", "dismissed"):
            by_rule[a["title"]] = by_rule.get(a["title"], 0) + 1

    open_alerts = [a for a in alerts if a["status"] in ("open", "under_review", "escalated")]
    return {
        "bank": {"code": bank["code"], "name": bank["name"], "kind": bank["kind"],
                 "threshold_version": version},
        "officer": {"name": user["name"], "title": user.get("title")},
        "kpis": {
            "open_alerts": len(open_alerts),
            "critical": sum(1 for a in open_alerts if a["severity"] == "critical"),
            "high": sum(1 for a in open_alerts if a["severity"] == "high"),
            "held_or_blocked": sum(1 for a in alerts if a["status"] in ("held", "blocked")),
            "customers_monitored": monitored,
            "txns_screened": txs["c"],
            "value_screened": txs["s"],
            "cross_border": remit,
            "consent_suppressed": suppressed,
            "nur_active": nur_active,
            "open_rfis": rfis_open,
            "avg_score": round(sum(a["score"] for a in open_alerts) / len(open_alerts), 1) if open_alerts else 0,
        },
        "trend": trend,
        "by_rule": sorted(
            [{"rule": k, "count": v} for k, v in by_rule.items()], key=lambda x: -x["count"]
        ),
        "recent": [_alert(a) for a in open_alerts[:6]],
        "enforcement": enforcement,
        "thresholds": cfg,
        "mules": {"summary": mules.summary(mule_rows), "top": mule_rows[:4]},
        "account_limits": sorted(
            limit_rows,
            key=lambda a: (-{"breached": 2, "near": 1}.get(a["status"], 0), -a["utilisation"]),
        )[:8],
        "nur_watch": nur,
    }


@router.get("/customers")
def customers(user: dict = Depends(bank_only)):
    with session() as conn:
        items = rows(
            conn.execute(
                "SELECT c.id, c.display_name, c.token, c.pan_masked, v.kyc_status, v.risk_band, v.account_masked, "
                "k.status AS ckyc_status, k.ckyc_number "
                "FROM vault_kyc v JOIN customers c ON c.id = v.customer_id "
                "LEFT JOIN ckyc_records k ON k.customer_id = c.id "
                "WHERE v.bank_id = ? ORDER BY c.display_name",
                (user["bank_id"],),
            )
        )
    return {"customers": items}


# --------------------------------------------------------------------------- #
# alerts
# --------------------------------------------------------------------------- #
@router.get("/alerts")
def list_alerts(
    status: str | None = None,
    severity: str | None = None,
    q: str | None = None,
    user: dict = Depends(bank_only),
):
    with session() as conn:
        alerts = _alert_rows(conn, user["bank_id"])
    out = []
    for a in alerts:
        if status and status != "all" and a["status"] != status:
            continue
        if severity and severity != "all" and a["severity"] != severity:
            continue
        if q:
            needle = q.lower()
            if not any(needle in str(a.get(k, "")).lower() for k in ("display_name", "title", "token", "rule_code")):
                continue
        out.append(_alert(a))
    out.sort(key=lambda a: (SEVERITY_ORDER.get(a["severity"], 9), -a["score"]))
    return {"alerts": out, "count": len(out)}


@router.get("/alerts/{alert_id}")
def get_alert(alert_id: int, user: dict = Depends(bank_only)):
    with session() as conn:
        rows_ = _alert_rows(conn, user["bank_id"], "AND a.id = ?", (alert_id,))
        if not rows_:
            raise HTTPException(404, "Alert not found for this institution")
        alert = _alert(rows_[0])
        alert["enforcement"] = rows(
            conn.execute(
                "SELECT * FROM enforcement WHERE alert_id = ? ORDER BY created_at DESC", (alert_id,)
            )
        )
        alert["history"] = rows(
            conn.execute(
                "SELECT at, actor, action, detail FROM audit_log WHERE entity = ? ORDER BY id DESC LIMIT 12",
                (f"alert:{alert_id}",),
            )
        )
        # counterparty exposure inside the registry for the flagged VPAs
        tokens = [e.get("counterparty") for e in alert["evidence"]]
        alert["registry_hits"] = rows(
            conn.execute(
                "SELECT vpa_masked, category, status, source FROM nur WHERE vpa_masked IN (%s)"
                % ",".join("?" * len(tokens)),
                tuple(tokens),
            )
        ) if tokens else []
    return alert


class StatusBody(BaseModel):
    status: str = Field(max_length=30)
    note: str = Field(default="", max_length=300)


@router.post("/alerts/{alert_id}/status")
def set_status(alert_id: int, body: StatusBody, user: dict = Depends(bank_only)):
    if body.status not in STATUSES:
        raise HTTPException(400, f"status must be one of {sorted(STATUSES)}")
    if body.status == "dismissed" and len(body.note) < 6:
        raise HTTPException(400, "A dismissal needs a documented reason (min 6 chars)")
    now = datetime.utcnow().isoformat(timespec="seconds")
    with session() as conn:
        alert = conn.execute(
            "SELECT * FROM alerts WHERE id = ? AND bank_id = ?", (alert_id, user["bank_id"])
        ).fetchone()
        if not alert:
            raise HTTPException(404, "Alert not found")
        conn.execute("UPDATE alerts SET status = ?, updated_at = ? WHERE id = ?", (body.status, now, alert_id))
    audit.log(user["email"], "bank", f"alert.{body.status}", f"alert:{alert_id}",
              {"note": body.note, "bank": user["bank_code"]})
    return {"ok": True, "status": body.status, "updated_at": now}


class ActionBody(BaseModel):
    model_config = ConfigDict(extra="forbid")

    action: str = Field(pattern="^(hold|block|release)$")
    reason: str = Field(min_length=6, max_length=300)


@router.post("/alerts/{alert_id}/action")
def act(alert_id: int, body: ActionBody, user: dict = Depends(bank_only)):
    now = datetime.utcnow().isoformat(timespec="seconds")
    with session() as conn:
        alert = conn.execute(
            "SELECT a.*, c.token FROM alerts a JOIN customers c ON c.id = a.customer_id "
            "WHERE a.id = ? AND a.bank_id = ?",
            (alert_id, user["bank_id"]),
        ).fetchone()
        if not alert:
            raise HTTPException(404, "Alert not found")
        evidence = jloads(alert["evidence"], [])
        target = (evidence[0]["counterparty"] if evidence else alert["token"])
        conn.execute(
            "INSERT INTO enforcement (bank_id, customer_id, alert_id, target_token, target_masked, "
            "action, reason, actor, created_at, active) VALUES (?,?,?,?,?,?,?,?,?,?)",
            (user["bank_id"], alert["customer_id"], alert_id, target, target,
             body.action, body.reason, user["name"], now, 1 if body.action != "release" else 0),
        )
        new_status = {"hold": "held", "block": "blocked", "release": "under_review"}[body.action]
        conn.execute("UPDATE alerts SET status = ?, updated_at = ? WHERE id = ?", (new_status, now, alert_id))
        if body.action == "block" and alert["rule_code"] == "R-NUR":
            conn.execute(
                "UPDATE nur SET status = 'blocked' WHERE vpa_masked = ?", (target,)
            )
        if body.action == "release":
            conn.execute(
                "UPDATE enforcement SET active = 0 WHERE alert_id = ? AND active = 1", (alert_id,)
            )
    audit.log(user["email"], "bank", f"alert.{body.action}", f"alert:{alert_id}",
              {"target": target, "reason": body.reason, "bank": user["bank_code"]})
    return {"ok": True, "action": body.action, "status": new_status, "target": target, "at": now}


# --------------------------------------------------------------------------- #
# dynamic thresholds
# --------------------------------------------------------------------------- #
@router.get("/thresholds")
def get_thresholds(user: dict = Depends(bank_only)):
    with session() as conn:
        cfg, version = _thresholds(conn, user["bank_id"])
        history = rows(
            conn.execute(
                "SELECT actor, at, payload, note FROM threshold_history WHERE bank_id = ? ORDER BY id DESC LIMIT 10",
                (user["bank_id"],),
            )
        )
        alert_counts = conn.execute(
            "SELECT COUNT(*) c FROM alerts WHERE bank_id = ? AND status NOT IN ('cleared','dismissed')",
            (user["bank_id"],),
        ).fetchone()["c"]
    return {
        "thresholds": cfg,
        "defaults": DEFAULT_THRESHOLDS,
        "presets": SENSITIVITY_PRESETS,
        "version": version,
        "history": history,
        "active_alerts": alert_counts,
    }


class ThresholdBody(BaseModel):
    model_config = ConfigDict(extra="forbid")

    thresholds: dict[str, float | int]
    note: str = Field(default="", max_length=200)


@router.put("/thresholds")
def update_thresholds(body: ThresholdBody, user: dict = Depends(bank_only)):
    numeric = {k: v for k, v in DEFAULT_THRESHOLDS.items() if isinstance(v, (int, float))}
    merged = dict(body.thresholds)
    for key, value in merged.items():
        if key not in DEFAULT_THRESHOLDS:
            raise HTTPException(400, f"Unknown threshold '{key}'")
        if key in numeric and not isinstance(value, (int, float)):
            raise HTTPException(400, f"'{key}' must be numeric")
        # A number from the browser is still untrusted: NaN, infinities and negatives
        # would poison every later comparison in the rule engine.
        if isinstance(value, (int, float)) and not math.isfinite(float(value)):
            raise HTTPException(400, f"'{key}' must be a finite number")
        if isinstance(value, (int, float)) and value < 0:
            raise HTTPException(400, f"'{key}' cannot be negative")
    with session() as conn:
        cfg, version = _thresholds(conn, user["bank_id"])
        updated = {**cfg, **merged}
        if updated["structuring_band_low"] >= 1 or updated["structuring_band_low"] <= 0:
            raise HTTPException(400, "structuring_band_low must be a fraction between 0 and 1")
        if updated["min_alert_score"] < 0 or updated["min_alert_score"] > 100:
            raise HTTPException(400, "min_alert_score must be 0-100")
        if updated["structuring_min_count"] < 1 or updated["velocity_max_count"] < 1:
            raise HTTPException(400, "Counts must be at least 1")
        new_version = version + 1
        conn.execute(
            "UPDATE banks SET thresholds = ?, threshold_version = ? WHERE id = ?",
            (json.dumps(updated), new_version, user["bank_id"]),
        )
        conn.execute(
            "INSERT INTO threshold_history (bank_id, actor, at, payload, note) VALUES (?,?,?,?,?)",
            (user["bank_id"], user["name"], datetime.utcnow().isoformat(timespec="seconds"),
             json.dumps(merged), body.note or "Manual threshold update"),
        )
    audit.log(user["email"], "bank", "thresholds.update", f"bank:{user['bank_code']}",
              {"changes": merged, "version": new_version})
    stats = rebuild_alerts(user["bank_id"])
    return {"ok": True, "version": new_version, "thresholds": updated, "engine": stats}


class PresetBody(BaseModel):
    preset: str = Field(max_length=40)


@router.post("/thresholds/preset")
def apply_preset(body: PresetBody, user: dict = Depends(bank_only)):
    if body.preset not in SENSITIVITY_PRESETS:
        raise HTTPException(400, "Unknown preset")
    return update_thresholds(
        ThresholdBody(thresholds=SENSITIVITY_PRESETS[body.preset], note=f"Preset: {body.preset}"), user
    )


# --------------------------------------------------------------------------- #
# Negative UPI Registry
# --------------------------------------------------------------------------- #
@router.get("/nur")
def nur_list(user: dict = Depends(bank_only)):
    with session() as conn:
        entries = rows(
            conn.execute(
                "SELECT n.*, b.code AS reported_by_code FROM nur n LEFT JOIN banks b ON b.id = n.reported_by "
                "ORDER BY n.status = 'active' DESC, n.added_at DESC"
            )
        )
        linked = conn.execute(
            "SELECT COUNT(*) c FROM transactions t JOIN nur n ON n.vpa_token = t.counterparty_vpa_token "
            "WHERE t.bank_id = ?",
            (user["bank_id"],),
        ).fetchone()["c"]
    return {"entries": entries, "exposure_txns": linked}


class NurBody(BaseModel):
    model_config = ConfigDict(extra="forbid")

    vpa: str = Field(min_length=5, max_length=120)
    category: str = Field(min_length=3, max_length=60)
    reason: str = Field(min_length=6, max_length=300)


@router.post("/nur")
def nur_add(body: NurBody, user: dict = Depends(bank_only)):
    vpa = body.vpa.strip().lower()
    if "@" not in vpa:
        raise HTTPException(400, "A UPI VPA looks like name@handle")
    token = crypto.vpa_token(vpa)
    now = datetime.utcnow().isoformat(timespec="seconds")
    with session() as conn:
        if conn.execute("SELECT 1 FROM nur WHERE vpa_token = ?", (token,)).fetchone():
            raise HTTPException(409, "VPA already on the registry")
        conn.execute(
            "INSERT INTO nur (vpa_token, vpa_masked, category, reason, source, reported_by, status, added_at, hits) "
            "VALUES (?,?,?,?,?,?, 'active', ?, 0)",
            (token, crypto.mask_vpa(vpa), body.category, body.reason, user["bank_code"],
             user["bank_id"], now),
        )
        exposure = conn.execute(
            "SELECT COUNT(*) c FROM transactions WHERE counterparty_vpa_token = ? AND bank_id = ?",
            (token, user["bank_id"]),
        ).fetchone()["c"]
    audit.log(user["email"], "bank", "nur.add", f"vpa:{crypto.mask_vpa(vpa)}",
              {"category": body.category, "reason": body.reason})
    stats = rebuild_alerts()
    return {"ok": True, "vpa_masked": crypto.mask_vpa(vpa), "token": token,
            "exposure_txns": exposure, "engine": stats}


class NurStatusBody(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: str = Field(pattern="^(active|blocked|cleared)$")


@router.patch("/nur/{entry_id}")
def nur_update(entry_id: int, body: NurStatusBody, user: dict = Depends(bank_only)):
    with session() as conn:
        # The Negative UPI Registry is shared across the consortium, but only the
        # institution that reported an entry may change its status.
        entry = conn.execute(
            "SELECT * FROM nur WHERE id = ? AND reported_by = ?", (entry_id, user["bank_id"])
        ).fetchone()
        if not entry:
            raise HTTPException(404, "You can only change entries your institution reported")
        conn.execute(
            "UPDATE nur SET status = ? WHERE id = ? AND reported_by = ?",
            (body.status, entry_id, user["bank_id"]),
        )
    audit.log(user["email"], "bank", f"nur.{body.status}", f"nur:{entry_id}", {"vpa": entry["vpa_masked"]})
    rebuild_alerts()
    return {"ok": True, "status": body.status}


class ScreenBody(BaseModel):
    vpa: str = Field(min_length=5, max_length=120)


@router.post("/nur/screen")
def nur_screen(body: ScreenBody, user: dict = Depends(bank_only)):
    token = crypto.vpa_token(body.vpa.strip().lower())
    with session() as conn:
        entry = conn.execute("SELECT * FROM nur WHERE vpa_token = ?", (token,)).fetchone()
        txns = rows(
            conn.execute(
                "SELECT t.ref, t.ts, t.amount, t.direction, b.code AS bank_code "
                "FROM transactions t JOIN banks b ON b.id = t.bank_id "
                "WHERE t.counterparty_vpa_token = ? AND t.bank_id = ? ORDER BY t.ts DESC LIMIT 10",
                (token, user["bank_id"]),
            )
        )
    return {
        "vpa_masked": crypto.mask_vpa(body.vpa.strip().lower()),
        "listed": bool(entry),
        "entry": dict(entry) if entry else None,
        "exposure": txns,
        "exposure_value": sum(t["amount"] for t in txns),
    }


# --------------------------------------------------------------------------- #
# remittance metadata screening
# --------------------------------------------------------------------------- #
@router.get("/remittances")
def remittances(user: dict = Depends(bank_only)):
    with session() as ctx:
        cfg, version = _thresholds(ctx, user["bank_id"])
        txs = rows(
            ctx.execute(
                "SELECT t.ref, t.ts, t.amount, t.channel, t.purpose_code, t.origin_country, "
                "t.counterparty_vpa_masked, c.display_name, c.token, t.direction "
                "FROM transactions t JOIN customers c ON c.id = t.customer_id "
                "WHERE t.bank_id = ? AND t.is_cross_border = 1 ORDER BY t.ts DESC LIMIT 40",
                (user["bank_id"],),
            )
        )
    hrc = set(cfg["high_risk_countries"])
    lo = cfg["lrs_threshold"] * cfg["lrs_band_low"]
    for tx in txs:
        flags = []
        if tx["origin_country"] in hrc:
            flags.append(f"jurisdiction {tx['origin_country']} on watch list")
        if lo <= tx["amount"] < cfg["lrs_threshold"]:
            flags.append("amount parked under LRS declaration line")
        if tx["purpose_code"] in ("GIFT", "TRADE") and tx["amount"] > 500_000:
            flags.append(f"purpose '{tx['purpose_code']}' inconsistent with value")
        tx["flags"] = flags
        tx["risk"] = "critical" if len(flags) >= 3 else "high" if len(flags) == 2 else "medium" if flags else "low"
    return {"remittances": txs, "lrs_threshold": cfg["lrs_threshold"], "high_risk_countries": sorted(hrc)}


class RemitScreenBody(BaseModel):
    model_config = ConfigDict(extra="forbid")

    # The amount is an input to a server-side score, never a value the client can set on a
    # decision: bounds keep NaN/Infinity/negatives out of the arithmetic.
    amount: float = Field(gt=0, le=100_000_000, allow_inf_nan=False)
    country: str = Field(min_length=2, max_length=60)
    purpose_code: str = Field(min_length=2, max_length=20)


@router.post("/remittance/screen")
def screen_remittance(body: RemitScreenBody, user: dict = Depends(bank_only)):
    with session() as conn:
        cfg, _ = _thresholds(conn, user["bank_id"])
    hrc = set(cfg["high_risk_countries"])
    lo = cfg["lrs_threshold"] * cfg["lrs_band_low"]
    checks = [
        ("High-risk jurisdiction", body.country.upper() in hrc,
         f"{body.country.upper()} is on the bank watch list"),
        ("LRS declaration line", lo <= body.amount < cfg["lrs_threshold"],
         f"₹{body.amount:,.0f} sits just under the ₹{cfg['lrs_threshold']:,} line"),
        ("Purpose/value mismatch", body.purpose_code.upper() in ("GIFT", "TRADE") and body.amount > 500_000,
         f"'{body.purpose_code}' declared for ₹{body.amount:,.0f}"),
        ("Structuring band", cfg["structuring_threshold"] * cfg["structuring_band_low"] <= body.amount < cfg["structuring_threshold"],
         "Amount inside the sub-threshold band"),
    ]
    hits = [{"check": c, "triggered": t, "detail": d} for c, t, d in checks]
    score = min(100, sum(30 if t else 0 for _, t, _ in checks) + (10 if body.amount > 500_000 else 0))
    return {
        "score": score,
        "severity": "critical" if score >= 80 else "high" if score >= 60 else "medium" if score >= 30 else "low",
        "checks": hits,
        "recommendation": "Escalate for RFI" if score >= 60 else "Monitor" if score >= 30 else "Auto-clear",
    }


# --------------------------------------------------------------------------- #
# FIU-IND Section 12A RFI
# --------------------------------------------------------------------------- #
def _build_package(conn, rfi: dict, bank: dict) -> dict:
    alerts = rows(
        conn.execute(
            "SELECT * FROM alerts WHERE bank_id = ? AND customer_id = ? AND status != 'cleared' "
            "ORDER BY score DESC",
            (rfi["bank_id"], rfi["customer_id"]),
        )
    )
    cust = conn.execute("SELECT token, pan_masked, mobile_masked, city FROM customers WHERE id = ?",
                        (rfi["customer_id"],)).fetchone()
    txns = rows(
        conn.execute(
            "SELECT t.ref, t.ts, t.amount, t.direction, t.channel, t.purpose_code, t.origin_country, "
            "t.counterparty_vpa_masked, b.code AS bank_code FROM transactions t JOIN banks b ON b.id = t.bank_id "
            "WHERE t.customer_id = ? AND t.bank_id = ? ORDER BY t.ts DESC LIMIT 25",
            (rfi["customer_id"], rfi["bank_id"]),
        )
    )
    consent = conn.execute(
        "SELECT granted FROM consents WHERE customer_id = ? AND purpose = 'regulatory_reporting'",
        (rfi["customer_id"],),
    ).fetchone()
    cfg, version = _thresholds(conn, rfi["bank_id"])
    return {
        "header": {
            "reference": rfi["ref"],
            "authority": "Financial Intelligence Unit – India (FIU-IND)",
            "legal_basis": f"Section {rfi['section']}, Prevention of Money Laundering Act, 2002",
            "request_received": rfi["created_at"],
            "response_due": rfi["due_at"],
            "status": rfi["status"],
        },
        "reporting_entity": {
            "name": bank["name"],
            "code": bank["code"],
            "principal_officer": rfi["officer"],
            "threshold_version": version,
        },
        "subject": {
            "customer_token": cust["token"],
            "pan_masked": cust["pan_masked"],
            "mobile_masked": cust["mobile_masked"],
            "city": cust["city"],
            "identity_annexure": "Held in bank KYC vault; attached out-of-band. Not stored on the platform.",
        },
        "consent_basis": {
            "purpose": "regulatory_reporting",
            "granted": bool(consent["granted"]) if consent else False,
            "note": "Statutory obligation under PMLA overrides consent withdrawal for reporting; "
                    "the customer is notified in their portal.",
        },
        "risk_findings": [
            {
                "rule": a["rule_code"],
                "title": a["title"],
                "severity": a["severity"],
                "score": a["score"],
                "narrative": a["narrative"],
                "evidence": jloads(a["evidence"], []),
            }
            for a in alerts
        ],
        "tokenised_transaction_extract": txns,
        "screening_parameters": {
            "structuring_threshold": cfg["structuring_threshold"],
            "velocity_window_hours": cfg["velocity_window_hours"],
            "fan_in_min_counterparties": cfg["fan_in_min_counterparties"],
            "lrs_threshold": cfg["lrs_threshold"],
            "high_risk_countries": cfg["high_risk_countries"],
        },
        "attestation": {
            "officer": rfi["officer"],
            "declaration": "I certify that the tokenised extract above is a true record of this "
                           "institution's systems for the subject referenced.",
            "generated_at": datetime.utcnow().isoformat(timespec="seconds"),
        },
    }


def _seal(package: dict) -> str:
    return hashlib.sha256(json.dumps(package, sort_keys=True, default=str).encode()).hexdigest()


@router.get("/rfis")
def rfi_list(user: dict = Depends(bank_only)):
    with session() as conn:
        items = rows(
            conn.execute(
                "SELECT r.*, c.token, c.display_name FROM rfis r JOIN customers c ON c.id = r.customer_id "
                "WHERE r.bank_id = ? ORDER BY r.created_at DESC",
                (user["bank_id"],),
            )
        )
    for item in items:
        item["requested_items"] = jloads(item["requested_items"], [])
        item["days_to_due"] = (date.fromisoformat(item["due_at"][:10]) - date.today()).days
    return {"rfis": items}


class RfiBody(BaseModel):
    model_config = ConfigDict(extra="forbid")

    customer_id: int = Field(ge=1)
    requested_items: list[str] = Field(default_factory=list, max_length=12)
    due_days: int = Field(default=7, ge=1, le=180)


@router.post("/rfis")
def rfi_create(body: RfiBody, user: dict = Depends(bank_only)):
    with session() as conn:
        cust = conn.execute(
            "SELECT c.* FROM customers c JOIN vault_kyc v ON v.customer_id = c.id AND v.bank_id = ? "
            "WHERE c.id = ?",
            (user["bank_id"], body.customer_id),
        ).fetchone()
        if not cust:
            raise HTTPException(404, "Customer not linked to this institution")
        seq = conn.execute("SELECT COUNT(*) c FROM rfis").fetchone()["c"] + 413
        ref = f"FIU/RFI/{date.today().year}/{seq:04d}"
        now = datetime.utcnow()
        items = [str(i).strip()[:120] for i in body.requested_items if str(i).strip()][:12] or [
            "Beneficiary KYC extract", "Source-of-funds declaration", "Tokenised transaction extract",
        ]
        conn.execute(
            "INSERT INTO rfis (ref, bank_id, customer_id, section, status, requested_items, due_at, "
            "created_at, officer) VALUES (?,?,?,'12A','open',?,?,?,?)",
            (ref, user["bank_id"], body.customer_id, json.dumps(items),
             (now + timedelta(days=body.due_days)).strftime("%Y-%m-%d"),
             now.isoformat(timespec="seconds"), user["name"]),
        )
        rfi_id = conn.execute("SELECT id FROM rfis WHERE ref = ?", (ref,)).fetchone()["id"]
        rfi = dict(conn.execute("SELECT * FROM rfis WHERE id = ?", (rfi_id,)).fetchone())
        bank = dict(conn.execute("SELECT * FROM banks WHERE id = ?", (user["bank_id"],)).fetchone())
        package = _build_package(conn, rfi, bank)
        conn.execute("UPDATE rfis SET package = ? WHERE id = ?", (json.dumps(package), rfi_id))
    audit.log(user["email"], "bank", "rfi.generate", f"rfi:{ref}",
              {"customer_token": cust["token"], "items": items})
    return {"ok": True, "id": rfi_id, "ref": ref, "package_hash": _seal(package)}


@router.get("/rfis/{rfi_id}")
def rfi_detail(rfi_id: int, user: dict = Depends(bank_only)):
    with session() as conn:
        rfi = conn.execute(
            "SELECT * FROM rfis WHERE id = ? AND bank_id = ?", (rfi_id, user["bank_id"])
        ).fetchone()
        if not rfi:
            raise HTTPException(404, "RFI not found")
        bank = dict(conn.execute("SELECT * FROM banks WHERE id = ?", (user["bank_id"],)).fetchone())
        package = _build_package(conn, dict(rfi), bank)
        conn.execute("UPDATE rfis SET package = ? WHERE id = ?", (json.dumps(package), rfi_id))
    return {"rfi": dict(rfi, requested_items=jloads(rfi["requested_items"], [])),
            "package": package, "package_hash": _seal(package)}


@router.get("/rfis/{rfi_id}/download")
def rfi_download(rfi_id: int, user: dict = Depends(bank_only)):
    with session() as conn:
        rfi = conn.execute(
            "SELECT * FROM rfis WHERE id = ? AND bank_id = ?", (rfi_id, user["bank_id"])
        ).fetchone()
        if not rfi:
            raise HTTPException(404, "RFI not found")
        bank = dict(conn.execute("SELECT * FROM banks WHERE id = ?", (user["bank_id"],)).fetchone())
        package = _build_package(conn, dict(rfi), bank)
    body = json.dumps({"package": package, "sha256": _seal(package)}, indent=2)
    from fastapi.responses import Response

    return Response(
        content=body,
        media_type="application/json",
        headers={"Content-Disposition": f'attachment; filename="{rfi["ref"].replace("/", "_")}.json"'},
    )


@router.post("/rfis/{rfi_id}/submit")
def rfi_submit(rfi_id: int, user: dict = Depends(bank_only)):
    now = datetime.utcnow().isoformat(timespec="seconds")
    with session() as conn:
        rfi = conn.execute(
            "SELECT * FROM rfis WHERE id = ? AND bank_id = ?", (rfi_id, user["bank_id"])
        ).fetchone()
        if not rfi:
            raise HTTPException(404, "RFI not found")
        conn.execute("UPDATE rfis SET status = 'submitted', submitted_at = ? WHERE id = ?", (now, rfi_id))
    audit.log(user["email"], "bank", "rfi.submit", f"rfi:{rfi['ref']}", {"at": now})
    return {"ok": True, "status": "submitted", "submitted_at": now, "ref": rfi["ref"]}


# --------------------------------------------------------------------------- #
# audit trail
# --------------------------------------------------------------------------- #
@router.get("/audit")
def audit_trail(limit: int = Query(60, le=300), user: dict = Depends(bank_only)):
    with session() as conn:
        entries = rows(conn.execute("SELECT * FROM audit_log ORDER BY id DESC LIMIT ?", (limit,)))
    return {"entries": entries, "chain": audit.verify_chain()}


# --------------------------------------------------------------------------- #
# mule detection
# --------------------------------------------------------------------------- #
@router.get("/mules")
def mule_detection(user: dict = Depends(bank_only)):
    """Accounts that behave like mules, scored from tokenised metadata only."""
    with session() as conn:
        accounts = mules.detect(conn, user["bank_id"])
        limits = {a["customer_id"]: a for a in mules.account_limits(conn, user["bank_id"])}
    for account in accounts:
        limit = limits.get(account["customer_id"])
        account["limit"] = limit
    return {
        "summary": mules.summary(accounts),
        "accounts": accounts,
        "confirmed": [a for a in accounts if a["confirmed"]],
        "suspects": [a for a in accounts if not a["confirmed"] and a["signals"]],
        "controls": {
            "fan_in_min": mules.FAN_IN_MIN,
            "pass_through_ratio": mules.PASS_THROUGH_RATIO,
            "pass_through_min": mules.PASS_THROUGH_MIN,
            "velocity_day": mules.VELOCITY_DAY,
            "window_days": mules.WINDOW_DAYS,
        },
    }


# --------------------------------------------------------------------------- #
# per-account limits
# --------------------------------------------------------------------------- #
class LimitBody(BaseModel):
    model_config = ConfigDict(extra="forbid")

    daily_limit: float = Field(gt=0, le=100_000_000)
    monthly_limit: float = Field(gt=0, le=1_000_000_000)
    single_txn_limit: float = Field(gt=0, le=100_000_000)
    velocity_cap: int = Field(gt=0, le=1000)
    auto_hold: bool = False


@router.get("/account-limits")
def account_limit_list(user: dict = Depends(bank_only)):
    with session() as conn:
        items = mules.account_limits(conn, user["bank_id"])
    return {
        "limits": items,
        "breached": sum(1 for a in items if a["status"] == "breached"),
        "near": sum(1 for a in items if a["status"] == "near"),
    }


@router.put("/account-limits/{customer_id}")
def account_limit_set(customer_id: int, body: LimitBody, user: dict = Depends(bank_only)):
    now = datetime.utcnow().isoformat(timespec="seconds")
    with session() as conn:
        if not conn.execute(
            "SELECT 1 FROM vault_kyc WHERE bank_id = ? AND customer_id = ?", (user["bank_id"], customer_id)
        ).fetchone():
            raise HTTPException(404, "No account of this customer is held by your institution")
        conn.execute(
            "INSERT INTO account_limits (bank_id, customer_id, daily_limit, monthly_limit, single_txn_limit, "
            "velocity_cap, auto_hold, updated_at) VALUES (?,?,?,?,?,?,?,?) "
            "ON CONFLICT(bank_id, customer_id) DO UPDATE SET daily_limit = excluded.daily_limit, "
            "monthly_limit = excluded.monthly_limit, single_txn_limit = excluded.single_txn_limit, "
            "velocity_cap = excluded.velocity_cap, auto_hold = excluded.auto_hold, updated_at = excluded.updated_at",
            (
                user["bank_id"], customer_id, body.daily_limit, body.monthly_limit,
                body.single_txn_limit, body.velocity_cap, 1 if body.auto_hold else 0, now,
            ),
        )
    audit.log(user["email"], "bank", "limit.set", f"customer:{customer_id}",
              {"daily": body.daily_limit, "monthly": body.monthly_limit,
               "single": body.single_txn_limit, "velocity": body.velocity_cap,
               "auto_hold": body.auto_hold})
    return {"ok": True}


@router.get("/negative-vpas")
def negative_vpas(user: dict = Depends(bank_only)):
    """Watchlist + live monitoring counters for the dashboard strip."""
    with session() as conn:
        watch = mules.nur_watch(conn, user["bank_id"])
        recent = rows(
            conn.execute(
                "SELECT t.ref, t.ts, t.amount, t.direction, n.vpa_masked, n.category, c.display_name "
                "FROM transactions t JOIN nur n ON n.vpa_token = t.counterparty_vpa_token "
                "LEFT JOIN customers c ON c.id = t.customer_id "
                "WHERE t.bank_id = ? ORDER BY t.ts DESC LIMIT 12",
                (user["bank_id"],),
            )
        )
    return {**watch, "recent": recent}
