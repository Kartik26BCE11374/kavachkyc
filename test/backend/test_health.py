"""Platform health: the audit chain must verify and the seeded dataset must be present."""

from __future__ import annotations


def test_health_reports_a_valid_chain(client):
    body = client.get("/api/health").json()

    assert body["status"] == "ok"
    assert body["service"] == "kavachkyc"
    assert body["chain"]["valid"] is True
    assert body["chain"]["first_broken_id"] is None
    assert body["chain"]["entries"] > 0


def test_seeded_dataset_has_four_banks_and_twelve_customers(client):
    from app.db import rows, session

    with session() as conn:
        banks = rows(conn.execute("SELECT code FROM banks ORDER BY code"))
        # Registered accounts (probe customers) carry face_login = 1, so this counts the
        # seeded rows only, whatever else the suite has signed up along the way.
        customers = rows(conn.execute("SELECT id FROM customers WHERE face_login = 0"))
        txns = rows(conn.execute("SELECT id FROM transactions"))

    assert [b["code"] for b in banks] == ["HDFC", "ICICI", "SBIN", "UTIB"]
    # 12 demo customers + the 2 dummy mule accounts the bank console demonstrates against
    assert len(customers) == 14
    assert len(txns) > 100


def test_security_headers_are_sent(client):
    headers = client.get("/api/health").headers

    assert headers["x-frame-options"] == "DENY"
    assert headers["x-content-type-options"] == "nosniff"
    assert "default-src 'self'" in headers["content-security-policy"]
    assert headers["referrer-policy"] == "no-referrer"
