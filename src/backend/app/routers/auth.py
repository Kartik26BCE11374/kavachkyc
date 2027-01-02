from __future__ import annotations

import re
import time
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field

from .. import access, audit, crypto, face, sample, security
from ..db import rows, session
from ..deps import current_user
from ..risk import rebuild_alerts

FACE_CHALLENGE_TTL = 300
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[a-z]{2,}$", re.IGNORECASE)

# New customers start with the purposes that keep their accounts running and leave the
# optional ones off, so the consent screen reflects a real DPDP default rather than a blanket yes.
DEFAULT_CONSENTS = {
    "kyc_verification": 1,
    "regulatory_reporting": 1,
    "data_retention_extended": 1,
    "cross_bank_risk_scoring": 0,
    "marketing": 0,
}

router = APIRouter(prefix="/api/auth", tags=["auth"])


class LoginBody(BaseModel):
    model_config = ConfigDict(extra="forbid")

    # Unbounded strings here mean unbounded password hashing work: a 1 MB "password" is a
    # free denial of service against the PBKDF2 step.
    email: str = Field(min_length=3, max_length=160)
    password: str = Field(min_length=1, max_length=200)
    portal: str = Field(default="customer", pattern="^(customer|bank|admin)$")


class RegisterBody(BaseModel):
    """No ``role`` field on purpose: registration always creates a customer."""

    model_config = ConfigDict(extra="forbid")

    name: str = Field(default="", max_length=120)
    email: str = Field(default="", max_length=160)
    password: str = Field(default="", max_length=200)
    mobile: str = Field(default="", max_length=20)
    pan: str = Field(default="", max_length=12)
    city: str | None = Field(default=None, max_length=80)


@router.post("/register", status_code=201)
def register(body: RegisterBody, request: Request):
    ip = security.client_ip(request)
    allowed, reason = security.registration_guard(ip)
    if not allowed:
        raise HTTPException(status_code=429, detail=reason)

    name = " ".join(body.name.split())[:80]
    email = body.email.strip().lower()
    mobile = re.sub(r"\D", "", body.mobile or "")
    city = " ".join((body.city or "").split())[:60] or None
    pan = (body.pan or "").strip().upper()

    if len(name) < 2:
        raise HTTPException(status_code=400, detail="Enter the name on your KYC record")
    if not EMAIL_RE.match(email):
        raise HTTPException(status_code=400, detail="Enter a valid email address")
    if len(body.password) < 8:
        raise HTTPException(status_code=400, detail="Use at least 8 characters for the password")
    if len(mobile) != 10:
        raise HTTPException(status_code=400, detail="Enter your 10-digit mobile number")
    if not re.match(r"^[A-Z]{5}[0-9]{4}[A-Z]$", pan):
        raise HTTPException(status_code=400, detail="PAN should look like ABCDE1234F")

    now = datetime.utcnow().isoformat(timespec="seconds")
    pan_token = crypto.tokenize(pan, "pan")
    mobile_token = crypto.tokenize(mobile, "mobile")
    with session() as conn:
        # Credentials are the person, not the row: the same email, PAN or mobile can only
        # ever back one customer account, whatever casing or spacing was typed.
        if conn.execute("SELECT 1 FROM customers WHERE lower(email) = ?", (email,)).fetchone():
            raise HTTPException(status_code=409, detail="An account already exists for this email — sign in instead")
        staff = conn.execute(
            "SELECT 1 FROM officers WHERE lower(email) = ? UNION SELECT 1 FROM admins WHERE lower(email) = ?",
            (email, email),
        ).fetchone()
        if staff:
            raise HTTPException(status_code=409, detail="This email belongs to a bank or FIU-IND account")
        if conn.execute("SELECT 1 FROM customers WHERE pan_token = ?", (pan_token,)).fetchone():
            raise HTTPException(
                status_code=409, detail="This PAN is already registered — sign in, or link the new bank from your portal"
            )
        if conn.execute("SELECT 1 FROM customers WHERE mobile_token = ?", (mobile_token,)).fetchone():
            raise HTTPException(
                status_code=409, detail="This mobile number is already registered — sign in instead"
            )

        token = crypto.tokenize(email, "customer")
        cur = conn.execute(
            "INSERT INTO customers (token, display_name, pan_masked, mobile_masked, email_masked, email, "
            "city, onboarded_at, password_hash, pan_token, mobile_token, face_login) VALUES (?,?,?,?,?,?,?,?,?,?,?,1)",
            (
                token,
                name,
                crypto.mask_pan(pan),
                crypto.mask_mobile(mobile),
                crypto.mask_email(email),
                email,
                city,
                now,
                crypto.hash_password(body.password),
                pan_token,
                mobile_token,
            ),
        )
        customer_id = cur.lastrowid
        for purpose, granted in DEFAULT_CONSENTS.items():
            conn.execute(
                "INSERT INTO consents (customer_id, purpose, granted, updated_at) VALUES (?,?,?,?)",
                (customer_id, purpose, granted, now),
            )
        # A brand-new sign-up should land in a console that already has a story: two linked
        # banks, seven weeks of ordinary activity, and the consortium's two dummy mules.
        ingested = sample.ingest_for_customer(
            conn,
            {"id": customer_id, "name": name, "email": email, "pan": pan,
             "mobile": mobile, "city": city},
        )
        mules_created = sample.ensure_mule_dummies(conn)

    if ingested["transactions"] or mules_created:
        rebuild_alerts()

    security.note_registration(ip)
    claims = {"role": "customer", "sub": customer_id, "name": name, "token": token, "email": email}
    audit.log(email, "customer", "customer.registered", f"customer:{customer_id}",
              {"ip": ip, "city": city, "next": "face_enroll"})
    security.record_event("customer.registered", "medium", email, ip, {"customer": customer_id})

    return {
        "stage": "face",
        "challenge": crypto.issue_session({**claims, "stage": "face"}, ttl=FACE_CHALLENGE_TTL),
        "face": face.status("customer", customer_id),
        "user": claims,
        "ip": ip,
        "sample": ingested,
    }


@router.post("/login")
def login(body: LoginBody, request: Request):
    email = body.email.strip().lower()
    ip = security.client_ip(request)
    allowed, reason = security.login_guard(ip, email)
    if not allowed:
        raise HTTPException(status_code=429, detail=reason)
    allowed, reason = security.api_guard("auth.login", ip, limit=40, window=60)
    if not allowed:
        raise HTTPException(status_code=429, detail=reason)

    # The perimeter stands in front of the privileged portals only: an unlisted address is
    # told so before it learns anything about the credentials.
    if body.portal in access.PRIVILEGED:
        access.bootstrap_owner(ip)
        permitted, why = access.allowed(ip, body.portal)
        if not permitted:
            security.record_event("ip.blocked", "high", email, ip, {"portal": body.portal, "stage": "login"})
            raise HTTPException(
                status_code=403,
                detail={
                    "code": "ip_blocked",
                    "message": "This address is not on the portal allow list",
                    "ip": ip,
                    "portal": body.portal,
                    "reason": why,
                    "pending": bool(access.pending_for(ip)),
                },
            )

    with session() as conn:
        if body.portal == "customer":
            rec = conn.execute("SELECT * FROM customers WHERE lower(email) = ?", (email,)).fetchone()
            if rec and crypto.verify_password(body.password, rec["password_hash"]):
                claims = {
                    "role": "customer",
                    "sub": rec["id"],
                    "name": rec["display_name"],
                    "token": rec["token"],
                    "email": rec["email"],
                }
            else:
                claims = None
        elif body.portal == "bank":
            rec = conn.execute(
                "SELECT o.*, b.code AS bank_code, b.name AS bank_name FROM officers o "
                "JOIN banks b ON b.id = o.bank_id WHERE lower(o.email) = ?",
                (email,),
            ).fetchone()
            if rec and crypto.verify_password(body.password, rec["password_hash"]):
                claims = {
                    "role": "bank",
                    "sub": rec["id"],
                    "bank_id": rec["bank_id"],
                    "bank_code": rec["bank_code"],
                    "bank_name": rec["bank_name"],
                    "name": rec["name"],
                    "title": rec["role"],
                    "email": rec["email"],
                }
            else:
                claims = None
        elif body.portal == "admin":
            rec = conn.execute("SELECT * FROM admins WHERE lower(email) = ?", (email,)).fetchone()
            if rec and crypto.verify_password(body.password, rec["password_hash"]):
                claims = {
                    "role": "admin",
                    "sub": rec["id"],
                    "name": rec["name"],
                    "title": rec["role"],
                    "email": rec["email"],
                }
            else:
                claims = None
        else:
            raise HTTPException(status_code=400, detail="Unknown portal")

    if not claims:
        security.note_login(email, ip, False)
        raise HTTPException(status_code=401, detail="Invalid credentials for this portal")

    # The face step is reserved for customers who enrolled one while registering. Staff
    # portals and the seeded demo identities sign in with the password alone.
    status = face.status(claims["role"], claims["sub"])
    if not (status["enrolled"] and claims["role"] == "customer" and _face_login(claims["sub"])):
        audit.log(claims["email"], claims["role"], "auth.password", f"{body.portal}:{claims['sub']}",
                  {"ip": ip, "portal": body.portal, "next": "session"})
        return {"stage": "done", **_mint(claims, ip, face_verified=False), "face": status, "ip": ip}

    challenge = crypto.issue_session({**claims, "stage": "face"}, ttl=FACE_CHALLENGE_TTL)
    audit.log(claims["email"], claims["role"], "auth.password", f"{body.portal}:{claims['sub']}",
              {"ip": ip, "portal": body.portal, "next": "face_verify"})
    return {
        "stage": "face",
        "challenge": challenge,
        "face": status,
        "user": claims,
        "ip": ip,
    }


def _face_login(customer_id: int) -> bool:
    """Whether this customer chose a face at registration.

    Seeded demo customers keep the flag at 0, so a walkthrough of the portal is a single
    password step; anyone who registers goes through the enrolment they asked for.
    """
    with session() as conn:
        rec = conn.execute("SELECT face_login FROM customers WHERE id = ?", (customer_id,)).fetchone()
    return bool(rec and rec["face_login"])


class FaceBody(BaseModel):
    model_config = ConfigDict(extra="forbid")

    challenge: str = Field(min_length=10, max_length=2000)
    template: str = Field(pattern="^[0-9a-fA-F]{16}$")
    # Required: the server refuses a capture with no liveness measurement at all.
    motion: float = Field(ge=0, le=100_000, allow_inf_nan=False)


def _open_challenge(body: FaceBody, request: Request) -> tuple[dict, str]:
    claims = crypto.read_session(body.challenge)
    if not claims or claims.get("stage") != "face":
        raise HTTPException(status_code=401, detail="Face challenge expired — sign in again")
    if claims.get("role") != "customer":
        raise HTTPException(status_code=403, detail="Face verification is a customer sign-in step")
    ip = security.client_ip(request)
    # Enforce the window without spending a second slot — this is the same sign-in attempt.
    allowed, message = security.login_guard(ip, claims["email"], consume=False)
    if not allowed:
        raise HTTPException(status_code=429, detail=message)
    return claims, ip


def _mint(claims: dict, ip: str, *, face_verified: bool = True) -> dict:
    session_claims = {k: v for k, v in claims.items() if k != "stage"}
    if face_verified:
        session_claims["fv"] = int(time.time())
    session_claims["session_ip"] = ip
    audit.log(claims["email"], claims["role"], "auth.login", f"{claims['role']}:{claims['sub']}",
              {"ip": ip, "portal": claims["role"], "face": "verified" if face_verified else "not_required"})
    security.note_login(claims["email"], ip, True)
    return {"token": crypto.issue_session(session_claims), "user": session_claims}


@router.post("/face/enroll")
def face_enroll(body: FaceBody, request: Request):
    claims, ip = _open_challenge(body, request)
    try:
        face.enroll(claims["role"], claims["sub"], body.template, claims["email"], body.motion)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return _mint(claims, ip)


@router.post("/face/verify")
def face_verify(body: FaceBody, request: Request):
    claims, ip = _open_challenge(body, request)
    try:
        result = face.verify(claims["role"], claims["sub"], body.template, claims["email"], body.motion)
    except LookupError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    if not result["ok"]:
        attempts_left = security.note_failure(claims["email"])
        security.record_event("face.failed", "high", claims["email"], ip, {**result, "attempts_left": attempts_left})
        raise HTTPException(
            status_code=401,
            detail={"code": "face_failed", "message": "Face did not match the enrolled template",
                    "similarity": result["similarity"], "threshold": result["threshold"],
                    "liveness_ok": result["liveness_ok"], "attempts_left": attempts_left},
        )
    return {**_mint(claims, ip), "match": result}


@router.get("/me")
def me(user: dict = Depends(current_user)):
    return {"user": user}


@router.get("/demo-accounts")
def demo_accounts(request: Request):
    """Demo doorbell: which seeded identities exist, never their credential.

    Gated by ``KAVACH_DEMO_MODE`` so a real deployment does not publish its staff
    directory, and the shared demo password is not part of the response.
    """
    if not security.DEMO_MODE:
        raise HTTPException(status_code=404, detail="Not found")
    allowed, reason = security.api_guard("auth.demo-accounts", security.client_ip(request), limit=10, window=60)
    if not allowed:
        raise HTTPException(status_code=429, detail=reason)
    with session() as conn:
        customers = rows(conn.execute("SELECT display_name, email FROM customers ORDER BY id LIMIT 3"))
        officers = rows(
            conn.execute(
                "SELECT o.name, o.email, b.name AS bank FROM officers o JOIN banks b ON b.id = o.bank_id ORDER BY o.id"
            )
        )
        admin = conn.execute("SELECT name, email FROM admins LIMIT 1").fetchone()
    return {
        "demo_mode": True,
        "customer": [{"name": c["display_name"], "email": c["email"]} for c in customers],
        "bank": [{"name": o["name"], "email": o["email"], "bank": o["bank"]} for o in officers],
        "admin": [{"name": admin["name"], "email": admin["email"]}] if admin else [],
    }
