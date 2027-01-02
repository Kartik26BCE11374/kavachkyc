"""Shared fixtures for the backend suite.

The database path is pinned to a throwaway file *before* any ``app`` module is
imported, because ``app.db`` resolves ``KAVACH_DB`` at import time.
"""

from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
BACKEND = ROOT / "src" / "backend"
sys.path.insert(0, str(BACKEND))

_TMP_DB = Path(tempfile.mkdtemp(prefix="kavach-test-")) / "kavach-test.db"
os.environ["KAVACH_DB"] = str(_TMP_DB)
# Bootstrap would let the first caller own the perimeter, which makes the
# "unlisted address is refused" test depend on ordering instead of intent.
os.environ["KAVACH_IP_BOOTSTRAP"] = "0"


@pytest.fixture(scope="session")
def seeded() -> Path:
    from app.seed import seed

    seed()
    return _TMP_DB


@pytest.fixture(scope="session")
def client(seeded):
    from fastapi.testclient import TestClient

    from app.main import app

    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture(scope="session", autouse=True)
def _open_perimeter(seeded):
    """The suite signs in from documentation ranges, so list them once up front.

    Loopback is open by default; these cover the addresses the tests invent for
    themselves. ``test_perimeter.py`` uses an address outside every range.
    """
    from app import access

    for cidr in ("10.0.0.0/8", "198.51.100.0/24", "203.0.113.0/24"):
        access.add_entry(cidr, "all", "test range", "test:suite")


@pytest.fixture()
def demo_template():
    from app.face import demo_template as build

    return build


@pytest.fixture(scope="session", autouse=True)
def _widen_login_window():
    """Keep the per-address throttle from leaking across tests.

    The throttle itself is asserted in ``test_login_throttle.py`` with a narrow window.
    """
    from app import security

    original = security.LOGIN_MAX_ATTEMPTS
    security.LOGIN_MAX_ATTEMPTS = 500
    yield
    security.LOGIN_MAX_ATTEMPTS = original
