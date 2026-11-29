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
    CounterFeedbackOut
)
from app.services.counter_service import (
    list_orders, confirm_order, update_order_status, void_order, list_reservations_for_date,
    list_counter_menu_items, toggle_counter_item_availability,
    list_counter_feedback, acknowledge_feedback
)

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
