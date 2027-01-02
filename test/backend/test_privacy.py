"""No portal may leak a raw identifier; the admin projection must never touch the vault."""

from __future__ import annotations

import json

LOOPBACK = {"X-Forwarded-For": "127.0.0.1"}

RAW = {
    "pan": "AKJPS4821L",
    "mobile": "9845012345",
    "email": "priya.sharma@example.com",
    "name": "Priya Sharma",
}


def _token(client, email: str, portal: str, demo_template) -> str:
    stage = client.post(
        "/api/auth/login",
        json={"email": email, "password": "demo1234", "portal": portal},
        headers=LOOPBACK,
    ).json()
    if stage.get("stage") == "done":
        return stage["token"]
    path = "/api/auth/face/verify" if stage["face"]["enrolled"] else "/api/auth/face/enroll"
    return client.post(
        path,
        json={"challenge": stage["challenge"], "template": demo_template(email), "motion": 6.3},
        headers=LOOPBACK,
    ).json()["token"]


def test_customer_overview_is_masked(client, demo_template):
    token = _token(client, "priya.sharma@example.com", "customer", demo_template)
    body = json.dumps(client.get(
        "/api/customer/overview", headers={**LOOPBACK, "Authorization": f"Bearer {token}"}
    ).json())

    assert RAW["pan"] not in body
    assert RAW["mobile"] not in body
    assert "tok_" in body


def test_admin_overview_never_shows_a_customer(client, demo_template):
    token = _token(client, "admin@fiu.gov.in", "admin", demo_template)
    res = client.get("/api/admin/overview", headers={**LOOPBACK, "Authorization": f"Bearer {token}"})

    assert res.status_code == 200
    body = json.dumps(res.json())
    for value in RAW.values():
        assert value not in body


def test_vault_payload_is_encrypted_at_rest(client):
    from app.db import rows, session

    with session() as conn:
        blobs = rows(conn.execute("SELECT payload_enc FROM vault_kyc LIMIT 5"))

    assert blobs, "seeded vault rows expected"
    for blob in blobs:
        value = blob["payload_enc"]
        assert "Rahul" not in value and "Andheri" not in value
        assert "400069" not in value
        assert not value.lstrip().startswith("{")
