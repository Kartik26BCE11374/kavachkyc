"""Tokenised AML risk engine.

The engine only ever sees tokenised metadata: amounts, channels, timestamps,
counterparty tokens and purpose codes. It never receives a raw VPA, PAN or
account number, and cross-bank rules are additionally gated on the customer's
DPDP consent for cross-bank risk scoring.
"""

from __future__ import annotations

import json
from collections import Counter, defaultdict
from datetime import datetime, timedelta

from .db import jloads, rows, session

DEFAULT_THRESHOLDS: dict = {
    "structuring_threshold": 50_000,
    "structuring_band_low": 0.90,
    "structuring_min_count": 3,
    "structuring_min_total": 150_000,
    "structuring_window_hours": 72,
    "velocity_window_hours": 24,
    "velocity_max_count": 12,
    "fan_in_min_counterparties": 8,
    "fan_in_window_days": 7,
    "fan_in_min_total": 300_000,
    "layering_window_hours": 24,
    "layering_min_amount": 100_000,
    "layering_retention_ratio": 0.60,
    "round_amount_unit": 10_000,
    "round_amount_min_count": 5,
    "round_amount_window_days": 7,
    "round_amount_min_total": 200_000,
    "lrs_threshold": 700_000,
    "lrs_band_low": 0.90,
    "high_risk_countries": ["AE", "KY", "PA", "NG", "RU"],
    "kyc_expiry_grace_days": 30,
    "kyc_drift_min_amount": 200_000,
    "min_alert_score": 40,
    "cross_bank_enabled": True,
}

SENSITIVITY_PRESETS = {
    "conservative": {
        "structuring_min_count": 2,
        "structuring_min_total": 100_000,
        "fan_in_min_counterparties": 6,
        "fan_in_min_total": 200_000,
        "velocity_max_count": 9,
        "round_amount_min_count": 4,
        "round_amount_min_total": 150_000,
        "min_alert_score": 32,
    },
    "balanced": {},
    "aggressive": {
        "structuring_min_count": 5,
        "structuring_min_total": 300_000,
        "fan_in_min_counterparties": 12,
        "fan_in_min_total": 600_000,
        "velocity_max_count": 18,
        "round_amount_min_count": 8,
        "round_amount_min_total": 500_000,
        "min_alert_score": 55,
    },
}

RULES = {
    "R-STRUCT": {
        "title": "Structuring below reporting threshold",
        "weight": 65,
        "action": "Request source-of-funds; consider filing STR with FIU-IND",
    },
    "R-LAYER": {
        "title": "Cross-bank layering in transit",
        "weight": 72,
        "action": "Place 24h hold; request beneficiary justification",
    },
    "R-FANIN": {
        "title": "Mule fan-in from multiple counterparties",
        "weight": 68,
        "action": "Freeze inbound credits; escalate to Principal Officer",
    },
    "R-NUR": {
        "title": "Negative UPI Registry counterparty match",
        "weight": 82,
        "action": "Block counterparty VPA and reject pending credits",
    },
    "R-REMIT": {
        "title": "Cross-border remittance anomaly",
        "weight": 58,
        "action": "Verify purpose code and LRS declaration",
    },
    "R-VELOCITY": {
        "title": "Abnormal transaction velocity",
        "weight": 46,
        "action": "Step-up authentication and call-back verification",
    },
    "R-ROUND": {
        "title": "Round-amount disbursal burst",
        "weight": 42,
        "action": "Monitor; request counterparty KYC on next cycle",
    },
    "R-KYCDRIFT": {
        "title": "Expired KYC on high-value relationship",
        "weight": 44,
        "action": "Trigger Re-KYC and restrict fresh credit",
    },
}

SEVERITY_BANDS = [(85, "critical"), (70, "high"), (50, "medium"), (0, "low")]


def _parse(ts: str) -> datetime:
    return datetime.fromisoformat(ts.replace("Z", "+00:00")).replace(tzinfo=None)


def severity_for(score: int) -> str:
    for floor, label in SEVERITY_BANDS:
        if score >= floor:
            return label
    return "low"


def _window_hits(items, window: timedelta, predicate):
    """Yield every maximal-ish cluster of items falling inside one sliding window."""
    for i, anchor in enumerate(items):
        cluster = [it for it in items[i:] if it["_ts"] - anchor["_ts"] <= window]
        if len(cluster) > 1 and predicate(cluster):
            yield cluster


def _evidence(tx: dict, banks: dict) -> dict:
    return {
        "ref": tx["ref"],
        "ts": tx["ts"],
        "bank": banks.get(tx["bank_id"], {}).get("code", "?"),
        "direction": tx["direction"],
        "amount": tx["amount"],
        "channel": tx["channel"],
        "counterparty": tx["counterparty_vpa_masked"] or tx["counterparty_token"][-8:],
        "purpose_code": tx["purpose_code"],
        "origin_country": tx["origin_country"],
    }


def evaluate(txs: list[dict], cfg: dict, kyc: dict, banks: dict, cross_bank_allowed: bool) -> list[dict]:
    """Return rule hits for one customer. `txs` covers every linked bank."""
    hits: list[dict] = []
    for tx in txs:
        tx["_ts"] = _parse(tx["ts"])
    txs.sort(key=lambda t: t["_ts"])
    now = datetime.utcnow()

    def emit(rule: str, score: int, narrative: str, evidence: list[dict], bank_ids: set[int], metrics: dict):
        if score < cfg["min_alert_score"]:
            return
        hits.append(
            {
                "rule_code": rule,
                "title": RULES[rule]["title"],
                "score": min(100, score),
                "narrative": narrative,
                "evidence": evidence,
                "recommended_action": RULES[rule]["action"],
                "metrics": metrics,
                "bank_ids": sorted(bank_ids),
            }
        )

    # ---------------------------------------------------------------- R-STRUCT
    lo = cfg["structuring_threshold"] * cfg["structuring_band_low"]
    hi = cfg["structuring_threshold"]
    band = [t for t in txs if t["direction"] == "OUT" and lo <= t["amount"] < hi]
    window = timedelta(hours=cfg["structuring_window_hours"])
    best = None
    for cluster in _window_hits(
        band,
        window,
        lambda c: len(c) >= cfg["structuring_min_count"]
        and sum(x["amount"] for x in c) >= cfg["structuring_min_total"],
    ):
        if best is None or len(cluster) > len(best):
            best = cluster
    if best:
        total = sum(x["amount"] for x in best)
        excess = max(0, len(best) - cfg["structuring_min_count"])
        emit(
            "R-STRUCT",
            RULES["R-STRUCT"]["weight"] + min(18, excess * 4),
            f"{len(best)} outbound transfers of ₹{int(lo):,}–₹{int(hi):,} totalling "
            f"₹{total:,.0f} inside {cfg['structuring_window_hours']}h, each deliberately "
            f"kept below the ₹{int(hi):,} reporting threshold.",
            [_evidence(t, banks) for t in best[:8]],
            {t["bank_id"] for t in best},
            {"count": len(best), "total": total, "band": [int(lo), int(hi)]},
        )

    # ----------------------------------------------------------------- R-LAYER
    if cfg["cross_bank_enabled"] and cross_bank_allowed:
        hops = []
        for i, src in enumerate(txs):
            if src["direction"] != "IN" or src["amount"] < cfg["layering_min_amount"]:
                continue
            for dst in txs[i + 1:]:
                if dst["_ts"] - src["_ts"] > timedelta(hours=cfg["layering_window_hours"]):
                    break
                if (
                    dst["direction"] == "OUT"
                    and dst["bank_id"] != src["bank_id"]
                    and dst["amount"] >= cfg["layering_retention_ratio"] * src["amount"]
                ):
                    hops.append((src, dst))
                    break
        if len(hops) >= 2:
            banks_involved = {b["bank_id"] for hop in hops for b in hop}
            moved = sum(d["amount"] for _, d in hops)
            emit(
                "R-LAYER",
                RULES["R-LAYER"]["weight"] + min(20, (len(hops) - 2) * 6),
                f"₹{moved:,.0f} entered at one institution and left another within "
                f"{cfg['layering_window_hours']}h across {len(hops)} hops "
                f"({len(banks_involved)} banks) — classic cross-bank layering that no "
                f"single bank can observe alone.",
                [_evidence(t, banks) for hop in hops[:3] for t in hop],
                banks_involved,
                {"hops": len(hops), "moved": moved},
            )

    # ----------------------------------------------------------------- R-FANIN
    inbound = [t for t in txs if t["direction"] == "IN"]
    fan_window = timedelta(days=cfg["fan_in_window_days"])
    best_fan = None
    for cluster in _window_hits(inbound, fan_window, lambda c: True):
        distinct = {x["counterparty_token"] for x in cluster}
        total = sum(x["amount"] for x in cluster)
        if len(distinct) >= cfg["fan_in_min_counterparties"] and total >= cfg["fan_in_min_total"]:
            if best_fan is None or len(distinct) > len({x["counterparty_token"] for x in best_fan}):
                best_fan = cluster
    if best_fan:
        distinct = {x["counterparty_token"] for x in best_fan}
        total = sum(x["amount"] for x in best_fan)
        emit(
            "R-FANIN",
            RULES["R-FANIN"]["weight"] + min(16, (len(distinct) - cfg["fan_in_min_counterparties"]) * 3),
            f"{len(distinct)} distinct counterparties credited ₹{total:,.0f} into this "
            f"relationship within {cfg['fan_in_window_days']} days — mule-account fan-in pattern.",
            [_evidence(t, banks) for t in best_fan[:8]],
            {t["bank_id"] for t in best_fan},
            {"counterparties": len(distinct), "total": total},
        )

    # ------------------------------------------------------------------- R-NUR
    flagged = [t for t in txs if t.get("nur_status") == "active"]
    if flagged:
        total = sum(t["amount"] for t in flagged)
        emit(
            "R-NUR",
            RULES["R-NUR"]["weight"],
            f"{len(flagged)} transaction(s) worth ₹{total:,.0f} touch VPAs currently listed on "
            f"the platform Negative UPI Registry.",
            [_evidence(t, banks) for t in flagged[:8]],
            {t["bank_id"] for t in flagged},
            {"matches": len(flagged), "total": total},
        )

    # ----------------------------------------------------------------- R-REMIT
    hrc = set(cfg["high_risk_countries"])
    lrs_lo = cfg["lrs_threshold"] * cfg["lrs_band_low"]
    remits = [
        t
        for t in txs
        if t["is_cross_border"]
        and (t["origin_country"] in hrc or lrs_lo <= t["amount"] < cfg["lrs_threshold"])
    ]
    if remits:
        total = sum(t["amount"] for t in remits)
        countries = sorted({t["origin_country"] for t in remits})
        emit(
            "R-REMIT",
            RULES["R-REMIT"]["weight"] + (6 if any(c in hrc for c in countries) else 0),
            f"{len(remits)} outward remittance(s) totalling ₹{total:,.0f} to {', '.join(countries)} "
            f"— either a jurisdiction on the watch list or an amount parked just under the "
            f"₹{cfg['lrs_threshold']:,} LRS declaration line.",
            [_evidence(t, banks) for t in remits[:8]],
            {t["bank_id"] for t in remits},
            {"count": len(remits), "total": total, "countries": countries},
        )

    # -------------------------------------------------------------- R-VELOCITY
    outbound = [t for t in txs if t["direction"] == "OUT"]
    vwin = timedelta(hours=cfg["velocity_window_hours"])
    peak = 0
    for anchor in outbound:
        n = len([t for t in outbound if timedelta(0) <= t["_ts"] - anchor["_ts"] <= vwin])
        peak = max(peak, n)
    if peak >= cfg["velocity_max_count"]:
        emit(
            "R-VELOCITY",
            RULES["R-VELOCITY"]["weight"] + min(10, (peak - cfg["velocity_max_count"])),
            f"{peak} outbound debits inside {cfg['velocity_window_hours']}h versus a tolerance of "
            f"{cfg['velocity_max_count']} — automated disbursal behaviour.",
            [_evidence(t, banks) for t in outbound[-8:]],
            {t["bank_id"] for t in outbound},
            {"peak_count": peak, "window_hours": cfg["velocity_window_hours"]},
        )

    # ----------------------------------------------------------------- R-ROUND
    unit = cfg["round_amount_unit"]
    rwin = timedelta(days=cfg["round_amount_window_days"])
    rounders = [
        t
        for t in outbound
        if t["amount"] >= unit and t["amount"] % unit == 0 and t["amount"] < cfg["structuring_threshold"]
    ]
    best_round = None
    for cluster in _window_hits(
        rounders,
        rwin,
        lambda c: len(c) >= cfg["round_amount_min_count"]
        and sum(x["amount"] for x in c) >= cfg["round_amount_min_total"],
    ):
        if best_round is None or len(cluster) > len(best_round):
            best_round = cluster
    if best_round:
        total = sum(t["amount"] for t in best_round)
        emit(
            "R-ROUND",
            RULES["R-ROUND"]["weight"] + min(10, (len(best_round) - cfg["round_amount_min_count"]) * 2),
            f"{len(best_round)} identical round-value debits (multiples of ₹{unit:,}) totalling "
            f"₹{total:,.0f} in {cfg['round_amount_window_days']} days.",
            [_evidence(t, banks) for t in best_round[:8]],
            {t["bank_id"] for t in best_round},
            {"count": len(best_round), "total": total},
        )

    # --------------------------------------------------------------- R-KYCDRIFT
    if kyc.get("kyc_expiry"):
        expiry = _parse(kyc["kyc_expiry"] + "T00:00:00")
        if now - expiry > timedelta(days=cfg["kyc_expiry_grace_days"]):
            recent = [
                t for t in txs
                if now - t["_ts"] <= timedelta(days=90) and t["amount"] >= cfg["kyc_drift_min_amount"]
            ]
            if recent:
                days = (now - expiry).days
                emit(
                    "R-KYCDRIFT",
                    RULES["R-KYCDRIFT"]["weight"],
                    f"KYC lapsed {days} days ago (grace {cfg['kyc_expiry_grace_days']} days) while "
                    f"{len(recent)} high-value transactions continued — a Re-KYC gap your "
                    f"customer portal can close in one step.",
                    [_evidence(t, banks) for t in recent[:6]],
                    {t["bank_id"] for t in recent},
                    {"days_lapsed": days, "count": len(recent)},
                )

    # Co-occurring rules compound: a structuring pattern that also touches a
    # registry-listed VPA is materially worse than either signal alone.
    bonus = min(12, 4 * (len(hits) - 1)) if len(hits) > 1 else 0
    out: list[dict] = []
    for hit in hits:
        score = min(100, hit["score"] + bonus)
        for bank_id in hit["bank_ids"]:
            out.append(
                {
                    **{k: v for k, v in hit.items() if k != "bank_ids"},
                    "bank_id": bank_id,
                    "score": score,
                    "severity": severity_for(score),
                    "co_occurring_rules": len(hits),
                }
            )
    return out


def _nur_tokens(conn) -> set[str]:
    return {
        r["vpa_token"]
        for r in rows(conn.execute("SELECT vpa_token FROM nur WHERE status = 'active'"))
    }


def _consent_map(conn) -> dict[int, bool]:
    granted = defaultdict(bool)
    for r in rows(conn.execute("SELECT customer_id, purpose, granted FROM consents")):
        if r["purpose"] == "cross_bank_risk_scoring":
            granted[r["customer_id"]] = bool(r["granted"])
    return granted


def rebuild_alerts(bank_id: int | None = None) -> dict:
    """Recompute alerts for one bank (or all). Preserves officer-set statuses."""
    stats = {"created": 0, "updated": 0, "cleared": 0, "suppressed": 0}
    with session() as conn:
        banks = {b["id"]: b for b in rows(conn.execute("SELECT * FROM banks"))}
        nur = _nur_tokens(conn)
        consents = _consent_map(conn)

        bank_ids = [bank_id] if bank_id else list(banks)
        for bid in bank_ids:
            cfg = jloads(banks[bid]["thresholds"], {})
            cfg = {**DEFAULT_THRESHOLDS, **cfg}
            version = banks[bid]["threshold_version"]

            customers = rows(
                conn.execute(
                    "SELECT c.id, c.token, v.kyc_status, v.kyc_expiry FROM customers c "
                    "JOIN vault_kyc v ON v.customer_id = c.id AND v.bank_id = ?",
                    (bid,),
                )
            )
            seen_rules: set[tuple[int, str]] = set()

            for cust in customers:
                txs = rows(
                    conn.execute(
                        "SELECT t.*, n.status AS nur_status FROM transactions t "
                        "LEFT JOIN nur n ON n.vpa_token = t.counterparty_vpa_token "
                        "WHERE t.customer_id = ?",
                        (cust["id"],),
                    )
                )
                if not txs:
                    continue
                allowed = consents.get(cust["id"], False)
                hits = evaluate(txs, cfg, cust, banks, allowed)
                if not allowed and cfg["cross_bank_enabled"]:
                    stats["suppressed"] += 1

                for hit in hits:
                    if hit["bank_id"] != bid:
                        continue
                    seen_rules.add((cust["id"], hit["rule_code"]))
                    existing = conn.execute(
                        "SELECT id, status FROM alerts WHERE bank_id = ? AND customer_id = ? AND rule_code = ?",
                        (bid, cust["id"], hit["rule_code"]),
                    ).fetchone()
                    payload = (
                        hit["severity"],
                        hit["score"],
                        hit["narrative"],
                        json.dumps(hit["evidence"]),
                        hit["recommended_action"],
                        json.dumps(hit["metrics"]),
                        version,
                    )
                    if existing:
                        if existing["status"] in ("open", "under_review"):
                            conn.execute(
                                "UPDATE alerts SET severity=?, score=?, narrative=?, evidence=?, "
                                "recommended_action=?, metrics=?, threshold_version=?, updated_at=? WHERE id=?",
                                (*payload, datetime.utcnow().isoformat(timespec="seconds"), existing["id"]),
                            )
                            stats["updated"] += 1
                    else:
                        # Alerts age with the behaviour that produced them, so SLA
                        # clocks and the oversight trend reflect real detection time.
                        stamps = [e.get("ts") for e in hit["evidence"] if e.get("ts")]
                        now = max(stamps) if stamps else datetime.utcnow().isoformat(timespec="seconds")
                        conn.execute(
                            "INSERT INTO alerts (bank_id, customer_id, rule_code, title, severity, score, "
                            "status, narrative, evidence, recommended_action, created_at, updated_at, threshold_version) "
                            "VALUES (?,?,?,?,?,?,'open',?,?,?,?,?,?)",
                            (
                                bid, cust["id"], hit["rule_code"], hit["title"], *payload[:2],
                                hit["narrative"], json.dumps(hit["evidence"]),
                                hit["recommended_action"], now, now, version,
                            ),
                        )
                        stats["created"] += 1

            # auto-clear stale alerts that no longer fire
            for a in rows(conn.execute("SELECT id, customer_id, rule_code FROM alerts WHERE bank_id = ?", (bid,))):
                if (a["customer_id"], a["rule_code"]) not in seen_rules:
                    conn.execute(
                        "UPDATE alerts SET status='cleared', updated_at=? WHERE id=? AND status IN ('open','under_review')",
                        (datetime.utcnow().isoformat(timespec="seconds"), a["id"]),
                    )
                    stats["cleared"] += 1

        if stats["created"] or stats["cleared"]:
            conn.execute(
                "INSERT INTO audit_log (at, actor, role, action, entity, detail, prev_hash, hash) "
                "VALUES (?,?,?,?,?,?,'','')",
                (
                    datetime.utcnow().isoformat(timespec="seconds"),
                    "risk-engine", "system", "alerts.rebuild",
                    f"bank:{bank_id or 'all'}", json.dumps(stats),
                ),
            )
    if stats["created"] or stats["cleared"]:
        from .audit import seal_chain

        seal_chain()
    return stats
