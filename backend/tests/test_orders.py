import pytest
from datetime import datetime, timedelta, timezone
from app.models.restaurant import RestaurantTable, Reservation, Category, MenuItem
from app.models.order import Order


def _make_unique_slug(base: str, test_name: str) -> str:
    """Generate a unique slug per test to avoid conflicts."""
    return f"{base}-{test_name}"


def test_pickup_order(client, db_session):
    # Create category and menu items with unique slug
    category = Category(name="Mains", slug=_make_unique_slug("mains", "pickup"), display_order=1, is_active=True)
    db_session.add(category)
    db_session.commit()

    item1 = MenuItem(category_id=category.id, name="Burger", price_cents=15000, currency="TZS", is_available=True)
    item2 = MenuItem(category_id=category.id, name="Fries", price_cents=5000, currency="TZS", is_available=True)
    db_session.add_all([item1, item2])
    db_session.commit()

    # Create pickup order
    response = client.post(
        "/api/orders/",
        json={
            "order_type": "pickup",
            "customer_name": "John Doe",
            "customer_phone": "+1234567890",
            "items": [
                {"menu_item_id": item1.id, "quantity": 2},
                {"menu_item_id": item2.id, "quantity": 1},
            ],
            "notes": "Extra ketchup",
        },
    )
    assert response.status_code == 201
    data = response.json()
    assert data["order_type"] == "pickup"
    assert data["status"] == "pending"
    assert data["customer_name"] == "John Doe"
    assert data["total_cents"] == 35000  # 2*15000 + 1*5000
    assert len(data["items"]) == 2
    # Verify server-side pricing
    for item in data["items"]:
        if item["menu_item_id"] == item1.id:
            assert item["unit_price_cents"] == 15000
            assert item["line_total_cents"] == 30000
            assert item["quantity"] == 2
        elif item["menu_item_id"] == item2.id:
            assert item["unit_price_cents"] == 5000
            assert item["line_total_cents"] == 5000
            assert item["quantity"] == 1


def test_delivery_order(client, db_session):
    # Create category and menu item with unique slug
    category = Category(name="Mains", slug=_make_unique_slug("mains", "delivery"), display_order=1, is_active=True)
    db_session.add(category)
    db_session.commit()

    item = MenuItem(category_id=category.id, name="Pizza", price_cents=20000, currency="TZS", is_available=True)
    db_session.add(item)
    db_session.commit()

    # Create delivery order with address
    response = client.post(
        "/api/orders/",
        json={
            "order_type": "delivery",
            "customer_name": "Jane Smith",
            "customer_phone": "+0987654321",
            "delivery_address": "123 Main St, City",
            "items": [
                {"menu_item_id": item.id, "quantity": 1},
            ],
        },
    )
    assert response.status_code == 201
    data = response.json()
    assert data["order_type"] == "delivery"
    assert data["delivery_address"] == "123 Main St, City"
    assert data["total_cents"] == 20000


def test_delivery_order_missing_address_rejected(client, db_session):
    category = Category(name="Mains", slug=_make_unique_slug("mains", "delivery-missing"), display_order=1, is_active=True)
    db_session.add(category)
    db_session.commit()

    item = MenuItem(category_id=category.id, name="Pizza", price_cents=20000, currency="TZS", is_available=True)
    db_session.add(item)
    db_session.commit()

    # Create delivery order WITHOUT address - should fail
    response = client.post(
        "/api/orders/",
        json={
            "order_type": "delivery",
            "customer_name": "Jane Smith",
            "customer_phone": "+0987654321",
            "items": [
                {"menu_item_id": item.id, "quantity": 1},
            ],
        },
    )
    assert response.status_code == 422  # Validation error
    assert "delivery_address" in response.json()["detail"][0]["msg"]


def test_reservation_preorder(client, db_session):
    # Create table, reservation, category, menu item with unique slugs
    table = RestaurantTable(table_number="T10", capacity=4, location="indoor", is_active=True)
    db_session.add(table)
    db_session.commit()

    start = "2030-06-20T08:00:00+00:00"
    end = "2030-06-20T09:30:00+00:00"
    response = client.post(
        "/api/reservations/",
        json={
            "table_id": table.id,
            "customer_name": "Preorder Customer",
            "customer_phone": "+1111111111",
            "party_size": 2,
            "reservation_start": start,
            "reservation_end": end,
        },
    )
    assert response.status_code == 201
    reservation_id = response.json()["id"]

    category = Category(name="Starters", slug=_make_unique_slug("starters", "preorder"), display_order=1, is_active=True)
    db_session.add(category)
    db_session.commit()

    item = MenuItem(category_id=category.id, name="Soup", price_cents=8000, currency="TZS", is_available=True)
    db_session.add(item)
    db_session.commit()

    # Create reservation pre-order
    response = client.post(
        "/api/orders/",
        json={
            "order_type": "reservation_preorder",
            "customer_name": "Preorder Customer",
            "customer_phone": "+1111111111",
            "reservation_id": reservation_id,
            "items": [
                {"menu_item_id": item.id, "quantity": 2},
            ],
        },
    )
    assert response.status_code == 201
    data = response.json()
    assert data["order_type"] == "reservation_preorder"
    assert data["reservation_id"] == reservation_id
    assert data["total_cents"] == 16000


def test_reservation_preorder_invalid_reservation_rejected(client, db_session):
    category = Category(name="Starters", slug=_make_unique_slug("starters", "invalid-res"), display_order=1, is_active=True)
    db_session.add(category)
    db_session.commit()

    item = MenuItem(category_id=category.id, name="Soup", price_cents=8000, currency="TZS", is_available=True)
    db_session.add(item)
    db_session.commit()

    # Create pre-order with non-existent reservation_id
    response = client.post(
        "/api/orders/",
        json={
            "order_type": "reservation_preorder",
            "customer_name": "Test",
            "customer_phone": "+1111111111",
            "reservation_id": 99999,  # Non-existent
            "items": [
                {"menu_item_id": item.id, "quantity": 1},
            ],
        },
    )
    assert response.status_code == 404


def test_reservation_preorder_cancelled_reservation_rejected(client, db_session):
    # Create table, reservation, then cancel it
    table = RestaurantTable(table_number="T11", capacity=4, location="indoor", is_active=True)
    db_session.add(table)
    db_session.commit()

    start = "2030-06-21T08:00:00+00:00"
    end = "2030-06-21T09:30:00+00:00"
    response = client.post(
        "/api/reservations/",
        json={
            "table_id": table.id,
            "customer_name": "Cancelled Customer",
            "customer_phone": "+2222222222",
            "party_size": 2,
            "reservation_start": start,
            "reservation_end": end,
        },
    )
    assert response.status_code == 201
    reservation_id = response.json()["id"]
    token = response.json()["access_token"]

    # Cancel the reservation
    response = client.patch(f"/api/reservations/{reservation_id}/cancel", headers={"X-Access-Token": token})
    assert response.status_code == 200
    assert response.json()["status"] == "cancelled"

    category = Category(name="Starters", slug=_make_unique_slug("starters", "cancelled-res"), display_order=1, is_active=True)
    db_session.add(category)
    db_session.commit()

    item = MenuItem(category_id=category.id, name="Soup", price_cents=8000, currency="TZS", is_available=True)
    db_session.add(item)
    db_session.commit()

    # Try to create pre-order for cancelled reservation - should fail
    response = client.post(
        "/api/orders/",
        json={
            "order_type": "reservation_preorder",
            "customer_name": "Cancelled Customer",
            "customer_phone": "+2222222222",
            "reservation_id": reservation_id,
            "items": [
                {"menu_item_id": item.id, "quantity": 1},
            ],
        },
    )
    assert response.status_code == 400
    assert "cancelled" in response.json()["detail"].lower()


def test_unavailable_item_rejected(client, db_session):
    category = Category(name="Drinks", slug=_make_unique_slug("drinks", "unavailable"), display_order=1, is_active=True)
    db_session.add(category)
    db_session.commit()

    item = MenuItem(category_id=category.id, name="Soda", price_cents=3000, currency="TZS", is_available=False)
    db_session.add(item)
    db_session.commit()

    # Try to order unavailable item
    response = client.post(
        "/api/orders/",
        json={
            "order_type": "pickup",
            "customer_name": "Test",
            "customer_phone": "+1234567890",
            "items": [
                {"menu_item_id": item.id, "quantity": 1},
            ],
        },
    )
    assert response.status_code == 400
    assert "not available" in response.json()["detail"].lower()


def test_server_side_total_calculation(client, db_session):
    """Verify total is calculated server-side, not trusting client."""
    category = Category(name="Mains", slug=_make_unique_slug("mains", "total-calc"), display_order=1, is_active=True)
    db_session.add(category)
    db_session.commit()

    # Item costs 10000 cents
    item = MenuItem(category_id=category.id, name="Steak", price_cents=10000, currency="TZS", is_available=True)
    db_session.add(item)
    db_session.commit()

    # Order 3 units = 30000 cents server-side
    response = client.post(
        "/api/orders/",
        json={
            "order_type": "pickup",
            "customer_name": "Test",
            "customer_phone": "+1234567890",
            "items": [
                {"menu_item_id": item.id, "quantity": 3},
            ],
        },
    )
    assert response.status_code == 201
    data = response.json()
    assert data["total_cents"] == 30000
    assert data["items"][0]["unit_price_cents"] == 10000
    assert data["items"][0]["line_total_cents"] == 30000


def test_order_cancellation(client, db_session):
    category = Category(name="Mains", slug=_make_unique_slug("mains", "cancel"), display_order=1, is_active=True)
    db_session.add(category)
    db_session.commit()

    item = MenuItem(category_id=category.id, name="Pasta", price_cents=12000, currency="TZS", is_available=True)
    db_session.add(item)
    db_session.commit()

    # Create order
    response = client.post(
        "/api/orders/",
        json={
            "order_type": "pickup",
            "customer_name": "Cancel Test",
            "customer_phone": "+1234567890",
            "items": [
                {"menu_item_id": item.id, "quantity": 1},
            ],
        },
    )
    assert response.status_code == 201
    order_id = response.json()["id"]
    token = response.json()["access_token"]

    # Cancel order
    response = client.patch(f"/api/orders/{order_id}/cancel", headers={"X-Access-Token": token})
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "cancelled"
    assert data["id"] == order_id

    # Verify order is cancelled when retrieved
    response = client.get(f"/api/orders/{order_id}", headers={"X-Access-Token": token})
    assert response.status_code == 200
    assert response.json()["status"] == "cancelled"


def test_get_order(client, db_session):
    category = Category(name="Mains", slug=_make_unique_slug("mains", "get"), display_order=1, is_active=True)
    db_session.add(category)
    db_session.commit()

    item = MenuItem(category_id=category.id, name="Salad", price_cents=7000, currency="TZS", is_available=True)
    db_session.add(item)
    db_session.commit()

    # Create order
    response = client.post(
        "/api/orders/",
        json={
            "order_type": "pickup",
            "customer_name": "Get Test",
            "customer_phone": "+1234567890",
            "items": [
                {"menu_item_id": item.id, "quantity": 2},
            ],
        },
    )
    assert response.status_code == 201
    order_id = response.json()["id"]
    token = response.json()["access_token"]

    # Get order
    response = client.get(f"/api/orders/{order_id}", headers={"X-Access-Token": token})
    assert response.status_code == 200
    data = response.json()
    assert data["id"] == order_id
    assert data["customer_name"] == "Get Test"
    assert data["total_cents"] == 14000
    assert len(data["items"]) == 1
    assert "estimated_minutes" in data
    assert "confirmed_at" in data
    assert "void_reason" in data
    assert data["estimated_minutes"] is None
    assert data["confirmed_at"] is None
    assert data["void_reason"] is None


def test_get_order_with_eta_and_confirmed_at(client, db_session):
    category = Category(name="Mains", slug=_make_unique_slug("mains", "get_eta"), display_order=1, is_active=True)
    db_session.add(category)
    db_session.commit()

    item = MenuItem(category_id=category.id, name="Soup", price_cents=5000, currency="TZS", is_available=True)
    db_session.add(item)
    db_session.commit()

    # Create order
    create_res = client.post(
        "/api/orders/",
        json={
            "order_type": "pickup",
            "customer_name": "ETA Test",
            "customer_phone": "+1234567890",
            "items": [{"menu_item_id": item.id, "quantity": 1}],
        },
    )
    assert create_res.status_code == 201
    order_id = create_res.json()["id"]
    token = create_res.json()["access_token"]

    # Directly simulate counter confirmation
    from app.models.order import Order
    from datetime import datetime, timezone
    order = db_session.get(Order, order_id)
    order.status = "confirmed"
    order.estimated_minutes = 25
    order.confirmed_at = datetime.now(timezone.utc)
    db_session.commit()

    # Customer fetches order
    res = client.get(f"/api/orders/{order_id}", headers={"X-Access-Token": token})
    assert res.status_code == 200
    order_data = res.json()
    assert order_data["status"] == "confirmed"
    assert order_data["estimated_minutes"] == 25
    assert order_data["confirmed_at"] is not None

# ---------- IDOR regression: per-order access_token ----------

def _make_order(client, db_session, tag):
    category = Category(name="Mains", slug=f"mains-idor-{tag}", display_order=1, is_active=True)
    db_session.add(category)
    db_session.commit()
    item = MenuItem(category_id=category.id, name=f"Dish {tag}", price_cents=1000, currency="TZS", is_available=True)
    db_session.add(item)
    db_session.commit()
    res = client.post(
        "/api/orders/",
        json={
            "order_type": "pickup",
            "customer_name": f"Guest {tag}",
            "customer_phone": "+1234567890",
            "items": [{"menu_item_id": item.id, "quantity": 1}],
        },
    )
    assert res.status_code == 201
    return res.json()["id"], res.json()["access_token"]


def test_order_create_returns_unique_access_token(client, db_session):
    _, t1 = _make_order(client, db_session, "tok1")
    _, t2 = _make_order(client, db_session, "tok2")
    assert len(t1) >= 32 and t1 != t2


def test_order_get_token_via_query_param(client, db_session):
    order_id, token = _make_order(client, db_session, "qp")
    assert client.get(f"/api/orders/{order_id}?token={token}").status_code == 200


def test_order_routes_missing_token_404(client, db_session):
    order_id, _ = _make_order(client, db_session, "missing")
    for res in (
        client.get(f"/api/orders/{order_id}"),
        client.patch(f"/api/orders/{order_id}/cancel"),
        client.post(f"/api/orders/{order_id}/feedback", json={"rating": 5, "comment": "x"}),
    ):
        assert res.status_code == 404
        assert res.json()["detail"] == "Order not found"
    assert db_session.get(Order, order_id).status == "pending"


def test_order_routes_wrong_token_404(client, db_session):
    order_id, _ = _make_order(client, db_session, "wrong")
    h = {"X-Access-Token": "not-the-token"}
    for res in (
        client.get(f"/api/orders/{order_id}", headers=h),
        client.patch(f"/api/orders/{order_id}/cancel", headers=h),
        client.post(f"/api/orders/{order_id}/feedback", json={"rating": 5, "comment": "x"}, headers=h),
    ):
        assert res.status_code == 404
    assert db_session.get(Order, order_id).status == "pending"


def test_order_token_cannot_access_other_order(client, db_session):
    a_id, a_tok = _make_order(client, db_session, "A")
    b_id, b_tok = _make_order(client, db_session, "B")
    h = {"X-Access-Token": a_tok}
    assert client.get(f"/api/orders/{b_id}", headers=h).status_code == 404
    assert client.patch(f"/api/orders/{b_id}/cancel", headers=h).status_code == 404
    assert client.post(f"/api/orders/{b_id}/feedback", json={"rating": 5, "comment": "x"}, headers=h).status_code == 404
    assert client.get(f"/api/orders/{a_id}", headers=h).status_code == 200
    # Nonexistent IDs are indistinguishable from wrong tokens
    assert client.get("/api/orders/999999", headers=h).status_code == 404
