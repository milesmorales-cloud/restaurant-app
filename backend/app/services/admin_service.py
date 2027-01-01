"""Admin service layer for Menu management, Daily Finance & P&L, Receipts, and Audit Logs."""
import re
import uuid
from datetime import datetime, date, timezone, timedelta
from typing import List, Optional, Tuple
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
from sqlalchemy import select, func, and_
from fastapi import HTTPException, status, UploadFile
from pathlib import Path

from app.models.restaurant import Category, MenuItem, User, Receipt, DailyExpense, AuditLog
from app.models.order import Order, OrderItem
from app.schemas.admin import (
    AdminCategoryCreate, AdminCategoryUpdate, AdminCategoryOut,
    AdminMenuItemCreate, AdminMenuItemUpdate, AdminMenuItemOut,
    FinanceSummaryOut, ExpenseCreate, ExpenseOut,
    AdminReceiptOut, AdminAuditLogOut,
    ImageUploadResponse,
)

EAT_TZ = timezone(timedelta(hours=3))

ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp"}
MAX_FILE_SIZE = 5 * 1024 * 1024  # 5MB
UPLOAD_DIR = Path(__file__).parent.parent.parent / "uploads" / "menu"


def _slugify(text: str) -> str:
    cleaned = re.sub(r'[^a-z0-9]+', '-', text.lower().strip())
    return cleaned.strip('-') or "category"


def get_eat_date_bounds(date_str: Optional[str] = None) -> Tuple[datetime, datetime, date]:
    """Parse date string YYYY-MM-DD or default to today in East Africa Time (EAT, UTC+3)."""
    if date_str:
        try:
            target_date = datetime.strptime(date_str, "%Y-%m-%d").date()
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid date format. Expected YYYY-MM-DD")
    else:
        target_date = datetime.now(EAT_TZ).date()

    start_eat = datetime(target_date.year, target_date.month, target_date.day, 0, 0, 0, tzinfo=EAT_TZ)
    end_eat = datetime(target_date.year, target_date.month, target_date.day, 23, 59, 59, 999999, tzinfo=EAT_TZ)
    return start_eat.astimezone(timezone.utc), end_eat.astimezone(timezone.utc), target_date


# ==========================================
# Category Controller
# ==========================================

def list_categories(db: Session) -> List[AdminCategoryOut]:
    categories = db.execute(select(Category).order_by(Category.display_order, Category.id)).scalars().all()
    return [AdminCategoryOut.model_validate(c) for c in categories]


def create_category(db: Session, data: AdminCategoryCreate, current_user: User) -> AdminCategoryOut:
    slug = _slugify(data.slug) if data.slug else _slugify(data.name)
    existing = db.execute(select(Category).where(Category.slug == slug)).scalar_one_or_none()
    if existing:
        raise HTTPException(status_code=400, detail=f"Category with slug '{slug}' already exists")

    category = Category(
        name=data.name,
        slug=slug,
        display_order=data.display_order,
        is_active=data.is_active,
    )
    db.add(category)
    db.flush()

    audit = AuditLog(
        actor_id=current_user.id,
        action="category.created",
        entity_type="category",
        entity_id=category.id,
        details=f"Created category '{category.name}' (slug: {category.slug})",
    )
    db.add(audit)
    db.commit()
    db.refresh(category)
    return AdminCategoryOut.model_validate(category)


def update_category(db: Session, category_id: int, data: AdminCategoryUpdate, current_user: User) -> AdminCategoryOut:
    category = db.execute(select(Category).where(Category.id == category_id)).scalar_one_or_none()
    if not category:
        raise HTTPException(status_code=404, detail="Category not found")

    changes = []
    if data.name is not None and data.name != category.name:
        changes.append(f"name: '{category.name}' -> '{data.name}'")
        category.name = data.name

    if data.slug is not None:
        new_slug = _slugify(data.slug)
        if new_slug != category.slug:
            existing = db.execute(
                select(Category).where(Category.slug == new_slug, Category.id != category_id)
            ).scalar_one_or_none()
            if existing:
                raise HTTPException(status_code=400, detail=f"Category with slug '{new_slug}' already exists")
            changes.append(f"slug: '{category.slug}' -> '{new_slug}'")
            category.slug = new_slug

    if data.display_order is not None and data.display_order != category.display_order:
        changes.append(f"display_order: {category.display_order} -> {data.display_order}")
        category.display_order = data.display_order

    if data.is_active is not None and data.is_active != category.is_active:
        changes.append(f"is_active: {category.is_active} -> {data.is_active}")
        category.is_active = data.is_active

    if changes:
        audit = AuditLog(
            actor_id=current_user.id,
            action="category.updated",
            entity_type="category",
            entity_id=category.id,
            details=f"Updated category '{category.name}': " + "; ".join(changes),
        )
        db.add(audit)

    db.commit()
    db.refresh(category)
    return AdminCategoryOut.model_validate(category)


# ==========================================
# Menu Item Controller
# ==========================================

def _menu_item_to_out(item: MenuItem, category_name: Optional[str] = None) -> AdminMenuItemOut:
    return AdminMenuItemOut(
        id=item.id,
        category_id=item.category_id,
        category_name=category_name or (item.category.name if item.category else None),
        name=item.name,
        description=item.description,
        price_cents=item.price_cents,
        cost_cents=item.cost_cents,
        currency=item.currency,
        dietary_tags=item.dietary_tags or [],
        image_url=item.image_url,
        is_available=item.is_available,
        created_at=item.created_at.isoformat() if item.created_at else "",
    )


def list_menu_items(db: Session) -> List[AdminMenuItemOut]:
    items = db.execute(
        select(MenuItem, Category.name)
        .join(Category, MenuItem.category_id == Category.id)
        .order_by(Category.display_order, MenuItem.id)
    ).all()
    return [_menu_item_to_out(item, cat_name) for item, cat_name in items]


def create_menu_item(db: Session, data: AdminMenuItemCreate, current_user: User) -> AdminMenuItemOut:
    category = db.execute(select(Category).where(Category.id == data.category_id)).scalar_one_or_none()
    if not category:
        raise HTTPException(status_code=404, detail="Category not found")

    item = MenuItem(
        category_id=data.category_id,
        name=data.name,
        description=data.description,
        price_cents=data.price_cents,
        cost_cents=data.cost_cents,
        currency=data.currency,
        dietary_tags=data.dietary_tags,
        image_url=data.image_url,
        is_available=data.is_available,
    )
    db.add(item)
    db.flush()

    audit = AuditLog(
        actor_id=current_user.id,
        action="menu_item.created",
        entity_type="menu_item",
        entity_id=item.id,
        details=f"Created menu item '{item.name}' (price: {item.price_cents}, cost: {item.cost_cents})",
    )
    db.add(audit)
    db.commit()
    db.refresh(item)
    return _menu_item_to_out(item, category.name)


def update_menu_item(db: Session, item_id: int, data: AdminMenuItemUpdate, current_user: User) -> AdminMenuItemOut:
    item = db.execute(select(MenuItem).where(MenuItem.id == item_id)).scalar_one_or_none()
    if not item:
        raise HTTPException(status_code=404, detail="Menu item not found")

    changes = []
    if data.category_id is not None and data.category_id != item.category_id:
        category = db.execute(select(Category).where(Category.id == data.category_id)).scalar_one_or_none()
        if not category:
            raise HTTPException(status_code=404, detail="Category not found")
        changes.append(f"category_id: {item.category_id} -> {data.category_id}")
        item.category_id = data.category_id

    if data.name is not None and data.name != item.name:
        changes.append(f"name: '{item.name}' -> '{data.name}'")
        item.name = data.name

    if data.description is not None and data.description != item.description:
        item.description = data.description

    if data.price_cents is not None and data.price_cents != item.price_cents:
        changes.append(f"price_cents: {item.price_cents} -> {data.price_cents}")
        item.price_cents = data.price_cents

    if data.cost_cents is not None and data.cost_cents != item.cost_cents:
        changes.append(f"cost_cents: {item.cost_cents} -> {data.cost_cents}")
        item.cost_cents = data.cost_cents

    if data.currency is not None and data.currency != item.currency:
        item.currency = data.currency

    if data.dietary_tags is not None:
        item.dietary_tags = data.dietary_tags

    if data.image_url is not None:
        item.image_url = data.image_url

    if data.is_available is not None and data.is_available != item.is_available:
        changes.append(f"is_available: {item.is_available} -> {data.is_available}")
        item.is_available = data.is_available

    if changes:
        audit = AuditLog(
            actor_id=current_user.id,
            action="menu_item.updated",
            entity_type="menu_item",
            entity_id=item.id,
            details=f"Updated menu item '{item.name}': " + "; ".join(changes),
        )
        db.add(audit)

    db.commit()
    db.refresh(item)
    return _menu_item_to_out(item)


# ==========================================
# Daily Finance & P&L
# ==========================================

def get_finance_summary(db: Session, date_str: Optional[str] = None) -> FinanceSummaryOut:
    start_utc, end_utc, target_date = get_eat_date_bounds(date_str)

    # Fetch all receipts in date range joined with their orders
    receipt_query = (
        select(Receipt, Order)
        .join(Order, Receipt.order_id == Order.id)
        .where(Receipt.issued_at >= start_utc, Receipt.issued_at <= end_utc)
    )
    receipt_rows = db.execute(receipt_query).all()

    receipt_count = 0
    voided_count = 0
    gross_revenue_cents = 0
    cogs_cents = 0
    voided_amount_cents = 0

    for receipt, order in receipt_rows:
        if order.status == "cancelled":
            voided_count += 1
            voided_amount_cents += receipt.total_cents
        else:
            receipt_count += 1
            gross_revenue_cents += receipt.total_cents
            cogs_cents += receipt.total_cost_cents

    gross_profit_cents = gross_revenue_cents - cogs_cents

    # Fetch daily expenses in date range
    expenses_query = (
        select(func.coalesce(func.sum(DailyExpense.amount_cents), 0))
        .where(DailyExpense.expense_date >= start_utc, DailyExpense.expense_date <= end_utc)
    )
    expenses_cents = db.execute(expenses_query).scalar() or 0

    net_profit_cents = gross_profit_cents - expenses_cents

    return FinanceSummaryOut(
        date=target_date.isoformat(),
        gross_revenue_cents=gross_revenue_cents,
        cogs_cents=cogs_cents,
        gross_profit_cents=gross_profit_cents,
        expenses_cents=expenses_cents,
        net_profit_cents=net_profit_cents,
        receipt_count=receipt_count,
        voided_count=voided_count,
        voided_amount_cents=voided_amount_cents,
    )


# ==========================================
# Daily Expenses Controller
# ==========================================

def list_expenses(db: Session, date_str: Optional[str] = None) -> List[ExpenseOut]:
    start_utc, end_utc, _ = get_eat_date_bounds(date_str)

    stmt = (
        select(DailyExpense, User.username)
        .join(User, DailyExpense.recorded_by_id == User.id)
        .where(DailyExpense.expense_date >= start_utc, DailyExpense.expense_date <= end_utc)
        .order_by(DailyExpense.created_at.desc())
    )
    rows = db.execute(stmt).all()

    return [
        ExpenseOut(
            id=exp.id,
            expense_date=exp.expense_date.date().isoformat() if hasattr(exp.expense_date, "date") else str(exp.expense_date)[:10],
            category=exp.category,
            description=exp.description,
            amount_cents=exp.amount_cents,
            recorded_by_id=exp.recorded_by_id,
            recorded_by_username=username,
            created_at=exp.created_at.isoformat() if exp.created_at else "",
        )
        for exp, username in rows
    ]


def create_expense(db: Session, data: ExpenseCreate, current_user: User) -> ExpenseOut:
    start_utc, _, target_date = get_eat_date_bounds(data.expense_date)
    # Store expense_date anchored at noon in EAT converted to UTC
    expense_dt = datetime(target_date.year, target_date.month, target_date.day, 12, 0, 0, tzinfo=EAT_TZ).astimezone(timezone.utc)

    expense = DailyExpense(
        expense_date=expense_dt,
        category=data.category,
        description=data.description,
        amount_cents=data.amount_cents,
        recorded_by_id=current_user.id,
        created_at=datetime.now(timezone.utc),
    )
    db.add(expense)
    db.flush()

    audit = AuditLog(
        actor_id=current_user.id,
        action="expense.created",
        entity_type="daily_expense",
        entity_id=expense.id,
        details=f"Created expense '{expense.category}' of {expense.amount_cents} cents: {expense.description or 'No description'}",
    )
    db.add(audit)
    db.commit()
    db.refresh(expense)

    return ExpenseOut(
        id=expense.id,
        expense_date=target_date.isoformat(),
        category=expense.category,
        description=expense.description,
        amount_cents=expense.amount_cents,
        recorded_by_id=expense.recorded_by_id,
        recorded_by_username=current_user.username,
        created_at=expense.created_at.isoformat(),
    )


def delete_expense(db: Session, expense_id: int, current_user: User) -> dict:
    expense = db.execute(select(DailyExpense).where(DailyExpense.id == expense_id)).scalar_one_or_none()
    if not expense:
        raise HTTPException(status_code=404, detail="Expense not found")

    audit = AuditLog(
        actor_id=current_user.id,
        action="expense.deleted",
        entity_type="daily_expense",
        entity_id=expense.id,
        details=f"Deleted expense '{expense.category}' of {expense.amount_cents} cents",
    )
    db.add(audit)
    db.delete(expense)
    db.commit()
    return {"message": "Expense deleted", "id": expense_id}


# ==========================================
# Receipts & Anti-Corruption Audit Feed
# ==========================================

def list_receipts(db: Session, date_str: Optional[str] = None) -> List[AdminReceiptOut]:
    start_utc, end_utc, _ = get_eat_date_bounds(date_str)

    stmt = (
        select(Receipt, Order, User.username)
        .join(Order, Receipt.order_id == Order.id)
        .join(User, Receipt.confirmed_by_id == User.id)
        .where(Receipt.issued_at >= start_utc, Receipt.issued_at <= end_utc)
        .order_by(Receipt.issued_at.desc())
    )
    rows = db.execute(stmt).all()

    return [
        AdminReceiptOut(
            id=receipt.id,
            receipt_number=receipt.receipt_number,
            order_id=receipt.order_id,
            order_status=order.status,
            confirmed_by_id=receipt.confirmed_by_id,
            confirmed_by_username=username,
            total_cents=receipt.total_cents,
            total_cost_cents=receipt.total_cost_cents,
            void_reason=order.void_reason if order.status == "cancelled" else None,
            issued_at=receipt.issued_at.isoformat() if receipt.issued_at else "",
        )
        for receipt, order, username in rows
    ]


def list_audit_logs(db: Session, limit: int = 50) -> List[AdminAuditLogOut]:
    clamped_limit = min(max(1, limit), 200)
    stmt = (
        select(AuditLog, User.username)
        .join(User, AuditLog.actor_id == User.id)
        .order_by(AuditLog.created_at.desc(), AuditLog.id.desc())
        .limit(clamped_limit)
    )
    rows = db.execute(stmt).all()

    return [
        AdminAuditLogOut(
            id=log.id,
            actor_id=log.actor_id,
            actor_username=username,
            action=log.action,
            entity_type=log.entity_type,
            entity_id=log.entity_id,
            details=log.details,
            created_at=log.created_at.isoformat() if log.created_at else "",
        )
        for log, username in rows
    ]


# ==========================================
# Image Upload
# ==========================================

async def upload_image(file: UploadFile, current_user: User, db: Optional[Session] = None) -> ImageUploadResponse:
    """Upload and validate an image file for menu items.

    Reads the upload in 64 KB chunks, enforcing a hard 5 MB cap before the
    whole file is buffered. Verifies actual magic bytes (never trusts the
    client Content-Type) and derives the stored extension from the verified
    image format.
    """
    declared_type = (file.content_type or "").split(";")[0].strip().lower()
    if declared_type == "image/jpg":
        declared_type = "image/jpeg"
    if declared_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid file type. Allowed: JPEG, PNG, WebP. Got: {file.content_type}"
        )

    chunks: list[bytes] = []
    total_size = 0
    chunk_size = 64 * 1024

    header = await file.read(12)
    if len(header) > MAX_FILE_SIZE:
        raise HTTPException(status_code=400, detail="File too large. Maximum size: 5MB.")
    chunks.append(header)
    total_size += len(header)

    while True:
        chunk = await file.read(chunk_size)
        if not chunk:
            break
        total_size += len(chunk)
        if total_size > MAX_FILE_SIZE:
            raise HTTPException(status_code=400, detail="File too large. Maximum size: 5MB.")
        chunks.append(chunk)

    content = b"".join(chunks)

    # Verify magic bytes; reject spoofed Content-Type / non-image payloads.
    if content.startswith(b"\xff\xd8\xff"):
        ext, detected_type = ".jpg", "image/jpeg"
    elif content.startswith(b"\x89PNG\r\n\x1a\n"):
        ext, detected_type = ".png", "image/png"
    elif len(content) >= 12 and content[:4] == b"RIFF" and content[8:12] == b"WEBP":
        ext, detected_type = ".webp", "image/webp"
    else:
        raise HTTPException(
            status_code=400,
            detail="Invalid image file. Must be a valid JPEG, PNG, or WebP (based on file content).",
        )

    if declared_type != detected_type:
        raise HTTPException(
            status_code=400,
            detail="File content does not match its declared Content-Type.",
        )

    filename = f"{uuid.uuid4()}{ext}"
    file_path = UPLOAD_DIR / filename
    file_path.write_bytes(content)

    image_url = f"/uploads/menu/{filename}"

    audit = AuditLog(
        actor_id=current_user.id,
        action="image.uploaded",
        entity_type="menu_item_image",
        entity_id=0,  # Not linked to a specific menu item yet
        details=f"Uploaded image '{filename}' ({len(content)} bytes)",
    )
    if db is not None:
        db.add(audit)
        db.commit()
        db.refresh(audit)

    return ImageUploadResponse(image_url=image_url, filename=filename)


# ==========================================
# Admin Menu (all items including inactive)
# ==========================================

def list_admin_menu_items(db: Session) -> List[AdminMenuItemOut]:
    """List all menu items including inactive ones, with category info."""
    items = db.execute(
        select(MenuItem, Category.name)
        .join(Category, MenuItem.category_id == Category.id)
        .order_by(Category.display_order, MenuItem.id)
    ).all()
    return [_menu_item_to_out(item, cat_name) for item, cat_name in items]


# ==========================================
# Delete Category
# ==========================================

def delete_category(db: Session, category_id: int, current_user: User) -> dict:
    """Delete a category. Returns 409 if category has items."""
    category = db.execute(select(Category).where(Category.id == category_id)).scalar_one_or_none()
    if not category:
        raise HTTPException(status_code=404, detail="Category not found")

    # Check if category has menu items
    item_count = db.execute(
        select(func.count(MenuItem.id)).where(MenuItem.category_id == category_id)
    ).scalar() or 0

    if item_count > 0:
        raise HTTPException(
            status_code=409,
            detail=f"Cannot delete category '{category.name}': it contains {item_count} menu item(s). Remove or reassign items first."
        )

    audit = AuditLog(
        actor_id=current_user.id,
        action="category.deleted",
        entity_type="category",
        entity_id=category.id,
        details=f"Deleted category '{category.name}' (slug: {category.slug})",
    )
    db.add(audit)
    db.delete(category)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        import logging
        logging.exception("category delete failed")
        raise HTTPException(status_code=409, detail="Category cannot be deleted due to related records")

    return {"message": "Category deleted", "id": category_id}


# ==========================================
# Delete Menu Item
# ==========================================

def delete_menu_item(db: Session, item_id: int, current_user: User) -> dict:
    """Delete a menu item. Returns 409 if item has order history."""
    item = db.execute(select(MenuItem).where(MenuItem.id == item_id)).scalar_one_or_none()
    if not item:
        raise HTTPException(status_code=404, detail="Menu item not found")

    # Check if item has order history (OrderItem records)
    order_count = db.execute(
        select(func.count(OrderItem.id)).where(OrderItem.menu_item_id == item_id)
    ).scalar() or 0

    if order_count > 0:
        raise HTTPException(
            status_code=409,
            detail=f"Cannot delete menu item '{item.name}': it has {order_count} order record(s). Archive instead by setting is_available=false."
        )

    audit = AuditLog(
        actor_id=current_user.id,
        action="menu_item.deleted",
        entity_type="menu_item",
        entity_id=item.id,
        details=f"Deleted menu item '{item.name}' (price: {item.price_cents})",
    )
    db.add(audit)
    db.delete(item)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        import logging
        logging.exception("menu item delete failed")
        raise HTTPException(status_code=409, detail="Menu item cannot be deleted due to related records")

    return {"message": "Menu item deleted", "id": item_id}
