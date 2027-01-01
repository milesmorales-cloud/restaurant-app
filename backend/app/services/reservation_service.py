from datetime import datetime, timedelta, timezone
from typing import List, Optional
from sqlalchemy.orm import Session, selectinload
from sqlalchemy import select, and_, or_
from sqlalchemy.exc import IntegrityError
from fastapi import HTTPException
from app.models.restaurant import Reservation, RestaurantTable, AuditLog, User


def _to_aware_utc(dt: datetime) -> datetime:
    """Ensure datetime is timezone-aware in UTC."""
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def compute_available_slots(
    db: Session,
    date_str: str,
    party_size: int,
    duration_minutes: int = 90,
) -> List[dict]:
    """
    Compute available time slots for a given date + party_size.

    Slots are 90-minute dining slots from 11:00–21:30 EAT (UTC+3),
    stored in UTC (08:00–18:30 UTC).

    Returns list of dicts with start/end (ISO 8601 UTC), table_id, table_number.
    """
    from app.models.restaurant import Reservation

    # Parse the date
    target_date = datetime.strptime(date_str, "%Y-%m-%d").date()

    # Time window: 11:00–21:30 local (EAT UTC+3) = 08:00–18:30 UTC
    # Slots are 90 minutes each
    slot_duration = timedelta(minutes=duration_minutes)

    # Generate all possible slots in UTC
    slots = []
    current = datetime(target_date.year, target_date.month, target_date.day, 8, 0, 0, tzinfo=timezone.utc)  # 08:00 UTC
    end_limit = datetime(target_date.year, target_date.month, target_date.day, 18, 30, 0, tzinfo=timezone.utc)  # 18:30 UTC

    # Get all active tables that can fit the party
    tables = db.execute(
        select(RestaurantTable).where(
            and_(
                RestaurantTable.is_active == True,
                RestaurantTable.capacity >= party_size,
            )
        )
    ).scalars().all()

    # Get all existing confirmed reservations for this date in UTC
    start_of_day = datetime(target_date.year, target_date.month, target_date.day, 0, 0, 0, tzinfo=timezone.utc)
    end_of_day = start_of_day + timedelta(days=1)

    stmt = select(Reservation).where(
        and_(
            Reservation.reservation_start < end_of_day,
            Reservation.reservation_end > start_of_day,
            Reservation.status == "confirmed",
        )
    )
    existing_reservations = db.execute(stmt).scalars().all()

    # Build a set of occupied (table_id, start-end) ranges
    occupied = set()
    for res in existing_reservations:
        occupied.add((
            res.table_id,
            _to_aware_utc(res.reservation_start),
            _to_aware_utc(res.reservation_end)
        ))

    # Generate slots
    slot_index = 0
    while current + slot_duration <= end_limit:
        slot_start = current
        slot_end = current + slot_duration

        # Check which tables are available for this slot
        available_tables = []
        for table in tables:
            table_id = table.id
            # Check if this table has any overlap with existing reservations
            is_occupied = False
            for occ_table_id, occ_start, occ_end in occupied:
                if occ_table_id == table_id:
                    # Check overlap: new slot starts before existing ends AND new slot ends after existing starts
                    if slot_start < occ_end and slot_end > occ_start:
                        is_occupied = True
                        break
            if not is_occupied:
                available_tables.append({
                    "table_id": table_id,
                    "table_number": table.table_number,
                    "capacity": table.capacity,
                })

        if available_tables:
            slots.append({
                "start": slot_start.isoformat(),
                "end": slot_end.isoformat(),
                "available_tables": available_tables,
            })

        current += slot_duration
        slot_index += 1

    return slots


def create_reservation(
    db: Session,
    table_id: int,
    customer_name: str,
    customer_phone: str,
    party_size: int,
    reservation_start: str,
    reservation_end: str,
    special_requests: Optional[str] = None,
    customer_email: Optional[str] = None,
) -> Optional[dict]:
    """
    Create a reservation with SELECT ... FOR UPDATE + IntegrityError handling.
    Returns the reservation dict on success, None if table unavailable,
    raises 409 Conflict on overlap.
    """
    from app.models.restaurant import Reservation

    # Parse the timestamps
    start_dt = _to_aware_utc(datetime.fromisoformat(reservation_start.replace("Z", "+00:00")))
    end_dt = _to_aware_utc(datetime.fromisoformat(reservation_end.replace("Z", "+00:00")))

    # Check party_size against table capacity
    table = db.execute(
        select(RestaurantTable).where(RestaurantTable.id == table_id)
    ).scalar_one()

    if party_size > table.capacity:
        return None  # Party size exceeds table capacity

    # Check for overlapping reservations on the same table
    overlap = db.execute(
        select(Reservation).where(
            and_(
                Reservation.table_id == table_id,
                Reservation.status.in_(["pending", "confirmed"]),
                Reservation.reservation_start < end_dt,
                Reservation.reservation_end > start_dt,
            )
        )
    ).first()

    if overlap:
        raise Exception("409 Conflict: Time slot overlap detected")

    # Create the reservation
    db_reservation = Reservation(
        table_id=table_id,
        customer_name=customer_name,
        customer_phone=customer_phone,
        customer_email=customer_email,
        party_size=party_size,
        reservation_start=start_dt,
        reservation_end=end_dt,
        status="pending",
        special_requests=special_requests,
    )

    try:
        db.add(db_reservation)
        db.commit()
        db.refresh(db_reservation)
        return {
            "id": db_reservation.id,
            "table_id": db_reservation.table_id,
            "table_number": db_reservation.table.table_number,
            "customer_name": db_reservation.customer_name,
            "customer_phone": db_reservation.customer_phone,
            "customer_email": db_reservation.customer_email,
            "party_size": db_reservation.party_size,
            "reservation_start": db_reservation.reservation_start.isoformat(),
            "reservation_end": db_reservation.reservation_end.isoformat(),
            "status": db_reservation.status,
            "special_requests": db_reservation.special_requests,
            "decline_reason": db_reservation.decline_reason,
            "access_token": db_reservation.access_token,
            "created_at": db_reservation.created_at.isoformat(),
        }
    except IntegrityError as e:
        db.rollback()
        raise Exception("409 Conflict: Time slot overlap detected")


def cancel_reservation(db: Session, reservation_id: int) -> bool:
    """
    Cancel a pending reservation under a row lock and free its slot.
    Returns True if successful (or already cancelled), False if not found.
    Raises HTTPException(400) when the reservation is not cancellable.
    """
    db_reservation = db.execute(
        select(Reservation)
        .where(Reservation.id == reservation_id)
        .options(selectinload(Reservation.table))
        .with_for_update()
        .execution_options(populate_existing=True)
    ).scalar_one_or_none()

    if not db_reservation:
        return False

    if db_reservation.status == "cancelled":
        return True

    if db_reservation.status != "pending":
        raise HTTPException(
            status_code=400,
            detail="Only pending reservations can be cancelled",
        )

    db_reservation.status = "cancelled"
    db.commit()
    return True


def get_reservation(db: Session, reservation_id: int) -> Optional[dict]:
    """Get a reservation by ID."""
    from app.models.restaurant import Reservation

    db_reservation = db.execute(
        select(Reservation).where(Reservation.id == reservation_id)
    ).scalar_one()

    if not db_reservation:
        return None

    result = {
        "id": db_reservation.id,
        "table_id": db_reservation.table_id,
        "table_number": db_reservation.table.table_number,
        "customer_name": db_reservation.customer_name,
        "customer_phone": db_reservation.customer_phone,
        "customer_email": db_reservation.customer_email,
        "party_size": db_reservation.party_size,
        "reservation_start": db_reservation.reservation_start.isoformat(),
        "reservation_end": db_reservation.reservation_end.isoformat(),
        "status": db_reservation.status,
        "special_requests": db_reservation.special_requests,
        "decline_reason": db_reservation.decline_reason,
        "created_at": db_reservation.created_at.isoformat(),
    }

    # Add suggested_slots for declined or cancelled reservations
    if db_reservation.status in ("cancelled", "declined"):
        from app.services.reservation_service import compute_available_slots
        date_str = db_reservation.reservation_start.astimezone(timezone.utc).date().isoformat()
        suggested_slots = compute_available_slots(db, date_str, db_reservation.party_size)
        formatted_slots = []
        for slot in suggested_slots:
            if slot["available_tables"]:
                table = slot["available_tables"][0]
                formatted_slots.append({
                    "start": slot["start"],
                    "end": slot["end"],
                    "table_id": table["table_id"],
                    "table_number": table["table_number"],
                })
        result["suggested_slots"] = formatted_slots

    return result


def approve_reservation(db: Session, reservation_id: int, actor: User) -> Optional[dict]:
    """
    Approve a pending reservation (pending -> confirmed).
    Logs audit entry.
    Returns the updated reservation dict or None if not found.
    """
    db_reservation = db.execute(
        select(Reservation)
        .where(Reservation.id == reservation_id)
        .options(selectinload(Reservation.table))
        .with_for_update()
        .execution_options(populate_existing=True)
    ).scalar_one_or_none()

    if not db_reservation:
        return None

    if db_reservation.status != "pending":
        raise HTTPException(
            status_code=400,
            detail="Only pending reservations can be approved",
        )

    db_reservation.status = "confirmed"

    # Write audit log
    audit = AuditLog(
        actor_id=actor.id,
        action="reservation.approved",
        entity_type="reservation",
        entity_id=db_reservation.id,
        details=f"Reservation #{db_reservation.id} approved by {actor.username}",
    )
    db.add(audit)

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Reservation slot conflicts with another reservation",
        )

    db.refresh(db_reservation)

    return {
        "id": db_reservation.id,
        "table_id": db_reservation.table_id,
        "table_number": db_reservation.table.table_number,
        "customer_name": db_reservation.customer_name,
        "customer_phone": db_reservation.customer_phone,
        "customer_email": db_reservation.customer_email,
        "party_size": db_reservation.party_size,
        "reservation_start": db_reservation.reservation_start.isoformat(),
        "reservation_end": db_reservation.reservation_end.isoformat(),
        "status": db_reservation.status,
        "special_requests": db_reservation.special_requests,
        "decline_reason": db_reservation.decline_reason,
        "created_at": db_reservation.created_at.isoformat(),
    }


def decline_reservation(db: Session, reservation_id: int, actor: User, reason: Optional[str] = None) -> Optional[dict]:
    """
    Decline a pending reservation (pending -> cancelled/declined).
    Frees the table slot, logs audit entry, stores decline reason.
    Returns the updated reservation dict with suggested_slots or None if not found.
    """
    from app.services.reservation_service import compute_available_slots

    db_reservation = db.execute(
        select(Reservation)
        .where(Reservation.id == reservation_id)
        .options(selectinload(Reservation.table))
        .with_for_update()
        .execution_options(populate_existing=True)
    ).scalar_one_or_none()

    if not db_reservation:
        return None

    if db_reservation.status != "pending":
        raise HTTPException(
            status_code=400,
            detail="Only pending reservations can be declined",
        )

    # Store decline reason
    db_reservation.status = "cancelled"
    db_reservation.decline_reason = reason

    # Write audit log
    audit = AuditLog(
        actor_id=actor.id,
        action="reservation.declined",
        entity_type="reservation",
        entity_id=db_reservation.id,
        details=f"Reservation #{db_reservation.id} declined by {actor.username}" + (f": {reason}" if reason else ""),
    )
    db.add(audit)

    db.commit()
    db.refresh(db_reservation)

    # Compute suggested alternative slots for the same date and party_size
    date_str = db_reservation.reservation_start.astimezone(timezone.utc).date().isoformat()
    suggested_slots = compute_available_slots(db, date_str, db_reservation.party_size)

    # Format suggested slots for response
    formatted_slots = []
    for slot in suggested_slots:
        if slot["available_tables"]:
            table = slot["available_tables"][0]
            formatted_slots.append({
                "start": slot["start"],
                "end": slot["end"],
                "table_id": table["table_id"],
                "table_number": table["table_number"],
            })

    return {
        "id": db_reservation.id,
        "table_id": db_reservation.table_id,
        "table_number": db_reservation.table.table_number,
        "customer_name": db_reservation.customer_name,
        "customer_phone": db_reservation.customer_phone,
        "customer_email": db_reservation.customer_email,
        "party_size": db_reservation.party_size,
        "reservation_start": db_reservation.reservation_start.isoformat(),
        "reservation_end": db_reservation.reservation_end.isoformat(),
        "status": db_reservation.status,
        "special_requests": db_reservation.special_requests,
        "decline_reason": db_reservation.decline_reason,
        "created_at": db_reservation.created_at.isoformat(),
        "suggested_slots": formatted_slots,
    }