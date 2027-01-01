import pytest
from datetime import datetime, timezone
from app.models.restaurant import User, Category, MenuItem, DailyExpense, Receipt
from app.models.order import Order, OrderItem
from app.auth import hash_password
from app.services.currency_service import reset_cache


@pytest.fixture
def admin_user(db_session):
    user = User(username="lc_admin", password_hash=hash_password("longpassword123"), role="admin", is_active=True)
    db_session.add(user); db_session.commit(); db_session.refresh(user); return user


@pytest.fixture
def admin_token(client, admin_user):
    return client.post("/api/auth/login", json={"username": "lc_admin", "password": "longpassword123"}).json()["access_token"]


@pytest.fixture
def counter_user(db_session):
    user = User(username="lc_counter", password_hash=hash_password("longpassword123"), role="counterman", is_active=True)
    db_session.add(user); db_session.commit(); db_session.refresh(user); return user


@pytest.fixture
def counter_token(client, counter_user):
    return client.post("/api/auth/login", json={"username": "lc_counter", "password": "longpassword123"}).json()["access_token"]


def _headers(tok): return {"Authorization": f"Bearer {tok}"}


def test_currency_upstream_failure_fallback(client, monkeypatch):
    reset_cache()
    import app.services.currency_service as cs
    class C:
        def __init__(self, *a, **k): pass
        async def __aenter__(self): return self
        async def __aexit__(self, *a): return False
        async def get(self, url, **k): raise TimeoutError("boom")
    monkeypatch.setattr("app.services.currency_service.httpx.AsyncClient", lambda *a, **k: C())
    resp = client.get("/api/currency/rates")
    assert resp.status_code == 200
    data = resp.json()
    assert data["is_fallback"] is True
    for code in ["TZS", "USD", "EUR", "GBP", "KES", "ZAR"]:
        assert code in data["rates"]


def test_currency_ttl_cache_hit(client, monkeypatch):
    reset_cache()
    calls = {"n": 0}
    class Resp:
        status_code = 200
        def raise_for_status(self): pass
        def json(self): return {"tzs": {"usd": 0.0004, "eur": 0.0003}}
    class C:
        def __init__(self, *a, **k): pass
        async def __aenter__(self): return self
        async def __aexit__(self, *a): return False
        async def get(self, url, **k):
            calls["n"] += 1
            return Resp()
    monkeypatch.setattr("app.services.currency_service.httpx.AsyncClient", lambda *a, **k: C())
    r1 = client.get("/api/currency/rates")
    r2 = client.get("/api/currency/rates")
    assert r1.status_code == 200 and r2.status_code == 200
    assert calls["n"] == 1
    assert r1.json()["rates"] == r2.json()["rates"]


def test_admin_delete_menu_item_referenced_409(client, admin_token, admin_user, db_session):
    headers = _headers(admin_token)
    cat = Category(name="LC Cat", slug="lc-cat", display_order=1, is_active=True)
    db_session.add(cat); db_session.commit()
    item = MenuItem(category_id=cat.id, name="LC Item", price_cents=10000, cost_cents=4000, currency="TZS", is_available=True)
    db_session.add(item); db_session.commit()
    order = Order(customer_name="X", customer_phone="+1", order_type="pickup", status="completed", total_cents=10000, currency="TZS", confirmed_by_id=admin_user.id)
    db_session.add(order); db_session.commit()
    db_session.add(OrderItem(order_id=order.id, menu_item_id=item.id, quantity=1, unit_price_cents=10000, line_total_cents=10000))
    db_session.commit()
    res = client.delete(f"/api/admin/menu/items/{item.id}", headers=headers)
    assert res.status_code == 409
    assert db_session.query(MenuItem).filter(MenuItem.id == item.id).first() is not None


def test_admin_expense_reduces_net_profit(client, admin_token, db_session):
    headers = _headers(admin_token)
    res = client.post("/api/admin/expenses", json={"category": "Gas", "amount_cents": 50000}, headers=headers)
    assert res.status_code == 201
    s = client.get("/api/admin/finance/summary", headers=headers).json()
    assert s["expenses_cents"] >= 50000
    assert s["net_profit_cents"] == s["gross_profit_cents"] - s["expenses_cents"]


def test_lifecycle_order_confirm_pnl_void(client, admin_token, counter_token, admin_user, db_session):
    headers_admin = _headers(admin_token)
    headers_counter = _headers(counter_token)
    # setup
    cat = Category(name="LC2 Cat", slug="lc2-cat", display_order=1, is_active=True)
    db_session.add(cat); db_session.commit()
    item = MenuItem(category_id=cat.id, name="LC2 Item", price_cents=15000, cost_cents=6000, currency="TZS", is_available=True)
    db_session.add(item); db_session.commit()
    # create guest order
    o = client.post("/api/orders/", json={"order_type": "pickup", "customer_name": "Guest", "customer_phone": "+1", "items": [{"menu_item_id": item.id, "quantity": 2}]})
    assert o.status_code == 201
    order_id = o.json()["id"]
    # baseline P&L
    base = client.get("/api/admin/finance/summary", headers=headers_admin).json()
    # confirm
    c = client.post(f"/api/counter/orders/{order_id}/confirm", json={"estimated_minutes": 10}, headers=headers_counter)
    assert c.status_code == 200
    assert c.json()["receipt_number"] is not None
    # receipt preserved
    r = db_session.query(Receipt).filter(Receipt.order_id == order_id).first()
    assert r is not None
    # P&L increased
    after = client.get("/api/admin/finance/summary", headers=headers_admin).json()
    assert after["gross_revenue_cents"] == base["gross_revenue_cents"] + 30000
    assert after["cogs_cents"] == base["cogs_cents"] + 12000
    assert after["net_profit_cents"] == base["net_profit_cents"] + 18000
    # void
    v = client.post(f"/api/counter/orders/{order_id}/void", json={"reason": "test void"}, headers=headers_counter)
    assert v.status_code == 200
    # receipt remains
    r2 = db_session.query(Receipt).filter(Receipt.order_id == order_id).first()
    assert r2 is not None
    # P&L deducted
    final = client.get("/api/admin/finance/summary", headers=headers_admin).json()
    assert final["gross_revenue_cents"] == base["gross_revenue_cents"]
    assert final["cogs_cents"] == base["cogs_cents"]
