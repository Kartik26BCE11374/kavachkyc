from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel

from .. import audit, crypto, security
from ..db import rows, session
from ..deps import current_user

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

    security.note_login(email, ip, bool(claims))
    if not claims:
        raise HTTPException(status_code=401, detail="Invalid credentials for this portal")

    audit.log(claims["email"], claims["role"], "auth.login", f"{body.portal}:{claims['sub']}",
              {"ip": ip, "portal": body.portal})
    return {"token": crypto.issue_session(claims), "user": claims}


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
