"""Shared FastAPI dependencies: session parsing, face freshness and role guards.

A privileged request is checked twice over, in this order: role claim → face freshness
(and the network that passed it). Both checks live inside the role guard so a new bank or
admin route cannot ship without them.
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
    # Stream tickets are single-purpose: they open /api/live/stream and nothing else.
    if claims.get("scope"):
        raise _deny(401, "wrong_token_scope", "This credential cannot be used as a session")
    return claims


def require_face(request: Request, user: dict) -> None:
    if user.get("role") not in access.PRIVILEGED:
        return
    verified_at = user.get("fv")
    if not verified_at:
        raise _deny(403, "face_required", "Face verification required for this portal")
    if time.time() - float(verified_at) > FACE_TTL_SECONDS:
        raise _deny(403, "face_expired", "Face verification expired — verify again to continue")
    # The face step binds the session to the network that passed it, so a token lifted from
    # a workstation does not walk into the portal from somewhere else.
    current = security.client_ip(request)
    bound = access.net_key(user.get("fv_ip"))
    if bound and access.net_key(current) != bound:
        security.record_event(
            "session.ip_mismatch", "high", user.get("email"), current,
            {"bound": user.get("fv_ip"), "seen": current, "role": user.get("role")},
        )
        raise _deny(403, "session_ip_changed", "This session was opened from another network — sign in again")


def require(role: str):
    def guard(request: Request, user: dict = Depends(current_user)) -> dict:
        if user.get("role") != role:
            raise _deny(403, "role_mismatch", f"{role} portal access only")
        require_face(request, user)
        return user

    return guard


def officer_or_admin(request: Request, user: dict = Depends(current_user)) -> dict:
    """Shared console surface (copilot, live state): officers and oversight only.

    These routes used to hang off ``current_user`` alone, so a bank token that had never
    passed the face step could still read consortium data.
    """
    role = user.get("role")
    if role not in access.PRIVILEGED:
        raise _deny(403, "role_mismatch", "Officer or oversight console only")
    require_face(request, user)
    return user


def session_user(request: Request, user: dict = Depends(current_user)) -> dict:
    """Any signed-in role, with the privileged checks applied when the role is staff.

    For the shared surfaces (log viewer, live feed, stream ticket) where customers and
    officers hit the same route and the handler filters rows by role.
    """
    if user.get("role") in access.PRIVILEGED:
        require_face(request, user)
    return user


customer_only = require("customer")
bank_only = require("bank")
admin_only = require("admin")
