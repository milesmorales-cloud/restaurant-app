"""Per-record access-token verification for public guest routes (IDOR protection)."""
import secrets
from typing import Optional

from fastapi import Depends, Header, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models.order import Order
from app.models.restaurant import Reservation


def _token_matches(expected: Optional[str], header: Optional[str], query: Optional[str]) -> bool:
    provided = header or query
    if not expected or not provided:
        return False
    return secrets.compare_digest(expected.encode(), provided.encode())


def require_order_access(
    order_id: int,
    db: Session = Depends(get_db),
    x_access_token: Optional[str] = Header(default=None),
    token: Optional[str] = Query(default=None),
) -> Order:
    """Return the order only if the token matches; otherwise 404 (no ID enumeration)."""
    order = db.execute(select(Order).where(Order.id == order_id)).scalar_one_or_none()
    if order is None or not _token_matches(order.access_token, x_access_token, token):
        raise HTTPException(status_code=404, detail="Order not found")
    return order


def require_reservation_access(
    reservation_id: int,
    db: Session = Depends(get_db),
    x_access_token: Optional[str] = Header(default=None),
    token: Optional[str] = Query(default=None),
) -> Reservation:
    """Return the reservation only if the token matches; otherwise 404."""
    res = db.execute(
        select(Reservation).where(Reservation.id == reservation_id)
    ).scalar_one_or_none()
    if res is None or not _token_matches(res.access_token, x_access_token, token):
        raise HTTPException(status_code=404, detail="Reservation not found")
    return res
