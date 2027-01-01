from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text
from sqlalchemy.orm import Session
from pathlib import Path
import logging

logger = logging.getLogger(__name__)

from app.config import settings
from app.db import get_db
from app.routers import menu, reservations, orders, auth, counter, admin, currency

# Ensure uploads/menu directory exists
UPLOAD_DIR = Path(__file__).parent.parent / "uploads" / "menu"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

app = FastAPI(title="Restaurant Menu & Reservation API")

# Mount static files for uploaded images
app.mount("/uploads", StaticFiles(directory=str(Path(__file__).parent.parent / "uploads")), name="uploads")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in settings.cors_origins.split(",") if o.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health(db: Session = Depends(get_db)):
    try:
        db.execute(text("SELECT 1"))
        return {"status": "ok", "db": "connected"}
    except Exception:
        logger.exception("Database unavailable")
        raise HTTPException(status_code=503, detail="Database unavailable")


# Include routers
app.include_router(menu.router)
app.include_router(reservations.router)
app.include_router(orders.router)
app.include_router(auth.router)
app.include_router(counter.router)
app.include_router(admin.router)
app.include_router(currency.router)