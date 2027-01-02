"""The network perimeter in front of the privileged portals."""

from __future__ import annotations


def _allow(cidr: str, portal: str = "all") -> None:
    from app import access

    access.add_entry(cidr, portal, "test entry", "test:suite")


def test_unlisted_address_is_refused_by_the_bank_portal(client):
    _allow("198.51.100.0/24")  # a real entry exists, so bootstrap stays out of the way

    res = client.post(
        "/api/auth/login",
        json={"email": "officer@hdfcbank.in", "password": "demo1234", "portal": "bank"},
        headers={"X-Forwarded-For": "203.0.113.9"},
    )

    assert res.status_code == 403
    detail = res.json()["detail"]
    assert detail["code"] == "ip_blocked"
    assert detail["ip"] == "203.0.113.9"


def test_allow_listed_address_gets_through_but_still_faces_the_face_step(client):
    _allow("192.0.2.0/24")

    res = client.post(
        "/api/auth/login",
        json={"email": "officer@hdfcbank.in", "password": "demo1234", "portal": "bank"},
        headers={"X-Forwarded-For": "192.0.2.44"},
    )

    assert res.status_code == 200
    body = res.json()
    assert body["stage"] == "face"
    assert "token" not in body


def test_customer_portal_is_not_behind_the_perimeter(client):
    res = client.post(
        "/api/auth/login",
        json={"email": "priya.sharma@example.com", "password": "demo1234", "portal": "customer"},
        headers={"X-Forwarded-For": "203.0.113.51"},
    )

    assert res.status_code == 200
    assert res.json()["stage"] == "face"


def test_an_unlisted_address_can_request_access(client):
    res = client.post(
        "/api/access/requests",
        json={"portal": "bank", "name": "Field Officer", "email": "field@bank.example",
              "bank_code": "HDFC", "reason": "Investigating a structuring alert"},
        headers={"X-Forwarded-For": "203.0.113.60"},
    )

    assert res.status_code == 200
    body = res.json()
    assert body["ip"] == "203.0.113.60"
    assert body["request"]["status"] == "pending"

    from app import access

    assert access.pending_for("203.0.113.60")
