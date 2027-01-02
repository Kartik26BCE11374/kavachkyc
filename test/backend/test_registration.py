"""Customer self-registration: validation, duplicate handling and mask-only storage."""

from __future__ import annotations

import itertools

_seen = itertools.count(1)


def _payload(**overrides) -> dict:
    """A distinct identity every time: mobile and PAN are unique per person."""
    n = next(_seen)
    body = {
        "name": "Test Customer",
        "email": f"new.customer{n}@example.com",
        "password": "test12345",
        "mobile": f"98{n:08d}",
        "pan": f"ABCDE{n:04d}{chr(65 + n % 26)}",
        "city": "Pune",
    }
    body.update(overrides)
    return body


def _headers(n: int) -> dict:
    return {"X-Forwarded-For": f"198.51.100.{n}"}


def test_registration_hands_back_a_face_challenge_not_a_session(client, demo_template):
    body = _payload()
    res = client.post("/api/auth/register", json=body, headers=_headers(11))

    assert res.status_code == 201
    data = res.json()
    assert data["stage"] == "face"
    assert "token" not in data
    assert data["challenge"]
    assert data["face"]["enrolled"] is False
    assert data["user"]["token"].startswith("tok_")

    verify = client.post(
        "/api/auth/face/enroll",
        json={"challenge": data["challenge"], "template": demo_template(body["email"]), "motion": 5.4},
    )
    assert verify.status_code == 200
    assert verify.json()["token"]

    overview = client.get("/api/customer/overview", headers={"Authorization": f"Bearer {verify.json()['token']}"})
    assert overview.status_code == 200


def test_registration_stores_masks_and_no_raw_identifiers(client):
    from app.db import rows, session

    body = _payload(email="masked.probe@example.com", pan="PQRSX9876Z", mobile="9800011122")
    assert client.post("/api/auth/register", json=body, headers=_headers(12)).status_code == 201

    with session() as conn:
        record = rows(conn.execute("SELECT * FROM customers WHERE email = ?", (body["email"],)))[0]

    stored = " ".join(str(value) for value in record.values())
    assert body["pan"] not in stored
    assert body["mobile"] not in stored
    assert record["pan_masked"].startswith("X")
    assert record["pan_masked"].endswith("Z")
    assert "*" in record["email_masked"]
    assert record["password_hash"].startswith("pbkdf2$")


def test_registration_seeds_consent_defaults(client):
    from app.db import rows, session

    body = _payload(email="consent.probe@example.com")
    assert client.post("/api/auth/register", json=body, headers=_headers(13)).status_code == 201

    with session() as conn:
        customer = rows(conn.execute("SELECT id FROM customers WHERE email = ?", (body["email"],)))[0]
        consents = {
            row["purpose"]: row["granted"]
            for row in rows(conn.execute(
                "SELECT purpose, granted FROM consents WHERE customer_id = ?", (customer["id"],)))
        }

    assert consents["kyc_verification"] == 1
    assert consents["regulatory_reporting"] == 1
    assert consents["cross_bank_risk_scoring"] == 0
    assert consents["marketing"] == 0


def test_registration_rejects_missing_and_malformed_fields(client):
    headers = _headers(14)

    assert client.post("/api/auth/register", json={}, headers=headers).status_code == 400
    assert client.post("/api/auth/register", json=_payload(password="short"), headers=headers).status_code == 400
    assert client.post("/api/auth/register", json=_payload(mobile="12345"), headers=headers).status_code == 400
    assert client.post("/api/auth/register", json=_payload(pan="ABCDE123"), headers=headers).status_code == 400
    assert client.post("/api/auth/register", json=_payload(email="not-an-email"), headers=headers).status_code == 400
    assert client.post("/api/auth/register", json=_payload(name="X"), headers=headers).status_code == 400


def test_registration_refuses_duplicate_and_staff_emails(client):
    headers = _headers(15)
    body = _payload(email="duplicate.probe@example.com")

    assert client.post("/api/auth/register", json=body, headers=headers).status_code == 201
    assert client.post("/api/auth/register", json=body, headers=headers).status_code == 409
    # Same person, same identifiers: a second account is refused outright.
    for field in ("mobile", "pan"):
        clone = {**body, "email": f"another.{field}.probe@example.com"}
        assert client.post("/api/auth/register", json=clone, headers=headers).status_code == 409
    assert client.post(
        "/api/auth/register", json=_payload(email="officer@hdfcbank.in"), headers=headers
    ).status_code == 409
    assert client.post(
        "/api/auth/register", json=_payload(email="admin@fiu.gov.in"), headers=headers
    ).status_code == 409


def test_registration_is_throttled_per_address(client):
    from app import security

    ip = "198.51.100.77"
    security._register_hits.pop(ip, None)  # noqa: SLF001 - test needs a clean window
    for index in range(security.REGISTER_MAX):
        body = _payload(email=f"throttle{index}.probe@example.com")
        assert client.post("/api/auth/register", json=body, headers={"X-Forwarded-For": ip}).status_code == 201

    blocked = client.post(
        "/api/auth/register", json=_payload(email="throttle.blocked@example.com"), headers={"X-Forwarded-For": ip}
    )
    assert blocked.status_code == 429
