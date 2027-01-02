"""Detection engine: the planted typologies must raise alerts on tokenised metadata only."""

from __future__ import annotations

RULE_CODES = {
    "R-STRUCT", "R-FANIN", "R-VELOCITY", "R-LAYER", "R-ROUND",
    "R-REMIT", "R-NUR", "R-KYCDRIFT",
}


def test_engine_raises_alerts_on_the_seeded_data(client):
    from app.db import rows, session

    with session() as conn:
        alerts = rows(conn.execute("SELECT rule_code, score, customer_id FROM alerts"))

    assert alerts, "the seeded dataset should produce alerts"
    assert {a["rule_code"] for a in alerts} <= RULE_CODES
    assert all(0 <= a["score"] <= 100 for a in alerts)


def test_cross_bank_structuring_is_detected(client):
    """Rahul splits payments below the reporting threshold across HDFC and ICICI."""

    from app.db import rows, session

    with session() as conn:
        customer = rows(conn.execute(
            "SELECT id FROM customers WHERE email = ?", ("rahul.verma@example.com",)
        ))[0]
        rules = {
            row["rule_code"]
            for row in rows(conn.execute(
                "SELECT rule_code FROM alerts WHERE customer_id = ?", (customer["id"],)))
        }

    assert "R-STRUCT" in rules or "R-LAYER" in rules


def test_clean_customer_stays_below_the_alert_threshold(client):
    """Priya is the false-positive control: affluent but legitimate."""

    from app.db import rows, session

    with session() as conn:
        customer = rows(conn.execute(
            "SELECT id FROM customers WHERE email = ?", ("priya.sharma@example.com",)
        ))[0]
        alerts = rows(conn.execute(
            "SELECT score FROM alerts WHERE customer_id = ?", (customer["id"],)))

    assert all(alert["score"] < 95 for alert in alerts)


def test_peak_window_feature_matches_the_brute_force_reference():
    """The sliding-window peak must equal the naive 24h count it replaced.

    The naive version was quadratic with two strptime calls per comparison and took ~23s
    over the seeded book, which left the AI page spinning; this keeps the value honest.
    """

    from app import ai

    stamps = [
        "2027-01-01T00:00:00", "2027-01-01T01:00:00", "2027-01-01T05:00:00",
        "2027-01-01T23:30:00", "2027-01-02T06:00:00", "2027-01-02T07:00:00",
        "2027-01-03T00:00:00", "2027-01-03T00:00:30",
    ]
    txns = [
        {
            "amount": 1_000.0, "direction": "OUT", "channel": "IMPS", "is_cross_border": 0,
            "ts": ts, "counterparty_token": f"tok_{i}", "bank_id": 1,
        }
        for i, ts in enumerate(stamps)
    ]

    def reference(points):
        best = 0
        for i, anchor in enumerate(points):
            window = [p for p in points[i:] if ai._hours_between(anchor, p) <= 24]
            best = max(best, len(window))
        return float(best)

    peak = [k for k, _ in ai.FEATURES].index("peak_24h")
    assert ai._vector(txns)[peak] == reference(stamps) == 4.0


def test_the_anomaly_model_is_not_retrained_when_only_transactions_grow(client):
    """Live ingestion adds rows every second; that must not retrain the forest per request."""

    from app import ai
    from app.db import session

    with session() as conn:
        first, _ = ai.get_model(conn)
        conn.execute(
            "INSERT INTO transactions (ref, customer_id, bank_id, amount, direction, channel, ts, "
            "counterparty_token, is_cross_border) VALUES ('TXN-TEST-1', 1, 1, 900.0, 'OUT', 'IMPS', ?, 'tok_x', 0)",
            ("2027-01-02T10:00:00",),
        )
        conn.commit()
        second, _ = ai.get_model(conn)

    assert first is second, "a new transaction alone must not force a retrain"
