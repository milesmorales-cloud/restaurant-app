import pytest
from datetime import datetime, timedelta, timezone
from app.models.restaurant import RestaurantTable, Reservation, User, AuditLog
from app.auth import hash_password


def test_availability_slots(client, db_session):
    # Create tables
    table1 = RestaurantTable(table_number="T1", capacity=4, location="indoor", is_active=True)
    table2 = RestaurantTable(table_number="T2", capacity=2, location="patio", is_active=True)
    db_session.add_all([table1, table2])
    db_session.commit()

    # Check availability for a future date
    date_str = "2030-06-15"
    response = client.get(f"/api/reservations/availability?date={date_str}&party_size=2")
    assert response.status_code == 200
    data = response.json()
    assert "slots" in data
    assert len(data["slots"]) > 0

    # Verify slot format
    for slot in data["slots"]:
        assert "start" in slot
        assert "end" in slot
        assert "table_id" in slot
        assert "table_number" in slot


def test_create_booking_starts_as_pending(client, db_session):
    # Create a table
    table = RestaurantTable(table_number="T3", capacity=4, location="indoor", is_active=True)
    db_session.add(table)
    db_session.commit()

    date_str = "2030-06-15"
    start = "2030-06-15T08:00:00+00:00"  # 11:00 EAT = 08:00 UTC
    end = "2030-06-15T09:30:00+00:00"    # 12:30 EAT = 09:30 UTC

    response = client.post(
        "/api/reservations/",
        json={
            "table_id": table.id,
            "customer_name": "John Doe",
            "customer_phone": "+1234567890",
            "party_size": 2,
            "reservation_start": start,
            "reservation_end": end,
            "special_requests": "Window seat",
        },
    )
    assert response.status_code == 201
    res_data = response.json()
    assert res_data["customer_name"] == "John Doe"
    assert res_data["table_id"] == table.id
    assert res_data["status"] == "pending"
    assert "decline_reason" in res_data

    return res_data["id"]


def test_overlapping_booking_rejected_409(client, db_session):
    # Create a table
    table = RestaurantTable(table_number="T4", capacity=4, location="indoor", is_active=True)
    db_session.add(table)
    db_session.commit()

    date_str = "2030-06-15"
    start = "2030-06-15T08:00:00+00:00"
    end = "2030-06-15T09:30:00+00:00"

    # First booking (pending)
    response = client.post(
        "/api/reservations/",
        json={
            "table_id": table.id,
            "customer_name": "Alice",
            "customer_phone": "+1111111111",
            "party_size": 2,
            "reservation_start": start,
            "reservation_end": end,
        },
    )
    assert response.status_code == 201

    # Second booking - exact overlap
    response = client.post(
        "/api/reservations/",
        json={
            "table_id": table.id,
            "customer_name": "Bob",
            "customer_phone": "+2222222222",
            "party_size": 2,
            "reservation_start": start,
            "reservation_end": end,
        },
    )
    assert response.status_code == 409

    # Third booking - partial overlap (start in middle)
    response = client.post(
        "/api/reservations/",
        json={
            "table_id": table.id,
            "customer_name": "Charlie",
            "customer_phone": "+3333333333",
            "party_size": 2,
            "reservation_start": "2030-06-15T08:30:00+00:00",
            "reservation_end": "2030-06-15T10:00:00+00:00",
        },
    )
    assert response.status_code == 409


def test_back_to_back_booking_allowed(client, db_session):
    # Create a table
    table = RestaurantTable(table_number="T5", capacity=4, location="indoor", is_active=True)
    db_session.add(table)
    db_session.commit()

    date_str = "2030-06-16"
    # First slot: 11:00-12:30 EAT = 08:00-09:30 UTC
    # Second slot: 12:30-14:00 EAT = 09:30-11:00 UTC
    start1 = "2030-06-16T08:00:00+00:00"
    end1 = "2030-06-16T09:30:00+00:00"
    start2 = "2030-06-16T09:30:00+00:00"
    end2 = "2030-06-16T11:00:00+00:00"

    # First booking
    response = client.post(
        "/api/reservations/",
        json={
            "table_id": table.id,
            "customer_name": "First",
            "customer_phone": "+1111111111",
            "party_size": 2,
            "reservation_start": start1,
            "reservation_end": end1,
        },
    )
    assert response.status_code == 201

    # Second booking - back to back (end1 == start2)
    response = client.post(
        "/api/reservations/",
        json={
            "table_id": table.id,
            "customer_name": "Second",
            "customer_phone": "+2222222222",
            "party_size": 2,
            "reservation_start": start2,
            "reservation_end": end2,
        },
    )
    assert response.status_code == 201


def test_party_size_exceeds_table_capacity(client, db_session):
    # Create a small table
    table = RestaurantTable(table_number="T6", capacity=2, location="indoor", is_active=True)
    db_session.add(table)
    db_session.commit()

    date_str = "2030-06-15"
    start = "2030-06-15T08:00:00+00:00"
    end = "2030-06-15T09:30:00+00:00"

    response = client.post(
        "/api/reservations/",
        json={
            "table_id": table.id,
            "customer_name": "Large Party",
            "customer_phone": "+1234567890",
            "party_size": 4,  # Exceeds capacity 2
            "reservation_start": start,
            "reservation_end": end,
        },
    )
    assert response.status_code == 400


def test_cancel_booking_frees_slot(client, db_session):
    # Create a table
    table = RestaurantTable(table_number="T7", capacity=4, location="indoor", is_active=True)
    db_session.add(table)
    db_session.commit()

    date_str = "2030-06-17"
    start = "2030-06-17T08:00:00+00:00"
    end = "2030-06-17T09:30:00+00:00"

    # Create booking (pending)
    response = client.post(
        "/api/reservations/",
        json={
            "table_id": table.id,
            "customer_name": "To Cancel",
            "customer_phone": "+1234567890",
            "party_size": 2,
            "reservation_start": start,
            "reservation_end": end,
        },
    )
    assert response.status_code == 201
    res_id = response.json()["id"]
    token = response.json()["access_token"]

    # Cancel it
    response = client.patch(f"/api/reservations/{res_id}/cancel", headers={"X-Access-Token": token})
    assert response.status_code == 200
    assert response.json()["status"] == "cancelled"

    # Verify slot is now available again (at least one table available for that time)
    response = client.get(f"/api/reservations/availability?date={date_str}&party_size=2")
    assert response.status_code == 200
    data = response.json()
    # Should have slots available for that time
    found = False
    for slot in data["slots"]:
        if slot["start"] == start:
            found = True
            break
    assert found


def test_get_reservation(client, db_session):
    table = RestaurantTable(table_number="T8", capacity=4, location="indoor", is_active=True)
    db_session.add(table)
    db_session.commit()

    start = "2030-06-18T08:00:00+00:00"
    end = "2030-06-18T09:30:00+00:00"

    response = client.post(
        "/api/reservations/",
        json={
            "table_id": table.id,
            "customer_name": "Get Test",
            "customer_phone": "+1234567890",
            "party_size": 2,
            "reservation_start": start,
            "reservation_end": end,
        },
    )
    res_id = response.json()["id"]
    token = response.json()["access_token"]

    response = client.get(f"/api/reservations/{res_id}", headers={"X-Access-Token": token})
    assert response.status_code == 200
    data = response.json()
    assert data["id"] == res_id
    assert data["customer_name"] == "Get Test"
    assert data["status"] == "pending"
    assert "decline_reason" in data
    assert "suggested_slots" in data


def test_availability_all_party_sizes_no_bookings(client, db_session):
    # Six active tables with varying capacities; no reservations exist
    tables = [
        RestaurantTable(table_number="T1", capacity=2, location="indoor", is_active=True),
        RestaurantTable(table_number="T2", capacity=2, location="patio", is_active=True),
        RestaurantTable(table_number="T3", capacity=4, location="indoor", is_active=True),
        RestaurantTable(table_number="T4", capacity=4, location="patio", is_active=True),
        RestaurantTable(table_number="T5", capacity=6, location="indoor", is_active=True),
        RestaurantTable(table_number="T6", capacity=8, location="indoor", is_active=True),
    ]
    db_session.add_all(tables)
    db_session.commit()

    table_capacities = {t.table_number: t.capacity for t in tables}

    date_str = "2030-06-20"
    for party_size in (2, 4, 6, 8):
        response = client.get(
            f"/api/reservations/availability?date={date_str}&party_size={party_size}"
        )
        assert response.status_code == 200
        data = response.json()
        assert "slots" in data
        assert len(data["slots"]) > 0, f"Expected slots for party_size={party_size}"

        # Every returned slot must assign a table large enough for the party
        for slot in data["slots"]:
            assert table_capacities[slot["table_number"]] >= party_size


# ==========================================
# Counterman Approval Flow Tests
# ==========================================


def _create_counter_user(db_session):
    """Helper to create a counterman user for testing."""
    user = User(
        username="counterman_test",
        password_hash=hash_password("counter-test-password"),
        role="counterman",
        is_active=True,
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    return user


def _get_counter_token(client, username="counterman_test", password="counter-test-password"):
    """Helper to get counterman auth token."""
    res = client.post("/api/auth/login", json={"username": username, "password": password})
    assert res.status_code == 200
    return res.json()["access_token"]


def test_approve_reservation_pending_to_confirmed(client, db_session):
    """Counterman approves a pending reservation: pending -> confirmed, logs audit."""
    table = RestaurantTable(table_number="T10", capacity=4, location="indoor", is_active=True)
    db_session.add(table)
    db_session.commit()

    _create_counter_user(db_session)
    token = _get_counter_token(client)

    start = "2030-06-20T08:00:00+00:00"
    end = "2030-06-20T09:30:00+00:00"

    # Create pending reservation
    response = client.post(
        "/api/reservations/",
        json={
            "table_id": table.id,
            "customer_name": "Pending Guest",
            "customer_phone": "+999888777",
            "party_size": 2,
            "reservation_start": start,
            "reservation_end": end,
        },
    )
    assert response.status_code == 201
    res_id = response.json()["id"]
    assert response.json()["status"] == "pending"

    # Counterman approves
    approve_res = client.post(
        f"/api/counter/reservations/{res_id}/approve",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert approve_res.status_code == 200
    data = approve_res.json()
    assert data["status"] == "confirmed"
    assert data["id"] == res_id

    # Verify audit log
    audit = db_session.query(AuditLog).filter(
        AuditLog.entity_type == "reservation",
        AuditLog.entity_id == res_id,
        AuditLog.action == "reservation.approved"
    ).first()
    assert audit is not None
    assert "approved" in audit.details


def test_decline_reservation_frees_slot_returns_suggested_slots(client, db_session):
    """Counterman declines a pending reservation: pending -> cancelled, frees slot, returns suggested_slots, logs audit."""
    table = RestaurantTable(table_number="T11", capacity=4, location="indoor", is_active=True)
    db_session.add(table)
    db_session.commit()

    _create_counter_user(db_session)
    token = _get_counter_token(client)

    start = "2030-06-21T08:00:00+00:00"
    end = "2030-06-21T09:30:00+00:00"

    # Create pending reservation
    response = client.post(
        "/api/reservations/",
        json={
            "table_id": table.id,
            "customer_name": "Declined Guest",
            "customer_phone": "+888777666",
            "party_size": 2,
            "reservation_start": start,
            "reservation_end": end,
        },
    )
    assert response.status_code == 201
    res_id = response.json()["id"]
    assert response.json()["status"] == "pending"

    # Counterman declines with reason
    decline_res = client.post(
        f"/api/counter/reservations/{res_id}/decline",
        headers={"Authorization": f"Bearer {token}"},
        json={"reason": "Table reserved for VIP"},
    )
    assert decline_res.status_code == 200
    data = decline_res.json()
    assert data["status"] == "cancelled"
    assert data["decline_reason"] == "Table reserved for VIP"
    assert "suggested_slots" in data
    assert isinstance(data["suggested_slots"], list)

    # Verify audit log
    audit = db_session.query(AuditLog).filter(
        AuditLog.entity_type == "reservation",
        AuditLog.entity_id == res_id,
        AuditLog.action == "reservation.declined"
    ).first()
    assert audit is not None
    assert "declined" in audit.details
    assert "VIP" in audit.details

    # Verify the table slot is freed (availability should show slots for that time)
    date_str = "2030-06-21"
    avail_res = client.get(f"/api/reservations/availability?date={date_str}&party_size=2")
    assert avail_res.status_code == 200
    avail_data = avail_res.json()
    # Should have at least one slot for that time
    found = False
    for slot in avail_data["slots"]:
        if slot["start"] == start:
            found = True
            break
    assert found


def test_decline_reservation_without_reason(client, db_session):
    """Counterman can decline without providing a reason."""
    table = RestaurantTable(table_number="T12", capacity=4, location="indoor", is_active=True)
    db_session.add(table)
    db_session.commit()

    _create_counter_user(db_session)
    token = _get_counter_token(client)

    start = "2030-06-22T08:00:00+00:00"
    end = "2030-06-22T09:30:00+00:00"

    response = client.post(
        "/api/reservations/",
        json={
            "table_id": table.id,
            "customer_name": "No Reason Guest",
            "customer_phone": "+777666555",
            "party_size": 2,
            "reservation_start": start,
            "reservation_end": end,
        },
    )
    res_id = response.json()["id"]

    decline_res = client.post(
        f"/api/counter/reservations/{res_id}/decline",
        headers={"Authorization": f"Bearer {token}"},
        json={},  # No reason
    )
    assert decline_res.status_code == 200
    data = decline_res.json()
    assert data["status"] == "cancelled"
    assert data["decline_reason"] is None


def test_approve_non_pending_fails(client, db_session):
    """Approving a non-pending reservation should fail."""
    table = RestaurantTable(table_number="T13", capacity=4, location="indoor", is_active=True)
    db_session.add(table)
    db_session.commit()

    _create_counter_user(db_session)
    token = _get_counter_token(client)

    start = "2030-06-23T08:00:00+00:00"
    end = "2030-06-23T09:30:00+00:00"

    # Create and confirm a reservation directly in DB
    res_obj = Reservation(
        table_id=table.id,
        customer_name="Already Confirmed",
        customer_phone="+666555444",
        party_size=2,
        reservation_start=datetime.fromisoformat(start.replace("Z", "+00:00")),
        reservation_end=datetime.fromisoformat(end.replace("Z", "+00:00")),
        status="confirmed",
    )
    db_session.add(res_obj)
    db_session.commit()

    # Try to approve already confirmed reservation
    approve_res = client.post(
        f"/api/counter/reservations/{res_obj.id}/approve",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert approve_res.status_code == 400
    assert "Only pending reservations can be approved" in approve_res.json()["detail"]


def test_decline_non_pending_fails(client, db_session):
    """Declining a non-pending reservation should fail."""
    table = RestaurantTable(table_number="T14", capacity=4, location="indoor", is_active=True)
    db_session.add(table)
    db_session.commit()

    _create_counter_user(db_session)
    token = _get_counter_token(client)

    start = "2030-06-24T08:00:00+00:00"
    end = "2030-06-24T09:30:00+00:00"

    # Create a cancelled reservation directly in DB
    res_obj = Reservation(
        table_id=table.id,
        customer_name="Already Cancelled",
        customer_phone="+555444333",
        party_size=2,
        reservation_start=datetime.fromisoformat(start.replace("Z", "+00:00")),
        reservation_end=datetime.fromisoformat(end.replace("Z", "+00:00")),
        status="cancelled",
    )
    db_session.add(res_obj)
    db_session.commit()

    # Try to decline already cancelled reservation
    decline_res = client.post(
        f"/api/counter/reservations/{res_obj.id}/decline",
        headers={"Authorization": f"Bearer {token}"},
        json={"reason": "Test"},
    )
    assert decline_res.status_code == 400
    assert "Only pending reservations can be declined" in decline_res.json()["detail"]


def test_get_declined_reservation_includes_suggested_slots(client, db_session):
    """GET /api/reservations/{id} for declined reservation includes suggested_slots."""
    table = RestaurantTable(table_number="T15", capacity=4, location="indoor", is_active=True)
    db_session.add(table)
    db_session.commit()

    _create_counter_user(db_session)
    token = _get_counter_token(client)

    start = "2030-06-25T08:00:00+00:00"
    end = "2030-06-25T09:30:00+00:00"

    response = client.post(
        "/api/reservations/",
        json={
            "table_id": table.id,
            "customer_name": "Declined Get Test",
            "customer_phone": "+444333222",
            "party_size": 2,
            "reservation_start": start,
            "reservation_end": end,
        },
    )
    res_id = response.json()["id"]
    guest_token = response.json()["access_token"]

    # Decline it
    decline_res = client.post(
        f"/api/counter/reservations/{res_id}/decline",
        headers={"Authorization": f"Bearer {token}"},
        json={"reason": "Fully booked"},
    )
    assert decline_res.status_code == 200

    # Get the reservation
    get_res = client.get(f"/api/reservations/{res_id}", headers={"X-Access-Token": guest_token})
    assert get_res.status_code == 200
    data = get_res.json()
    assert data["status"] == "cancelled"
    assert data["decline_reason"] == "Fully booked"
    assert "suggested_slots" in data
    assert isinstance(data["suggested_slots"], list)
    # Should have at least one suggested slot
    assert len(data["suggested_slots"]) > 0
    for slot in data["suggested_slots"]:
        assert "start" in slot
        assert "end" in slot
        assert "table_id" in slot
        assert "table_number" in slot

# ---------- IDOR regression: per-reservation access_token ----------

def _make_reservation(client, db_session, table_number, day):
    table = RestaurantTable(table_number=table_number, capacity=4, location="indoor", is_active=True)
    db_session.add(table)
    db_session.commit()
    res = client.post(
        "/api/reservations/",
        json={
            "table_id": table.id,
            "customer_name": f"Guest {table_number}",
            "customer_phone": "+1234567890",
            "party_size": 2,
            "reservation_start": f"2030-07-{day}T08:00:00+00:00",
            "reservation_end": f"2030-07-{day}T09:30:00+00:00",
        },
    )
    assert res.status_code == 201
    return res.json()["id"], res.json()["access_token"]


def test_reservation_create_returns_unique_access_token(client, db_session):
    _, t1 = _make_reservation(client, db_session, "IDOR1", "01")
    _, t2 = _make_reservation(client, db_session, "IDOR2", "02")
    assert len(t1) >= 32 and t1 != t2


def test_reservation_get_token_via_query_param(client, db_session):
    res_id, token = _make_reservation(client, db_session, "IDORQ", "03")
    assert client.get(f"/api/reservations/{res_id}?token={token}").status_code == 200


def test_reservation_routes_missing_token_404(client, db_session):
    res_id, _ = _make_reservation(client, db_session, "IDORM", "04")
    for res in (
        client.get(f"/api/reservations/{res_id}"),
        client.patch(f"/api/reservations/{res_id}/cancel"),
    ):
        assert res.status_code == 404
        assert res.json()["detail"] == "Reservation not found"
    assert db_session.get(Reservation, res_id).status == "pending"


def test_reservation_routes_wrong_token_404(client, db_session):
    res_id, _ = _make_reservation(client, db_session, "IDORW", "05")
    h = {"X-Access-Token": "not-the-token"}
    assert client.get(f"/api/reservations/{res_id}", headers=h).status_code == 404
    assert client.patch(f"/api/reservations/{res_id}/cancel", headers=h).status_code == 404
    assert db_session.get(Reservation, res_id).status == "pending"


def test_reservation_token_cannot_access_other_reservation(client, db_session):
    a_id, a_tok = _make_reservation(client, db_session, "IDORA", "06")
    b_id, _ = _make_reservation(client, db_session, "IDORB", "07")
    h = {"X-Access-Token": a_tok}
    assert client.get(f"/api/reservations/{b_id}", headers=h).status_code == 404
    assert client.patch(f"/api/reservations/{b_id}/cancel", headers=h).status_code == 404
    assert client.get(f"/api/reservations/{a_id}", headers=h).status_code == 200
    assert client.get("/api/reservations/999999", headers=h).status_code == 404
