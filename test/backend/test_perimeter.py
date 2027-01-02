"""The network perimeter in front of the privileged portals.

Loopback is open and ``conftest.py`` lists the documentation ranges the rest of the suite
uses, so every address here is either on the list or deliberately outside it.
"""

from __future__ import annotations

OUTSIDER = "100.64.9.9"  # carrier-grade NAT range: never listed by the fixtures
LISTED = "198.51.100.44"


def _login(client, portal: str, email: str, ip: str):
    return client.post(
        "/api/auth/login",
        json={"email": email, "password": "demo1234", "portal": portal},
        headers={"X-Forwarded-For": ip},
    )


def _admin_token(client) -> str:
    res = _login(client, "admin", "admin@fiu.gov.in", "127.0.0.1")
    assert res.status_code == 200, res.text
    return res.json()["token"]


def test_unlisted_address_is_refused_by_the_bank_portal(client):
    res = _login(client, "bank", "officer@hdfcbank.in", OUTSIDER)

    assert res.status_code == 403
    detail = res.json()["detail"]
    assert detail["code"] == "ip_blocked"
    assert detail["ip"] == OUTSIDER
    assert detail["pending"] is False


def test_the_same_credentials_work_from_a_listed_address(client):
    res = _login(client, "bank", "officer@hdfcbank.in", LISTED)

    assert res.status_code == 200
    body = res.json()
    assert body["stage"] == "done", "staff sign in with the password alone"
    assert body["token"]


def test_customer_portal_is_not_behind_the_perimeter(client):
    res = _login(client, "customer", "priya.sharma@example.com", OUTSIDER)

    assert res.status_code == 200
    assert res.json()["stage"] == "done"


def test_an_unlisted_address_can_request_access(client):
    res = client.post(
        "/api/access/requests",
        json={
            "portal": "bank",
            "name": "Field Officer",
            "email": "field@bank.example",
            "bank_code": "HDFC",
            "reason": "Investigating a structuring alert",
        },
        headers={"X-Forwarded-For": OUTSIDER},
    )

    assert res.status_code == 200
    body = res.json()
    assert body["ip"] == OUTSIDER
    assert body["request"]["status"] == "pending"

    from app import access

    assert access.pending_for(OUTSIDER)


def test_rejected_address_says_the_request_is_pending(client):
    _login(client, "bank", "officer@hdfcbank.in", OUTSIDER)

    res = _login(client, "bank", "officer@hdfcbank.in", OUTSIDER)

    assert res.status_code == 403
    assert res.json()["detail"]["pending"] is True


def test_oversight_approval_opens_the_gate_and_is_recorded(client):
    from app import access

    pending = access.pending_for(OUTSIDER)
    assert pending, "the access request from the earlier test is still open"

    token = _admin_token(client)
    res = client.post(
        f"/api/admin/access/requests/{pending['id']}/approve",
        json={"note": "verified by desk"},
        headers={"X-Forwarded-For": "127.0.0.1", "Authorization": f"Bearer {token}"},
    )
    assert res.status_code == 200, res.text
    assert res.json()["request"]["status"] == "approved"

    assert access.allowed(OUTSIDER, "bank")[0] is True
    assert _login(client, "bank", "officer@hdfcbank.in", OUTSIDER).status_code == 200

    entries = access.entries()
    assert any(e["cidr"] == f"{OUTSIDER}/32" and e["portal"] == "bank" for e in entries)


def test_an_approved_address_can_be_revoked(client):
    from app import access

    entry = next(e for e in access.entries() if e["cidr"] == f"{OUTSIDER}/32")
    token = _admin_token(client)

    res = client.post(
        f"/api/admin/access/allowlist/{entry['id']}/revoke",
        headers={"X-Forwarded-For": "127.0.0.1", "Authorization": f"Bearer {token}"},
    )
    assert res.status_code == 200, res.text

    assert access.allowed(OUTSIDER, "bank")[0] is False
    assert _login(client, "bank", "officer@hdfcbank.in", OUTSIDER).status_code == 403


def test_the_console_lists_the_perimeter_without_leaking_anything(client):
    token = _admin_token(client)

    res = client.get(
        "/api/admin/access",
        headers={"X-Forwarded-For": "127.0.0.1", "Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 200
    body = res.json()
    assert body["policy"]["enforced"] is True
    assert body["policy"]["portals"]["bank"]["allowed"] is True
    assert isinstance(body["entries"], list)
    assert isinstance(body["requests"], list)


def test_gate_screen_reports_its_own_address(client):
    res = client.get("/api/access/me", headers={"X-Forwarded-For": OUTSIDER})

    assert res.status_code == 200
    body = res.json()
    assert body["ip"] == OUTSIDER
    assert body["portals"]["bank"]["allowed"] is False
    assert body["portals"]["bank"]["reason"] == "not_listed"
    assert body["portals"]["admin"]["allowed"] is False


def test_loopback_stays_open_for_operations(client):
    from app import access

    assert access.allowed("127.0.0.1", "admin") == (True, "loopback")


def test_bootstrap_enrolment_widens_inside_a_private_network():
    from app import access

    assert access.bootstrap_block(access.parse_ip("10.1.1.58")) == "10.0.0.0/8"
    assert access.bootstrap_block(access.parse_ip("192.168.4.7")) == "192.168.0.0/16"
    assert access.bootstrap_block(access.parse_ip("203.0.113.200")) == "203.0.113.0/24"


def test_bootstrap_never_fires_a_second_time(monkeypatch):
    """Revoking every entry must close the perimeter, not re-enrol the caller."""
    from app import access

    monkeypatch.setattr(access, "BOOTSTRAP", True)
    assert access.bootstrap_owner(OUTSIDER) is False
    assert access.allowed(OUTSIDER, "bank") == (False, "not_listed")
