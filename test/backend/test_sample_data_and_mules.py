"""Sample activity on sign-up, mule detection, account limits and the negative VPA strip."""

from __future__ import annotations

import itertools

import pytest

_seen = itertools.count(501)
IP = {"X-Forwarded-For": "127.0.0.1"}


@pytest.fixture(scope="module")
def bank_headers(client):
    """A verified HDFC officer session for the console reads below."""
    from app.face import demo_template

    stage = client.post(
        "/api/auth/login",
        json={"email": "officer@hdfcbank.in", "password": "demo1234", "portal": "bank"},
        headers=IP,
    ).json()
    if stage.get("stage") == "done":  # the officer portals are password-only
        assert stage["token"]
        return {"Authorization": f"Bearer {stage['token']}", **IP}
    done = client.post(
        "/api/auth/face/enroll" if not stage["face"]["enrolled"] else "/api/auth/face/verify",
        json={"challenge": stage["challenge"],
              "template": demo_template("officer@hdfcbank.in"), "motion": 6.2},
        headers=IP,
    )
    assert done.status_code == 200, done.text
    return {"Authorization": f"Bearer {done.json()['token']}", **IP}


def _identity() -> dict:
    n = next(_seen)
    return {
        "name": f"Probe Customer {n}",
        "email": f"probe.customer{n}@example.com",
        "password": "test12345",
        "mobile": f"97{n:08d}",
        "pan": f"PROBE{n:04d}{chr(65 + n % 26)}",
        "city": "Jaipur",
    }


def _register(client, ip: str) -> dict:
    body = _identity()
    res = client.post("/api/auth/register", json=body, headers={"X-Forwarded-For": ip})
    assert res.status_code == 201, res.text
    return {**body, "challenge": res.json()["challenge"]}


def _customer_session(client, ip: str = "198.51.100.201") -> tuple[dict, dict]:
    who = _register(client, ip)
    res = client.post(
        "/api/auth/face/enroll",
        json={"challenge": who["challenge"], "template": "f0f0f0f0f0f0f0f0", "motion": 6.4},
        headers={"X-Forwarded-For": ip},
    )
    assert res.status_code == 200, res.text
    headers = {"Authorization": f"Bearer {res.json()['token']}", "X-Forwarded-For": ip}
    return who, headers


def test_a_new_customer_lands_in_a_console_with_activity(client):
    _, headers = _customer_session(client)

    activity = client.get("/api/customer/activity", headers=headers).json()

    assert activity["summary"]["transactions"] >= 20
    assert activity["summary"]["value"] > 0
    assert len(activity["summary"]["banks"]) == 2
    assert activity["transactions"], "seeded history should be visible to the customer"
    assert activity["consent_events"], "the consent trail should not be empty"
    assert activity["audit_trail"], "the customer's own audit slice should not be empty"


def test_registration_creates_exactly_two_dummy_mule_accounts(client):
    from app.db import rows, session

    # A registration runs before the assertion so the "created on sign-up" path is covered.
    _register(client, "198.51.100.202")
    with session() as conn:
        dummies = rows(conn.execute("SELECT id, display_name FROM customers WHERE is_mule = 1"))
        marked = rows(conn.execute("SELECT id FROM customers WHERE is_dummy = 1"))

    assert len(dummies) == 2
    assert len(marked) == 2
    _register(client, "198.51.100.203")
    with session() as conn:
        again = conn.execute("SELECT COUNT(*) c FROM customers WHERE is_mule = 1").fetchone()["c"]
    assert again == 2, "a second sign-up must not mint more demonstration mules"


def test_bank_mule_detection_flags_the_two_dummies(client, bank_headers):
    body = client.get("/api/bank/mules", headers=bank_headers).json()

    confirmed = body["confirmed"]
    assert len(confirmed) == 2
    names = {a["name"] for a in confirmed}
    assert names == {"Ravi Kulkarni", "Neha Bansal"}
    for account in confirmed:
        assert account["band"] == "confirmed"
        assert account["signals"], "a confirmed mule must carry evidence, not just a flag"
        assert account["senders"] >= 5
    assert body["summary"]["confirmed"] == 2
    assert body["controls"]["window_days"] >= 7
    # Scores are ordered worst-first so the console can trust the row order.
    scores = [a["score"] for a in body["accounts"]]
    assert scores == sorted(scores, reverse=True)


def test_account_limits_are_published_per_account_with_usage(client, bank_headers):
    body = client.get("/api/bank/account-limits", headers=bank_headers).json()

    assert body["limits"], "every held account should carry a limit"
    for item in body["limits"]:
        assert item["daily_limit"] > 0
        assert item["monthly_limit"] >= item["daily_limit"]
        assert item["single_txn_limit"] <= item["daily_limit"]
        assert item["status"] in ("within", "near", "breached")
        assert item["used_today"] >= 0


def test_dashboard_carries_mules_limits_and_the_negative_vpa_watchlist(client, bank_headers):
    body = client.get("/api/bank/dashboard", headers=bank_headers).json()

    assert body["mules"]["summary"]["confirmed"] == 2
    assert body["mules"]["top"], "the dashboard should show the worst accounts"
    assert body["account_limits"], "the dashboard should show per-account limits"
    watch = body["nur_watch"]
    assert watch["entries"], "the negative UPI strip should never be empty"
    assert watch["exposure_txns"] >= 0
    assert {"active", "blocked", "exposure_value", "holds"} <= set(watch)


def test_negative_vpa_feed_lists_exposure_and_screening(client, bank_headers):
    body = client.get("/api/bank/negative-vpas", headers=bank_headers).json()

    assert body["entries"]
    assert body["recent"], "transactions touching listed VPAs should be listed"
    for row in body["recent"]:
        assert row["vpa_masked"]
        assert row["category"]


def test_negative_screening_answers_for_a_listed_and_a_clean_vpa(client, bank_headers):
    listed = client.post("/api/bank/nur/screen", json={"vpa": "sunita.mule@okhdfcbank"},
                         headers=bank_headers).json()
    clean = client.post("/api/bank/nur/screen", json={"vpa": "someone.clean@okaxis"},
                        headers=bank_headers).json()

    assert listed["listed"] is True
    assert listed["entry"]["status"] == "active"
    assert clean["listed"] is False


def test_login_still_works_for_every_portal(client):
    for email, portal in (
        ("priya.sharma@example.com", "customer"),
        ("officer@hdfcbank.in", "bank"),
        ("admin@fiu.gov.in", "admin"),
    ):
        res = client.post(
            "/api/auth/login",
            json={"email": email, "password": "demo1234", "portal": portal},
            headers={"X-Forwarded-For": "198.51.100.240"},
        )
        assert res.status_code == 200, (portal, res.text)
        body = res.json()
        # Seeded identities never enrolled a face, so the password alone opens the portal.
        assert body["stage"] == "done"
        assert body["token"]
        assert body["user"]["role"] == portal
        assert "fv" not in body["user"]
