from __future__ import annotations

import os
import sys
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from . import audit, security
from . import live
from .db import DB_PATH, init_db
from .security import SecurityMiddleware
from .routers import access, admin, ai, auth, bank, ckyc, customer, live as live_router, logs

DIST = Path(__file__).resolve().parent.parent.parent / "frontend" / "dist"


@asynccontextmanager
async def lifespan(app: FastAPI):
    if security.DEMO_MODE:
        print(
            "kavach: DEMO MODE — seeded accounts share one well-known password. "
            "Set KAVACH_DEMO_MODE=0 before any real deployment.",
            file=sys.stderr,
        )
    if not Path(DB_PATH).exists():
        from .seed import seed

        seed()
    init_db()
    audit.seal_chain()
    live.start()
    yield


app = FastAPI(title="KavachKYC API", version="1.0.0", lifespan=lifespan)

app.add_middleware(SecurityMiddleware)
# Single-origin app: the browser talks to the same host that served the bundle, so no
# cross-origin grant is needed at all. A wildcard origin here would have let any site
# read API responses with a borrowed token, so the list starts empty and only grows if
# someone explicitly names their origins in KAVACH_ALLOWED_ORIGINS.
_allowed_origins = [o.strip() for o in os.environ.get("KAVACH_ALLOWED_ORIGINS", "").split(",") if o.strip()]
if _allowed_origins:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=_allowed_origins,
        allow_credentials=False,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
        allow_headers=["Authorization", "Content-Type"],
        max_age=600,
    )

@app.exception_handler(RequestValidationError)
async def invalid_request(request: Request, exc: RequestValidationError) -> JSONResponse:
    """Answer bad input with 422 and a shape, never with the input echoed back.

    Pydantic's default handler re-serialises the offending value, which turns a body such
    as {"amount": 1e999} into a 500 — and reflects attacker input in the response.
    """
    return JSONResponse(
        status_code=422,
        content={
            "detail": {
                "code": "invalid_request",
                "message": "Request body failed validation",
                "fields": [
                    {"field": ".".join(str(part) for part in err.get("loc", ())), "issue": err.get("msg", "")}
                    for err in exc.errors()
                ],
            }
        },
        headers=security.HEADERS,
    )


app.include_router(auth.router)
app.include_router(access.router)
app.include_router(ckyc.router)
app.include_router(customer.router)
app.include_router(bank.router)
app.include_router(admin.router)
app.include_router(live_router.router)
app.include_router(ai.router)
app.include_router(logs.router)


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "service": "kavachkyc",
        "chain": audit.verify_chain(),
        "live": {"subscribers": live.bus.subscriber_count, "published": live.bus.stats["published"]},
    }


if DIST.exists():
    app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")
    ROOT = DIST.resolve()

    @app.get("/{full_path:path}")
    def spa(full_path: str):
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="Unknown API route")
        candidate = (ROOT / full_path).resolve()
        if full_path and candidate.is_file() and candidate.is_relative_to(ROOT):
            return FileResponse(candidate)
        return FileResponse(ROOT / "index.html")
