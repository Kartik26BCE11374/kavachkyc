"""Customer CKYC endpoints: the wizard, the face check and the registry hand-off."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from .. import ckyc
from ..db import session
from ..deps import customer_only

router = APIRouter(prefix="/api/ckyc", tags=["ckyc"])


class StepBody(BaseModel):
    model_config = ConfigDict(extra="forbid")

    step: str = Field(min_length=2, max_length=40)
    data: dict = Field(default_factory=dict)


class FaceBody(BaseModel):
    model_config = ConfigDict(extra="forbid")

    template: str = Field(pattern="^[0-9a-fA-F]{16}$")
    motion: float = Field(ge=0, le=100_000, allow_inf_nan=False)


def _public(rec: dict) -> dict:
    """Owner view: decrypted for display, identifiers still masked."""
    payload = rec["payload"]
    return {
        "status": rec["status"],
        "ckyc_number": rec["ckyc_number"],
        "steps": rec["steps"],
        "face_score": rec["face_score"],
        "submitted_at": rec["submitted_at"],
        "verified_at": rec["verified_at"],
        "updated_at": rec["updated_at"],
        "personal": payload.get("personal"),
        "address": payload.get("address"),
        "documents": payload.get("documents"),
        "face": payload.get("face"),
        "step_order": ckyc.STEP_ORDER,
    }


@router.get("")
def read(user: dict = Depends(customer_only)):
    rec = ckyc.get(user["sub"])
    with session() as conn:
        banks = [
            dict(r)
            for r in conn.execute(
                "SELECT b.code, b.name, v.kyc_status FROM vault_kyc v JOIN banks b ON b.id = v.bank_id "
                "WHERE v.customer_id = ? ORDER BY b.name",
                (user["sub"],),
            ).fetchall()
        ]
    return {**_public(rec), "banks": banks}


@router.post("/step")
def step(body: StepBody, user: dict = Depends(customer_only)):
    try:
        rec = ckyc.save_step(user["sub"], body.step, body.data)
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    return _public(rec)


@router.post("/face")
def face_check(body: FaceBody, user: dict = Depends(customer_only)):
    try:
        rec = ckyc.record_face(user["sub"], body.template, body.motion, user["email"])
    except PermissionError as exc:
        raise HTTPException(401, str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    return _public(rec)


@router.post("/submit")
def submit(user: dict = Depends(customer_only)):
    try:
        rec = ckyc.submit(user["sub"], user["email"], user["token"])
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    return _public(ckyc.get(user["sub"], finalize=False))


@router.get("/certificate")
def certificate(user: dict = Depends(customer_only)):
    rec = ckyc.get(user["sub"])
    if rec["status"] != "verified":
        raise HTTPException(400, "The CKYC record is not verified yet")
    payload = rec["payload"]
    return {
        "document": "CKYC record (masked extract)",
        "registry": "CERSAI — Central KYC Records Registry",
        "ckyc_number": rec["ckyc_number"],
        "verified_at": rec["verified_at"],
        "holder": {
            "name": (payload.get("personal") or {}).get("full_name"),
            "dob": (payload.get("personal") or {}).get("dob"),
            "pan": (payload.get("documents") or {}).get("pan_masked"),
            "aadhaar": (payload.get("documents") or {}).get("aadhaar_masked"),
            "address": {
                k: (payload.get("address") or {}).get(k) for k in ("line1", "line2", "city", "state", "pin")
            },
        },
        "verification": {
            "mode": "in-person face check",
            "face_similarity": rec["face_score"],
            "liveness": (payload.get("face") or {}).get("liveness"),
        },
        "note": "Raw identifiers are held in the sealed CKYC vault and are not exported.",
    }
