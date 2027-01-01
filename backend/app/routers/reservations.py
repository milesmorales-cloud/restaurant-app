from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import select
from datetime import datetime, timedelta, timezone

from app.config import settings
from app.db import get_db
from app.guest_access import require_reservation_access
from app.models.restaurant import Reservation, RestaurantTable
from app.schemas.reservation import (
    TableOut,
    AvailabilityQuery,
    AvailableSlotOut,
    ReservationCreate,
    ReservationCreateOut,
    ReservationOut,
    ReservationStatusUpdate,
)
from app.services.reservation_service import (
    compute_available_slots,
    create_reservation,
    cancel_reservation,
    get_reservation,
)


router = APIRouter(prefix="/api/reservations", tags=["reservations"])


@router.get("/tables", response_model=dict)
def get_tables(db: Session = Depends(get_db)):
    """Get all restaurant tables."""
    tables = db.execute(
        select(RestaurantTable).where(RestaurantTable.is_active == True)
    ).scalars().all()
    return {"tables": [
        {"id": t.id, "table_number": t.table_number, "capacity": t.capacity, "location": t.location}
        for t in tables
    ]}


@router.get("/availability", response_model=dict)
def check_availability(
    query: AvailabilityQuery = Depends(),
    db: Session = Depends(get_db),
):
    """Check available time slots for a given date and party size."""
    slots = compute_available_slots(
        db,
        date_str=query.date,
        party_size=query.party_size,
    )
    # Format slots for response - pick first available table per slot
    # (compute_available_slots already filters tables by capacity >= party_size)
    formatted_slots = []
    for slot in slots:
        if slot["available_tables"]:
            table = slot["available_tables"][0]
            formatted_slots.append({
                "start": slot["start"],
                "end": slot["end"],
                "table_id": table["table_id"],
                "table_number": table["table_number"],
            })
    return {"slots": formatted_slots}


@router.post("/", response_model=ReservationCreateOut, status_code=201)
def create_reservation_route(
    res: ReservationCreate,
    db: Session = Depends(get_db),
):
    """Create a new reservation."""
    try:
        result = create_reservation(
            db,
            table_id=res.table_id,
            customer_name=res.customer_name,
            customer_phone=res.customer_phone,
            party_size=res.party_size,
            reservation_start=res.reservation_start,
            reservation_end=res.reservation_end,
            special_requests=res.special_requests,
            customer_email=res.customer_email,
        )
        if result is None:
            raise HTTPException(
                status_code=400,
                detail="No table available for the requested party size or time slot",
            )
        return result
    except HTTPException:
        raise
    except Exception as e:
        import logging
        logging.exception("reservation creation failed")
        if "409 Conflict" in str(e):
            raise HTTPException(status_code=409, detail="Time slot overlap detected - another reservation conflicts")
        raise HTTPException(status_code=500, detail="Internal server error")


@router.get("/{reservation_id}", response_model=ReservationOut)
def get_reservation_route(
    reservation: Reservation = Depends(require_reservation_access),
    db: Session = Depends(get_db),
):
    """Get a reservation by ID (requires access token)."""
    result = get_reservation(db, reservation.id)
    if result is None:
        raise HTTPException(status_code=404, detail="Reservation not found")
    return result


@router.patch("/{reservation_id}/cancel", response_model=ReservationOut)
def cancel_reservation_route(
    reservation: Reservation = Depends(require_reservation_access),
    db: Session = Depends(get_db),
):
    """Cancel a reservation and free its slot (requires access token)."""
    if not cancel_reservation(db, reservation.id):
        raise HTTPException(status_code=404, detail="Reservation not found")
    return get_reservation_route(reservation, db)
