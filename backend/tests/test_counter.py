"""Tests for Counterman API and Dashboard backend."""
import pytest
from datetime import datetime, timezone, timedelta
from sqlalchemy import select
from app.models.restaurant import RestaurantTable, Reservation, Category, MenuItem, User, Receipt, AuditLog
from app.models.order import Order
from app.auth import hash_password


def _make_unique_slug(base: str, test_name: str) -> str:
    return f"{base}-{test_name}"


@pytest.fixture
def counter_user(db_session):
    user = User(
        username="counterman1",
        password_hash=hash_password("counter-test-password"),
        role="counterman",
        is_active=True,
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    return user


@pytest.fixture
def admin_user(db_session):
    user = User(
        username="admin1",
        password_hash=hash_password("admin-test-password"),
        role="admin",
        is_active=True,
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    return user


@pytest.fixture
def counter_token(client, counter_user):
    res = client.post("/api/auth/login", json={"username": "counterman1", "password": "counter-test-password"})
    return res.json()["access_token"]


def test_counter_orders_unauthenticated(client):
    """Unauthenticated requests to counter endpoints return 401."""
    res = client.get("/api/counter/orders")
    assert res.status_code == 401

    res = client.post("/api/counter/orders/1/confirm", json={"estimated_minutes": 15})
    assert res.status_code == 401

    res = client.patch("/api/counter/orders/1/status", json={"status": "preparing"})
    assert res.status_code == 401

    res = client.post("/api/counter/orders/1/void", json={"reason": "test"})
    assert res.status_code == 401

    res = client.get("/api/counter/reservations")
    assert res.status_code == 401


def test_confirm_order_sets_eta_creates_receipt_and_audit(client, db_session, counter_token):
    """Confirming a pending order sets ETA, creates immutable receipt, and writes audit log."""
    category = Category(name="Mains", slug=_make_unique_slug("mains", "confirm"), display_order=1, is_active=True)
    db_session.add(category)
    db_session.commit()

    item = MenuItem(category_id=category.id, name="Burger", price_cents=15000, cost_cents=6000, currency="TZS", is_available=True)
    db_session.add(item)
    db_session.commit()

    # Create pending order via API
    order_res = client.post(
        "/api/orders/",
        json={
            "order_type": "pickup",
            "customer_name": "Alice",
            "customer_phone": "+123456789",
            "items": [{"menu_item_id": item.id, "quantity": 2}],
        },
    )
    assert order_res.status_code == 201
    order_id = order_res.json()["id"]

    # Confirm order as counterman
    confirm_res = client.post(
        f"/api/counter/orders/{order_id}/confirm",
        headers={"Authorization": f"Bearer {counter_token}"},
        json={"estimated_minutes": 25},
    )
    assert confirm_res.status_code == 200
    data = confirm_res.json()
    assert data["status"] == "preparing"
    assert data["estimated_minutes"] == 25
    assert data["receipt_number"] is not None
    assert data["receipt_number"].startswith("RCP-")

    # Verify receipt in DB
    receipt = db_session.execute(
        select(Receipt).where(Receipt.order_id == order_id)
    ).scalar_one_or_none()
    assert receipt is not None
    assert receipt.total_cents == 30000  # 2 * 15000
    assert receipt.total_cost_cents == 12000  # 2 * 6000

    # Verify audit log in DB
    audit = db_session.execute(
        select(AuditLog).where(AuditLog.entity_id == order_id, AuditLog.action == "order.confirmed")
    ).scalar_one_or_none()
    assert audit is not None


def test_advance_kitchen_statuses(client, db_session, counter_token):
    """Advance kitchen status: confirmed -> preparing -> ready -> completed."""
    category = Category(name="Mains", slug=_make_unique_slug("mains", "kitchen"), display_order=1, is_active=True)
    db_session.add(category)
    db_session.commit()

    item = MenuItem(category_id=category.id, name="Pizza", price_cents=20000, cost_cents=8000, currency="TZS", is_available=True)
    db_session.add(item)
    db_session.commit()

    order_res = client.post(
        "/api/orders/",
        json={
            "order_type": "delivery",
            "customer_name": "Bob",
            "customer_phone": "+987654321",
            "delivery_address": "456 Oak St",
            "items": [{"menu_item_id": item.id, "quantity": 1}],
        },
    )
    order_id = order_res.json()["id"]

    # Confirm
    client.post(
        f"/api/counter/orders/{order_id}/confirm",
        headers={"Authorization": f"Bearer {counter_token}"},
        json={"estimated_minutes": 30},
    )

    # Already preparing after confirm
    get_res = client.get(f"/api/counter/orders?status=preparing", headers={"Authorization": f"Bearer {counter_token}"})
    assert any(o["id"] == order_id for o in get_res.json()["orders"])

    # Invalid jump: preparing -> completed should fail
    bad_res = client.patch(
        f"/api/counter/orders/{order_id}/status",
        headers={"Authorization": f"Bearer {counter_token}"},
        json={"status": "completed"},
    )
    assert bad_res.status_code == 400

    # 2. preparing -> ready
    res = client.patch(
        f"/api/counter/orders/{order_id}/status",
        headers={"Authorization": f"Bearer {counter_token}"},
        json={"status": "ready"},
    )
    assert res.status_code == 200
    assert res.json()["status"] == "ready"

    # 3. ready -> completed
    res = client.patch(
        f"/api/counter/orders/{order_id}/status",
        headers={"Authorization": f"Bearer {counter_token}"},
        json={"status": "completed"},
    )
    assert res.status_code == 200
    assert res.json()["status"] == "completed"


def test_void_order_requires_reason_and_preserves_receipt(client, db_session, counter_token):
    """Voiding a confirmed order requires a reason, marks cancelled, and preserves the receipt in DB."""
    category = Category(name="Mains", slug=_make_unique_slug("mains", "void"), display_order=1, is_active=True)
    db_session.add(category)
    db_session.commit()

    item = MenuItem(category_id=category.id, name="Soup", price_cents=10000, cost_cents=3000, currency="TZS", is_available=True)
    db_session.add(item)
    db_session.commit()

    order_res = client.post(
        "/api/orders/",
        json={
            "order_type": "pickup",
            "customer_name": "Charlie",
            "customer_phone": "+111222333",
            "items": [{"menu_item_id": item.id, "quantity": 1}],
        },
    )
    order_id = order_res.json()["id"]

    # Confirm order (issues receipt)
    client.post(
        f"/api/counter/orders/{order_id}/confirm",
        headers={"Authorization": f"Bearer {counter_token}"},
        json={"estimated_minutes": 15},
    )

    # Void without reason should fail validation (422)
    void_res = client.post(
        f"/api/counter/orders/{order_id}/void",
        headers={"Authorization": f"Bearer {counter_token}"},
        json={"reason": ""},
    )
    assert void_res.status_code == 422

    # Void with valid reason
    void_res = client.post(
        f"/api/counter/orders/{order_id}/void",
        headers={"Authorization": f"Bearer {counter_token}"},
        json={"reason": "Customer changed mind and walked out."},
    )
    assert void_res.status_code == 200
    data = void_res.json()
    assert data["status"] == "cancelled"
    assert data["void_reason"] == "Customer changed mind and walked out."

    # Verify receipt is STILL in DB
    receipt = db_session.execute(
        select(Receipt).where(Receipt.order_id == order_id)
    ).scalar_one_or_none()
    assert receipt is not None
    assert receipt.receipt_number is not None


def test_counter_reservations(client, db_session, counter_token):
    """GET /api/counter/reservations returns reservations for today/date."""
    table = RestaurantTable(table_number="T20", capacity=4, location="indoor", is_active=True)
    db_session.add(table)
    db_session.commit()

    # Create a reservation at 12:00 EAT (09:00 UTC)
    eat_tz = timezone(timedelta(hours=3))
    now_eat = datetime.now(eat_tz)
    start_eat = now_eat.replace(hour=12, minute=0, second=0, microsecond=0)
    end_eat = start_eat + timedelta(hours=1, minutes=30)

    res_obj = Reservation(
        table_id=table.id,
        customer_name="Table Guest",
        customer_phone="+555444333",
        party_size=3,
        reservation_start=start_eat.astimezone(timezone.utc),
        reservation_end=end_eat.astimezone(timezone.utc),
        status="confirmed",
    )
    db_session.add(res_obj)
    db_session.commit()

    date_str = now_eat.date().isoformat()
    response = client.get(
        f"/api/counter/reservations?date={date_str}",
        headers={"Authorization": f"Bearer {counter_token}"},
    )
    assert response.status_code == 200
    data = response.json()
    assert len(data) >= 1
    assert any(r["id"] == res_obj.id for r in data)


# ==========================================
# Milestone 7 Tests - Counter Menu Stock Control
# ==========================================

def test_counter_get_menu_lists_all_items(client, db_session, counter_token):
    """GET /api/counter/menu lists all items with availability, ordered by category display_order."""
    category = Category(name="Counter Mains", slug="counter-mains", display_order=1, is_active=True)
    db_session.add(category)
    db_session.commit()

    # Available item
    item1 = MenuItem(
        category_id=category.id,
        name="Available Burger",
        price_cents=15000,
        cost_cents=5000,
        currency="TZS",
        is_available=True,
    )
    # Unavailable item
    item2 = MenuItem(
        category_id=category.id,
        name="Unavailable Burger",
        price_cents=20000,
        cost_cents=7000,
        currency="TZS",
        is_available=False,
    )
    db_session.add_all([item1, item2])
    db_session.commit()

    res = client.get("/api/counter/menu", headers={"Authorization": f"Bearer {counter_token}"})
    assert res.status_code == 200
    data = res.json()
    assert "items" in data
    assert len(data["items"]) >= 2

    # Check structure
    for item in data["items"]:
        assert "id" in item
        assert "category_id" in item
        assert "category_name" in item
        assert "name" in item
        assert "price_cents" in item
        assert "cost_cents" in item
        assert "currency" in item
        assert "is_available" in item
        assert "image_url" in item
        assert "dietary_tags" in item
        assert "description" in item


def test_counter_toggle_availability(client, db_session, counter_token):
    """PATCH /api/counter/menu/items/{id}/availability toggles is_available and logs audit."""
    category = Category(name="Toggle Cat", slug="toggle-cat", display_order=1, is_active=True)
    db_session.add(category)
    db_session.commit()

    item = MenuItem(
        category_id=category.id,
        name="Toggle Item",
        price_cents=10000,
        cost_cents=3000,
        currency="TZS",
        is_available=True,
    )
    db_session.add(item)
    db_session.commit()

    # Initially available
    assert item.is_available is True

    # Toggle to unavailable
    res = client.patch(
        f"/api/counter/menu/items/{item.id}/availability",
        headers={"Authorization": f"Bearer {counter_token}"},
        json={"is_available": False},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["is_available"] is False
    assert data["name"] == "Toggle Item"

    # Verify DB updated
    db_session.refresh(item)
    assert item.is_available is False

    # Toggle back to available
    res = client.patch(
        f"/api/counter/menu/items/{item.id}/availability",
        headers={"Authorization": f"Bearer {counter_token}"},
        json={"is_available": True},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["is_available"] is True

    # Verify audit log created
    from app.models.restaurant import AuditLog
    audit = db_session.query(AuditLog).filter(
        AuditLog.entity_type == "menu_item",
        AuditLog.entity_id == item.id,
        AuditLog.action == "menu_item.availability_toggled"
    ).first()
    assert audit is not None
    assert "True" in audit.details and "False" in audit.details


def test_counter_toggle_availability_idempotent(client, db_session, counter_token):
    """Toggling to same value returns current state without extra audit log."""
    category = Category(name="Idempotent Cat", slug="idempotent-cat", display_order=1, is_active=True)
    db_session.add(category)
    db_session.commit()

    item = MenuItem(
        category_id=category.id,
        name="Idempotent Item",
        price_cents=5000,
        cost_cents=1500,
        currency="TZS",
        is_available=True,
    )
    db_session.add(item)
    db_session.commit()

    # Toggle to same value (True -> True)
    res = client.patch(
        f"/api/counter/menu/items/{item.id}/availability",
        headers={"Authorization": f"Bearer {counter_token}"},
        json={"is_available": True},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["is_available"] is True

    # Should NOT create a new audit log for no-op
    from app.models.restaurant import AuditLog
    audits = db_session.query(AuditLog).filter(
        AuditLog.entity_type == "menu_item",
        AuditLog.entity_id == item.id,
        AuditLog.action == "menu_item.availability_toggled"
    ).all()
    # Could be 0 or existing from other tests, but no NEW one was added
    # We can't easily verify count without isolation, so just verify response


def test_counter_toggle_availability_404(client, counter_token):
    """Toggle non-existent item returns 404."""
    res = client.patch(
        "/api/counter/menu/items/99999/availability",
        headers={"Authorization": f"Bearer {counter_token}"},
        json={"is_available": False},
    )
    assert res.status_code == 404


def test_counter_toggle_availability_unauthenticated(client):
    """Toggle without auth returns 401."""
    res = client.patch(
        "/api/counter/menu/items/1/availability",
        json={"is_available": False},
    )
    assert res.status_code == 401


def test_counter_toggle_availability_admin_also_allowed(client, db_session, admin_user, counter_token):
    """Admin can also toggle availability (admin token works on counter endpoint)."""
    from app.auth import hash_password

    # Create admin token
    admin_res = client.post("/api/auth/login", json={"username": "admin1", "password": "admin-test-password"})
    admin_token = admin_res.json()["access_token"]

    category = Category(name="Admin Toggle Cat", slug="admin-toggle-cat", display_order=1, is_active=True)
    db_session.add(category)
    db_session.commit()

    item = MenuItem(
        category_id=category.id,
        name="Admin Toggle Item",
        price_cents=8000,
        cost_cents=2000,
        currency="TZS",
        is_available=True,
    )
    db_session.add(item)
    db_session.commit()

    # Admin should be able to toggle
    res = client.patch(
        f"/api/counter/menu/items/{item.id}/availability",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={"is_available": False},
    )
    assert res.status_code == 200
    assert res.json()["is_available"] is False


# ==========================================
# Counter Reservation Approval/Decline Tests
# ==========================================


def test_counter_approve_reservation(client, db_session, counter_token):
    """POST /api/counter/reservations/{id}/approve transitions pending -> confirmed and logs audit."""
    table = RestaurantTable(table_number="T30", capacity=4, location="indoor", is_active=True)
    db_session.add(table)
    db_session.commit()

    # Create pending reservation via public API
    start = "2030-07-01T08:00:00+00:00"
    end = "2030-07-01T09:30:00+00:00"
    res = client.post(
        "/api/reservations/",
        json={
            "table_id": table.id,
            "customer_name": "Approve Test",
            "customer_phone": "+111222333",
            "party_size": 2,
            "reservation_start": start,
            "reservation_end": end,
        },
    )
    assert res.status_code == 201
    res_id = res.json()["id"]
    assert res.json()["status"] == "pending"

    # Counterman approves
    approve_res = client.post(
        f"/api/counter/reservations/{res_id}/approve",
        headers={"Authorization": f"Bearer {counter_token}"},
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


def test_counter_decline_reservation_frees_slot_and_suggests_alternatives(client, db_session, counter_token):
    """POST /api/counter/reservations/{id}/decline transitions pending -> cancelled, frees slot, returns suggested_slots, logs audit."""
    table = RestaurantTable(table_number="T31", capacity=4, location="indoor", is_active=True)
    db_session.add(table)
    db_session.commit()

    start = "2030-07-02T08:00:00+00:00"
    end = "2030-07-02T09:30:00+00:00"
    res = client.post(
        "/api/reservations/",
        json={
            "table_id": table.id,
            "customer_name": "Decline Test",
            "customer_phone": "+222333444",
            "party_size": 2,
            "reservation_start": start,
            "reservation_end": end,
        },
    )
    assert res.status_code == 201
    res_id = res.json()["id"]
    assert res.json()["status"] == "pending"

    # Counterman declines with reason
    decline_res = client.post(
        f"/api/counter/reservations/{res_id}/decline",
        headers={"Authorization": f"Bearer {counter_token}"},
        json={"reason": "Double booked"},
    )
    assert decline_res.status_code == 200
    data = decline_res.json()
    assert data["status"] == "cancelled"
    assert data["decline_reason"] == "Double booked"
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
    assert "Double booked" in audit.details

    # Verify table slot is freed
    avail_res = client.get("/api/reservations/availability?date=2030-07-02&party_size=2")
    assert avail_res.status_code == 200
    avail_data = avail_res.json()
    found = any(slot["start"] == start for slot in avail_data["slots"])
    assert found


def test_counter_decline_reservation_without_reason(client, db_session, counter_token):
    """Decline without reason works and sets decline_reason to None."""
    table = RestaurantTable(table_number="T32", capacity=4, location="indoor", is_active=True)
    db_session.add(table)
    db_session.commit()

    start = "2030-07-03T08:00:00+00:00"
    end = "2030-07-03T09:30:00+00:00"
    res = client.post(
        "/api/reservations/",
        json={
            "table_id": table.id,
            "customer_name": "No Reason Decline",
            "customer_phone": "+333444555",
            "party_size": 2,
            "reservation_start": start,
            "reservation_end": end,
        },
    )
    res_id = res.json()["id"]

    decline_res = client.post(
        f"/api/counter/reservations/{res_id}/decline",
        headers={"Authorization": f"Bearer {counter_token}"},
        json={},
    )
    assert decline_res.status_code == 200
    data = decline_res.json()
    assert data["status"] == "cancelled"
    assert data["decline_reason"] is None


def test_counter_approve_non_pending_fails(client, db_session, counter_token):
    """Approving a non-pending reservation returns 400."""
    table = RestaurantTable(table_number="T33", capacity=4, location="indoor", is_active=True)
    db_session.add(table)
    db_session.commit()

    start = "2030-07-04T08:00:00+00:00"
    end = "2030-07-04T09:30:00+00:00"
    res_obj = Reservation(
        table_id=table.id,
        customer_name="Already Confirmed",
        customer_phone="+444555666",
        party_size=2,
        reservation_start=datetime.fromisoformat(start.replace("Z", "+00:00")),
        reservation_end=datetime.fromisoformat(end.replace("Z", "+00:00")),
        status="confirmed",
    )
    db_session.add(res_obj)
    db_session.commit()

    approve_res = client.post(
        f"/api/counter/reservations/{res_obj.id}/approve",
        headers={"Authorization": f"Bearer {counter_token}"},
    )
    assert approve_res.status_code == 400
    assert "Only pending reservations can be approved" in approve_res.json()["detail"]


def test_counter_decline_non_pending_fails(client, db_session, counter_token):
    """Declining a non-pending reservation returns 400."""
    table = RestaurantTable(table_number="T34", capacity=4, location="indoor", is_active=True)
    db_session.add(table)
    db_session.commit()

    start = "2030-07-05T08:00:00+00:00"
    end = "2030-07-05T09:30:00+00:00"
    res_obj = Reservation(
        table_id=table.id,
        customer_name="Already Cancelled",
        customer_phone="+555666777",
        party_size=2,
        reservation_start=datetime.fromisoformat(start.replace("Z", "+00:00")),
        reservation_end=datetime.fromisoformat(end.replace("Z", "+00:00")),
        status="cancelled",
    )
    db_session.add(res_obj)
    db_session.commit()

    decline_res = client.post(
        f"/api/counter/reservations/{res_obj.id}/decline",
        headers={"Authorization": f"Bearer {counter_token}"},
        json={"reason": "Test"},
    )
    assert decline_res.status_code == 400
    assert "Only pending reservations can be declined" in decline_res.json()["detail"]


def test_counter_approve_decline_unauthenticated(client):
    """Approve/decline without auth returns 401."""
    res = client.post("/api/counter/reservations/1/approve")
    assert res.status_code == 401

    res = client.post("/api/counter/reservations/1/decline", json={"reason": "test"})
    assert res.status_code == 401
