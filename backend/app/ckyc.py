"""CKYC: the Central KYC Records journey.

Mirrors how CKYC actually works in India. The customer completes the record once
(personal details, address, documents, in-person face check); the institution
verifies it; CERSAI issues a 14-digit CKYC number; every other bank then reads
that record instead of running its own KYC again.

The record itself is sealed in the CKYC vault. What the platform keeps in the
clear is the CKYC number, the step state and masked identifiers — enough to route
and display, never enough to identify.
"""

from __future__ import annotations

import json
import re
from datetime import date, datetime, timedelta

from . import audit, crypto, face
from .db import session

PAN_RE = re.compile(r"^[A-Z]{5}[0-9]{4}[A-Z]$")
PIN_RE = re.compile(r"^[1-9][0-9]{5}$")
GENDERS = {"M", "F", "O"}
MARITAL = {"single", "married", "divorced", "widowed"}
OCCUPATIONS = {"salaried", "self_employed", "business", "professional", "retired", "student", "homemaker", "other"}
INCOME_BANDS = {"<5L", "5-10L", "10-25L", "25-50L", "50L-1C", ">1C"}
PROOF_TYPES = {"aadhaar", "passport", "driving_licence", "voter_id", "utility_bill", "bank_statement", "rent_agreement"}
STATES = {
    "Andhra Pradesh", "Assam", "Bihar", "Chhattisgarh", "Delhi", "Goa", "Gujarat", "Haryana",
    "Himachal Pradesh", "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra",
    "Odisha", "Punjab", "Rajasthan", "Tamil Nadu", "Telangana", "Uttar Pradesh", "Uttarakhand",
    "West Bengal",
}
STEP_ORDER = ["personal", "address", "documents", "face"]
VERIFY_AFTER_SECONDS = 6


def _now() -> str:
    return datetime.utcnow().isoformat(timespec="seconds")


def _require(condition: bool, message: str) -> None:
    if not condition:
        raise ValueError(message)


def _clean(value) -> str:
    return str(value or "").strip()


def _blank(customer_id: int) -> dict:
    return {
        "customer_id": customer_id,
        "status": "draft",
        "ckyc_number": None,
        "steps": {step: False for step in STEP_ORDER},
        "payload": {},
        "face_score": None,
        "submitted_at": None,
        "verified_at": None,
        "updated_at": _now(),
    }


def _row(customer_id: int) -> dict | None:
    with session() as conn:
        rec = conn.execute("SELECT * FROM ckyc_records WHERE customer_id = ?", (customer_id,)).fetchone()
    return dict(rec) if rec else None


def _decode(rec: dict | None, customer_id: int) -> dict:
    if not rec:
        return _blank(customer_id)
    payload = {}
    if rec.get("payload"):
        try:
            payload = crypto.decrypt_vault("CKYC", rec["payload"])
        except Exception:
            payload = {}
    try:
        steps = json.loads(rec.get("steps") or "{}")
    except ValueError:
        steps = {}
    return {
        "customer_id": customer_id,
        "status": rec["status"],
        "ckyc_number": rec["ckyc_number"],
        "steps": {**{s: False for s in STEP_ORDER}, **steps},
        "payload": payload,
        "face_score": rec["face_score"],
        "submitted_at": rec["submitted_at"],
        "verified_at": rec["verified_at"],
        "updated_at": rec["updated_at"],
    }


def _persist(rec: dict) -> None:
    with session() as conn:
        conn.execute(
            "INSERT INTO ckyc_records (customer_id, status, ckyc_number, steps, payload, face_score, submitted_at, verified_at, updated_at) "
            "VALUES (?,?,?,?,?,?,?,?,?) "
            "ON CONFLICT(customer_id) DO UPDATE SET status = excluded.status, ckyc_number = excluded.ckyc_number, "
            "steps = excluded.steps, payload = excluded.payload, face_score = excluded.face_score, "
            "submitted_at = excluded.submitted_at, verified_at = excluded.verified_at, updated_at = excluded.updated_at",
            (
                rec["customer_id"], rec["status"], rec["ckyc_number"],
                json.dumps(rec["steps"]), crypto.encrypt_vault("CKYC", rec["payload"]),
                rec["face_score"], rec["submitted_at"], rec["verified_at"], rec["updated_at"],
            ),
        )


def _validate_personal(data: dict) -> dict:
    out = {
        "full_name": _clean(data.get("full_name")),
        "dob": _clean(data.get("dob")),
        "gender": _clean(data.get("gender")).upper(),
        "father_name": _clean(data.get("father_name")),
        "mother_name": _clean(data.get("mother_name")),
        "marital_status": _clean(data.get("marital_status")).lower(),
        "occupation": _clean(data.get("occupation")).lower(),
        "income_band": _clean(data.get("income_band")),
        "pep": bool(data.get("pep")),
        "tax_residency": _clean(data.get("tax_residency")) or "IN",
    }
    _require(len(out["full_name"]) >= 3, "Enter the full name as printed on your PAN")
    try:
        dob = date.fromisoformat(out["dob"])
    except ValueError as exc:
        raise ValueError("Date of birth must be YYYY-MM-DD") from exc
    age = (date.today() - dob).days // 365
    _require(18 <= age <= 100, "CKYC requires the applicant to be between 18 and 100")
    _require(out["gender"] in GENDERS, "Select a gender")
    _require(len(out["father_name"]) >= 3, "Father's name is required for CKYC")
    _require(out["marital_status"] in MARITAL, "Select marital status")
    _require(out["occupation"] in OCCUPATIONS, "Select an occupation")
    _require(out["income_band"] in INCOME_BANDS, "Select an income band")
    return out


def _validate_address(data: dict) -> dict:
    out = {
        "line1": _clean(data.get("line1")),
        "line2": _clean(data.get("line2")),
        "city": _clean(data.get("city")),
        "state": _clean(data.get("state")),
        "pin": _clean(data.get("pin")),
        "proof_type": _clean(data.get("proof_type")).lower(),
        "same_as_permanent": bool(data.get("same_as_permanent")),
    }
    _require(len(out["line1"]) >= 5, "Address line 1 is required")
    _require(len(out["city"]) >= 2, "City is required")
    _require(out["state"] in STATES, "Select a state")
    _require(bool(PIN_RE.match(out["pin"])), "PIN code must be 6 digits")
    _require(out["proof_type"] in PROOF_TYPES, "Select an address proof")
    return out


def _validate_documents(data: dict) -> dict:
    pan = _clean(data.get("pan")).upper()
    aadhaar_last4 = _clean(data.get("aadhaar_last4"))
    _require(bool(PAN_RE.match(pan)), "PAN must look like ABCDE1234F")
    _require(bool(re.fullmatch(r"[0-9]{4}", aadhaar_last4)), "Enter the last 4 digits of Aadhaar")
    return {
        "pan_token": crypto.tokenize(pan, "pan"),
        "pan_masked": crypto.mask_pan(pan),
        "aadhaar_masked": f"XXXX XXXX {aadhaar_last4}",
        "address_proof_ref": _clean(data.get("address_proof_ref")),
        "consent_ckyc": bool(data.get("consent_ckyc")),
        "consent_aadhaar": bool(data.get("consent_aadhaar")),
    }


def get(customer_id: int, finalize: bool = True) -> dict:
    rec = _decode(_row(customer_id), customer_id)
    if finalize and rec["status"] == "in_review" and rec["submitted_at"]:
        try:
            submitted = datetime.fromisoformat(rec["submitted_at"])
        except ValueError:
            submitted = None
        if submitted and datetime.utcnow() - submitted > timedelta(seconds=VERIFY_AFTER_SECONDS):
            rec = finalize_record(customer_id)
    return rec


def save_step(customer_id: int, step: str, data: dict) -> dict:
    if step not in STEP_ORDER:
        raise ValueError("Unknown CKYC step")
    rec = get(customer_id, finalize=False)
    if rec["status"] in ("in_review", "verified"):
        raise ValueError("This CKYC record is already with the registry")
    if step == "personal":
        payload = _validate_personal(data)
    elif step == "address":
        payload = _validate_address(data)
    elif step == "documents":
        payload = _validate_documents(data)
        _require(payload["consent_ckyc"], "CKYC requires consent to share the record with CERSAI")
    else:
        raise ValueError("Use the face endpoint for the face step")

    previous = rec["payload"].get(step) or {}
    rec["payload"][step] = {**previous, **payload}
    rec["steps"][step] = True
    rec["updated_at"] = _now()
    _persist(rec)
    return rec


def record_face(customer_id: int, template: str, motion: float | None, actor: str) -> dict:
    rec = get(customer_id, finalize=False)
    if rec["status"] in ("in_review", "verified"):
        raise ValueError("This CKYC record is already with the registry")
    if not rec["steps"]["documents"]:
        raise ValueError("Complete the document step before the face check")

    existing = face.enrolled("customer", customer_id)
    if existing:
        result = face.verify("customer", customer_id, template, actor, motion)
        if not result["ok"]:
            raise PermissionError(
                f"Face did not match the enrolled template (similarity {result['similarity']:.0%})"
            )
    else:
        face.enroll("customer", customer_id, template, actor, motion)
        result = {"ok": True, "similarity": 1.0, "distance": 0, "liveness": motion or 0, "liveness_ok": True}

    rec["payload"]["face"] = {
        "similarity": result["similarity"],
        "liveness": round(result.get("liveness") or 0, 2),
        "verified_at": _now(),
        "mode": "match" if existing else "enrol",
    }
    rec["face_score"] = result["similarity"]
    rec["steps"]["face"] = True
    rec["updated_at"] = _now()
    _persist(rec)
    audit.log(actor, "customer", "ckyc.face", f"customer:{customer_id}",
              {"similarity": result["similarity"], "liveness": rec["payload"]["face"]["liveness"]})
    return rec


def _ckyc_number(customer_token: str) -> str:
    digest = crypto.sha256_hex(f"{customer_token}:{datetime.utcnow().timestamp()}")
    digits = "".join(ch for ch in digest if ch.isdigit())[:10].ljust(10, "0")
    return f"4001{digits}"


def submit(customer_id: int, actor: str, customer_token: str) -> dict:
    rec = get(customer_id, finalize=False)
    if rec["status"] == "verified":
        return rec
    if rec["status"] == "in_review":
        return rec
    missing = [s for s in STEP_ORDER if not rec["steps"].get(s)]
    if missing:
        raise ValueError(f"Still to complete: {', '.join(missing)}")

    rec["status"] = "in_review"
    rec["submitted_at"] = _now()
    rec["ckyc_number"] = rec["ckyc_number"] or _ckyc_number(customer_token)
    rec["updated_at"] = _now()
    _persist(rec)
    audit.log(actor, "customer", "ckyc.submitted", f"customer:{customer_id}",
              {"ckyc_number": rec["ckyc_number"]})
    from . import live

    live.bus.publish(
        {
            "type": "ckyc",
            "at": _now(),
            "stage": "submitted",
            "ckyc_number": rec["ckyc_number"],
            "message": f"CKYC {rec['ckyc_number']} submitted to CERSAI",
        }
    )
    return rec


def finalize_record(customer_id: int) -> dict:
    """Registry acknowledgement: number issued, every linked bank can reuse it."""
    rec = _decode(_row(customer_id), customer_id)
    if rec["status"] != "in_review":
        return rec
    rec["status"] = "verified"
    rec["verified_at"] = _now()
    rec["updated_at"] = _now()
    _persist(rec)
    with session() as conn:
        conn.execute("UPDATE vault_kyc SET kyc_status = 'verified' WHERE customer_id = ?", (customer_id,))
        banks = [
            r["code"]
            for r in conn.execute(
                "SELECT b.code FROM vault_kyc v JOIN banks b ON b.id = v.bank_id WHERE v.customer_id = ?",
                (customer_id,),
            ).fetchall()
        ]
    audit.log("cersai", "system", "ckyc.verified", f"customer:{customer_id}",
              {"ckyc_number": rec["ckyc_number"], "banks": banks})
    from . import live

    live.bus.publish(
        {
            "type": "ckyc",
            "at": _now(),
            "stage": "verified",
            "ckyc_number": rec["ckyc_number"],
            "message": f"CKYC {rec['ckyc_number']} verified — reusable at {len(banks)} bank(s)",
        }
    )
    return rec


def summary(customer_id: int) -> dict:
    """Bank-facing view: the CKYC number is shareable, the record body is not."""
    rec = _row(customer_id)
    if not rec:
        return {"status": "not_started", "ckyc_number": None}
    return {
        "status": rec["status"],
        "ckyc_number": rec["ckyc_number"],
        "verified_at": rec["verified_at"],
    }
