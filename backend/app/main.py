from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text
from sqlalchemy.orm import Session
from pathlib import Path
import logging

logger = logging.getLogger(__name__)

from app.config import settings
from app.db import get_db
from app.routers import menu, reservations, orders, auth, counter, admin, currency

UPLOAD_DIR = Path(__file__).parent.parent / "uploads" / "menu"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

SENSITIVE_PREFIXES = ("/api/auth", "/api/admin", "/api/counter", "/api/orders", "/api/reservations")


def is_sensitive(path: str) -> bool:
    for prefix in SENSITIVE_PREFIXES:
        if path == prefix or path.startswith(prefix + "/"):
            return True
    return False


async def security_headers_middleware(request: Request, call_next):
    response: Response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    if is_sensitive(request.url.path):
        response.headers["Cache-Control"] = "no-store"
    return response


docs_url = "/docs" if settings.enable_api_docs else None
redoc_url = "/redoc" if settings.enable_api_docs else None
openapi_url = "/openapi.json" if settings.enable_api_docs else None

app = FastAPI(
    title="Restaurant Menu & Reservation API",
    docs_url=docs_url,
    redoc_url=redoc_url,
    openapi_url=openapi_url,
)

app.mount("/uploads", StaticFiles(directory=str(Path(__file__).parent.parent / "uploads")), name="uploads")

# Security headers (inner)
app.middleware("http")(security_headers_middleware)

# CORS (outer)
origins = [o.strip() for o in settings.cors_origins.split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Access-Token"],
)


@app.get("/health")
def health(db: Session = Depends(get_db)):
    try:
        db.execute(text("SELECT 1"))
        return {"status": "ok", "db": "connected"}
    except Exception:
        logger.exception("Database unavailable")
        raise HTTPException(status_code=503, detail="Database unavailable")


app.include_router(menu.router)
app.include_router(reservations.router)
app.include_router(orders.router)
app.include_router(auth.router)
app.include_router(counter.router)
app.include_router(admin.router)
app.include_router(currency.router)
