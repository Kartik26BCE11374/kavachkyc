"""Sign-in throttling and lockout behaviour."""

from __future__ import annotations


def test_repeated_attempts_from_one_address_are_throttled(client):
    from app import security

    original = security.LOGIN_MAX_ATTEMPTS
    security.LOGIN_MAX_ATTEMPTS = 3
    email = "meera.iyer@example.com"  # not used by the other suites
    ip = "198.51.100.200"
    security._login_hits.pop(ip, None)  # noqa: SLF001 - clean window for this test
    try:
        headers = {"X-Forwarded-For": ip}
        codes = [
            client.post(
                "/api/auth/login",
                json={"email": email, "password": "wrong-password", "portal": "customer"},
                headers=headers,
            ).status_code
            for _ in range(4)
        ]
    finally:
        security.LOGIN_MAX_ATTEMPTS = original
        security._failures.pop(email, None)  # noqa: SLF001 - do not lock the next suite

    assert codes[:3] == [401, 401, 401]
    assert codes[3] == 429
