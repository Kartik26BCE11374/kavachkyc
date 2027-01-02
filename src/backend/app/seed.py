"""Deterministic demo seed: 4 banks, 12 customers, ~300 tokenised transactions.

Suspicious behaviour is planted per customer so that each engine rule fires at
least once, while several customers stay clean (false-positive control).
"""

from __future__ import annotations

import secrets as _secrets

import json
import random
from datetime import datetime, timedelta

from . import crypto, security, face
from .db import connect, init_db, session
from .risk import DEFAULT_THRESHOLDS, rebuild_alerts

NOW = datetime.utcnow().replace(microsecond=0)
rng = random.Random(20270101)

BANKS = [
    ("HDFC", "HDFC Bank", "Private", "HDFC"),
    ("ICICI", "ICICI Bank", "Private", "ICIC"),
    ("SBIN", "State Bank of India", "Public", "SBIN"),
    ("UTIB", "Axis Bank", "Private", "UTIB"),
]

THRESHOLD_PROFILES = {
    "HDFC": {"min_alert_score": 40},
    "ICICI": {"min_alert_score": 38, "fan_in_min_counterparties": 7},
    "SBIN": {"min_alert_score": 45, "velocity_max_count": 14},
    "UTIB": {"min_alert_score": 42, "structuring_min_count": 4},
}

# name, email, pan, mobile, city, banks, kyc-status per bank, pattern
CUSTOMERS = [
    ("Priya Sharma", "priya.sharma@example.com", "AKJPS4821L", "9845012345", "Bengaluru",
     ["HDFC", "ICICI", "UTIB"], {"HDFC": "verified", "ICICI": "verified", "UTIB": "re_kyc_due"}, "clean_affluent"),
    ("Rahul Verma", "rahul.verma@example.com", "BQRPV7712K", "9833445566", "Mumbai",
     ["HDFC", "ICICI"], {"HDFC": "verified", "ICICI": "verified"}, "structuring"),
    ("Meera Iyer", "meera.iyer@example.com", "CDTPI3390M", "9840099221", "Chennai",
     ["ICICI"], {"ICICI": "verified"}, "fan_in"),
    ("Arjun Nair", "arjun.nair@example.com", "DEFPN8820N", "9895511002", "Kochi",
     ["SBIN", "ICICI"], {"SBIN": "verified", "ICICI": "verified"}, "layering"),
    ("Kavya Reddy", "kavya.reddy@example.com", "FGHPR1109P", "9701223344", "Hyderabad",
     ["HDFC"], {"HDFC": "verified"}, "nur_round"),
    ("Sanjay Gupta", "sanjay.gupta@example.com", "HIJPG5544Q", "9811220099", "Delhi",
     ["HDFC", "UTIB"], {"HDFC": "verified", "UTIB": "verified"}, "remittance"),
    ("Ananya Bose", "ananya.bose@example.com", "KLMNB6677R", "9830778899", "Kolkata",
     ["ICICI"], {"ICICI": "expired"}, "kyc_drift"),
    ("Vikram Singh", "vikram.singh@example.com", "NPQVS2233S", "9810334455", "Gurugram",
     ["HDFC", "SBIN"], {"HDFC": "verified", "SBIN": "verified"}, "clean_hnw"),
    ("Farhan Khan", "farhan.khan@example.com", "RSTFK8899T", "9955667788", "Lucknow",
     ["UTIB"], {"UTIB": "verified"}, "structuring_fast"),
    ("Divya Menon", "divya.menon@example.com", "UVWDM4455U", "9847112233", "Bengaluru",
     ["ICICI", "SBIN"], {"ICICI": "verified", "SBIN": "re_kyc_due"}, "clean_consent_withdrawn"),
    ("Rohit Deshmukh", "rohit.deshmukh@example.com", "XYZRD9911V", "9822334455", "Pune",
     ["SBIN", "HDFC", "ICICI"], {"SBIN": "verified", "HDFC": "verified", "ICICI": "verified"}, "mule_chain"),
    ("Aisha Siddiqui", "aisha.siddiqui@example.com", "ABCPQ7722W", "9911002233", "Hyderabad",
     ["SBIN"], {"SBIN": "verified"}, "clean_thin"),
]

NUR_VPAS = [
    "sunita.mule@okhdfcbank", "quickcash.merchant@ybl", "rahul.k99@paytm",
    "gamingrewards@axl", "nilesh.t@okicici", "fastloan.support@ibl",
    "crypto.invest@paytm", "old.flagged@upi",
]

PERSON_VPAS = [
    "ramesh.k@okaxis", "deepa.s@oksbi", "trade.hub@ybl", "anil.j@paytm",
    "sneha.p@okicici", "kiran.store@ybl", "manoj.v@okhdfcbank", "pooja.r@oksbi",
    "imran.s@okaxis", "vishal.t@paytm", "arun.m@ybl", "geeta.n@okicici",
    "harish.b@oksbi", "lata.k@okhdfcbank", "sameer.d@ybl", "nisha.a@okaxis",
]

MERCHANT_VPAS = [
    "bigbasket@ybl", "swiggy@ybl", "zomato@paytm", "irctc@ibl", "bescom@okaxis",
    "jio.recharge@ybl", "apollo.pharmacy@ybl", "croma@okicici", "uber@axisbank",
    "indianoil@ybl", "lic.premium@ibl", "netflix@paytm",
]

NUR_SEED = [
    ("sunita.mule@okhdfcbank", "Mule account", "Beneficiary in 11 cyber-fraud complaints; ₹4.2L disputed credits.", "HDFC", "active"),
    ("quickcash.merchant@ybl", "Fake merchant QR", "QR overlay scam targeting UPI autopay mandates.", "NPCI", "active"),
    ("rahul.k99@paytm", "Cyber fraud proceeds", "Proceeds of SIM-swap takeover cases in Mumbai Cyber PS.", "HDFC", "active"),
    ("gamingrewards@axl", "Chargeback abuse", "Repeated P2M chargebacks with rotated devices.", "ICICI", "active"),
    ("nilesh.t@okicici", "Account takeover", "Device fingerprint shared across 34 mule accounts.", "ICICI", "active"),
    ("fastloan.support@ibl", "Loan-app extortion", "Illegal lending app collection VPA.", "SBIN", "active"),
    ("crypto.invest@paytm", "Investment scam", "Ponzi 'crypto doubling' scheme; frozen by bank.", "SBIN", "blocked"),
    ("old.flagged@upi", "Resolved", "Cleared after acquirer appeal and re-KYC.", "Axis", "cleared"),
]


def _iso(dt: datetime) -> str:
    return dt.strftime("%Y-%m-%dT%H:%M:%S")


def _cp_pool():
    pool = []
    for vpa in PERSON_VPAS + MERCHANT_VPAS:
        pool.append((crypto.vpa_token(vpa), crypto.mask_vpa(vpa)))
    return pool


class Builder:
    def __init__(self, conn):
        self.conn = conn
        self.bank_ids = {r["code"]: r["id"] for r in conn.execute("SELECT id, code FROM banks")}
        self.tx_seq = 0
        self.pool = _cp_pool()

    def tx(self, bank_code, customer_id, direction, amount, ts, channel="UPI", cp=None,
           purpose="P2P", country="IN", cross_border=False):
        if cp is None:
            cp = rng.choice(self.pool)
        self.tx_seq += 1
        self.conn.execute(
            "INSERT INTO transactions (bank_id, customer_id, direction, amount, channel, "
            "counterparty_token, counterparty_vpa_token, counterparty_vpa_masked, purpose_code, "
            "origin_country, is_cross_border, ts, ref) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (
                self.bank_ids[bank_code], customer_id, direction, round(amount, 2), channel,
                cp[0], cp[0], cp[1], purpose, country, 1 if cross_border else 0, _iso(ts),
                f"TXN{self.tx_seq:07d}",
            ),
        )

    def cp_by_vpa(self, vpa):
        return (crypto.vpa_token(vpa), crypto.mask_vpa(vpa))

    def pick(self, exclude=()):
        choices = [c for c in self.pool if c[0] not in exclude]
        return rng.choice(choices)


def _baseline(b: Builder, cid, banks, scale=1.0):
    """Ordinary, unremarkable account activity."""
    employer = b.pool[rng.randrange(0, 5)]
    for idx, code in enumerate(banks):
        for m in range(3):
            base = NOW - timedelta(days=28 * (m + 1) + idx * 3)
            b.tx(code, cid, "IN", rng.randint(85_000, 145_000) * scale, base.replace(hour=9, minute=15),
                 "NEFT", employer, "SALARY")
            b.tx(code, cid, "OUT", rng.randint(12_000, 24_500), base + timedelta(days=1, hours=6),
                 "UPI", b.pick(), "RENT")
            b.tx(code, cid, "OUT", rng.randint(1_200, 4_800), base + timedelta(days=2, hours=3),
                 "UPI", b.pick(), "UTILITY")
            b.tx(code, cid, "IN", rng.randint(2_000, 9_000), base + timedelta(days=4, hours=1),
                 "UPI", b.pick(), "P2P")


def build_pattern(b: Builder, pattern: str, cid: int, banks: list[str]):
    hdfc = "HDFC" if "HDFC" in banks else banks[0]
    icici = "ICICI" if "ICICI" in banks else banks[-1]
    sbi = "SBIN" if "SBIN" in banks else banks[0]
    axis = "UTIB" if "UTIB" in banks else banks[-1]

    if pattern == "clean_affluent":
        _baseline(b, cid, banks, scale=1.1)
        b.tx("HDFC", cid, "OUT", 35_000, NOW - timedelta(days=12, hours=4), "NEFT", b.pick(), "RENT")
        b.tx("ICICI", cid, "IN", 40_000, NOW - timedelta(days=9), "IMPS", b.pick(), "P2P")
        b.tx("UTIB", cid, "OUT", 7_400, NOW - timedelta(days=5, hours=2), "CARD", b.pick(), "TRADE")

    elif pattern == "structuring":
        _baseline(b, cid, banks)
        b.tx("HDFC", cid, "IN", 500_000, NOW - timedelta(days=6, hours=20), "RTGS", b.pick(), "TRADE")
        for i in range(4):
            b.tx("HDFC", cid, "OUT", 47_500, NOW - timedelta(days=6, hours=18) + timedelta(hours=9 * i),
                 "UPI", b.pick(), "P2P")
        for i in range(3):
            b.tx("ICICI", cid, "OUT", 48_500, NOW - timedelta(days=5, hours=20) + timedelta(hours=7 * i),
                 "IMPS", b.pick(), "P2P")

    elif pattern == "fan_in":
        _baseline(b, cid, banks)
        for i in range(10):
            b.tx("ICICI", cid, "IN", 45_000, NOW - timedelta(days=7, hours=22) + timedelta(hours=11 * i),
                 "IMPS", b.pool[i], "P2P")
        b.tx("ICICI", cid, "OUT", 400_000, NOW - timedelta(days=2, hours=6), "RTGS", b.pick(), "P2P")

    elif pattern == "layering":
        _baseline(b, cid, banks)
        for i in range(3):
            t0 = NOW - timedelta(days=11 - 3 * i, hours=9)
            b.tx("SBIN", cid, "IN", 600_000, t0, "RTGS", b.pick(), "TRADE")
            b.tx("ICICI", cid, "OUT", 560_000, t0 + timedelta(hours=5), "RTGS", b.pick(), "TRADE")

    elif pattern == "nur_round":
        _baseline(b, cid, banks)
        mule = b.cp_by_vpa("sunita.mule@okhdfcbank")
        for i in range(8):
            b.tx("HDFC", cid, "OUT", 30_000, NOW - timedelta(days=6, hours=18) + timedelta(hours=15 * i),
                 "UPI", mule, "P2P")
        b.tx("HDFC", cid, "IN", 250_000, NOW - timedelta(days=7, hours=2), "IMPS", b.pick(), "P2P")

    elif pattern == "remittance":
        _baseline(b, cid, banks)
        for i in range(3):
            b.tx("HDFC", cid, "OUT", 660_000, NOW - timedelta(days=9 - 2 * i, hours=4), "SWIFT",
                 b.cp_by_vpa("gulf.exchange@ae"), "GIFT", "AE", True)
        b.tx("UTIB", cid, "IN", 2_200_000, NOW - timedelta(days=10), "RTGS", b.pick(), "TRADE")

    elif pattern == "kyc_drift":
        _baseline(b, cid, banks)
        for i in range(2):
            b.tx("ICICI", cid, "OUT", 350_000, NOW - timedelta(days=4 + 6 * i, hours=3), "RTGS",
                 b.pick(), "TRADE")
        b.tx("ICICI", cid, "IN", 900_000, NOW - timedelta(days=5), "RTGS", b.pick(), "TRADE")

    elif pattern == "clean_hnw":
        _baseline(b, cid, banks, scale=2.4)
        b.tx("HDFC", cid, "OUT", 500_000, NOW - timedelta(days=15), "RTGS", b.pick(), "INVESTMENT")
        b.tx("SBIN", cid, "IN", 750_000, NOW - timedelta(days=20), "RTGS", b.pick(), "TRADE")

    elif pattern == "structuring_fast":
        _baseline(b, cid, banks)
        for i in range(5):
            b.tx("UTIB", cid, "OUT", 49_000, NOW - timedelta(days=3, hours=20) + timedelta(hours=6 * i),
                 "UPI", b.pick(), "P2P")
        b.tx("UTIB", cid, "IN", 260_000, NOW - timedelta(days=4), "IMPS", b.pick(), "P2P")

    elif pattern == "clean_consent_withdrawn":
        _baseline(b, cid, banks, scale=0.9)

    elif pattern == "mule_chain":
        _baseline(b, cid, banks)
        for i in range(9):
            b.tx("SBIN", cid, "IN", 40_000, NOW - timedelta(days=6, hours=20) + timedelta(hours=8 * i),
                 "UPI", b.pool[i], "P2P")
        b.tx("HDFC", cid, "IN", 330_000, NOW - timedelta(days=3, hours=2), "RTGS", b.pool[2], "P2P")
        b.tx("ICICI", cid, "OUT", 300_000, NOW - timedelta(days=2, hours=20), "RTGS", b.pick(), "P2P")
        b.tx("SBIN", cid, "IN", 310_000, NOW - timedelta(days=2, hours=10), "IMPS", b.pool[3], "P2P")
        b.tx("HDFC", cid, "OUT", 295_000, NOW - timedelta(days=2, hours=6), "RTGS", b.pick(), "P2P")

    elif pattern == "clean_thin":
        b.tx("SBIN", cid, "IN", 32_000, NOW - timedelta(days=18), "NEFT", b.pick(), "SALARY")
        b.tx("SBIN", cid, "OUT", 9_800, NOW - timedelta(days=16), "UPI", b.pick(), "UTILITY")
        b.tx("SBIN", cid, "OUT", 4_200, NOW - timedelta(days=9), "UPI", b.pick(), "P2P")


def seed() -> None:
    import os
    from pathlib import Path

    from .db import DB_PATH

    if Path(DB_PATH).exists():
        os.remove(DB_PATH)
    init_db()
    conn = connect()

    for code, name, kind, ifsc in BANKS:
        thresholds = {**DEFAULT_THRESHOLDS, **THRESHOLD_PROFILES.get(code, {})}
        conn.execute(
            "INSERT INTO banks (code, name, kind, thresholds, threshold_version, ifsc_prefix, onboarded_at) "
            "VALUES (?,?,?,?,1,?,?)",
            (code, name, kind, json.dumps(thresholds), ifsc,
             _iso(NOW - timedelta(days=430))),
        )

    # Test accounts are a deployment decision, not a constant. In demo mode everybody
    # shares one documented password; with KAVACH_DEMO_MODE=0 each seeded identity gets a
    # random secret instead, so no well-known administrator login survives into a real
    # deployment. The accounts can also be removed outright (see README "before production").
    demo_password = "demo1234" if security.DEMO_MODE else _secrets.token_urlsafe(24)
    officers = [
        ("HDFC", "Rohan Mehta", "officer@hdfcbank.in", "Principal Officer"),
        ("ICICI", "Neha Kulkarni", "officer@icicibank.in", "Principal Officer"),
        ("SBIN", "S. Ramachandran", "officer@sbi.co.in", "Principal Officer"),
        ("UTIB", "Imran Qureshi", "officer@axisbank.in", "Principal Officer"),
    ]
    conn.executemany(
        "INSERT INTO officers (bank_id, name, email, password_hash, role) VALUES (?,?,?,?,?)",
        [
            (conn.execute("SELECT id FROM banks WHERE code=?", (code,)).fetchone()["id"],
             name, email, crypto.hash_password(demo_password), role)
            for code, name, email, role in officers
        ],
    )
    conn.execute(
        "INSERT INTO admins (name, email, password_hash, role) VALUES (?,?,?,?)",
        ("A. Krishnan", "admin@fiu.gov.in", crypto.hash_password(demo_password), "FIU-IND Oversight"),
    )

    bank_code_by_id = {r["id"]: r["code"] for r in conn.execute("SELECT id, code FROM banks")}

    for name, email, pan, mobile, city, banks, kyc, pattern in CUSTOMERS:
        token = crypto.tokenize(pan)
        cur = conn.execute(
            "INSERT INTO customers (token, display_name, pan_masked, mobile_masked, email_masked, email, "
            "city, onboarded_at, password_hash) VALUES (?,?,?,?,?,?,?,?,?)",
            (token, name, crypto.mask_pan(pan), crypto.mask_mobile(mobile),
             crypto.mask_email(email), email, city, _iso(NOW - timedelta(days=rng.randint(200, 1500))),
             crypto.hash_password(demo_password)),
        )
        cid = cur.lastrowid

        for code in banks:
            bank_id = conn.execute("SELECT id FROM banks WHERE code=?", (code,)).fetchone()["id"]
            status = kyc[code]
            expiry = {
                "verified": NOW + timedelta(days=rng.randint(120, 900)),
                "re_kyc_due": NOW + timedelta(days=rng.randint(5, 25)),
                "expired": NOW - timedelta(days=45),
                "pending": NOW + timedelta(days=60),
            }[status]
            acct = "".join(str(rng.randint(0, 9)) for _ in range(12))
            vault = {
                "full_name": name,
                "pan": pan,
                "aadhaar_last4": "".join(str(rng.randint(0, 9)) for _ in range(4)),
                "dob": f"19{rng.randint(70, 99)}-{rng.randint(1, 12):02d}-{rng.randint(1, 28):02d}",
                "mobile": mobile,
                "email": email,
                "address": f"{rng.randint(1, 240)}, {city}",
                "account_number": acct,
                "ifsc": f"{code}0{rng.randint(100000, 999999)}",
                "occupation": rng.choice(["Salaried", "Self-employed", "Professional", "Business"]),
                "annual_income": rng.choice([450_000, 900_000, 1_800_000, 3_500_000]),
                "pep": False,
                "verified_by": f"{code} Ops",
            }
            conn.execute(
                "INSERT INTO vault_kyc (bank_id, customer_id, account_token, account_masked, ifsc, kyc_status, "
                "kyc_expiry, risk_band, payload_enc, verified_fields, linked_at, last_reviewed_at) "
                "VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
                (
                    bank_id, cid, crypto.tokenize(acct, "acct"), crypto.mask_account(acct),
                    vault["ifsc"], status, expiry.strftime("%Y-%m-%d"),
                    rng.choice(["low", "low", "medium", "high"]),
                    crypto.encrypt_vault(code, vault),
                    json.dumps(["name", "pan", "dob", "address", "mobile"]),
                    _iso(NOW - timedelta(days=rng.randint(60, 900))),
                    _iso(NOW - timedelta(days=rng.randint(1, 200))),
                ),
            )

        for purpose in ("kyc_verification", "cross_bank_risk_scoring", "regulatory_reporting",
                        "marketing", "data_retention_extended"):
            granted = 0 if purpose == "marketing" else 1
            if pattern == "clean_consent_withdrawn" and purpose == "cross_bank_risk_scoring":
                granted = 0
            conn.execute(
                "INSERT INTO consents (customer_id, purpose, granted, updated_at) VALUES (?,?,?,?)",
                (cid, purpose, granted, _iso(NOW - timedelta(days=rng.randint(3, 90)))),
            )
            conn.execute(
                "INSERT INTO consent_audit (customer_id, purpose, action, actor, at) VALUES (?,?,?,?,?)",
                (cid, purpose, "granted" if granted else "denied", "customer",
                 _iso(NOW - timedelta(days=rng.randint(91, 300)))),
            )

    # Negative UPI Registry
    for vpa, category, reason, source, status in NUR_SEED:
        conn.execute(
            "INSERT INTO nur (vpa_token, vpa_masked, category, reason, source, reported_by, status, added_at, hits) "
            "VALUES (?,?,?,?,?,?,?,?,?)",
            (crypto.vpa_token(vpa), crypto.mask_vpa(vpa), category, reason, source,
             conn.execute("SELECT id FROM banks WHERE code=?", (source,)).fetchone()["id"]
             if source in ("HDFC", "ICICI", "SBIN", "UTIB") else None,
             status, _iso(NOW - timedelta(days=rng.randint(2, 60))), rng.randint(0, 14)),
        )

    # Transactions
    b = Builder(conn)
    for idx, (name, email, pan, mobile, city, banks, kyc, pattern) in enumerate(CUSTOMERS):
        cid = conn.execute("SELECT id FROM customers WHERE email=?", (email,)).fetchone()["id"]
        build_pattern(b, pattern, cid, banks)

    # Seed RFIs (Section 12A requests from FIU-IND)
    def cid_of(email):
        return conn.execute("SELECT id FROM customers WHERE email=?", (email,)).fetchone()["id"]

    def bid_of(code):
        return conn.execute("SELECT id FROM banks WHERE code=?", (code,)).fetchone()["id"]

    conn.executemany(
        "INSERT INTO rfis (ref, bank_id, customer_id, section, status, requested_items, due_at, created_at, "
        "submitted_at, officer) VALUES (?,?,?,?,?,?,?,?,?,?)",
        [
            ("FIU/RFI/2026/0412", bid_of("HDFC"), cid_of("rahul.verma@example.com"), "12A", "open",
             json.dumps(["Beneficiary KYC extract", "Source-of-funds declaration",
                                       "Device/IP attribution for 7 transfers"]),
             _iso(NOW + timedelta(days=2)), _iso(NOW - timedelta(days=12)), None, "Rohan Mehta"),
            ("FIU/RFI/2026/0398", bid_of("ICICI"), cid_of("arjun.nair@example.com"), "12A", "overdue",
             json.dumps(["Correspondent-bank MT103 copies", "Relationship purpose",
                                       "Threshold-breach note"]),
             _iso(NOW - timedelta(days=3)), _iso(NOW - timedelta(days=18)), None, "Neha Kulkarni"),
            ("FIU/RFI/2026/0361", bid_of("SBIN"), cid_of("rohit.deshmukh@example.com"), "12A", "submitted",
             json.dumps(["Fan-in counterparty list", "Account-opening video KYC"]),
             _iso(NOW - timedelta(days=1)), _iso(NOW - timedelta(days=26)),
             _iso(NOW - timedelta(days=4)), "S. Ramachandran"),
            ("FIU/RFI/2026/0340", bid_of("HDFC"), cid_of("rahul.verma@example.com"), "12A", "submitted",
             json.dumps(["Beneficiary KYC extract", "Tokenised transaction extract"]),
             _iso(NOW - timedelta(days=12)), _iso(NOW - timedelta(days=40)),
             _iso(NOW - timedelta(days=36)), "Rohan Mehta"),
            ("FIU/RFI/2026/0322", bid_of("UTIB"), cid_of("farhan.khan@example.com"), "12A", "submitted",
             json.dumps(["Source-of-funds declaration", "Threshold-breach note"]),
             _iso(NOW - timedelta(days=20)), _iso(NOW - timedelta(days=45)),
             _iso(NOW - timedelta(days=41)), "Imran Qureshi"),
        ],
    )

    conn.commit()
    conn.close()

    rebuild_alerts()
    _work_queue()
    print("Seeded KavachKYC demo store.")


def _work_queue() -> None:
    """Give the demo a lived-in queue: some cases triaged, escalated or filed."""
    from .audit import log, seal_chain

    with session() as conn:
        for bank_id in [r["id"] for r in conn.execute("SELECT id FROM banks")]:
            alerts = conn.execute(
                "SELECT id, created_at FROM alerts WHERE bank_id = ? ORDER BY created_at", (bank_id,)
            ).fetchall()
            for idx, alert in enumerate(alerts):
                status = None
                if idx % 5 == 0:
                    status = "sar_filed"
                elif idx % 3 == 0:
                    status = "under_review"
                if status:
                    conn.execute(
                        "UPDATE alerts SET status = ?, updated_at = ? WHERE id = ?",
                        (status, alert["created_at"], alert["id"]),
                    )
                    conn.execute(
                        "INSERT INTO audit_log (at, actor, role, action, entity, detail, prev_hash, hash) "
                        "VALUES (?,?,?,?,?,?,'','')",
                        (
                            alert["created_at"], "system", "system",
                            f"alert.{status}", f"alert:{alert['id']}",
                            json.dumps({"note": "Seeded historical triage", "bank_id": bank_id}),
                        ),
                    )
    seal_chain()
    _seed_perimeter_and_ckyc()
    log("system", "system", "seed.complete", "platform", {"note": "demo dataset loaded"})
    _seed_security_events()


def _seed_security_events() -> None:
    """Historical security telemetry so the logs console is populated on first load."""
    events = [
        ("auth.failure", "medium", "unknown@vendor.in", "103.21.58.14", {"attempts_left": 3}),
        ("auth.failure", "medium", "unknown@vendor.in", "103.21.58.14", {"attempts_left": 2}),
        ("rate_limit.login", "high", "unknown@vendor.in", "103.21.58.14", {"window_seconds": 60}),
        ("authz.denied", "high", "officer@axisbank.in", "49.36.181.22", {"path": "/api/admin/overview", "method": "GET"}),
        ("authz.denied", "high", "priya.sharma@example.com", "157.32.66.9", {"path": "/api/bank/alerts", "method": "GET"}),
        ("auth.success", "info", "officer@hdfcbank.in", "49.36.181.22", None),
        ("auth.success", "info", "admin@fiu.gov.in", "164.100.44.7", None),
    ]
    with session() as conn:
        for i, (kind, sev, actor, ip, detail) in enumerate(events):
            conn.execute(
                "INSERT INTO security_events (at, kind, severity, actor, ip, detail) VALUES (?,?,?,?,?,?)",
                (_iso(NOW - timedelta(hours=30 - i * 3)), kind, sev, actor, ip,
                 json.dumps(detail) if detail else None),
            )


def _seed_perimeter_and_ckyc() -> None:
    """Allow-list baseline + one CKYC record so the consortium views are not empty."""

    now = _iso(NOW)
    with session() as conn:
        conn.executemany(
            "INSERT INTO ip_allowlist (cidr, portal, label, added_by, added_at, active) VALUES (?,?,?,?,?,1)",
            [
                ("127.0.0.1/32", "all", "Server loopback (ops, health checks)", "system:seed", now),
                # The demo front end reaches the API through a platform proxy whose egress
                # address changes; one network entry keeps the portal reachable instead of a
                # new /32 every time it rebinds.
                ("10.1.0.0/16", "all", "Kavach demo network (platform proxy)", "system:seed", now),
            ],
        )

        # Rahul Verma already holds a CERSAI number: this is what "CKYC once, KYC everywhere" looks like.
        rahul = conn.execute("SELECT id, token FROM customers WHERE email = ?", ("rahul.verma@example.com",)).fetchone()
        if rahul:
            payload = {
                "personal": {
                    "full_name": "Rahul Verma", "dob": "1989-04-17", "gender": "M",
                    "father_name": "Suresh Verma", "mother_name": "Kavita Verma",
                    "marital_status": "married", "occupation": "salaried", "income_band": "10-25L",
                    "pep": False, "tax_residency": "IN",
                },
                "address": {
                    "line1": "14-B, Sunrise Residency", "line2": "Andheri East", "city": "Mumbai",
                    "state": "Maharashtra", "pin": "400069", "proof_type": "aadhaar",
                    "same_as_permanent": True,
                },
                "documents": {
                    "pan_token": crypto.tokenize("BQRPV7712K", "pan"),
                    "pan_masked": crypto.mask_pan("BQRPV7712K"),
                    "aadhaar_masked": "XXXX XXXX 4417",
                    "address_proof_ref": "AADHAAR-EOK-4417",
                    "consent_ckyc": True,
                    "consent_aadhaar": True,
                },
                "face": {"similarity": 0.97, "liveness": 4.1, "verified_at": now, "mode": "enrol"},
            }
            conn.execute(
                "INSERT INTO ckyc_records (customer_id, status, ckyc_number, steps, payload, face_score, "
                "submitted_at, verified_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?)",
                (
                    rahul["id"], "verified", "4001" + "".join(c for c in crypto.sha256_hex(rahul["token"]) if c.isdigit())[:10],
                    json.dumps({s: True for s in ("personal", "address", "documents", "face")}),
                    crypto.encrypt_vault("CKYC", payload), 0.97,
                    _iso(NOW - timedelta(days=21)), _iso(NOW - timedelta(days=20)), now,
                ),
            )
            conn.execute(
                "INSERT INTO face_templates (subject_type, subject_id, template, algorithm, enrolled_at, "
                "last_verified_at, verify_count, fail_count, active) VALUES ('customer', ?, ?, 'dhash64', ?, ?, 3, 0, 1) "
                "ON CONFLICT(subject_type, subject_id) DO NOTHING",
                (rahul["id"], face.demo_template("rahul.verma@example.com"), _iso(NOW - timedelta(days=21)), now),
            )


if __name__ == "__main__":
    seed()
