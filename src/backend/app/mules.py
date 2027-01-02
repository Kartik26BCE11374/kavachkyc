"""Mule-account detection and per-account limit monitoring.

Both views are computed from tokenised metadata only: amounts, channels, timestamps and
counterparty tokens. A "mule" here is an account whose credits come from an unusually wide
set of senders and which forwards most of that value onward — optionally to a beneficiary
that the consortium has already listed.
"""

from __future__ import annotations

from datetime import date, datetime, timedelta

from .db import jloads, rows

WINDOW_DAYS = 30
FAN_IN_MIN = 5
PASS_THROUGH_RATIO = 0.55
PASS_THROUGH_MIN = 100_000
VELOCITY_DAY = 8


def _band(score: int, confirmed: bool) -> str:
    if confirmed:
        return "confirmed"
    if score >= 70:
        return "critical"
    if score >= 50:
        return "high"
    if score >= 30:
        return "medium"
    return "low"


def _account_rows(conn, bank_id: int) -> list[dict]:
    return rows(
        conn.execute(
            "SELECT c.id, c.display_name, c.token, c.pan_masked, c.is_dummy, c.is_mule, "
            "v.account_masked, v.kyc_status, v.risk_band, v.linked_at "
            "FROM vault_kyc v JOIN customers c ON c.id = v.customer_id "
            "WHERE v.bank_id = ? ORDER BY c.display_name",
            (bank_id,),
        )
    )


def detect(conn, bank_id: int) -> list[dict]:
    """Score every account the bank holds for mule behaviour."""
    since = (datetime.utcnow() - timedelta(days=WINDOW_DAYS)).strftime("%Y-%m-%dT%H:%M:%S")
    nur = {
        r["vpa_token"]: r
        for r in rows(conn.execute("SELECT vpa_token, vpa_masked, category, status FROM nur"))
    }
    limits = {r["customer_id"]: r for r in rows(conn.execute(
        "SELECT * FROM account_limits WHERE bank_id = ?", (bank_id,)))}
    txs_by_customer: dict[int, list[dict]] = {}
    for t in rows(
        conn.execute(
            "SELECT customer_id, direction, amount, counterparty_token, counterparty_vpa_token, ts, channel "
            "FROM transactions WHERE bank_id = ? AND ts >= ?",
            (bank_id, since),
        )
    ):
        txs_by_customer.setdefault(t["customer_id"], []).append(t)

    out = []
    for account in _account_rows(conn, bank_id):
        txs = txs_by_customer.get(account["id"], [])
        credits = [t for t in txs if t["direction"] == "IN"]
        debits = [t for t in txs if t["direction"] == "OUT"]
        senders = {t["counterparty_token"] for t in credits}
        receivers = {t["counterparty_token"] for t in debits}
        in_total = sum(t["amount"] for t in credits)
        out_total = sum(t["amount"] for t in debits)
        nur_hits = [t for t in txs if t["counterparty_vpa_token"] in nur]
        per_day: dict[str, int] = {}
        for t in txs:
            per_day[t["ts"][:10]] = per_day.get(t["ts"][:10], 0) + 1
        peak = max(per_day.values(), default=0)
        ratio = (out_total / in_total) if in_total else 0.0

        score = 0
        if len(senders) >= FAN_IN_MIN:
            score += min(40, len(senders) * 4)
        if nur_hits:
            score += min(30, len(nur_hits) * 15)
        if ratio >= PASS_THROUGH_RATIO and in_total >= PASS_THROUGH_MIN:
            score += 20
        if peak >= VELOCITY_DAY:
            score += 10
        confirmed = bool(account["is_mule"])
        score = min(100, score + (25 if confirmed else 0))
        band = _band(score, confirmed)

        signals = []
        if len(senders) >= FAN_IN_MIN:
            signals.append(f"fan-in from {len(senders)} counterparties")
        if ratio >= PASS_THROUGH_RATIO and in_total >= PASS_THROUGH_MIN:
            window = f"within {WINDOW_DAYS}d"
            signals.append(
                f"{int(ratio * 100)}% of credits forwarded {window}" if ratio <= 1.2
                else f"forwarded {ratio:.1f}× the credits received {window}"
            )
        if nur_hits:
            signals.append(f"{len(nur_hits)} transfer(s) to listed beneficiaries")
        if peak >= VELOCITY_DAY:
            signals.append(f"{peak} transactions on the busiest day")

        limit = limits.get(account["id"])
        out.append(
            {
                "customer_id": account["id"],
                "name": account["display_name"],
                "token": account["token"],
                "pan_masked": account["pan_masked"],
                "account_masked": account["account_masked"],
                "kyc_status": account["kyc_status"],
                "risk_band": account["risk_band"],
                "is_dummy": bool(account["is_dummy"]),
                "confirmed": confirmed,
                "score": score,
                "band": band,
                "senders": len(senders),
                "receivers": len(receivers),
                "credits": len(credits),
                "debits": len(debits),
                "in_total": round(in_total, 2),
                "out_total": round(out_total, 2),
                "forward_ratio": round(ratio, 3),
                "peak_day": peak,
                "signals": signals,
                "vpas": sorted({
                    nur[t["counterparty_vpa_token"]]["vpa_masked"] for t in nur_hits
                }),
                "daily_limit": limit["daily_limit"] if limit else None,
                "limit_status": _limit_status(limit["daily_limit"], out_total) if limit else None,
                "last_activity": max((t["ts"] for t in txs), default=None),
            }
        )
    out.sort(key=lambda a: (-a["score"], a["name"]))
    return out


def _limit_status(limit: float | None, used: float) -> str:
    if not limit:
        return "unset"
    used_ratio = used / limit if limit else 0
    if used_ratio > 1:
        return "breached"
    if used_ratio >= 0.85:
        return "near"
    return "within"


def summary(accounts: list[dict]) -> dict:
    confirmed = [a for a in accounts if a["confirmed"]]
    suspects = [a for a in accounts if a["band"] in ("critical", "high") and not a["confirmed"]]
    return {
        "accounts": len(accounts),
        "confirmed": len(confirmed),
        "suspects": len(suspects),
        "with_signals": sum(1 for a in accounts if a["signals"]),
        "nur_linked": sum(1 for a in accounts if a["vpas"]),
        "value_forwarded": round(sum(a["out_total"] for a in confirmed), 2),
        "window_days": WINDOW_DAYS,
    }


def account_limits(conn, bank_id: int) -> list[dict]:
    """Per-account limits with how much of each window is already spent."""
    today = date.today().isoformat()
    month = today[:7]
    accounts = rows(
        conn.execute(
            "SELECT c.id, c.display_name, c.token, v.account_masked, v.risk_band, v.kyc_status, "
            "l.daily_limit, l.monthly_limit, l.single_txn_limit, l.velocity_cap, l.auto_hold, l.updated_at "
            "FROM account_limits l "
            "JOIN customers c ON c.id = l.customer_id "
            "JOIN vault_kyc v ON v.customer_id = l.customer_id AND v.bank_id = l.bank_id "
            "WHERE l.bank_id = ? ORDER BY c.display_name",
            (bank_id,),
        )
    )
    spend = {
        r["customer_id"]: r
        for r in rows(
            conn.execute(
                "SELECT customer_id, "
                "SUM(CASE WHEN substr(ts,1,10) = ? THEN amount ELSE 0 END) AS today, "
                "SUM(CASE WHEN substr(ts,1,7) = ? THEN amount ELSE 0 END) AS month, "
                "MAX(amount) AS largest "
                "FROM transactions WHERE bank_id = ? AND direction = 'OUT' GROUP BY customer_id",
                (today, month, bank_id),
            )
        )
    }
    out = []
    for a in accounts:
        used = spend.get(a["id"], {})
        used_today = used.get("today") or 0
        used_month = used.get("month") or 0
        largest = used.get("largest") or 0
        ratio = (used_today / a["daily_limit"]) if a["daily_limit"] else 0
        status = "breached" if ratio > 1 else "near" if ratio >= 0.85 else "within"
        reason = "" if status == "within" else "daily cap"
        if largest > a["single_txn_limit"]:
            status = "breached"
            reason = "single-txn cap"
        out.append(
            {
                "customer_id": a["id"],
                "name": a["display_name"],
                "token": a["token"],
                "account_masked": a["account_masked"],
                "risk_band": a["risk_band"],
                "kyc_status": a["kyc_status"],
                "daily_limit": a["daily_limit"],
                "monthly_limit": a["monthly_limit"],
                "single_txn_limit": a["single_txn_limit"],
                "velocity_cap": a["velocity_cap"],
                "auto_hold": bool(a["auto_hold"]),
                "used_today": round(used_today, 2),
                "used_month": round(used_month, 2),
                "largest_txn": round(largest, 2),
                "utilisation": round(ratio, 3),
                "status": status,
                "reason": reason,
                "updated_at": a["updated_at"],
            }
        )
    return out


def nur_watch(conn, bank_id: int) -> dict:
    """The Negative UPI Registry as the bank's own screen sees it."""
    entries = rows(
        conn.execute(
            "SELECT n.id, n.vpa_masked, n.vpa_token, n.category, n.reason, n.status, n.source, n.added_at, "
            "n.hits, n.reported_by, "
            "(SELECT COUNT(*) FROM transactions t WHERE t.counterparty_vpa_token = n.vpa_token "
            " AND t.bank_id = ?) AS exposure, "
            "(SELECT COALESCE(SUM(t.amount),0) FROM transactions t WHERE t.counterparty_vpa_token = n.vpa_token "
            " AND t.bank_id = ?) AS exposure_value "
            "FROM nur n ORDER BY n.status = 'active' DESC, exposure DESC, n.added_at DESC LIMIT 12",
            (bank_id, bank_id),
        )
    )
    held = conn.execute(
        "SELECT COUNT(*) c FROM enforcement WHERE bank_id = ? AND active = 1", (bank_id,)
    ).fetchone()["c"]
    return {
        "entries": entries,
        "active": sum(1 for e in entries if e["status"] == "active"),
        "blocked": sum(1 for e in entries if e["status"] == "blocked"),
        "exposure_txns": sum(e["exposure"] for e in entries),
        "exposure_value": round(sum(e["exposure_value"] for e in entries), 2),
        "holds": held,
    }
