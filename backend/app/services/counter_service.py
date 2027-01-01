"""Counterman service layer."""
import logging
from datetime import date, datetime, timezone, timedelta
from typing import List, Optional
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload
from sqlalchemy.exc import IntegrityError
from sqlalchemy.dialects.postgresql import insert as postgres_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from fastapi import HTTPException, status

from app.models.restaurant import (
    MenuItem, Reservation, RestaurantTable, User, Receipt, ReceiptCounter, AuditLog, Category
)
from app.models.order import Order, OrderItem
from app.models.feedback import OrderFeedback
from app.schemas.counter import (
    CounterOrderOut, OrderItemOut, ConfirmOrderRequest, StatusUpdateRequest,
    VoidOrderRequest, ReservationOut,
    CounterMenuItemOut
)

logger = logging.getLogger(__name__)


def _commit_or_conflict(db: Session) -> None:
    """Commit, converting IntegrityError into a clean 409 without leaking DB errors."""
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        logger.exception("IntegrityError on commit")
        raise HTTPException(
            status_code=409,
            detail="Conflict: the request violated a database constraint",
        )


try:
    _EAT_TZ = ZoneInfo("Africa/Dar_es_Salaam")
except Exception:  # pragma: no cover - fallback for environments without tzdata
    _EAT_TZ = timezone(timedelta(hours=3))


def _generate_receipt_number(db: Session) -> str:
    """Atomically allocate the next receipt number for the current EAT day."""
    day_key = datetime.now(_EAT_TZ).date()

    if db.get_bind().dialect.name == "postgresql":
        stmt = (
            postgres_insert(ReceiptCounter)
            .values(day_key=day_key, last_seq=1)
            .on_conflict_do_update(
                index_elements=[ReceiptCounter.day_key],
                set_={"last_seq": ReceiptCounter.last_seq + 1},
            )
            .returning(ReceiptCounter.last_seq)
        )
    else:
        stmt = (
            sqlite_insert(ReceiptCounter)
            .values(day_key=day_key, last_seq=1)
            .on_conflict_do_update(
                index_elements=[ReceiptCounter.day_key],
                set_={"last_seq": ReceiptCounter.last_seq + 1},
            )
            .returning(ReceiptCounter.last_seq)
        )

    sequence = db.execute(stmt).scalar_one()
    return f"RCP-{day_key:%Y%m%d}-{sequence:04d}"


def _order_to_out(db: Session, db_order: Order) -> CounterOrderOut:
    """Convert Order model to CounterOrderOut schema."""
    items_out = []
    for item in db_order.items:
        menu_item = db.execute(
            select(MenuItem).where(MenuItem.id == item.menu_item_id)
        ).scalar_one_or_none()
        items_out.append(
            OrderItemOut(
                id=item.id,
                menu_item_id=item.menu_item_id,
                item_name=menu_item.name if menu_item else None,
                quantity=item.quantity,
                unit_price_cents=item.unit_price_cents,
                line_total_cents=item.line_total_cents,
            )
        )

    receipt = db.execute(
        select(Receipt).where(Receipt.order_id == db_order.id)
    ).scalar_one_or_none()
    receipt_number = receipt.receipt_number if receipt else None

    return CounterOrderOut(
        id=db_order.id,
        order_type=db_order.order_type,
        status=db_order.status,
        customer_name=db_order.customer_name,
        customer_phone=db_order.customer_phone,
        customer_email=db_order.customer_email,
        delivery_address=db_order.delivery_address,
        reservation_id=db_order.reservation_id,
        total_cents=db_order.total_cents,
        currency=db_order.currency,
        notes=db_order.notes,
        estimated_minutes=db_order.estimated_minutes,
        confirmed_by_id=db_order.confirmed_by_id,
        confirmed_at=db_order.confirmed_at.isoformat() if db_order.confirmed_at else None,
        void_reason=db_order.void_reason,
        created_at=db_order.created_at.isoformat(),
        receipt_number=receipt_number,
        items=items_out,
    )


def list_orders(db: Session, status_filter: Optional[str] = None) -> List[CounterOrderOut]:
    """List orders with optional status filter, newest first."""
    query = select(Order).order_by(Order.created_at.desc())

    if status_filter:
        query = query.where(Order.status == status_filter)

    db_orders = db.execute(query).scalars().all()
    return [_order_to_out(db, order) for order in db_orders]


def confirm_order(db: Session, order_id: int, request: ConfirmOrderRequest, current_user: User) -> CounterOrderOut:
    """Confirm a pending order, set ETA, create receipt, and audit log."""
    db_order = db.execute(
        select(Order)
        .where(Order.id == order_id)
        .options(selectinload(Order.items))
        .with_for_update()
        .execution_options(populate_existing=True)
    ).scalar_one_or_none()

    if not db_order:
        raise HTTPException(status_code=404, detail="Order not found")

    if db_order.status != "pending":
        raise HTTPException(
            status_code=400,
            detail=f"Cannot confirm order with status '{db_order.status}'. Only pending orders can be confirmed."
        )

    # Update order
    db_order.status = "preparing"
    db_order.estimated_minutes = request.estimated_minutes
    db_order.confirmed_by_id = current_user.id
    db_order.confirmed_at = datetime.now(timezone.utc)

    # Calculate total_cost_cents from menu_items.cost_cents * quantity
    total_cost_cents = 0
    for item in db_order.items:
        menu_item = db.execute(
            select(MenuItem).where(MenuItem.id == item.menu_item_id)
        ).scalar_one_or_none()
        if menu_item and menu_item.cost_cents:
            total_cost_cents += menu_item.cost_cents * item.quantity

    # Create receipt
    receipt_number = _generate_receipt_number(db)
    receipt = Receipt(
        receipt_number=receipt_number,
        order_id=db_order.id,
        confirmed_by_id=current_user.id,
        total_cents=db_order.total_cents,
        total_cost_cents=total_cost_cents,
        issued_at=datetime.now(timezone.utc),
    )
    db.add(receipt)

    # Write audit log
    audit = AuditLog(
        actor_id=current_user.id,
        action="order.confirmed",
        entity_type="order",
        entity_id=db_order.id,
        details=f"Order confirmed with ETA {request.estimated_minutes}min, receipt {receipt_number} issued",
    )
    db.add(audit)

    _commit_or_conflict(db)
    db.refresh(db_order)

    return _order_to_out(db, db_order)


def update_order_status(db: Session, order_id: int, request: StatusUpdateRequest, current_user: User) -> CounterOrderOut:
    """Update order kitchen status with valid transitions."""
    db_order = db.execute(
        select(Order)
        .where(Order.id == order_id)
        .options(selectinload(Order.items))
        .with_for_update()
        .execution_options(populate_existing=True)
    ).scalar_one_or_none()

    if not db_order:
        raise HTTPException(status_code=404, detail="Order not found")

    # Valid transitions
    valid_transitions = {
        "preparing": ["ready"],
        "ready": ["completed"],
    }

    current_status = db_order.status
    new_status = request.status

    if current_status not in valid_transitions:
        raise HTTPException(
            status_code=400,
            detail=f"Cannot advance status from '{current_status}'"
        )

    if new_status not in valid_transitions[current_status]:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid transition from '{current_status}' to '{new_status}'. Valid: {valid_transitions[current_status]}"
        )

    old_status = db_order.status
    db_order.status = new_status

    # Write audit log
    audit = AuditLog(
        actor_id=current_user.id,
        action=f"order.{new_status}",
        entity_type="order",
        entity_id=db_order.id,
        details=f"Status changed from {old_status} to {new_status}",
    )
    db.add(audit)

    _commit_or_conflict(db)
    db.refresh(db_order)

    return _order_to_out(db, db_order)


def void_order(db: Session, order_id: int, request: VoidOrderRequest, current_user: User) -> CounterOrderOut:
    """Void an order (cancel with reason), preserves receipt, writes audit log."""
    db_order = db.execute(
        select(Order)
        .where(Order.id == order_id)
        .options(selectinload(Order.items))
        .with_for_update()
        .execution_options(populate_existing=True)
    ).scalar_one_or_none()

    if not db_order:
        raise HTTPException(status_code=404, detail="Order not found")

    if db_order.status == "cancelled":
        raise HTTPException(status_code=400, detail="Order is already voided")

    if db_order.status == "completed":
        raise HTTPException(status_code=400, detail="Cannot void a completed order")

    # Save void reason
    db_order.status = "cancelled"
    db_order.void_reason = request.reason

    # Write audit log
    audit = AuditLog(
        actor_id=current_user.id,
        action="order.voided",
        entity_type="order",
        entity_id=db_order.id,
        details=f"Order voided: {request.reason}",
    )
    db.add(audit)

    _commit_or_conflict(db)
    db.refresh(db_order)

    return _order_to_out(db, db_order)


def list_reservations_for_date(db: Session, target_date: Optional[date] = None) -> List[ReservationOut]:
    """List reservations for a given date (defaults to today EAT)."""
    eat_tz = timezone(timedelta(hours=3))  # EAT is UTC+3
    if target_date is None:
        target_date = datetime.now(eat_tz).date()

    # Match reservations covering target_date in EAT or UTC
    start_eat = datetime(target_date.year, target_date.month, target_date.day, 0, 0, 0, tzinfo=eat_tz)
    end_eat = datetime(target_date.year, target_date.month, target_date.day, 23, 59, 59, 999999, tzinfo=eat_tz)
    start_utc = start_eat.astimezone(timezone.utc)
    end_utc = end_eat.astimezone(timezone.utc)

    db_reservations = db.execute(
        select(Reservation)
        .where(
            Reservation.reservation_start >= start_utc,
            Reservation.reservation_start <= end_utc,
            Reservation.status != "cancelled"
        )
        .order_by(Reservation.reservation_start)
    ).scalars().all()

    results = []
    for res in db_reservations:
        table = db.execute(
            select(RestaurantTable).where(RestaurantTable.id == res.table_id)
        ).scalar_one_or_none()

        # Fetch any preorders for this reservation
        preorders = db.execute(
            select(Order).where(Order.reservation_id == res.id)
        ).scalars().all()
        preorders_out = [_order_to_out(db, o) for o in preorders]

        results.append(ReservationOut(
            id=res.id,
            table_id=res.table_id,
            table_number=table.table_number if table else "Unknown",
            customer_name=res.customer_name,
            customer_phone=res.customer_phone,
            customer_email=res.customer_email,
            party_size=res.party_size,
            reservation_start=res.reservation_start.isoformat(),
            reservation_end=res.reservation_end.isoformat(),
            status=res.status,
            special_requests=res.special_requests,
            preorders=preorders_out,
        ))

    return results


# ==========================================
# Counter Menu Stock Control
# ==========================================

def list_counter_menu_items(db: Session) -> list[CounterMenuItemOut]:
    """List all menu items with category info for counter stock control."""
    from app.models.restaurant import Category
    items = db.execute(
        select(MenuItem, Category.name)
        .join(Category, MenuItem.category_id == Category.id)
        .order_by(Category.display_order, MenuItem.id)
    ).all()
    return [
        CounterMenuItemOut(
            id=item.id,
            category_id=item.category_id,
            category_name=cat_name,
            name=item.name,
            description=item.description,
            price_cents=item.price_cents,
            cost_cents=item.cost_cents,
            currency=item.currency,
            dietary_tags=item.dietary_tags or [],
            image_url=item.image_url,
            is_available=item.is_available,
        )
        for item, cat_name in items
    ]


def toggle_counter_item_availability(db: Session, item_id: int, is_available: bool, current_user: User) -> CounterMenuItemOut:
    """Toggle menu item availability with audit log."""
    item = db.execute(select(MenuItem).where(MenuItem.id == item_id)).scalar_one_or_none()
    if not item:
        raise HTTPException(status_code=404, detail="Menu item not found")

    old_availability = item.is_available
    if old_availability == is_available:
        # No change, just return current state
        category = db.execute(select(Category).where(Category.id == item.category_id)).scalar_one_or_none()
        return CounterMenuItemOut(
            id=item.id,
            category_id=item.category_id,
            category_name=category.name if category else "Unknown",
            name=item.name,
            description=item.description,
            price_cents=item.price_cents,
            cost_cents=item.cost_cents,
            currency=item.currency,
            dietary_tags=item.dietary_tags or [],
            image_url=item.image_url,
            is_available=item.is_available,
        )

    item.is_available = is_available

    audit = AuditLog(
        actor_id=current_user.id,
        action="menu_item.availability_toggled",
        entity_type="menu_item",
        entity_id=item.id,
        details=f"Availability changed from {old_availability} to {is_available} for '{item.name}'",
    )
    db.add(audit)
    _commit_or_conflict(db)
    db.refresh(item)

    category = db.execute(select(Category).where(Category.id == item.category_id)).scalar_one_or_none()
    return CounterMenuItemOut(
        id=item.id,
        category_id=item.category_id,
        category_name=category.name if category else "Unknown",
        name=item.name,
        description=item.description,
        price_cents=item.price_cents,
        cost_cents=item.cost_cents,
        currency=item.currency,
        dietary_tags=item.dietary_tags or [],
        image_url=item.image_url,
        is_available=item.is_available,
    )


def list_counter_feedback(db: Session) -> List["CounterFeedbackOut"]:
    from app.schemas.counter import CounterFeedbackOut
    feedbacks = db.execute(select(OrderFeedback).order_by(OrderFeedback.created_at.desc())).scalars().all()
    results = []
    for fb in feedbacks:
        order = db.execute(select(Order).where(Order.id == fb.order_id)).scalar_one_or_none()
        item_names = []
        if order:
            for item in order.items:
                mi = db.execute(select(MenuItem).where(MenuItem.id == item.menu_item_id)).scalar_one_or_none()
                if mi:
                    item_names.append(mi.name)
        ack_by = None
        if fb.acknowledged_by_id:
            u = db.execute(select(User).where(User.id == fb.acknowledged_by_id)).scalar_one_or_none()
            if u:
                ack_by = u.username
        results.append(CounterFeedbackOut(
            id=fb.id,
            order_id=fb.order_id,
            customer_name=order.customer_name if order else "",
            order_type=order.order_type if order else "",
            item_names=item_names,
            rating=fb.rating,
            comment=fb.comment,
            acknowledged_at=fb.acknowledged_at.isoformat() if fb.acknowledged_at else None,
            acknowledged_by=ack_by,
        ))
    return results


def acknowledge_feedback(db: Session, feedback_id: int, current_user: User):
    from app.schemas.counter import CounterFeedbackOut
    fb = db.execute(select(OrderFeedback).where(OrderFeedback.id == feedback_id)).scalar_one_or_none()
    if not fb:
        raise HTTPException(status_code=404, detail="Feedback not found")
    fb.acknowledged_by_id = current_user.id
    fb.acknowledged_at = datetime.now(timezone.utc)
    audit = AuditLog(
        actor_id=current_user.id,
        action="feedback.acknowledged",
        entity_type="order_feedback",
        entity_id=fb.id,
        details=f"Feedback acknowledged for order {fb.order_id}",
    )
    db.add(audit)
    _commit_or_conflict(db)
    db.refresh(fb)
    order = db.execute(select(Order).where(Order.id == fb.order_id)).scalar_one_or_none()
    item_names = []
    if order:
        for item in order.items:
            mi = db.execute(select(MenuItem).where(MenuItem.id == item.menu_item_id)).scalar_one_or_none()
            if mi:
                item_names.append(mi.name)
    return CounterFeedbackOut(
        id=fb.id,
        order_id=fb.order_id,
        customer_name=order.customer_name if order else "",
        order_type=order.order_type if order else "",
        item_names=item_names,
        rating=fb.rating,
        comment=fb.comment,
        acknowledged_at=fb.acknowledged_at.isoformat() if fb.acknowledged_at else None,
        acknowledged_by=current_user.username,
    )
