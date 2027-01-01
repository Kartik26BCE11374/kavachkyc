"""Shared FastAPI dependencies: session parsing and role guards."""

from __future__ import annotations

from fastapi import Depends, Header, HTTPException

from . import crypto


def current_user(authorization: str | None = Header(default=None)) -> dict:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing session token")
    claims = crypto.read_session(authorization.split(" ", 1)[1])
    if not claims:
        raise HTTPException(status_code=401, detail="Session expired or tampered")
    return claims


def require(role: str):
    def guard(user: dict = Depends(current_user)) -> dict:
        if user.get("role") != role:
            raise HTTPException(status_code=403, detail=f"{role} portal access only")
        return user

    return guard


customer_only = require("customer")
bank_only = require("bank")
admin_only = require("admin")
