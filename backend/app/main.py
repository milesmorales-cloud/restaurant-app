import re
import time
import uuid
import logging

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text
from sqlalchemy.orm import Session
from pathlib import Path

from app.config import settings
from app.logging_config import configure_logging, request_id_ctx
from app.db import get_db
from app.routers import menu, reservations, orders, auth, counter, admin, currency

logger = logging.getLogger(__name__)

configure_logging(settings.log_level, settings.log_format)

# Incoming X-Request-ID is only trusted when it is a single sane token; anything
# else (header injection, CRLF, oversized values) is replaced with a fresh UUID.
REQUEST_ID_RE = re.compile(r"^[A-Za-z0-9._-]{1,64}$")

UPLOAD_DIR = Path(__file__).parent.parent / "uploads" / "menu"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)


def _resolve_request_id(request: Request) -> str:
    header = request.headers.get("x-request-id")
    if header and REQUEST_ID_RE.fullmatch(header):
        return header
    return uuid.uuid4().hex


def _add_request_id(request: Request, response: Response, request_id: str) -> None:
    response.headers["X-Request-ID"] = request_id
    request.state.request_id = request_id


async def request_id_middleware(request: Request, call_next):
    request_id = _resolve_request_id(request)
    request.state.request_id = request_id
    token = request_id_ctx.set(request_id)
    started = time.perf_counter()
    try:
        response = await call_next(request)
    except Exception:
        request_id_ctx.reset(token)
        raise

    duration_ms = round((time.perf_counter() - started) * 1000, 2)
    _add_request_id(request, response, request_id)
    logger.info(
        "request completed",
        extra={
            "method": request.method,
            "path": request.url.path,
            "status_code": response.status_code,
            "duration_ms": duration_ms,
        },
    )
    request_id_ctx.reset(token)
    return response


async def unhandled_exception_handler(request: Request, exc: Exception):
    """Global 500 handler: log server-side, never echo internals to the client."""
    request_id = getattr(request.state, "request_id", None) or request_id_ctx.get()
    request.state.request_id = request_id
    logger.exception(
        "unhandled server error",
        extra={
            "request_id": request_id,
            "method": request.method,
            "path": request.url.path,
            "status_code": 500,
        },
    )
    response = JSONResponse(
        status_code=500,
        content={"detail": "Internal server error", "request_id": request_id},
    )
    response.headers["X-Request-ID"] = request_id
    # re-apply security headers (middleware won't run for exception handler response)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    if is_sensitive(request.url.path):
        response.headers["Cache-Control"] = "no-store"
    return response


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

SENSITIVE_PREFIXES = ("/api/auth", "/api/admin", "/api/counter", "/api/orders", "/api/reservations")


def is_sensitive(path: str) -> bool:
    for prefix in SENSITIVE_PREFIXES:
        if path == prefix or path.startswith(prefix + "/"):
            return True
    return False


origins = [o.strip() for o in settings.cors_origins.split(",") if o.strip()]

# Middleware registration. Ordering matters: FastAPI builds the stack in reverse
# order of add_middleware calls, so the outermost layer is registered last.
# Security headers are applied innermost so they always wrap the final response
# (including 500s produced by the exception handler).
app.middleware("http")(security_headers_middleware)
app.middleware("http")(request_id_middleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Access-Token"],
)

# Global unhandled-exception -> 500 JSON handler. Registered on the app so
# Starlette's ExceptionMiddleware dispatches unhandled exceptions to it.
app.add_exception_handler(Exception, unhandled_exception_handler)


@app.get("/health/live")
def health_live():
    return {"status": "ok"}


def _readiness(db: Session):
    started = time.perf_counter()
    try:
        db.execute(text("SELECT 1"))
        elapsed_ms = (time.perf_counter() - started) * 1000
        return {"status": "ok", "db": "connected", "db_latency_ms": round(elapsed_ms, 2)}, 200
    except Exception:
        logger.exception("Database unavailable")
        raise HTTPException(status_code=503, detail="Database unavailable")


@app.get("/health")
def health(db: Session = Depends(get_db)):
    body, _ = _readiness(db)
    return body


@app.get("/health/ready")
def health_ready(db: Session = Depends(get_db)):
    body, _ = _readiness(db)
    return body


app.include_router(menu.router)
app.include_router(reservations.router)
app.include_router(orders.router)
app.include_router(auth.router)
app.include_router(counter.router)
app.include_router(admin.router)
app.include_router(currency.router)
