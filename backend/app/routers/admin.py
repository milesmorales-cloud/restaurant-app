"""Admin router strictly guarded by require_role('admin')."""
from typing import List, Optional
from fastapi import APIRouter, Depends, Query, status, UploadFile, File
from sqlalchemy.orm import Session

from app.auth import require_role
from app.db import get_db
from app.models.restaurant import User
from app.schemas.admin import (
    AdminCategoryCreate, AdminCategoryUpdate, AdminCategoryOut,
    AdminMenuItemCreate, AdminMenuItemUpdate, AdminMenuItemOut,
    FinanceSummaryOut, ExpenseCreate, ExpenseOut,
    AdminReceiptOut, AdminAuditLogOut,
    ImageUploadResponse,
)
from app.services import admin_service

router = APIRouter(
    prefix="/api/admin",
    tags=["admin"],
    dependencies=[Depends(require_role("admin"))],
)


# ==========================================
# Menu & Category Controller
# ==========================================

@router.get("/categories", response_model=List[AdminCategoryOut])
def list_categories(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role("admin")),
):
    """List all categories."""
    return admin_service.list_categories(db)


@router.post("/categories", response_model=AdminCategoryOut, status_code=status.HTTP_201_CREATED)
def create_category(
    payload: AdminCategoryCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role("admin")),
):
    """Create a new category."""
    return admin_service.create_category(db, payload, current_user)


@router.patch("/categories/{id}", response_model=AdminCategoryOut)
def update_category(
    id: int,
    payload: AdminCategoryUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role("admin")),
):
    """Update or toggle category."""
    return admin_service.update_category(db, id, payload, current_user)


@router.get("/menu/items", response_model=List[AdminMenuItemOut])
def list_menu_items(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role("admin")),
):
    """List all menu items with category names and cost/price info."""
    return admin_service.list_menu_items(db)


@router.post("/menu/items", response_model=AdminMenuItemOut, status_code=status.HTTP_201_CREATED)
def create_menu_item(
    payload: AdminMenuItemCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role("admin")),
):
    """Create a new menu item and log audit."""
    return admin_service.create_menu_item(db, payload, current_user)


@router.patch("/menu/items/{id}", response_model=AdminMenuItemOut)
def update_menu_item(
    id: int,
    payload: AdminMenuItemUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role("admin")),
):
    """Update price, cost, availability, etc. and log changes to AuditLog."""
    return admin_service.update_menu_item(db, id, payload, current_user)


@router.post("/upload-image", response_model=ImageUploadResponse)
async def upload_image(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role("admin")),
):
    """Upload a menu item image (JPEG/PNG/WebP, max 5MB). Returns public URL with UUID filename."""
    result = await admin_service.upload_image(file, current_user, db)
    db.commit()  # Commit the audit log
    return result


@router.get("/menu", response_model=List[AdminMenuItemOut])
def list_admin_menu(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role("admin")),
):
    """List all menu items including inactive/unavailable, with category names."""
    return admin_service.list_admin_menu_items(db)


@router.delete("/categories/{id}")
def delete_category(
    id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role("admin")),
):
    """Delete a category. Returns 409 if category contains menu items."""
    return admin_service.delete_category(db, id, current_user)


@router.delete("/menu/items/{id}")
def delete_menu_item(
    id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role("admin")),
):
    """Delete a menu item. Returns 409 if item has order history."""
    return admin_service.delete_menu_item(db, id, current_user)


# ==========================================
# Daily Finance & P&L
# ==========================================

@router.get("/finance/summary", response_model=FinanceSummaryOut)
def get_finance_summary(
    date: Optional[str] = Query(None, description="Target date YYYY-MM-DD, defaults to today EAT"),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role("admin")),
):
    """Sum non-voided Receipt rows for date -> P&L breakdown and void stats."""
    return admin_service.get_finance_summary(db, date)


@router.get("/expenses", response_model=List[ExpenseOut])
def list_expenses(
    date: Optional[str] = Query(None, description="Target date YYYY-MM-DD, defaults to today EAT"),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role("admin")),
):
    """List daily expenses for a specific date."""
    return admin_service.list_expenses(db, date)


@router.post("/expenses", response_model=ExpenseOut, status_code=status.HTTP_201_CREATED)
def create_expense(
    payload: ExpenseCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role("admin")),
):
    """Record a daily expense."""
    return admin_service.create_expense(db, payload, current_user)


@router.delete("/expenses/{id}")
def delete_expense(
    id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role("admin")),
):
    """Delete an expense record."""
    return admin_service.delete_expense(db, id, current_user)


# ==========================================
# Live Receipts & Anti-Corruption Audit Feed
# ==========================================

@router.get("/receipts", response_model=List[AdminReceiptOut])
def list_receipts(
    date: Optional[str] = Query(None, description="Target date YYYY-MM-DD, defaults to today EAT"),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role("admin")),
):
    """List issued receipts with order status, staff member, total cents, cost cents, and void reason."""
    return admin_service.list_receipts(db, date)


@router.get("/audit-logs", response_model=List[AdminAuditLogOut])
def list_audit_logs(
    limit: int = Query(50, ge=1, le=200, description="Max audit logs to return"),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role("admin")),
):
    """Chronological audit trail with actor username, action, entity, details, and timestamp."""
    return admin_service.list_audit_logs(db, limit)
