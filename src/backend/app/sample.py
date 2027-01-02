"""Sample data for a newly registered customer.

A brand-new sign-up would otherwise land in an empty console: no accounts, no activity, no
alerts anywhere. Registration therefore does three things here besides creating the login:

  * links the customer to two banks with sealed vault rows and per-account limits;
  * generates ordinary tokenised activity across ~7 weeks, so the customer's Activity &
    logs view and the bank's screening counters show a lived-in account;
  * makes sure the consortium carries exactly two dummy mule accounts, which is what the
    bank-side mule detection demonstrates against.

Everything is deterministic per customer, so the same sign-up always produces the same story.
"""

from __future__ import annotations

import json
import random
from datetime import datetime, timedelta

from . import audit, crypto

NOW = datetime.utcnow().replace(microsecond=0)

# Two dummy accounts, and only two. They are the demonstration mules: a fan-in collector and
# a pass-through that forwards to a listed Negative UPI Registry beneficiary.
MULE_DUMMIES = [
    {
        "name": "Ravi Kulkarni",
        "email": "ravi.kulkarni@dummy.invalid",
        "mobile": "9000000001",
        "pan": "ZZZPD0001K",
        "city": "Thane",
        "label": "fan-in collector",
        "collectors": 11,
    },
    {
        "name": "Neha Bansal",
        "email": "neha.bansal@dummy.invalid",
        "mobile": "9000000002",
        "pan": "ZZZPD0002B",
        "city": "Noida",
        "label": "pass-through relay",
        "collectors": 8,
    },
]

# Counterparties used by the dummy mules: ten distinct senders make the fan-in rule fire.
COLLECTOR_VPAS = [
    "aarti.j@okaxis", "bhavesh.m@oksbi", "chirag.p@ybl", "deepak.r@paytm",
    "esha.k@okicici", "firoz.a@okhdfcbank", "gaurav.s@oksbi", "hema.l@okaxis",
    "irfan.q@ybl", "jyoti.n@okicici", "kamal.v@okhdfcbank",
]

MERCHANTS = [
    ("bigbasket@ybl", "GROCERY"), ("swiggy@ybl", "FOOD"), ("zomato@paytm", "FOOD"),
    ("jio.recharge@ybl", "TELECOM"), ("apollo.pharmacy@ybl", "HEALTH"),
    ("bescom@okaxis", "UTILITY"), ("irctc@ibl", "TRAVEL"), ("croma@okicici", "RETAIL"),
]

PEERS = [
    "ramesh.k@okaxis", "deepa.s@oksbi", "sneha.p@okicici", "kiran.store@ybl",
    "manoj.v@okhdfcbank", "pooja.r@oksbi", "imran.s@okaxis", "nisha.a@okaxis",
]

BASE_LIMITS = {
    "low": {"daily_limit": 500_000, "monthly_limit": 5_000_000, "single_txn_limit": 200_000, "velocity_cap": 30},
    "medium": {"daily_limit": 250_000, "monthly_limit": 2_500_000, "single_txn_limit": 100_000, "velocity_cap": 20},
    "high": {"daily_limit": 100_000, "monthly_limit": 1_000_000, "single_txn_limit": 50_000, "velocity_cap": 12},
}


def _iso(dt: datetime) -> str:
    return dt.strftime("%Y-%m-%dT%H:%M:%S")


def limits_for(risk_band: str | None) -> dict:
    return dict(BASE_LIMITS.get((risk_band or "low").lower(), BASE_LIMITS["low"]))


def ensure_account_limit(conn, bank_id: int, customer_id: int, risk_band: str | None) -> None:
    cfg = limits_for(risk_band)
    conn.execute(
        "INSERT OR IGNORE INTO account_limits "
        "(bank_id, customer_id, daily_limit, monthly_limit, single_txn_limit, velocity_cap, auto_hold, updated_at) "
        "VALUES (?,?,?,?,?,?,?,?)",
        (
            bank_id, customer_id, cfg["daily_limit"], cfg["monthly_limit"], cfg["single_txn_limit"],
            cfg["velocity_cap"], 0, _iso(NOW),
        ),
    )


def _bank_ids(conn) -> dict[str, int]:
    return {r["code"]: r["id"] for r in conn.execute("SELECT id, code FROM banks")}


def _account(cid: int, rng: random.Random) -> str:
    return "".join(str(rng.randint(0, 9)) for _ in range(12))


def _link_bank(conn, bank_id: int, bank_code: str, customer: dict, rng: random.Random) -> None:
    acct = _account(customer["id"], rng)
    payload = {
        "full_name": customer["name"],
        "pan": customer["pan"],
        "aadhaar_last4": str(rng.randint(1000, 9999)),
        "dob": f"19{rng.randint(72, 99)}-{rng.randint(1, 12):02d}-{rng.randint(1, 28):02d}",
        "mobile": customer["mobile"],
        "email": customer["email"],
        "address": f"{rng.randint(1, 240)}, {customer.get('city') or 'Bengaluru'}",
        "account_number": acct,
        "ifsc": f"{bank_code}0{rng.randint(100000, 999999)}",
        "occupation": "Salaried",
        "annual_income": rng.choice([450_000, 900_000, 1_800_000]),
        "pep": False,
        "verified_by": f"{bank_code} Ops",
    }
    conn.execute(
        "INSERT OR IGNORE INTO vault_kyc (bank_id, customer_id, account_token, account_masked, ifsc, kyc_status, "
        "kyc_expiry, risk_band, payload_enc, verified_fields, linked_at, last_reviewed_at) "
        "VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
        (
            bank_id, customer["id"], crypto.tokenize(acct, "acct"), crypto.mask_account(acct),
            payload["ifsc"], "verified", (NOW + timedelta(days=540)).strftime("%Y-%m-%d"), "low",
            crypto.encrypt_vault(bank_code, payload),
            json.dumps(["name", "pan", "dob", "address", "mobile"]),
            _iso(NOW - timedelta(days=21)), _iso(NOW - timedelta(days=2)),
        ),
    )
    ensure_account_limit(conn, bank_id, customer["id"], "low")


def _tx(conn, bank_id, customer_id, direction, amount, ts, channel, cp_token, cp_masked,
        purpose, ref_seq, country="IN", cross_border=False):
    conn.execute(
        "INSERT INTO transactions (bank_id, customer_id, direction, amount, channel, counterparty_token, "
        "counterparty_vpa_token, counterparty_vpa_masked, purpose_code, origin_country, is_cross_border, ts, ref) "
        "VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
        (
            bank_id, customer_id, direction, round(amount, 2), channel, cp_token, cp_token, cp_masked,
            purpose, country, 1 if cross_border else 0, _iso(ts), f"TXN{ref_seq:07d}",
        ),
    )


def _seq(conn) -> int:
    row = conn.execute("SELECT COUNT(*) c FROM transactions").fetchone()
    return (row["c"] or 0) + 1


def ingest_for_customer(conn, customer: dict) -> dict:
    """Give a freshly registered customer two linked banks and ordinary activity."""
    rng = random.Random(customer["id"] * 7919)
    banks = _bank_ids(conn)
    if not banks:
        return {"accounts": 0, "transactions": 0}

    codes = [c for c in ("HDFC", "ICICI", "SBIN", "UTIB") if c in banks][:2]
    for code in codes:
        _link_bank(conn, banks[code], code, customer, rng)

    seq = _seq(conn)
    peers = [(crypto.vpa_token(v), crypto.mask_vpa(v)) for v in PEERS + COLLECTOR_VPAS[:4]]
    merchants = [(crypto.vpa_token(v), crypto.mask_vpa(v), p) for v, p in MERCHANTS]
    employer = (crypto.tokenize("employer:meridian", "cp"), "meri***@okhdfcbank")
    made = 0

    for index, code in enumerate(codes):
        bank_id = banks[code]
        for month in (1, 0):
            base = NOW - timedelta(days=30 * month + index * 2)
            _tx(conn, bank_id, customer["id"], "IN", rng.randint(92_000, 138_000),
                base.replace(hour=9, minute=20), "NEFT", employer[0], employer[1], "SALARY", seq)
            seq += 1
            made += 1
            _tx(conn, bank_id, customer["id"], "OUT", rng.randint(16_000, 24_000),
                base + timedelta(days=1, hours=7), "UPI", peers[0][0], peers[0][1], "RENT", seq)
            seq += 1
            made += 1
        for _ in range(6):
            day = NOW - timedelta(days=rng.randint(1, 34), hours=rng.randint(0, 20))
            if rng.random() < 0.55:
                vpa_token, vpa_masked, purpose = rng.choice(merchants)
                _tx(conn, bank_id, customer["id"], "OUT", rng.randint(240, 4_600), day, "UPI",
                    vpa_token, vpa_masked, purpose, seq)
            else:
                peer = rng.choice(peers)
                direction = rng.choice(["IN", "OUT"])
                _tx(conn, bank_id, customer["id"], direction, rng.randint(500, 18_000), day, "UPI",
                    peer[0], peer[1], "P2P", seq)
            seq += 1
            made += 1

    for purpose, action, days in (
        ("kyc_verification", "granted", 21),
        ("cross_bank_risk_scoring", "granted", 21),
        ("regulatory_reporting", "granted", 21),
        ("marketing", "denied", 14),
        ("data_retention_extended", "granted", 6),
    ):
        conn.execute(
            "INSERT INTO consent_audit (customer_id, purpose, action, actor, at) VALUES (?,?,?,?,?)",
            (customer["id"], purpose, action, "customer", _iso(NOW - timedelta(days=days))),
        )

    for days, kind, detail in (
        (21, "kyc.link", {"note": "two banks linked", "accounts": len(codes)}),
        (7, "screen.pass", {"note": "counterparty screening clean"}),
        (2, "review.auto", {"note": "periodic risk review"}),
    ):
        conn.execute(
            "INSERT INTO ingest_events (at, bank_id, customer_id, kind, amount, channel, detail) "
            "VALUES (?,?,?,?,?,?,?)",
            (_iso(NOW - timedelta(days=days)), banks[codes[0]], customer["id"], kind, None, None,
             json.dumps({**detail, "bank_code": codes[0]})),
        )

    audit.log(customer["email"], "customer", "vault.linked", f"customer:{customer['id']}",
              {"banks": codes, "accounts": len(codes)}, conn=conn)
    return {"accounts": len(codes), "transactions": made}


def ensure_mule_dummies(conn) -> int:
    """Create the two demonstration mule accounts if they are not there yet."""
    banks = _bank_ids(conn)
    if not banks:
        return 0
    existing = conn.execute("SELECT COUNT(*) c FROM customers WHERE is_mule = 1").fetchone()["c"]
    if existing >= len(MULE_DUMMIES):
        return 0
    nur = conn.execute(
        "SELECT vpa_token, vpa_masked FROM nur WHERE status IN ('active','blocked') ORDER BY id LIMIT 2"
    ).fetchall()
    created = 0
    for spec in MULE_DUMMIES[existing:]:
        rng = random.Random(sum(ord(c) for c in spec["pan"]))
        cur = conn.execute(
            "INSERT INTO customers (token, display_name, pan_masked, mobile_masked, email_masked, email, city, "
            "onboarded_at, password_hash, pan_token, mobile_token, is_dummy, is_mule) "
            "VALUES (?,?,?,?,?,?,?,?,?,?,?,1,1)",
            (
                crypto.tokenize(spec["pan"], "customer"), spec["name"], crypto.mask_pan(spec["pan"]),
                crypto.mask_mobile(spec["mobile"]), crypto.mask_email(spec["email"]), spec["email"],
                spec["city"], _iso(NOW - timedelta(days=38)),
                crypto.hash_password(crypto.sha256_hex(f"dummy:{spec['email']}")),
                crypto.tokenize(spec["pan"], "pan"), crypto.tokenize(spec["mobile"], "mobile"),
            ),
        )
        cid = cur.lastrowid
        code = "HDFC" if "HDFC" in banks else sorted(banks)[0]
        bank_id = banks[code]
        _link_bank(conn, bank_id, code, {**spec, "id": cid}, rng)
        seq = _seq(conn)
        # fan-in: many small credits from distinct senders over the last six days
        collected = 0.0
        for i in range(spec["collectors"]):
            vpa = COLLECTOR_VPAS[i % len(COLLECTOR_VPAS)]
            amount = rng.randint(9_000, 49_000)
            collected += amount
            _tx(conn, bank_id, cid, "IN", amount,
                NOW - timedelta(days=6) + timedelta(hours=i * 5), "UPI",
                crypto.vpa_token(vpa), crypto.mask_vpa(vpa), "P2P", seq)
            seq += 1
        # pass-through: most of what came in leaves again, to a listed beneficiary
        if nur:
            for offset, entry in enumerate(nur):
                _tx(conn, bank_id, cid, "OUT", collected * (0.62 if offset else 0.34),
                    NOW - timedelta(days=5 - offset, hours=4), "IMPS",
                    entry["vpa_token"], entry["vpa_masked"], "P2P", seq)
                seq += 1
        audit.log("system:sample", "system", "mule.dummy.created", f"customer:{cid}",
                  {"label": spec["label"], "collectors": spec["collectors"]}, conn=conn)
        created += 1
    return created
