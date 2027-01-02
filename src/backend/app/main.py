from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from . import audit
from . import live
from .db import DB_PATH, init_db
from .security import SecurityMiddleware
from .routers import access, admin, ai, auth, bank, ckyc, customer, live as live_router, logs

DIST = Path(__file__).resolve().parent.parent.parent / "frontend" / "dist"


@asynccontextmanager
async def lifespan(app: FastAPI):
    if not Path(DB_PATH).exists():
        from .seed import seed

        seed()
    init_db()
    audit.seal_chain()
    live.start()
    yield


app = FastAPI(title="KavachKYC API", version="1.0.0", lifespan=lifespan)

app.add_middleware(SecurityMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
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
