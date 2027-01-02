"""SQLite persistence layer for the KavachKYC platform store."""

from __future__ import annotations

import json
import os
import sqlite3
from contextlib import contextmanager
from pathlib import Path

DB_PATH = Path(os.environ.get("KAVACH_DB", Path(__file__).resolve().parent.parent / "kavach.db"))

SCHEMA = """
CREATE TABLE IF NOT EXISTS banks (
    id INTEGER PRIMARY KEY,
    code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    kind TEXT NOT NULL,
    thresholds TEXT NOT NULL,
    threshold_version INTEGER NOT NULL DEFAULT 1,
    ifsc_prefix TEXT,
    onboarded_at TEXT
);

CREATE TABLE IF NOT EXISTS customers (
    id INTEGER PRIMARY KEY,
    token TEXT UNIQUE NOT NULL,
    display_name TEXT NOT NULL,
    pan_masked TEXT NOT NULL,
    mobile_masked TEXT NOT NULL,
    email_masked TEXT NOT NULL,
    email TEXT NOT NULL,
    city TEXT,
    onboarded_at TEXT,
    password_hash TEXT NOT NULL,
    pan_token TEXT,
    mobile_token TEXT,
    is_dummy INTEGER NOT NULL DEFAULT 0,
    is_mule INTEGER NOT NULL DEFAULT 0,
    face_login INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS officers (
    id INTEGER PRIMARY KEY,
    bank_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS admins (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS vault_kyc (
    id INTEGER PRIMARY KEY,
    bank_id INTEGER NOT NULL,
    customer_id INTEGER NOT NULL,
    account_token TEXT NOT NULL,
    account_masked TEXT NOT NULL,
    ifsc TEXT,
    kyc_status TEXT NOT NULL,
    kyc_expiry TEXT,
    risk_band TEXT,
    payload_enc TEXT NOT NULL,
    verified_fields TEXT NOT NULL,
    linked_at TEXT,
    last_reviewed_at TEXT,
    UNIQUE (bank_id, customer_id)
);

CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY,
    bank_id INTEGER NOT NULL,
    customer_id INTEGER NOT NULL,
    direction TEXT NOT NULL,
    amount REAL NOT NULL,
    channel TEXT NOT NULL,
    counterparty_token TEXT NOT NULL,
    counterparty_vpa_token TEXT,
    counterparty_vpa_masked TEXT,
    purpose_code TEXT,
    origin_country TEXT,
    is_cross_border INTEGER DEFAULT 0,
    ts TEXT NOT NULL,
    ref TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS alerts (
    id INTEGER PRIMARY KEY,
    bank_id INTEGER NOT NULL,
    customer_id INTEGER NOT NULL,
    rule_code TEXT NOT NULL,
    title TEXT NOT NULL,
    severity TEXT NOT NULL,
    score INTEGER NOT NULL,
    status TEXT NOT NULL,
    narrative TEXT NOT NULL,
    evidence TEXT NOT NULL,
    metrics TEXT,
    recommended_action TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    threshold_version INTEGER NOT NULL,
    UNIQUE (bank_id, customer_id, rule_code)
);

CREATE TABLE IF NOT EXISTS nur (
    id INTEGER PRIMARY KEY,
    vpa_token TEXT UNIQUE NOT NULL,
    vpa_masked TEXT NOT NULL,
    category TEXT NOT NULL,
    reason TEXT NOT NULL,
    source TEXT NOT NULL,
    reported_by INTEGER,
    status TEXT NOT NULL,
    added_at TEXT NOT NULL,
    hits INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS enforcement (
    id INTEGER PRIMARY KEY,
    bank_id INTEGER NOT NULL,
    customer_id INTEGER,
    alert_id INTEGER,
    target_token TEXT NOT NULL,
    target_masked TEXT NOT NULL,
    action TEXT NOT NULL,
    reason TEXT NOT NULL,
    actor TEXT NOT NULL,
    created_at TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS rfis (
    id INTEGER PRIMARY KEY,
    ref TEXT UNIQUE NOT NULL,
    bank_id INTEGER NOT NULL,
    customer_id INTEGER NOT NULL,
    section TEXT NOT NULL,
    status TEXT NOT NULL,
    requested_items TEXT NOT NULL,
    due_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    submitted_at TEXT,
    officer TEXT NOT NULL,
    package TEXT
);

CREATE TABLE IF NOT EXISTS consents (
    id INTEGER PRIMARY KEY,
    customer_id INTEGER NOT NULL,
    purpose TEXT NOT NULL,
    granted INTEGER NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE (customer_id, purpose)
);

CREATE TABLE IF NOT EXISTS consent_audit (
    id INTEGER PRIMARY KEY,
    customer_id INTEGER NOT NULL,
    purpose TEXT NOT NULL,
    action TEXT NOT NULL,
    actor TEXT NOT NULL,
    at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS threshold_history (
    id INTEGER PRIMARY KEY,
    bank_id INTEGER NOT NULL,
    actor TEXT NOT NULL,
    at TEXT NOT NULL,
    payload TEXT NOT NULL,
    note TEXT
);

CREATE TABLE IF NOT EXISTS audit_log (
    id INTEGER PRIMARY KEY,
    at TEXT NOT NULL,
    actor TEXT NOT NULL,
    role TEXT NOT NULL,
    action TEXT NOT NULL,
    entity TEXT NOT NULL,
    detail TEXT,
    prev_hash TEXT NOT NULL,
    hash TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS security_events (
    id INTEGER PRIMARY KEY,
    at TEXT NOT NULL,
    kind TEXT NOT NULL,
    severity TEXT NOT NULL,
    actor TEXT,
    ip TEXT,
    detail TEXT
);

CREATE TABLE IF NOT EXISTS ingest_events (
    id INTEGER PRIMARY KEY,
    at TEXT NOT NULL,
    bank_id INTEGER,
    customer_id INTEGER,
    kind TEXT NOT NULL,
    amount REAL,
    channel TEXT,
    detail TEXT
);

CREATE TABLE IF NOT EXISTS live_state (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

-- Face templates are 64-bit perceptual hashes: a match needs the live frame,
-- the hash itself cannot be turned back into a picture.
CREATE TABLE IF NOT EXISTS face_templates (
    id INTEGER PRIMARY KEY,
    subject_type TEXT NOT NULL,
    subject_id INTEGER NOT NULL,
    template TEXT NOT NULL,
    algorithm TEXT NOT NULL DEFAULT 'dhash64',
    enrolled_at TEXT,
    last_verified_at TEXT,
    verify_count INTEGER NOT NULL DEFAULT 0,
    fail_count INTEGER NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1,
    UNIQUE (subject_type, subject_id)
);

CREATE TABLE IF NOT EXISTS ckyc_records (
    id INTEGER PRIMARY KEY,
    customer_id INTEGER NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'draft',
    ckyc_number TEXT,
    steps TEXT NOT NULL DEFAULT '{}',
    payload TEXT,
    face_score REAL,
    submitted_at TEXT,
    verified_at TEXT,
    updated_at TEXT
);

-- Per-account transaction limits. The bank-level thresholds in ``banks.thresholds`` decide
-- when the engine shouts; these decide when a single account has spent its rope.
CREATE TABLE IF NOT EXISTS account_limits (
    id INTEGER PRIMARY KEY,
    bank_id INTEGER NOT NULL,
    customer_id INTEGER NOT NULL,
    daily_limit REAL NOT NULL,
    monthly_limit REAL NOT NULL,
    single_txn_limit REAL NOT NULL,
    velocity_cap INTEGER NOT NULL,
    auto_hold INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT,
    UNIQUE (bank_id, customer_id)
);

-- Network perimeter in front of the bank and FIU-IND portals. ``cidr`` holds a single
-- address or a block; ``portal`` is 'all', 'bank' or 'admin'.
CREATE TABLE IF NOT EXISTS ip_allowlist (
    id INTEGER PRIMARY KEY,
    cidr TEXT NOT NULL,
    portal TEXT NOT NULL DEFAULT 'all',
    label TEXT,
    added_by TEXT,
    added_at TEXT,
    active INTEGER NOT NULL DEFAULT 1
);

-- An address that is not listed can ask for access; FIU-IND approves or denies from the
-- oversight portal, and an approval writes the matching allow-list entry.
CREATE TABLE IF NOT EXISTS access_requests (
    id INTEGER PRIMARY KEY,
    ip TEXT NOT NULL,
    portal TEXT NOT NULL,
    bank_code TEXT,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    reason TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TEXT,
    decided_by TEXT,
    decided_at TEXT,
    note TEXT
);

CREATE INDEX IF NOT EXISTS idx_tx_customer ON transactions (customer_id);
CREATE INDEX IF NOT EXISTS idx_allowlist_cidr ON ip_allowlist (cidr);
CREATE INDEX IF NOT EXISTS idx_access_requests_ip ON access_requests (ip, status);
CREATE INDEX IF NOT EXISTS idx_limits_bank ON account_limits (bank_id);
CREATE INDEX IF NOT EXISTS idx_tx_bank ON transactions (bank_id);
CREATE INDEX IF NOT EXISTS idx_alert_bank ON alerts (bank_id);
CREATE INDEX IF NOT EXISTS idx_sec_at ON security_events (at);
CREATE INDEX IF NOT EXISTS idx_ing_at ON ingest_events (at);
"""


def connect() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


@contextmanager
def session():
    conn = connect()
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


# Columns added after the first release. CREATE TABLE IF NOT EXISTS does not touch an
# existing table, so a live database is brought forward here instead of being wiped.
_ADDED_COLUMNS = {
    "customers": {
        "pan_token": "TEXT",
        "mobile_token": "TEXT",
        "is_dummy": "INTEGER NOT NULL DEFAULT 0",
        "is_mule": "INTEGER NOT NULL DEFAULT 0",
        # Customers who enrolled a face while registering sign in with it; seeded demo
        # identities and staff do not.
        "face_login": "INTEGER NOT NULL DEFAULT 0",
    },
}


def _migrate(conn: sqlite3.Connection) -> None:
    for table, columns in _ADDED_COLUMNS.items():
        present = {r["name"] for r in conn.execute("SELECT name FROM pragma_table_info(?)", (table,))}
        for name, ddl in columns.items():
            if name not in present:
                conn.execute("ALTER TABLE " + table + " ADD COLUMN " + name + " " + ddl)


def init_db() -> None:
    with session() as conn:
        conn.executescript(SCHEMA)
        _migrate(conn)


def rows(cursor) -> list[dict]:
    return [dict(r) for r in cursor.fetchall()]


def row(cursor) -> dict | None:
    r = cursor.fetchone()
    return dict(r) if r else None


def jloads(value, default=None):
    if value in (None, ""):
        return default
    try:
        return json.loads(value)
    except (TypeError, ValueError):
        return default
