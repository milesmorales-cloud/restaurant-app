from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.db import get_db
from app.schemas.order import OrderCreate, OrderOut, OrderFeedbackCreate, OrderFeedbackOut
from app.services.order_service import (
    create_order,
    get_order,
    cancel_order,
    create_order_feedback,
)

router = APIRouter(prefix="/api/orders", tags=["orders"])


@router.post("/", response_model=OrderOut, status_code=status.HTTP_201_CREATED)
def create_order_route(
    order: OrderCreate,
    db: Session = Depends(get_db),
):
    """Create a new order (pickup, delivery, or reservation pre-order)."""
    try:
        return create_order(db, order)
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/{order_id}", response_model=OrderOut)
def get_order_route(
    order_id: int,
    db: Session = Depends(get_db),
):
    """Get an order by ID with its items."""
    result = get_order(db, order_id)
    if result is None:
        raise HTTPException(status_code=404, detail="Order not found")
    return result


@router.patch("/{order_id}/cancel", response_model=OrderOut)
def cancel_order_route(
    order_id: int,
    db: Session = Depends(get_db),
):
    """Cancel an order."""
    success = cancel_order(db, order_id)
    if not success:
        raise HTTPException(status_code=404, detail="Order not found")

    # Return the updated order
    return get_order_route(order_id, db)

@router.post("/{order_id}/feedback", response_model=OrderFeedbackOut, status_code=status.HTTP_201_CREATED)
def submit_feedback_route(
    order_id: int,
    feedback: OrderFeedbackCreate,
    db: Session = Depends(get_db),
):
    return create_order_feedback(db, order_id, feedback)
