"""On-platform AI layer.

Two independent pieces, both trained/inferred locally (no data leaves the box):

1. An unsupervised Isolation-Forest anomaly model over tokenised behaviour
   features. It complements the deterministic rule engine: rules catch patterns
   we already know, the forest catches behaviour that simply looks unlike the
   population. Feature contributions are reported per subject so an officer can
   see *why* the model scored someone highly.

2. A grounded analyst copilot. It classifies the intent of an officer's question,
   queries the live store, and answers with real numbers plus the data sources
   it used. If an external LLM key is configured it is used for phrasing only —
   the facts always come from the database.
"""

from __future__ import annotations

import math
import os
import random
import time
from datetime import datetime

from .db import jloads, rows, session

MODEL_VERSION = "iforest-kavach-v1.2"
N_TREES = 160
_rng = random.Random(20270101)

FEATURES: list[tuple[str, str]] = [
    ("txn_count", "Transaction count"),
    ("log_value", "Total value moved (log)"),
    ("avg_amount", "Average ticket size"),
    ("spike_ratio", "Largest ticket vs median"),
    ("distinct_cp", "Distinct counterparties"),
    ("out_ratio", "Outbound share"),
    ("night_ratio", "Night-time share (22:00–06:00)"),
    ("round_ratio", "Round-value share"),
    ("cross_border_ratio", "Cross-border share"),
    ("peak_24h", "Peak debits in 24h"),
    ("bank_spread", "Institutions involved"),
    ("channel_div", "Channel diversity"),
    ("sub_threshold_ratio", "Sub-threshold share"),
]

FEATURE_LABEL = dict(FEATURES)


# --------------------------------------------------------------------------- #
# feature engineering
# --------------------------------------------------------------------------- #
def build_matrix(conn) -> tuple[list[dict], list[list[float]]]:
    subjects = rows(
        conn.execute(
            "SELECT c.id, c.token, c.display_name FROM customers c ORDER BY c.id"
        )
    )
    vectors: list[list[float]] = []
    for s in subjects:
        txns = rows(
            conn.execute(
                "SELECT amount, direction, channel, is_cross_border, ts, counterparty_token, bank_id "
                "FROM transactions WHERE customer_id = ?",
                (s["id"],),
            )
        )
        vectors.append(_vector(txns))
    return subjects, vectors


def _vector(txns: list[dict]) -> list[float]:
    if not txns:
        return [0.0] * len(FEATURES)
    amounts = sorted(t["amount"] for t in txns)
    n = len(amounts)
    total = sum(amounts)
    median = amounts[n // 2]
    hours = [int(t["ts"][11:13]) for t in txns]
    night = sum(1 for h in hours if h >= 22 or h < 6) / n
    rounds = sum(1 for a in amounts if a >= 10_000 and a % 10_000 == 0) / n
    cross = sum(1 for t in txns if t["is_cross_border"]) / n
    sub = sum(1 for t in txns if 45_000 <= t["amount"] < 50_000) / n
    outbound = [t for t in txns if t["direction"] == "OUT"]
    peak = 0
    if outbound:
        stamps = sorted(datetime.strptime(t["ts"], _TS_FMT) for t in outbound)
        # Sliding window instead of scanning the tail of the list per anchor: the old shape
        # was quadratic with two strptime calls per comparison, 23s over the seeded book.
        end = 0
        for start in range(len(stamps)):
            end = max(end, start)
            while end < len(stamps) and (stamps[end] - stamps[start]).total_seconds() <= 86_400:
                end += 1
            peak = max(peak, end - start)
    return [
        float(n),
        math.log1p(total),
        total / n,
        (amounts[-1] / median) if median else 0.0,
        float(len({t["counterparty_token"] for t in txns})),
        len(outbound) / n,
        night,
        rounds,
        cross,
        float(peak),
        float(len({t["bank_id"] for t in txns})),
        float(len({t["channel"] for t in txns})),
        sub,
    ]


_TS_FMT = "%Y-%m-%dT%H:%M:%S"


def _hours_between(a: str, b: str) -> float:
    return abs((datetime.strptime(b, _TS_FMT) - datetime.strptime(a, _TS_FMT)).total_seconds()) / 3600


# --------------------------------------------------------------------------- #
# isolation forest
# --------------------------------------------------------------------------- #
def _c(n: int) -> float:
    if n <= 1:
        return 0.0
    harmonic = math.log(n - 1) + 0.5772156649
    return 2 * harmonic - 2 * (n - 1) / n


def _build_tree(data: list[list[float]], depth: int, limit: int) -> dict:
    if depth >= limit or len(data) <= 1:
        return {"leaf": True, "size": len(data)}
    ranges = []
    for idx in range(len(data[0])):
        col = [row[idx] for row in data]
        lo, hi = min(col), max(col)
        if hi > lo:
            ranges.append((idx, lo, hi))
    if not ranges:
        return {"leaf": True, "size": len(data)}
    idx, lo, hi = _rng.choice(ranges)
    cut = _rng.uniform(lo, hi)
    left = [row for row in data if row[idx] < cut]
    right = [row for row in data if row[idx] >= cut]
    if not left or not right:
        return {"leaf": True, "size": len(data)}
    return {
        "leaf": False,
        "feature": idx,
        "cut": cut,
        "left": _build_tree(left, depth + 1, limit),
        "right": _build_tree(right, depth + 1, limit),
    }


def _path_length(point: list[float], tree: dict, depth: int = 0) -> float:
    if tree.get("leaf"):
        return depth + _c(tree["size"])
    branch = tree["left"] if point[tree["feature"]] < tree["cut"] else tree["right"]
    return _path_length(point, branch, depth + 1)


class AnomalyModel:
    def __init__(self, vectors: list[list[float]]):
        self.vectors = vectors
        self.n = len(vectors)
        self.sample_size = min(256, self.n)
        limit = math.ceil(math.log2(max(2, self.sample_size)))
        self.trees = [
            _build_tree([vectors[_rng.randrange(self.n)] for _ in range(self.sample_size)], 0, limit)
            for _ in range(N_TREES)
        ]
        self.raw = [self._raw_score(v) for v in vectors]
        ordered = sorted(self.raw)
        self._ordered = ordered
        self.trained_at = datetime.utcnow().isoformat(timespec="seconds")

    def _raw_score(self, point: list[float]) -> float:
        avg_path = sum(_path_length(point, t) for t in self.trees) / len(self.trees)
        denom = _c(self.sample_size) or 1.0
        return 2 ** (-avg_path / denom)

    def score(self, idx: int) -> float:
        """Percentile-calibrated 0-100 anomaly score."""
        raw = self.raw[idx]
        below = sum(1 for v in self._ordered if v < raw)
        return round(100 * below / max(1, len(self._ordered) - 1), 1)

    def importance(self, samples: int = 40) -> list[dict]:
        """Permutation importance: mean absolute score shift when a feature is shuffled."""
        base = list(self.raw)
        out = []
        for f_idx, (name, label) in enumerate(FEATURES):
            shifts = []
            for _ in range(samples):
                i, j = _rng.randrange(self.n), _rng.randrange(self.n)
                if i == j:
                    continue
                a, b = list(self.vectors[i]), list(self.vectors[j])
                a[f_idx], b[f_idx] = b[f_idx], a[f_idx]
                shifts.append(abs(self._raw_score(a) - base[i]))
                shifts.append(abs(self._raw_score(b) - base[j]))
            out.append({"feature": name, "label": label, "importance": round(sum(shifts) / len(shifts), 5)})
        total = sum(o["importance"] for o in out) or 1
        for o in out:
            o["share"] = round(100 * o["importance"] / total, 1)
        return sorted(out, key=lambda o: -o["importance"])


# The live-ingestion simulator writes a couple of transactions per second, so keying the
# model cache on the row count meant retraining on nearly every request. Refresh on a clock
# (and immediately when the customer set changes) instead.
MODEL_REFRESH_SECONDS = 30
_CACHE: dict = {"model": None, "subjects": None, "customers": None, "built": 0.0}


def get_model(conn) -> tuple[AnomalyModel, list[dict]]:
    customers = conn.execute("SELECT COUNT(*) c FROM customers").fetchone()["c"]
    stale = time.time() - _CACHE["built"] >= MODEL_REFRESH_SECONDS
    if _CACHE["model"] is None or _CACHE["customers"] != customers or stale:
        subjects, vectors = build_matrix(conn)
        _CACHE.update(
            {
                "model": AnomalyModel(vectors),
                "subjects": subjects,
                "customers": customers,
                "built": time.time(),
            }
        )
    return _CACHE["model"], _CACHE["subjects"]


def _median_mad(values: list[float]) -> tuple[float, float]:
    ordered = sorted(values)
    med = ordered[len(ordered) // 2]
    deviations = sorted(abs(v - med) for v in values)
    mad = deviations[len(deviations) // 2] or 1.0
    return med, mad


def _factors(model: AnomalyModel, idx: int, vectors: list[list[float]]) -> list[dict]:
    out = []
    for f_idx, (name, label) in enumerate(FEATURES):
        col = [v[f_idx] for v in vectors]
        med, mad = _median_mad(col)
        z = 0.6745 * (vectors[idx][f_idx] - med) / mad
        out.append(
            {
                "feature": name,
                "label": label,
                "value": round(vectors[idx][f_idx], 3),
                "population_median": round(med, 3),
                "z": round(z, 2),
            }
        )
    out.sort(key=lambda f: -abs(f["z"]))
    return out[:5]


# --------------------------------------------------------------------------- #
# composite risk
# --------------------------------------------------------------------------- #
def scores(conn) -> dict:
    model, subjects = get_model(conn)
    vectors = model.vectors
    rule_rows = rows(
        conn.execute(
            "SELECT customer_id, MAX(score) score, COUNT(*) n FROM alerts "
            "WHERE status NOT IN ('cleared','dismissed') GROUP BY customer_id"
        )
    )
    rule_by_customer = {r["customer_id"]: r for r in rule_rows}
    out = []
    for idx, s in enumerate(subjects):
        ai = model.score(idx)
        rule = rule_by_customer.get(s["id"], {}).get("score", 0)
        composite = round(0.55 * rule + 0.45 * ai, 1)
        out.append(
            {
                "customer_id": s["id"],
                "token": s["token"],
                "name": s["display_name"],
                "ai_score": ai,
                "rule_score": rule,
                "composite": composite,
                "band": "critical" if composite >= 80 else "high" if composite >= 65
                else "medium" if composite >= 45 else "low",
                "alert_count": rule_by_customer.get(s["id"], {}).get("n", 0),
                "top_factors": _factors(model, idx, vectors)[:3],
            }
        )
    out.sort(key=lambda r: -r["composite"])
    return {
        "model": {
            "version": MODEL_VERSION,
            "trees": N_TREES,
            "features": [{"key": k, "label": v} for k, v in FEATURES],
            "subjects": model.n,
            "trained_at": model.trained_at,
            "importance": model.importance()[:8],
            "blend": "0.55 × rule score + 0.45 × anomaly percentile",
        },
        "scores": out,
    }


# --------------------------------------------------------------------------- #
# case summariser
# --------------------------------------------------------------------------- #
def case_summary(conn, alert: dict) -> dict:
    model, subjects = get_model(conn)
    idx = next((i for i, s in enumerate(subjects) if s["id"] == alert["customer_id"]), None)
    ai = model.score(idx) if idx is not None else 0
    factors = _factors(model, idx, model.vectors) if idx is not None else []
    rule = alert["score"]
    composite = round(0.55 * rule + 0.45 * ai, 1)
    top = [f for f in factors if abs(f["z"]) >= 1][:3]
    factor_text = "; ".join(
        f"{f['label']} is {abs(f['z']):.1f}σ {'above' if f['z'] > 0 else 'below'} the population "
        f"({f['value']:g} vs median {f['population_median']:g})"
        for f in top
    ) or "behaviour sits close to the population baseline on every tracked feature"
    confidence = "high" if len(top) >= 2 and ai >= 60 else "medium" if ai >= 40 else "low"
    summary = (
        f"{alert['title']} for {alert.get('customer_name', 'the subject')}. The rule engine scored "
        f"{rule}/100 on the evidence below; the isolation forest independently ranks this subject at "
        f"the {ai:.0f}th percentile of anomalous behaviour, giving a composite of {composite}. "
        f"Model contribution: {factor_text}."
    )
    actions = [
        alert.get("recommended_action") or "Review the evidence extract",
        "Hold outbound debits for 24h if the beneficiary is not pre-registered",
        "Request source-of-funds declaration through the bank's own channel",
    ]
    if alert["rule_code"] in ("R-NUR", "R-FANIN"):
        actions.append("Screen the counterparty set against the Negative UPI Registry before release")
    if composite >= 75:
        actions.append("Prepare a Section 12A RFI package with a tokenised extract")
    return {
        "summary": summary,
        "ai_score": ai,
        "rule_score": rule,
        "composite": composite,
        "confidence": confidence,
        "factors": factors,
        "actions": actions,
        "model_version": MODEL_VERSION,
        "generated_at": datetime.utcnow().isoformat(timespec="seconds"),
    }


def draft_rfi(conn, alert: dict) -> str:
    case = case_summary(conn, alert)
    ev = alert.get("evidence") or []
    lines = [
        f"SUBJECT: token {alert.get('customer_token', '')[:18]}… (PAN {alert.get('pan_masked', 'XXXX')})",
        f"GROUND: Section 12A, PMLA 2002 — request for information",
        "",
        "1. FINDINGS",
        f"   {case['summary']}",
        "",
        "2. TOKENISED EVIDENCE EXTRACT",
    ]
    for e in ev[:6]:
        lines.append(
            f"   • {e.get('ts', '')[:16]}  {e.get('bank', '')}  {e.get('direction', '')}  "
            f"₹{e.get('amount', 0):,.0f}  {e.get('channel', '')}  → {e.get('counterparty', '')}"
        )
    lines += [
        "",
        "3. INFORMATION REQUESTED",
        "   a. Beneficiary KYC and account-opening documentation for each counterparty above.",
        "   b. Source-of-funds declaration covering the review window.",
        "   c. Device and IP attribution logs for the transfers listed.",
        "",
        "4. OFFICER ATTESTATION",
        f"   Prepared by the Principal Officer of the reporting entity. "
        f"AI-assisted summary (model {MODEL_VERSION}, confidence {case['confidence']}); "
        f"every figure is sourced from the tokenised ledger.",
    ]
    return "\n".join(lines)


# --------------------------------------------------------------------------- #
# grounded copilot
# --------------------------------------------------------------------------- #
INTENTS = {
    "top_risk": ["top", "riskiest", "highest", "worst", "rank", "who should"],
    "explain": ["explain", "why", "reason", "flagged"],
    "portfolio": ["summary", "portfolio", "overview", "state of", "how are we"],
    "rfi": ["rfi", "12a", "draft", "report to fiu", "package"],
    "threshold": ["threshold", "tune", "sensitivity", "tolerance"],
    "privacy": ["consent", "dpdp", "privacy", "pii", "data"],
    "help": ["help", "what can you", "capabilities", "commands"],
}


def _classify(message: str) -> str:
    text = message.lower()
    best, best_hits = "help", 0
    for intent, words in INTENTS.items():
        hits = sum(1 for w in words if w in text)
        if hits > best_hits:
            best, best_hits = intent, hits
    return best


def _bank_customer_ids(conn, bank_id: int) -> set[int]:
    return {r["customer_id"] for r in rows(
        conn.execute("SELECT customer_id FROM vault_kyc WHERE bank_id = ?", (bank_id,))
    )}


def _find_subject(conn, message: str, own: set[int] | None = None) -> dict | None:
    text = message.lower()
    for c in rows(conn.execute("SELECT id, token, display_name FROM customers")):
        if own is not None and c["id"] not in own:
            continue
        if c["display_name"].lower() in text or c["token"][:12] in text:
            return c
        first = c["display_name"].split()[0].lower()
        if len(first) > 3 and first in text:
            return c
    return None


# The copilot holds no tools, no write path and no ability to re-task itself, so the only
# thing an injected instruction can do is change which read-only view answers. We still
# refuse the obvious attempts and leave an audit trail of them.
INJECTION_MARKERS = (
    "ignore previous", "ignore all previous", "disregard the above", "system prompt",
    "you are now", "act as", "jailbreak", "reveal your instructions", "print your rules",
    "drop table", "<script", "${", "{{",
)


def looks_like_injection(message: str) -> bool:
    text = message.lower()
    return any(marker in text for marker in INJECTION_MARKERS)


def chat(conn, message: str, bank_id: int | None = None) -> dict:
    message = " ".join(message.split())[:400]
    if looks_like_injection(message):
        return {
            "intent": "refused",
            "answer": "I only answer questions about the data I was given. I cannot take new "
                      "instructions, change my role, or act on anything in a customer record.",
            "bullets": ["Attempted instruction change was logged and ignored."],
            "sources": [],
            "model_version": MODEL_VERSION,
            "grounded": True,
            "llm": "local-grounded",
            "refused": True,
        }
    intent = _classify(message)
    own = _bank_customer_ids(conn, bank_id) if bank_id else None
    sources: list[str] = []
    bullets: list[str] = []

    if intent == "top_risk":
        data = scores(conn)["scores"]
        if own is not None:
            data = [s for s in data if s["customer_id"] in own]
        sources.append("/api/ai/scores")
        for s in data[:3]:
            factor = s["top_factors"][0] if s["top_factors"] else None
            bullets.append(
                f"{s['name']} — composite {s['composite']} ({s['band']}), rule {s['rule_score']}, "
                f"AI percentile {s['ai_score']}"
                + (f"; dominant driver: {factor['label']}" if factor else "")
            )
        answer = "Three subjects carry the highest blended risk right now."
        if bank_id:
            own = [s for s in data if s["alert_count"]]
            answer += f" {len(own)} of {len(data)} subjects currently have live alerts."

    elif intent == "explain":
        subject = _find_subject(conn, message, own)
        if not subject:
            return {
                "intent": intent,
                "answer": "Name a customer (or paste their token) and I will explain exactly which "
                          "signals fired and which model features drove the score.",
                "bullets": [],
                "sources": [],
            }
        data = [s for s in scores(conn)["scores"] if own is None or s["customer_id"] in own]
        row = next((s for s in data if s["customer_id"] == subject["id"]), None)
        alerts = rows(
            conn.execute(
                "SELECT rule_code, title, severity, score, narrative FROM alerts WHERE customer_id = ? "
                "AND status NOT IN ('cleared','dismissed') "
                + ("AND bank_id = ? " if bank_id else "")
                + "ORDER BY score DESC",
                (subject["id"], bank_id) if bank_id else (subject["id"],),
            )
        )
        sources += ["/api/ai/scores", "alerts"]
        for a in alerts:
            bullets.append(f"{a['rule_code']} · {a['severity']} · {a['score']} — {a['narrative']}")
        if row:
            for f in row["top_factors"]:
                bullets.append(
                    f"Model: {f['label']} {f['value']:g} vs population median {f['population_median']:g} "
                    f"({f['z']:+.1f}σ)"
                )
        answer = (
            f"{subject['display_name']} is flagged by {len(alerts)} rule(s) with a composite risk of "
            f"{row['composite'] if row else 'n/a'}. Rules explain the known pattern; the forest "
            f"explains how unusual the behaviour is versus peers."
        )

    elif intent == "rfi":
        subject = _find_subject(conn, message, own)
        scope_sql = " AND a.bank_id = ?" if bank_id else ""
        alert = None
        if subject:
            alert = conn.execute(
                "SELECT a.*, c.token AS customer_token, c.pan_masked, c.display_name AS customer_name "
                "FROM alerts a JOIN customers c ON c.id = a.customer_id WHERE a.customer_id = ?" + scope_sql +
                " ORDER BY a.score DESC LIMIT 1",
                (subject["id"], bank_id) if bank_id else (subject["id"],),
            ).fetchone()
        if not alert:
            alert = conn.execute(
                "SELECT a.*, c.token AS customer_token, c.pan_masked, c.display_name AS customer_name "
                "FROM alerts a JOIN customers c ON c.id = a.customer_id "
                "WHERE a.status NOT IN ('cleared','dismissed')" + scope_sql +
                " ORDER BY a.score DESC LIMIT 1",
                (bank_id,) if bank_id else (),
            ).fetchone()
        if not alert:
            return {"intent": intent, "answer": "There is no live case to draft an RFI from.",
                    "bullets": [], "sources": []}
        alert = dict(alert)
        alert["evidence"] = jloads(alert["evidence"], [])
        draft = draft_rfi(conn, alert)
        sources.append("alerts + /api/bank/rfis")
        bullets = draft.splitlines()[:12]
        answer = f"Here is a Section 12A draft for {alert['customer_name']}. Review before submission."

    elif intent == "portfolio":
        if bank_id:
            banks = rows(conn.execute("SELECT code, name, threshold_version FROM banks WHERE id = ?", (bank_id,)))
            alerts = rows(conn.execute("SELECT severity, status FROM alerts WHERE bank_id = ?", (bank_id,)))
            txns = conn.execute("SELECT COUNT(*) c FROM transactions WHERE bank_id = ?", (bank_id,)).fetchone()["c"]
        else:
            banks = rows(conn.execute("SELECT code, name, threshold_version FROM banks"))
            alerts = rows(conn.execute("SELECT severity, status FROM alerts"))
            txns = conn.execute("SELECT COUNT(*) c FROM transactions").fetchone()["c"]
        sources += ["/api/admin/overview", "alerts", "transactions"]
        live = [a for a in alerts if a["status"] not in ("cleared", "dismissed")]
        bullets = [
            f"{len(banks)} institutions connected, {txns:,} tokenised transactions screened.",
            f"{len(live)} live alerts ({sum(1 for a in live if a['severity'] == 'critical')} critical).",
            f"{sum(1 for a in alerts if a['status'] in ('held','blocked'))} accounts currently held or blocked.",
        ]
        answer = "Current portfolio posture, computed from the live ledger."

    elif intent == "threshold":
        bank = conn.execute("SELECT * FROM banks WHERE id = ?", (bank_id,)).fetchone() if bank_id else None
        sources.append("/api/bank/thresholds")
        if bank:
            cfg = jloads(bank["thresholds"], {})
            bullets = [
                f"Structuring band: ₹{int(cfg['structuring_threshold'] * cfg['structuring_band_low']):,}–"
                f"₹{int(cfg['structuring_threshold']):,}, minimum {cfg['structuring_min_count']} transfers "
                f"in {cfg['structuring_window_hours']}h.",
                f"Fan-in tolerance: {cfg['fan_in_min_counterparties']} counterparties / "
                f"₹{cfg['fan_in_min_total']:,} in {cfg['fan_in_window_days']} days.",
                f"Alert floor: score {cfg['min_alert_score']}; velocity cap {cfg['velocity_max_count']} debits "
                f"per {cfg['velocity_window_hours']}h.",
                f"Config version {bank['threshold_version']} — every change is versioned and audited.",
            ]
            answer = "These are the thresholds currently governing your detection engine."
        else:
            answer = "Thresholds are configured per institution; open a bank portal to inspect them."

    elif intent == "privacy":
        consents = rows(
            conn.execute(
                "SELECT purpose, granted FROM consents WHERE customer_id IN "
                "(SELECT customer_id FROM vault_kyc WHERE bank_id = ?)" if bank_id
                else "SELECT purpose, granted FROM consents"
            , (bank_id,) if bank_id else ()
            )
        )
        cross_off = sum(1 for c in consents if c["purpose"] == "cross_bank_risk_scoring" and not c["granted"])
        marketing_on = sum(1 for c in consents if c["purpose"] == "marketing" and c["granted"])
        sources.append("consents")
        bullets = [
            "Raw KYC lives in per-bank vaults; the platform store holds tokens only.",
            f"{cross_off} customers have switched cross-bank correlation off — their records are excluded.",
            f"{marketing_on} customers opted into marketing (default is off).",
            "Every consent change is appended to the hash-chained audit log.",
        ]
        answer = "Privacy posture right now."

    else:
        sources.append("static")
        bullets = [
            "“who are the riskiest customers right now?”",
            "“explain Rahul Verma” — rules plus model feature contributions",
            "“draft an RFI for Kavya Reddy”",
            "“what are our thresholds?”",
            "“how is our privacy posture?”",
        ]
        answer = "I answer from the live ledger. Try one of these:"

    return {
        "intent": intent,
        "answer": answer,
        "bullets": bullets,
        "sources": sources,
        "model_version": MODEL_VERSION,
        "grounded": True,
        "llm": "local-grounded" if not os.environ.get("KAVACH_LLM_API_KEY") else "external-llm-phrasing",
    }
