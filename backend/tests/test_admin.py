"""Tests for Admin Controller API and Financial Reporting."""
import pytest
from datetime import datetime, timezone, timedelta
from app.models.restaurant import User, Category, MenuItem, DailyExpense, Receipt, AuditLog
from app.models.order import Order, OrderItem
from app.auth import hash_password


@pytest.fixture
def counter_user(db_session):
    user = User(
        username="counterman_adm_test",
        password_hash=hash_password("counter123"),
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
        username="admin_test_user",
        password_hash=hash_password("admin123"),
        role="admin",
        is_active=True,
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    return user


@pytest.fixture
def counter_token(client, counter_user):
    res = client.post("/api/auth/login", json={"username": "counterman_adm_test", "password": "counter123"})
    return res.json()["access_token"]


@pytest.fixture
def admin_token(client, admin_user):
    res = client.post("/api/auth/login", json={"username": "admin_test_user", "password": "admin123"})
    return res.json()["access_token"]


def test_admin_routes_unauthenticated_and_forbidden_for_counterman(client, counter_token):
    """Unauthenticated gets 401, counterman gets 403 on all admin routes."""
    admin_endpoints = [
        ("GET", "/api/admin/categories"),
        ("POST", "/api/admin/categories", {"name": "Test Cat"}),
        ("GET", "/api/admin/finance/summary"),
        ("GET", "/api/admin/expenses"),
        ("POST", "/api/admin/expenses", {"category": "Supplies", "amount_cents": 1000}),
        ("GET", "/api/admin/receipts"),
        ("GET", "/api/admin/audit-logs"),
    ]

    for item in admin_endpoints:
        method = item[0]
        url = item[1]
        body = item[2] if len(item) > 2 else None

        # 1. Unauthenticated -> 401
        if method == "GET":
            unauth_res = client.get(url)
        else:
            unauth_res = client.post(url, json=body)
        assert unauth_res.status_code == 401, f"Expected 401 for unauth on {url}, got {unauth_res.status_code}"

        # 2. Counterman -> 403
        headers = {"Authorization": f"Bearer {counter_token}"}
        if method == "GET":
            forbidden_res = client.get(url, headers=headers)
        else:
            forbidden_res = client.post(url, json=body, headers=headers)
        assert forbidden_res.status_code == 403, f"Expected 403 for counterman on {url}, got {forbidden_res.status_code}"


def test_category_and_menu_item_crud_with_audit_logs(client, admin_token):
    """Admin can create and patch categories and menu items, and updates are logged in AuditLog."""
    headers = {"Authorization": f"Bearer {admin_token}"}

    # 1. Create category
    res = client.post(
        "/api/admin/categories",
        json={"name": "Swahili Specials", "display_order": 1, "is_active": True},
        headers=headers,
    )
    assert res.status_code == 201
    cat = res.json()
    assert cat["name"] == "Swahili Specials"
    assert cat["slug"] == "swahili-specials"
    cat_id = cat["id"]

    # 2. Patch category
    res = client.patch(
        f"/api/admin/categories/{cat_id}",
        json={"name": "Coastal Swahili Specials", "display_order": 2},
        headers=headers,
    )
    assert res.status_code == 200
    assert res.json()["name"] == "Coastal Swahili Specials"
    assert res.json()["display_order"] == 2

    # 3. Create menu item
    res = client.post(
        "/api/admin/menu/items",
        json={
            "category_id": cat_id,
            "name": "Zanzibar Mix (Urojo)",
            "description": "Tangy mango and potato soup with fried bhajias",
            "price_cents": 1200000,
            "cost_cents": 450000,
            "currency": "TZS",
            "dietary_tags": ["vegetarian"],
            "is_available": True,
        },
        headers=headers,
    )
    assert res.status_code == 201
    item = res.json()
    item_id = item["id"]
    assert item["price_cents"] == 1200000
    assert item["cost_cents"] == 450000

    # 4. Patch menu item: price, cost, and availability
    res = client.patch(
        f"/api/admin/menu/items/{item_id}",
        json={
            "price_cents": 1400000,
            "cost_cents": 500000,
            "is_available": False,
        },
        headers=headers,
    )
    assert res.status_code == 200
    updated = res.json()
    assert updated["price_cents"] == 1400000
    assert updated["cost_cents"] == 500000
    assert updated["is_available"] is False

    # 5. Verify audit logs contain these actions
    audit_res = client.get("/api/admin/audit-logs", headers=headers)
    assert audit_res.status_code == 200
    logs = audit_res.json()
    actions = [l["action"] for l in logs]
    assert "category.created" in actions
    assert "category.updated" in actions
    assert "menu_item.created" in actions
    assert "menu_item.updated" in actions

    # Verify details on menu_item.updated
    update_log = next(l for l in logs if l["action"] == "menu_item.updated" and l["entity_id"] == item_id)
    assert "price_cents" in update_log["details"]
    assert "cost_cents" in update_log["details"]
    assert "is_available" in update_log["details"]


def test_daily_pnl_math_and_voided_exclusion(client, admin_token, admin_user, db_session):
    """P&L summary calculates: Gross Revenue - COGS - Expenses = Net Profit, excluding voided orders."""
    headers = {"Authorization": f"Bearer {admin_token}"}
    now_utc = datetime.now(timezone.utc)

    # Setup Category and Item
    cat = Category(name="P&L Food", slug="pnl-food", display_order=1, is_active=True)
    db_session.add(cat)
    db_session.commit()

    dish1 = MenuItem(
        category_id=cat.id,
        name="Samaki wa Kupaka",
        price_cents=2500000,
        cost_cents=1000000,
        currency="TZS",
        is_available=True,
    )
    dish2 = MenuItem(
        category_id=cat.id,
        name="Mshikaki Plate",
        price_cents=1500000,
        cost_cents=600000,
        currency="TZS",
        is_available=True,
    )
    db_session.add_all([dish1, dish2])
    db_session.commit()

    # Order 1 (Confirmed & Active) -> Revenue: 25,000, Cost: 10,000
    order1 = Order(
        customer_name="Baraka Juma",
        customer_phone="+255711000001",
        order_type="pickup",
        status="completed",
        total_cents=2500000,
        currency="TZS",
        confirmed_by_id=admin_user.id,
        confirmed_at=now_utc,
    )
    db_session.add(order1)
    db_session.commit()

    receipt1 = Receipt(
        receipt_number="RCP-TEST-0001",
        order_id=order1.id,
        confirmed_by_id=admin_user.id,
        total_cents=2500000,
        total_cost_cents=1000000,
        issued_at=now_utc,
    )
    db_session.add(receipt1)

    # Order 2 (Voided / Cancelled) -> Revenue: 15,000, Cost: 6,000
    order2 = Order(
        customer_name="Amina Salim",
        customer_phone="+255711000002",
        order_type="delivery",
        status="cancelled",
        total_cents=1500000,
        currency="TZS",
        confirmed_by_id=admin_user.id,
        confirmed_at=now_utc,
        void_reason="Customer cancelled due to rain delay",
    )
    db_session.add(order2)
    db_session.commit()

    receipt2 = Receipt(
        receipt_number="RCP-TEST-0002",
        order_id=order2.id,
        confirmed_by_id=admin_user.id,
        total_cents=1500000,
        total_cost_cents=600000,
        issued_at=now_utc,
    )
    db_session.add(receipt2)
    db_session.commit()

    # Add Daily Expense -> 7,000 TZS (700,000 cents)
    exp_res = client.post(
        "/api/admin/expenses",
        json={
            "category": "Cooking Gas",
            "amount_cents": 700000,
            "description": "Refill 15kg LPG cylinder",
        },
        headers=headers,
    )
    assert exp_res.status_code == 201
    expense_data = exp_res.json()
    assert expense_data["amount_cents"] == 700000
    expense_id = expense_data["id"]

    # Call Finance Summary
    res = client.get("/api/admin/finance/summary", headers=headers)
    assert res.status_code == 200
    summary = res.json()

    # Verify Counts and Voided stats
    assert summary["receipt_count"] == 1
    assert summary["voided_count"] == 1
    assert summary["voided_amount_cents"] == 1500000

    # Verify P&L Math
    assert summary["gross_revenue_cents"] == 2500000
    assert summary["cogs_cents"] == 1000000
    assert summary["gross_profit_cents"] == 1500000  # 25,000 - 10,000
    assert summary["expenses_cents"] == 700000
    assert summary["net_profit_cents"] == 800000  # 15,000 - 7,000 = 8,000

    # Test expense deletion updates P&L
    del_res = client.delete(f"/api/admin/expenses/{expense_id}", headers=headers)
    assert del_res.status_code == 200

    res_after = client.get("/api/admin/finance/summary", headers=headers)
    summary_after = res_after.json()
    assert summary_after["expenses_cents"] == 0
    assert summary_after["net_profit_cents"] == 1500000


def test_admin_receipts_and_audit_logs_retrieval(client, admin_token, admin_user, db_session):
    """Admin can fetch receipts with order status/void reason and audit logs."""
    headers = {"Authorization": f"Bearer {admin_token}"}
    now_utc = datetime.now(timezone.utc)

    order = Order(
        customer_name="Neema Joseph",
        customer_phone="+255711000003",
        order_type="pickup",
        status="cancelled",
        total_cents=1800000,
        currency="TZS",
        confirmed_by_id=admin_user.id,
        void_reason="Kitchen out of charcoal",
    )
    db_session.add(order)
    db_session.commit()

    receipt = Receipt(
        receipt_number="RCP-TEST-9999",
        order_id=order.id,
        confirmed_by_id=admin_user.id,
        total_cents=1800000,
        total_cost_cents=800000,
        issued_at=now_utc,
    )
    db_session.add(receipt)
    db_session.commit()

    # Query receipts
    receipts_res = client.get("/api/admin/receipts", headers=headers)
    assert receipts_res.status_code == 200
    receipts = receipts_res.json()
    assert len(receipts) >= 1

    rcp = next(r for r in receipts if r["receipt_number"] == "RCP-TEST-9999")
    assert rcp["order_status"] == "cancelled"
    assert rcp["confirmed_by_username"] == admin_user.username
    assert rcp["total_cents"] == 1800000
    assert rcp["total_cost_cents"] == 800000
    assert rcp["void_reason"] == "Kitchen out of charcoal"

    # Query audit logs
    logs_res = client.get("/api/admin/audit-logs?limit=10", headers=headers)
    assert logs_res.status_code == 200
    logs = logs_res.json()
    assert len(logs) <= 10
    for log in logs:
        assert "actor_username" in log
        assert "action" in log
        assert "created_at" in log
