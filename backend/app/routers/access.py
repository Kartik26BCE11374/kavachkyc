"""Public perimeter endpoints.

These are the only endpoints the privileged portals expose to an address that is
not on the allow list: read your own address, see whether it is listed, and ask
for access. Nothing here can read platform data.
"""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from .. import access, security

router = APIRouter(prefix="/api/access", tags=["access"])


class AccessRequestBody(BaseModel):
    portal: str
    name: str = Field(min_length=2, max_length=80)
    email: str = Field(min_length=5, max_length=120)
    bank_code: str | None = None
    reason: str | None = Field(default=None, max_length=400)


@router.get("/me")
def me(request: Request):
    ip = security.client_ip(request)
    access.bootstrap_owner(ip)
    policy = access.policy(ip)
    policy["forwarded_for"] = request.headers.get("x-forwarded-for")
    policy["user_agent"] = request.headers.get("user-agent")
    return policy


@router.post("/requests")
def create_request(body: AccessRequestBody, request: Request):
    ip = security.client_ip(request)
    try:
        rec = access.request_access(ip, body.portal, body.name, body.email, body.bank_code, body.reason)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"request": rec, "ip": ip}


@router.get("/status")
def status(request: Request):
    return access.policy(security.client_ip(request))
