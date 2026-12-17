"""Counterman API router."""
from datetime import date
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.auth import require_role
from app.db import get_db
from app.models.restaurant import User
from app.schemas.counter import (
    CounterOrderList, CounterOrderOut, ConfirmOrderRequest,
    StatusUpdateRequest, VoidOrderRequest, ReservationOut,
    CounterMenuItemsOut, CounterMenuItemOut, ToggleAvailabilityRequest,
    CounterFeedbackOut, AvailableSlotOut, DeclineReservationRequest
)
from app.schemas.reservation import ReservationOut as PublicReservationOut
from app.services.counter_service import (
    list_orders, confirm_order, update_order_status, void_order, list_reservations_for_date,
    list_counter_menu_items, toggle_counter_item_availability,
    list_counter_feedback, acknowledge_feedback
)
from app.services.reservation_service import approve_reservation, decline_reservation

router = APIRouter(prefix="/api/counter", tags=["counter"])


@router.get("/orders", response_model=CounterOrderList)
def get_orders(
    status: Optional[str] = Query(None, description="Filter by status: pending | confirmed | preparing | ready | completed | cancelled"),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role("counterman", "admin")),
):
    """List orders with optional status filter, newest first."""
    orders = list_orders(db, status_filter=status)
    return CounterOrderList(orders=orders)


@router.post("/orders/{order_id}/confirm", response_model=CounterOrderOut)
def confirm_order_route(
    order_id: int,
    request: ConfirmOrderRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role("counterman", "admin")),
):
    """Confirm a pending order: sets ETA, creates immutable receipt, writes audit log."""
    return confirm_order(db, order_id, request, current_user)


@router.patch("/orders/{order_id}/status", response_model=CounterOrderOut)
def update_order_status_route(
    order_id: int,
    request: StatusUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role("counterman", "admin")),
):
    """Advance order kitchen status: confirmed -> preparing -> ready -> completed."""
    return update_order_status(db, order_id, request, current_user)


@router.post("/orders/{order_id}/void", response_model=CounterOrderOut)
def void_order_route(
    order_id: int,
    request: VoidOrderRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role("counterman", "admin")),
):
    """Void an order (cancel with required reason), preserves receipt, writes audit log."""
    return void_order(db, order_id, request, current_user)


@router.get("/reservations", response_model=list[ReservationOut])
def get_reservations(
    date: Optional[date] = Query(None, description="Date in YYYY-MM-DD (defaults to today EAT)"),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role("counterman", "admin")),
):
    """List reservations for a given date for kitchen/seating coordination."""
    return list_reservations_for_date(db, date)


@router.post("/reservations/{reservation_id}/approve", response_model=PublicReservationOut)
def approve_reservation_route(
    reservation_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role("counterman", "admin")),
):
    """Approve a pending reservation (pending -> confirmed) with audit log."""
    try:
        result = approve_reservation(db, reservation_id, current_user)
    except Exception as e:
        if "Only pending reservations can be approved" in str(e):
            raise HTTPException(status_code=400, detail="Only pending reservations can be approved")
        raise
    if result is None:
        raise HTTPException(status_code=404, detail="Reservation not found")
    return result


@router.post("/reservations/{reservation_id}/decline", response_model=PublicReservationOut)
def decline_reservation_route(
    reservation_id: int,
    request: DeclineReservationRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role("counterman", "admin")),
):
    """Decline a pending reservation (pending -> cancelled), frees slot, returns suggested alternatives, logs audit."""
    try:
        result = decline_reservation(db, reservation_id, current_user, request.reason)
    except Exception as e:
        if "Only pending reservations can be declined" in str(e):
            raise HTTPException(status_code=400, detail="Only pending reservations can be declined")
        raise
    if result is None:
        raise HTTPException(status_code=404, detail="Reservation not found")
    return result


@router.get("/menu", response_model=CounterMenuItemsOut)
def get_counter_menu(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role("counterman", "admin")),
):
    """List all menu items with availability for stock control."""
    items = list_counter_menu_items(db)
    return CounterMenuItemsOut(items=items)


@router.patch("/menu/items/{item_id}/availability", response_model=CounterMenuItemOut)
def toggle_item_availability(
    item_id: int,
    request: ToggleAvailabilityRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role("counterman", "admin")),
):
    """Toggle menu item availability (is_available) with audit log."""
    return toggle_counter_item_availability(db, item_id, request.is_available, current_user)

@router.get("/feedback", response_model=list[CounterFeedbackOut])
def get_feedback(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role("counterman", "admin")),
):
    return list_counter_feedback(db)


@router.patch("/feedback/{feedback_id}/acknowledge", response_model=CounterFeedbackOut)
def acknowledge_feedback_route(
    feedback_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role("counterman", "admin")),
):
    return acknowledge_feedback(db, feedback_id, current_user)
