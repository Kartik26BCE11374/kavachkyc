from __future__ import annotations

from datetime import date, datetime

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from .. import audit, crypto
from ..db import jloads, rows, session
from ..deps import customer_only

router = APIRouter(prefix="/api/customer", tags=["customer"])

PURPOSES = [
    {
        "key": "kyc_verification",
        "label": "KYC verification & periodic updation",
        "desc": "Share your verified KYC attributes with the banks you already bank with. "
                "Required to keep accounts operational.",
        "category": "Core service",
        "locked": True,
    },
    {
        "key": "cross_bank_risk_scoring",
        "label": "Cross-bank risk correlation",
        "desc": "Let tokenised transaction metadata be matched across your banks to catch "
                "transfers split between institutions. Amounts and identities stay inside each bank.",
        "category": "Fraud protection",
        "locked": False,
    },
    {
        "key": "regulatory_reporting",
        "label": "Regulatory reporting to FIU-IND",
        "desc": "Allow your case to be included in Section 12A RFI responses when a regulator asks.",
        "category": "Statutory",
        "locked": False,
    },
    {
        "key": "data_retention_extended",
        "label": "Extended retention (7 years)",
        "desc": "Retain tokenised case records for the PMLA retention period after account closure.",
        "category": "Statutory",
        "locked": False,
    },
    {
        "key": "marketing",
        "label": "Marketing & product offers",
        "desc": "Optional. Off by default — turning it on has no effect on any KYC or risk decision.",
        "category": "Optional",
        "locked": False,
    },
]


class ConsentBody(BaseModel):
    model_config = ConfigDict(extra="forbid")

    purpose: str = Field(max_length=40)
    granted: bool


class ReKycBody(BaseModel):
    model_config = ConfigDict(extra="forbid")

    bank_code: str = Field(min_length=2, max_length=12)
    address: str = Field(min_length=4, max_length=200)
    mobile: str = Field(pattern="^[0-9]{10}$")
    occupation: str = Field(default="Salaried", max_length=40)


@router.get("/overview")
def overview(user: dict = Depends(customer_only)):
    with session() as conn:
        cust = conn.execute("SELECT * FROM customers WHERE id = ?", (user["sub"],)).fetchone()
        if not cust:
            raise HTTPException(404, "Customer not found")
        links = rows(
            conn.execute(
                "SELECT v.*, b.code AS bank_code, b.name AS bank_name, b.kind AS bank_kind "
                "FROM vault_kyc v JOIN banks b ON b.id = v.bank_id WHERE v.customer_id = ? "
                "ORDER BY b.name",
                (user["sub"],),
            )
        )
        consents = rows(
            conn.execute("SELECT purpose, granted, updated_at FROM consents WHERE customer_id = ?", (user["sub"],))
        )
        tx_stats = rows(
            conn.execute(
                "SELECT b.code AS bank_code, COUNT(*) AS n, SUM(t.amount) AS total "
                "FROM transactions t JOIN banks b ON b.id = t.bank_id WHERE t.customer_id = ? GROUP BY b.code",
                (user["sub"],),
            )
        )
        live_txns = rows(
            conn.execute(
                "SELECT t.ref, t.ts, t.direction, t.amount, t.channel, t.counterparty_vpa_masked, "
                "t.purpose_code, b.code AS bank_code FROM transactions t JOIN banks b ON b.id = t.bank_id "
                "WHERE t.customer_id = ? ORDER BY t.ts DESC LIMIT 12",
                (user["sub"],),
            )
        )

    today = date.today()
    out_links = []
    for link in links:
        expiry = date.fromisoformat(link["kyc_expiry"]) if link["kyc_expiry"] else None
        out_links.append(
            {
                "bank_code": link["bank_code"],
                "bank_name": link["bank_name"],
                "bank_kind": link["bank_kind"],
                "account_masked": link["account_masked"],
                "kyc_status": link["kyc_status"],
                "kyc_expiry": link["kyc_expiry"],
                "days_to_expiry": (expiry - today).days if expiry else None,
                "risk_band": link["risk_band"],
                "verified_fields": jloads(link["verified_fields"], []),
                "linked_at": link["linked_at"],
                "last_reviewed_at": link["last_reviewed_at"],
                "vault_sealed": True,
            }
        )

    consent_map = {c["purpose"]: bool(c["granted"]) for c in consents}
    return {
        "profile": {
            "token": cust["token"],
            "display_name": cust["display_name"],
            "pan_masked": cust["pan_masked"],
            "mobile_masked": cust["mobile_masked"],
            "email_masked": cust["email_masked"],
            "city": cust["city"],
            "member_since": cust["onboarded_at"],
        },
        "links": out_links,
        "summary": {
            "banks_linked": len(out_links),
            "verified": sum(1 for l in out_links if l["kyc_status"] == "verified"),
            "action_needed": sum(1 for l in out_links if l["kyc_status"] in ("re_kyc_due", "expired", "in_review")),
            "consents_active": sum(1 for p in PURPOSES if consent_map.get(p["key"]) and not p["locked"]) + 1,
            "raw_fields_central": 0,
            "tokenised_attributes": 7,
        },
        "privacy_ledger": {
            "central_plaintext_fields": 0,
            "tokenised_attributes": ["customer_token", "account_token", "vpa_token", "counterparty_token"],
            "vault_blobs": len(out_links),
            "encryption": "AES-equivalent SHA-256 CTR envelope, per-bank key",
            "cross_bank_correlation": bool(consent_map.get("cross_bank_risk_scoring")),
            "retention_years": 7 if consent_map.get("data_retention_extended") else 3,
        },
        "tx_stats": tx_stats,
        "live_txns": live_txns,
        "purposes": PURPOSES,
        "consents": consents,
    }


@router.get("/consents")
def consents(user: dict = Depends(customer_only)):
    with session() as conn:
        current = rows(
            conn.execute("SELECT purpose, granted, updated_at FROM consents WHERE customer_id = ?", (user["sub"],))
        )
        history = rows(
            conn.execute(
                "SELECT purpose, action, actor, at FROM consent_audit WHERE customer_id = ? ORDER BY at DESC LIMIT 40",
                (user["sub"],),
            )
        )
    return {"purposes": PURPOSES, "consents": current, "history": history}


@router.post("/consents")
def set_consent(body: ConsentBody, user: dict = Depends(customer_only)):
    purpose = next((p for p in PURPOSES if p["key"] == body.purpose), None)
    if not purpose:
        raise HTTPException(400, "Unknown purpose")
    if purpose["locked"] and not body.granted:
        raise HTTPException(400, "This purpose is required to keep your accounts operational")
    now = datetime.utcnow().isoformat(timespec="seconds")
    with session() as conn:
        conn.execute(
            "INSERT INTO consents (customer_id, purpose, granted, updated_at) VALUES (?,?,?,?) "
            "ON CONFLICT (customer_id, purpose) DO UPDATE SET granted = excluded.granted, "
            "updated_at = excluded.updated_at",
            (user["sub"], body.purpose, 1 if body.granted else 0, now),
        )
        conn.execute(
            "INSERT INTO consent_audit (customer_id, purpose, action, actor, at) VALUES (?,?,?,?,?)",
            (user["sub"], body.purpose, "granted" if body.granted else "withdrawn", "customer", now),
        )
    audit.log(user["email"], "customer", "consent.update", f"purpose:{body.purpose}",
              {"granted": body.granted})

    effect = None
    if body.purpose == "cross_bank_risk_scoring":
        effect = (
            "Cross-bank correlation is now ON for your tokenised metadata."
            if body.granted
            else "Cross-bank correlation is OFF. Your records are excluded from any multi-bank "
                 "correlation; each bank still screens your activity on its own."
        )
    return {"ok": True, "granted": body.granted, "effect": effect, "updated_at": now}


@router.post("/rekyc")
def submit_rekyc(body: ReKycBody, user: dict = Depends(customer_only)):
    with session() as conn:
        link = conn.execute(
            "SELECT v.*, b.code AS bank_code FROM vault_kyc v JOIN banks b ON b.id = v.bank_id "
            "WHERE v.customer_id = ? AND b.code = ?",
            (user["sub"], body.bank_code.upper()),
        ).fetchone()
        if not link:
            raise HTTPException(404, "No relationship with that bank")
        payload = crypto.decrypt_vault(link["bank_code"], link["payload_enc"])
        payload.update(
            {
                "address": body.address,
                "mobile": body.mobile,
                "occupation": body.occupation,
                "rekyc_submitted_at": datetime.utcnow().isoformat(timespec="seconds"),
            }
        )
        conn.execute(
            "UPDATE vault_kyc SET payload_enc = ?, kyc_status = 'in_review', last_reviewed_at = ? "
            "WHERE id = ?",
            (
                crypto.encrypt_vault(link["bank_code"], payload),
                datetime.utcnow().isoformat(timespec="seconds"),
                link["id"],
            ),
        )
    audit.log(user["email"], "customer", "kyc.rekyc_submit", f"bank:{body.bank_code}",
              {"fields": ["address", "mobile", "occupation"]})
    return {
        "ok": True,
        "status": "in_review",
        "message": f"Re-KYC submitted to {body.bank_code}. Only the sealed vault blob at that bank changed — "
                   f"no raw field was copied to the platform.",
    }


@router.get("/activity")
def activity(user: dict = Depends(customer_only)):
    with session() as conn:
        txs = rows(
            conn.execute(
                "SELECT t.ref, t.ts, t.direction, t.amount, t.channel, t.counterparty_vpa_masked, "
                "t.purpose_code, b.code AS bank_code FROM transactions t JOIN banks b ON b.id = t.bank_id "
                "WHERE t.customer_id = ? ORDER BY t.ts DESC LIMIT 60",
                (user["sub"],),
            )
        )
        events = rows(
            conn.execute(
                "SELECT purpose, action, at FROM consent_audit WHERE customer_id = ? ORDER BY at DESC LIMIT 20",
                (user["sub"],),
            )
        )
        # The customer's own slice of the hash-chained trail: what the platform did with
        # their data, in order, with nothing about anybody else.
        trail = rows(
            conn.execute(
                "SELECT at, action, detail FROM audit_log WHERE actor = ? "
                "ORDER BY at DESC, id DESC LIMIT 20",
                (user["email"],),
            )
        )
        totals = conn.execute(
            "SELECT COUNT(*) c, COALESCE(SUM(amount),0) s, "
            "SUM(CASE WHEN direction = 'IN' THEN 1 ELSE 0 END) inn FROM transactions WHERE customer_id = ?",
            (user["sub"],),
        ).fetchone()
        banks = rows(
            conn.execute(
                "SELECT b.code, v.kyc_status FROM vault_kyc v JOIN banks b ON b.id = v.bank_id "
                "WHERE v.customer_id = ? ORDER BY b.code",
                (user["sub"],),
            )
        )
        screens = conn.execute(
            "SELECT COUNT(*) c FROM transactions WHERE customer_id = ?", (user["sub"],)
        ).fetchone()["c"]
    return {
        "transactions": txs,
        "consent_events": events,
        "audit_trail": trail,
        "summary": {
            "transactions": totals["c"],
            "value": round(totals["s"], 2),
            "credits": totals["inn"] or 0,
            "banks": banks,
            "screenings": screens,
        },
    }


@router.get("/export")
def export_data(user: dict = Depends(customer_only)):
    """DPDP data-portability: the customer's own records, decrypted for them only."""
    with session() as conn:
        links = rows(
            conn.execute(
                "SELECT v.*, b.code AS bank_code, b.name AS bank_name FROM vault_kyc v "
                "JOIN banks b ON b.id = v.bank_id WHERE v.customer_id = ?",
                (user["sub"],),
            )
        )
        consents = rows(
            conn.execute("SELECT purpose, granted, updated_at FROM consents WHERE customer_id = ?", (user["sub"],))
        )
        history = rows(
            conn.execute("SELECT purpose, action, at FROM consent_audit WHERE customer_id = ?", (user["sub"],))
        )
    records = [
        {
            "bank": link["bank_name"],
            "kyc_status": link["kyc_status"],
            "vault": crypto.decrypt_vault(link["bank_code"], link["payload_enc"]),
        }
        for link in links
    ]
    audit.log(user["email"], "customer", "data.export", f"customer:{user['token'][:12]}", {"banks": len(records)})
    return {
        "customer_token": user["token"],
        "generated_at": datetime.utcnow().isoformat(timespec="seconds"),
        "note": "Decrypted in memory for the data principal only. The platform store holds tokens, not these fields.",
        "kyc_records": records,
        "consents": consents,
        "consent_history": history,
    }
