"""Shared FastAPI dependencies: session parsing, perimeter binding and role guards.

A privileged request is checked in this order: role claim → the network the session was
opened from → the address allow list. Staff portals authenticate with the password alone
(the face step belongs to customers who enrolled one), so the binding and the perimeter are
what stop a lifted token from walking into a console from somewhere else. Every check lives
inside the role guard so a new bank or admin route cannot ship without them.
"""

from __future__ import annotations

from fastapi import Depends, Header, HTTPException, Request

from . import access, crypto, security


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


def require_bound_network(request: Request, user: dict) -> None:
    """Pin a privileged session to the /24 it was opened from.

    The demo runs behind a proxy whose egress address rotates inside one subnet, so the
    binding is per network rather than per address.
    """
    if user.get("role") not in access.PRIVILEGED:
        return
    bound_ip = user.get("session_ip")
    if not bound_ip:
        raise _deny(403, "binding_required", "This session is not bound to a network — sign in again")
    current = security.client_ip(request)
    bound = access.net_key(bound_ip)
    if bound and access.net_key(current) != bound:
        security.record_event(
            "session.ip_mismatch", "high", user.get("email"), current,
            {"bound": bound_ip, "seen": current, "role": user.get("role")},
        )
        raise _deny(403, "session_ip_changed", "This session was opened from another network — sign in again")


def require_ip(request: Request, portal: str) -> None:
    """The portal answers only addresses on the allow list (bank and FIU-IND only)."""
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
        require_bound_network(request, user)
        require_ip(request, role)
        return user

    return guard


def officer_or_admin(request: Request, user: dict = Depends(current_user)) -> dict:
    """Shared console surface (copilot, live state): officers and oversight only."""
    role = user.get("role")
    if role not in access.PRIVILEGED:
        raise _deny(403, "role_mismatch", "Officer or oversight console only")
    require_bound_network(request, user)
    require_ip(request, role)
    return user


def session_user(request: Request, user: dict = Depends(current_user)) -> dict:
    """Any signed-in role, with the privileged binding applied when the role is staff.

    For the shared surfaces (log viewer, live feed, stream ticket) where customers and
    officers hit the same route and the handler filters rows by role.
    """
    if user.get("role") in access.PRIVILEGED:
        require_bound_network(request, user)
        require_ip(request, user["role"])
    return user


customer_only = require("customer")
bank_only = require("bank")
admin_only = require("admin")
