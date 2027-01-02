"""Public perimeter endpoints.

These are the only endpoints a privileged portal offers to an address that is not on the
allow list: read your own address, see whether it is listed, and ask for access. Nothing
here can read platform data.
"""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field

from .. import access, security

router = APIRouter(prefix="/api/access", tags=["access"])


class AccessRequestBody(BaseModel):
    model_config = ConfigDict(extra="forbid")

    portal: str
    name: str = Field(min_length=2, max_length=80)
    email: str = Field(min_length=5, max_length=120)
    bank_code: str | None = Field(default=None, max_length=80)
    reason: str | None = Field(default=None, max_length=400)


@router.get("/me")
def me(request: Request):
    ip = security.client_ip(request)
    access.bootstrap_owner(ip)
    body = access.policy(ip)
    body["forwarded_for"] = request.headers.get("x-forwarded-for")
    body["user_agent"] = request.headers.get("user-agent")
    return body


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
