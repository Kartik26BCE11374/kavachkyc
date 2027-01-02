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
