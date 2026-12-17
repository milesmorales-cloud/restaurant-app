import pytest
from datetime import datetime, timedelta, timezone
from app.models.restaurant import RestaurantTable, Reservation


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


def test_create_booking(client, db_session):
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
    assert res_data["status"] == "confirmed"

    return res_data["id"]


def test_overlapping_booking_rejected_409(client, db_session):
    # Create a table
    table = RestaurantTable(table_number="T4", capacity=4, location="indoor", is_active=True)
    db_session.add(table)
    db_session.commit()

    date_str = "2030-06-15"
    start = "2030-06-15T08:00:00+00:00"
    end = "2030-06-15T09:30:00+00:00"

    # First booking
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

    # Create booking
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

    # Cancel it
    response = client.patch(f"/api/reservations/{res_id}/cancel")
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

    response = client.get(f"/api/reservations/{res_id}")
    assert response.status_code == 200
    data = response.json()
    assert data["id"] == res_id
    assert data["customer_name"] == "Get Test"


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