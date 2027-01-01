from __future__ import annotations

import time

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel

from .. import access, audit, crypto, face, security
from ..db import rows, session
from ..deps import current_user

FACE_CHALLENGE_TTL = 300

router = APIRouter(prefix="/api/auth", tags=["auth"])


class LoginBody(BaseModel):
    email: str
    password: str
    portal: str = "customer"


@router.post("/login")
def login(body: LoginBody, request: Request):
    email = body.email.strip().lower()
    ip = security.client_ip(request)
    allowed, reason = security.login_guard(ip, email)
    if not allowed:
        raise HTTPException(status_code=429, detail=reason)
    if body.portal in access.PRIVILEGED:
        access.bootstrap_owner(ip)
        ip_ok, ip_reason = access.allowed(ip, body.portal)
        if not ip_ok:
            security.record_event("ip.blocked", "high", email, ip, {"portal": body.portal, "stage": "login"})
            raise HTTPException(
                status_code=403,
                detail={
                    "code": "ip_blocked",
                    "message": "This address is not on the portal allow list",
                    "ip": ip,
                    "portal": body.portal,
                    "reason": ip_reason,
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

    privileged = claims["role"] in access.PRIVILEGED
    if not privileged:
        # A privileged password only buys a challenge; its failure count is cleared by the face step.
        security.note_login(email, ip, True)

    if privileged:
        challenge = crypto.issue_session({**claims, "stage": "face"}, ttl=FACE_CHALLENGE_TTL)
        audit.log(claims["email"], claims["role"], "auth.password", f"{body.portal}:{claims['sub']}",
                  {"ip": ip, "portal": body.portal, "next": "face"})
        return {
            "stage": "face",
            "challenge": challenge,
            "face": face.status(claims["role"], claims["sub"]),
            "user": claims,
            "ip": ip,
        }

    audit.log(claims["email"], claims["role"], "auth.login", f"{body.portal}:{claims['sub']}",
              {"ip": ip, "portal": body.portal})
    return {"token": crypto.issue_session(claims), "user": claims}


class FaceBody(BaseModel):
    challenge: str
    template: str
    motion: float | None = None


def _open_challenge(body: FaceBody, request: Request) -> tuple[dict, str]:
    claims = crypto.read_session(body.challenge)
    if not claims or claims.get("stage") != "face":
        raise HTTPException(status_code=401, detail="Face challenge expired — sign in again")
    if claims.get("role") not in access.PRIVILEGED:
        raise HTTPException(status_code=403, detail="Face verification is not used by this portal")
    ip = security.client_ip(request)
    access.bootstrap_owner(ip)
    ip_ok, reason = access.allowed(ip, claims["role"])
    if not ip_ok:
        raise HTTPException(
            status_code=403,
            detail={"code": "ip_blocked", "message": "This address is not on the portal allow list",
                    "ip": ip, "portal": claims["role"], "reason": reason,
                    "pending": bool(access.pending_for(ip))},
        )
    allowed, message = security.login_guard(ip, claims["email"])
    if not allowed:
        raise HTTPException(status_code=429, detail=message)
    return claims, ip


def _mint(claims: dict, ip: str) -> dict:
    session_claims = {k: v for k, v in claims.items() if k != "stage"}
    session_claims["fv"] = int(time.time())
    session_claims["fv_ip"] = ip
    audit.log(claims["email"], claims["role"], "auth.login", f"{claims['role']}:{claims['sub']}",
              {"ip": ip, "portal": claims["role"], "face": "verified"})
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
def demo_accounts():
    with session() as conn:
        customers = rows(conn.execute("SELECT display_name, email FROM customers ORDER BY id LIMIT 3"))
        officers = rows(
            conn.execute(
                "SELECT o.name, o.email, b.name AS bank FROM officers o JOIN banks b ON b.id = o.bank_id ORDER BY o.id"
            )
        )
        admin = conn.execute("SELECT name, email FROM admins LIMIT 1").fetchone()
    return {
        "password": "demo1234",
        "customer": [{"name": c["display_name"], "email": c["email"]} for c in customers],
        "bank": [{"name": o["name"], "email": o["email"], "bank": o["bank"]} for o in officers],
        "admin": [{"name": admin["name"], "email": admin["email"]}] if admin else [],
    }
