"""Shared FastAPI dependencies: session parsing, network and role guards.

Every privileged request is checked three times over, in this order:
role claim → face verification freshness → source address allow list.
Putting the last two inside the role guard means a new bank or admin route
cannot accidentally ship without them.
"""

from __future__ import annotations

import os
import time

from fastapi import Depends, Header, HTTPException, Request

from . import access, crypto, security

FACE_TTL_SECONDS = int(os.environ.get("KAVACH_FACE_TTL", str(2 * 3600)))


def _deny(status: int, code: str, message: str, **extra) -> HTTPException:
    return HTTPException(status_code=status, detail={"code": code, "message": message, **extra})


def current_user(request: Request, authorization: str | None = Header(default=None)) -> dict:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing session token")
    claims = crypto.read_session(authorization.split(" ", 1)[1])
    if not claims:
        raise HTTPException(status_code=401, detail="Session expired or tampered")
    if claims.get("stage") == "face":
        raise _deny(401, "face_pending", "Finish face verification to open a session")
    return claims


def require_face(request: Request, user: dict) -> None:
    if user.get("role") not in access.PRIVILEGED:
        return
    verified_at = user.get("fv")
    if not verified_at:
        raise _deny(403, "face_required", "Face verification required for this portal")
    if time.time() - float(verified_at) > FACE_TTL_SECONDS:
        raise _deny(403, "face_expired", "Face verification expired — verify again to continue")


def require_ip(request: Request, portal: str) -> None:
    if portal not in access.PRIVILEGED:
        return
    ip = security.client_ip(request)
    access.bootstrap_owner(ip)
    ok, reason = access.allowed(ip, portal)
    if ok:
        return
    security.record_event("ip.blocked", "high", None, ip, {"portal": portal, "path": request.url.path})
    raise _deny(
        403,
        "ip_blocked",
        "This address is not on the portal allow list",
        ip=ip,
        portal=portal,
        reason=reason,
        pending=bool(access.pending_for(ip)),
    )


def require(role: str):
    def guard(request: Request, user: dict = Depends(current_user)) -> dict:
        if user.get("role") != role:
            raise _deny(403, "role_mismatch", f"{role} portal access only")
        require_face(request, user)
        require_ip(request, role)
        return user

    return guard


customer_only = require("customer")
bank_only = require("bank")
admin_only = require("admin")
