"""Who sees the face step: customers who enrolled one, and nobody else.

Bank and FIU-IND officers, plus the seeded demo customers, sign in with the password
alone. Anyone who registers chooses a face during enrolment, and every later sign-in for
that account is a password followed by a face match.
"""

from __future__ import annotations

import itertools

IP = {"X-Forwarded-For": "127.0.0.1"}

CUSTOMER = ("priya.sharma@example.com", "demo1234")
OFFICER = ("officer@hdfcbank.in", "demo1234")
ADMIN = ("admin@fiu.gov.in", "demo1234")

_seen = itertools.count(901)


def _login(client, email: str, password: str, portal: str, ip: str = "127.0.0.1") -> dict:
    res = client.post(
        "/api/auth/login",
        json={"email": email, "password": password, "portal": portal},
        headers={"X-Forwarded-For": ip},
    )
    assert res.status_code == 200, res.text
    return res.json()


def _headers(token: str, ip: str = "127.0.0.1") -> dict:
    return {"X-Forwarded-For": ip, "Authorization": f"Bearer {token}"}


def _registered_customer(client, demo_template) -> tuple[dict, str]:
    """Register, enrol the face the flow asks for, and hand back the credentials."""
    n = next(_seen)
    body = {
        "name": f"Enrolment Probe {n}",
        "email": f"enrol.probe{n}@example.com",
        "password": "test12345",
        "mobile": f"96{n:08d}",
        "pan": f"ENROL{n:04d}{chr(65 + n % 26)}",
        "city": "Kochi",
    }
    ip = f"198.51.100.{n % 200}"
    res = client.post("/api/auth/register", json=body, headers={"X-Forwarded-For": ip})
    assert res.status_code == 201, res.text
    template = demo_template(body["email"])
    done = client.post(
        "/api/auth/face/enroll",
        json={"challenge": res.json()["challenge"], "template": template, "motion": 5.9},
        headers={"X-Forwarded-For": ip},
    )
    assert done.status_code == 200, done.text
    return body, template


def _clear_failures(email: str) -> None:
    from app import security

    security._failures.pop(email, None)  # noqa: SLF001 - the test just provoked a miss


def test_a_seeded_customer_signs_in_with_the_password_alone(client):
    body = _login(client, *CUSTOMER, "customer")

    assert body["stage"] == "done"
    assert body["token"]
    assert "fv" not in body["user"]
    assert client.get("/api/customer/overview", headers=_headers(body["token"])).status_code == 200


def test_a_bank_officer_signs_in_with_the_password_alone(client):
    body = _login(client, *OFFICER, "bank")

    assert body["stage"] == "done"
    assert body["user"]["role"] == "bank"
    assert "fv" not in body["user"]
    assert body["user"]["session_ip"] == "127.0.0.1"
    assert client.get("/api/bank/dashboard", headers=_headers(body["token"])).status_code == 200


def test_an_fiu_ind_officer_signs_in_with_the_password_alone(client):
    body = _login(client, *ADMIN, "admin")

    assert body["stage"] == "done"
    assert body["user"]["role"] == "admin"
    assert "fv" not in body["user"]
    assert client.get("/api/admin/overview", headers=_headers(body["token"])).status_code == 200


def test_a_registered_customer_must_present_the_face_on_every_sign_in(client, demo_template):
    who, template = _registered_customer(client, demo_template)

    stage = _login(client, who["email"], who["password"], "customer")

    assert stage["stage"] == "face"
    assert "token" not in stage
    assert stage["face"]["enrolled"] is True

    done = client.post(
        "/api/auth/face/verify",
        json={"challenge": stage["challenge"], "template": template, "motion": 6.1},
        headers=IP,
    )
    assert done.status_code == 200, done.text
    assert done.json()["user"]["fv"]
    assert client.get("/api/customer/overview", headers=_headers(done.json()["token"])).status_code == 200


def test_a_wrong_face_never_mints_a_session(client, demo_template):
    who, _ = _registered_customer(client, demo_template)
    stage = _login(client, who["email"], who["password"], "customer")

    res = client.post(
        "/api/auth/face/verify",
        json={"challenge": stage["challenge"], "template": "0000000000000000", "motion": 6.0},
        headers=IP,
    )

    assert res.status_code == 401
    _clear_failures(who["email"])


def test_a_bad_password_never_mints_a_session_for_any_portal(client):
    for (email, _), portal in ((CUSTOMER, "customer"), (OFFICER, "bank"), (ADMIN, "admin")):
        res = client.post(
            "/api/auth/login",
            json={"email": email, "password": "wrong-password", "portal": portal},
            headers=IP,
        )
        assert res.status_code == 401, portal


def test_the_face_endpoints_refuse_a_staff_challenge(client, demo_template):
    from app import crypto

    forged = crypto.issue_session(
        {"role": "bank", "sub": 1, "email": OFFICER[0], "stage": "face"}, ttl=60
    )
    res = client.post(
        "/api/auth/face/enroll",
        json={"challenge": forged, "template": demo_template(OFFICER[0]), "motion": 6.0},
        headers=IP,
    )

    assert res.status_code == 403


def test_an_expired_or_forged_challenge_is_refused(client, demo_template):
    res = client.post(
        "/api/auth/face/verify",
        json={"challenge": "not-a-session", "template": demo_template(CUSTOMER[0]), "motion": 6.0},
        headers=IP,
    )

    assert res.status_code == 401
