"""The face gate: a password alone never mints a session for any portal."""

from __future__ import annotations

LOOPBACK = {"X-Forwarded-For": "127.0.0.1"}

CUSTOMER = ("priya.sharma@example.com", "demo1234")
OFFICER = ("officer@hdfcbank.in", "demo1234")
ADMIN = ("admin@fiu.gov.in", "demo1234")


def _password_only(client, email: str, password: str, portal: str, ip: str) -> dict:
    res = client.post(
        "/api/auth/login",
        json={"email": email, "password": password, "portal": portal},
        headers={"X-Forwarded-For": ip},
    )
    assert res.status_code == 200, res.text
    return res.json()


def _finish(client, stage: dict, template: str, ip: str) -> dict:
    path = "/api/auth/face/verify" if stage["face"]["enrolled"] else "/api/auth/face/enroll"
    res = client.post(
        path,
        json={"challenge": stage["challenge"], "template": template, "motion": 6.1},
        headers={"X-Forwarded-For": ip},
    )
    assert res.status_code == 200, res.text
    return res.json()


def test_customer_password_returns_a_challenge_and_no_token(client):
    stage = _password_only(client, *CUSTOMER, "customer", "127.0.0.1")

    assert stage["stage"] == "face"
    assert "token" not in stage
    assert stage["challenge"]


def test_customer_session_is_minted_only_after_the_face_matches(client, demo_template):
    stage = _password_only(client, *CUSTOMER, "customer", "127.0.0.1")
    session = _finish(client, stage, demo_template(CUSTOMER[0]), "127.0.0.1")

    assert session["token"]
    overview = client.get("/api/customer/overview", headers={**LOOPBACK, "Authorization": f"Bearer {session['token']}"})
    assert overview.status_code == 200


def test_wrong_face_is_refused(client):
    stage = _password_only(client, "rahul.verma@example.com", "demo1234", "customer", "127.0.0.1")
    res = client.post(
        "/api/auth/face/verify",
        json={"challenge": stage["challenge"], "template": "0000000000000000", "motion": 6.0},
        headers={"X-Forwarded-For": "127.0.0.1"},
    )

    assert res.status_code == 401

    from app import security

    security._failures.pop("rahul.verma@example.com", None)  # noqa: SLF001 - this was a deliberate miss


def test_bad_password_never_reaches_the_face_step(client):
    res = client.post(
        "/api/auth/login",
        json={"email": CUSTOMER[0], "password": "wrong-password", "portal": "customer"},
        headers={"X-Forwarded-For": "127.0.0.1"},
    )

    assert res.status_code == 401


def test_bank_officer_needs_password_and_face(client, demo_template):
    stage = _password_only(client, *OFFICER, "bank", "127.0.0.1")
    session = _finish(client, stage, demo_template(OFFICER[0]), "127.0.0.1")

    dashboard = client.get("/api/bank/dashboard", headers={**LOOPBACK, "Authorization": f"Bearer {session['token']}"})
    assert dashboard.status_code == 200


def test_admin_needs_password_and_face(client, demo_template):
    stage = _password_only(client, *ADMIN, "admin", "127.0.0.1")
    session = _finish(client, stage, demo_template(ADMIN[0]), "127.0.0.1")

    overview = client.get("/api/admin/overview", headers={**LOOPBACK, "Authorization": f"Bearer {session['token']}"})
    assert overview.status_code == 200


def test_expired_or_forged_challenge_is_refused(client, demo_template):
    res = client.post(
        "/api/auth/face/verify",
        json={"challenge": "not-a-session", "template": demo_template(CUSTOMER[0]), "motion": 6.0},
    )

    assert res.status_code == 401
