import logging
from typing import List, Optional
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
from sqlalchemy import select
from fastapi import HTTPException

from app.models.restaurant import MenuItem, Reservation
from app.models.order import Order, OrderItem
from app.models.feedback import OrderFeedback
from app.schemas.order import OrderCreate, OrderCreateOut, OrderOut, OrderItemOut, OrderFeedbackOut, OrderFeedbackCreate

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


def create_order(db: Session, order_data: OrderCreate) -> OrderCreateOut:
    """
    Create a new order with server-side price calculation.

    - Verifies each menu_item_id exists and is_available == True
    - Computes unit_price_cents, line_total_cents, and total_cents from menu_items.price_cents
    - For reservation_preorder, verifies reservation_id exists and is not cancelled
    """
    # Verify all menu items exist and are available
    menu_item_ids = [item.menu_item_id for item in order_data.items]
    menu_items = db.execute(
        select(MenuItem).where(MenuItem.id.in_(menu_item_ids))
    ).scalars().all()

    menu_item_map = {item.id: item for item in menu_items}

    # Check all items found
    for item_data in order_data.items:
        if item_data.menu_item_id not in menu_item_map:
            raise HTTPException(
                status_code=404,
                detail=f"Menu item {item_data.menu_item_id} not found"
            )
        menu_item = menu_item_map[item_data.menu_item_id]
        if not menu_item.is_available:
            raise HTTPException(
                status_code=400,
                detail=f"Menu item '{menu_item.name}' is not available"
            )

    # For reservation_preorder, verify reservation exists and is not cancelled
    if order_data.order_type == "reservation_preorder":
        if order_data.reservation_id is None:
            raise HTTPException(
                status_code=400,
                detail="reservation_id is required for reservation_preorder"
            )
        reservation = db.execute(
            select(Reservation).where(Reservation.id == order_data.reservation_id)
        ).scalar_one_or_none()
        if not reservation:
            raise HTTPException(
                status_code=404,
                detail="Reservation not found"
            )
        if reservation.status == "cancelled":
            raise HTTPException(
                status_code=400,
                detail="Cannot create pre-order for a cancelled reservation"
            )

    # Compute order items with server-side pricing
    order_items_data = []
    total_cents = 0

    for item_data in order_data.items:
        menu_item = menu_item_map[item_data.menu_item_id]
        unit_price_cents = menu_item.price_cents
        line_total_cents = unit_price_cents * item_data.quantity
        total_cents += line_total_cents

        order_items_data.append({
            "menu_item_id": item_data.menu_item_id,
            "quantity": item_data.quantity,
            "unit_price_cents": unit_price_cents,
            "line_total_cents": line_total_cents,
        })

    # Create the order
    db_order = Order(
        order_type=order_data.order_type,
        status="pending",
        customer_name=order_data.customer_name,
        customer_phone=order_data.customer_phone,
        customer_email=order_data.customer_email,
        delivery_address=order_data.delivery_address,
        reservation_id=order_data.reservation_id,
        total_cents=total_cents,
        currency="TZS",
        notes=order_data.notes,
    )

    db.add(db_order)
    db.flush()  # Get the order ID

    # Create order items
    for item_data in order_items_data:
        db_item = OrderItem(
            order_id=db_order.id,
            **item_data,
        )
        db.add(db_item)

    _commit_or_conflict(db)
    db.refresh(db_order)

    # Build response
    items_out = [
        OrderItemOut(
            id=item.id,
            menu_item_id=item.menu_item_id,
            quantity=item.quantity,
            unit_price_cents=item.unit_price_cents,
            line_total_cents=item.line_total_cents,
        )
        for item in db_order.items
    ]

    feedback = db.execute(select(OrderFeedback).where(OrderFeedback.order_id == db_order.id)).scalar_one_or_none()
    feedback_out = None
    if feedback:
        feedback_out = OrderFeedbackOut(
            id=feedback.id,
            order_id=feedback.order_id,
            rating=feedback.rating,
            comment=feedback.comment,
            acknowledged_by_id=feedback.acknowledged_by_id,
            acknowledged_at=feedback.acknowledged_at.isoformat() if feedback.acknowledged_at else None,
            created_at=feedback.created_at.isoformat(),
        )

    return OrderCreateOut(
        access_token=db_order.access_token,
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
        confirmed_at=db_order.confirmed_at.isoformat() if db_order.confirmed_at else None,
        void_reason=db_order.void_reason,
        created_at=db_order.created_at.isoformat(),
        items=items_out,
        feedback=feedback_out,
    )


def get_order(db: Session, order_id: int) -> Optional[OrderOut]:
    """Get an order by ID with its items."""
    db_order = db.execute(
        select(Order).where(Order.id == order_id)
    ).scalar_one_or_none()

    if not db_order:
        return None

    items_out = [
        OrderItemOut(
            id=item.id,
            menu_item_id=item.menu_item_id,
            quantity=item.quantity,
            unit_price_cents=item.unit_price_cents,
            line_total_cents=item.line_total_cents,
        )
        for item in db_order.items
    ]

    feedback = db.execute(select(OrderFeedback).where(OrderFeedback.order_id == db_order.id)).scalar_one_or_none()
    feedback_out = None
    if feedback:
        feedback_out = OrderFeedbackOut(
            id=feedback.id,
            order_id=feedback.order_id,
            rating=feedback.rating,
            comment=feedback.comment,
            acknowledged_by_id=feedback.acknowledged_by_id,
            acknowledged_at=feedback.acknowledged_at.isoformat() if feedback.acknowledged_at else None,
            created_at=feedback.created_at.isoformat(),
        )

    return OrderOut(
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
        confirmed_at=db_order.confirmed_at.isoformat() if db_order.confirmed_at else None,
        void_reason=db_order.void_reason,
        created_at=db_order.created_at.isoformat(),
        items=items_out,
        feedback=feedback_out,
    )


def cancel_order(db: Session, order_id: int) -> bool:
    """
    Cancel a pending order under a row lock.
    Returns True if successful (or already cancelled), False if not found.
    Raises HTTPException(400) when the order is not cancellable.
    """
    db_order = db.execute(
        select(Order)
        .where(Order.id == order_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    ).scalar_one_or_none()

    if not db_order:
        return False

    if db_order.status == "cancelled":
        return True

    if db_order.status != "pending":
        raise HTTPException(
            status_code=400,
            detail=(
                f"Cannot cancel order with status '{db_order.status}'. "
                "Only pending orders can be cancelled."
            ),
        )

    db_order.status = "cancelled"
    if not db_order.void_reason:
        db_order.void_reason = "Cancelled by customer"
    db.commit()
    return True

def create_order_feedback(db: Session, order_id: int, data: OrderFeedbackCreate) -> OrderFeedbackOut:
    db_order = db.execute(select(Order).where(Order.id == order_id)).scalar_one_or_none()
    if not db_order:
        raise HTTPException(status_code=404, detail="Order not found")
    if db_order.status != "completed":
        raise HTTPException(status_code=400, detail="Feedback allowed only for completed orders")
    existing = db.execute(select(OrderFeedback).where(OrderFeedback.order_id == order_id)).scalar_one_or_none()
    if existing:
        raise HTTPException(status_code=409, detail="Feedback already submitted for this order")
    fb = OrderFeedback(order_id=order_id, rating=data.rating, comment=data.comment)
    db.add(fb)
    db.commit()
    db.refresh(fb)
    return OrderFeedbackOut(
        id=fb.id,
        order_id=fb.order_id,
        rating=fb.rating,
        comment=fb.comment,
        acknowledged_by_id=fb.acknowledged_by_id,
        acknowledged_at=fb.acknowledged_at.isoformat() if fb.acknowledged_at else None,
        created_at=fb.created_at.isoformat(),
    )
