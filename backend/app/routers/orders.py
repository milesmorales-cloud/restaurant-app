from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.db import get_db
from app.guest_access import require_order_access
from app.models.order import Order
from app.schemas.order import OrderCreate, OrderCreateOut, OrderOut, OrderFeedbackCreate, OrderFeedbackOut
from app.services.order_service import (
    create_order,
    get_order,
    cancel_order,
    create_order_feedback,
)

router = APIRouter(prefix="/api/orders", tags=["orders"])


@router.post("/", response_model=OrderCreateOut, status_code=status.HTTP_201_CREATED)
def create_order_route(
    order: OrderCreate,
    db: Session = Depends(get_db),
):
    """Create a new order (pickup, delivery, or reservation pre-order)."""
    try:
        return create_order(db, order)
    except HTTPException:
        raise
    except Exception:
        import logging
        logging.exception("order creation failed")
        raise HTTPException(status_code=500, detail="Internal server error")


@router.get("/{order_id}", response_model=OrderOut)
def get_order_route(
    order: Order = Depends(require_order_access),
    db: Session = Depends(get_db),
):
    """Get an order by ID with its items (requires access token)."""
    result = get_order(db, order.id)
    if result is None:
        raise HTTPException(status_code=404, detail="Order not found")
    return result


@router.patch("/{order_id}/cancel", response_model=OrderOut)
def cancel_order_route(
    order: Order = Depends(require_order_access),
    db: Session = Depends(get_db),
):
    """Cancel an order (requires access token)."""
    if not cancel_order(db, order.id):
        raise HTTPException(status_code=404, detail="Order not found")
    return get_order_route(order, db)


@router.post("/{order_id}/feedback", response_model=OrderFeedbackOut, status_code=status.HTTP_201_CREATED)
def submit_feedback_route(
    feedback: OrderFeedbackCreate,
    order: Order = Depends(require_order_access),
    db: Session = Depends(get_db),
):
    return create_order_feedback(db, order.id, feedback)
