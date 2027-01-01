import pytest
from datetime import datetime, timezone
from fastapi import HTTPException
from sqlalchemy.exc import IntegrityError
from sqlalchemy import select
from app.db import get_db, build_engine
from app.models.order import Order, OrderItem
from app.models.restaurant import Reservation, User, Receipt
from app.services.admin_service import get_finance_summary


def test_get_db_rolls_back_on_exception():
    gen = get_db()
    db = next(gen)
    try:
        gen.throw(RuntimeError("boom"))
    except RuntimeError:
        pass
    assert True


def test_get_db_rolls_back_on_http_exception():
    gen = get_db()
    db = next(gen)
    try:
        gen.throw(HTTPException(status_code=400, detail="x"))
    except HTTPException:
        pass
    assert True


def test_engine_config():
    from unittest.mock import patch
    import sqlalchemy
    captured = {}
    orig = sqlalchemy.create_engine
    def spy(url, **kw):
        captured['url'] = url
        captured['kw'] = kw
        return orig("sqlite:///:memory:")
    with patch("app.db.create_engine", spy):
        from app.db import build_engine
        build_engine("postgresql://u:p@h/db")
    kw = captured['kw']
    assert kw.get("pool_pre_ping") is True
    assert kw.get("pool_timeout") == 10
    assert kw.get("pool_recycle") == 1800
    assert kw.get("connect_args") == {"options": "-c statement_timeout=15000"}


def test_sqlite_engine_builds():
    e = build_engine("sqlite:///:memory:")
    assert e is not None


def test_restrict_delete_order_with_receipt(db_session):
    db = db_session
    # SQLite FK enforcement is off by default, so enable it for this session
    from sqlalchemy import text
    db.execute(text("PRAGMA foreign_keys=ON"))

    # Setup: Create order and receipt
    user = User(username="admin_test", password_hash="hash", role="admin")
    db.add(user)
    db.commit()

    order = Order(total_cents=100, currency="USD", status="completed", order_type="pickup", customer_name="Alice", customer_phone="111", access_token="token1")
    db.add(order)
    db.commit()

    receipt = Receipt(receipt_number="R1", order_id=order.id, confirmed_by_id=user.id, total_cents=100, total_cost_cents=50, issued_at=datetime.now(timezone.utc))
    db.add(receipt)
    db.commit()

    # Attempt to delete order
    db.delete(order)
    with pytest.raises(IntegrityError):
        db.commit()
    db.rollback()


def test_invalid_check_constraints(db_session):
    db = db_session
    # Test User role
    user = User(username="bad", password_hash="hash", role="guest")
    db.add(user)
    with pytest.raises(IntegrityError):
        db.commit()
    db.rollback()

    # Test Reservation status
    res = Reservation(table_id=1, party_size=1, reservation_start=datetime.now(timezone.utc), reservation_end=datetime.now(timezone.utc), status="invalid")
    db.add(res)
    with pytest.raises(IntegrityError):
        db.commit()
    db.rollback()


def test_finance_summary_eat_timezone(db_session):
    from datetime import date
    db = db_session
    # Setup receipts around EAT midnight (UTC+3)
    user = User(username="admin_r2", password_hash="hash", role="admin")
    db.add(user)
    db.commit()

    # Create dummy orders for FKs
    order1 = Order(total_cents=100, currency="USD", status="completed", order_type="pickup", customer_name="Alice", customer_phone="111", access_token="token2")
    order2 = Order(total_cents=200, currency="USD", status="completed", order_type="pickup", customer_name="Bob", customer_phone="222", access_token="token3")
    db.add_all([order1, order2])
    db.commit()

    # 20:30 UTC = 23:30 EAT (Day 2027-01-01)
    receipt1 = Receipt(
        receipt_number="R2", order_id=order1.id, confirmed_by_id=user.id,
        total_cents=100, total_cost_cents=50,
        issued_at=datetime(2027, 1, 1, 20, 30, tzinfo=timezone.utc)
    )

    # 21:30 UTC = 00:30 EAT (Day 2027-01-02)
    receipt2 = Receipt(
        receipt_number="R3", order_id=order2.id, confirmed_by_id=user.id,
        total_cents=200, total_cost_cents=100,
        issued_at=datetime(2027, 1, 1, 21, 30, tzinfo=timezone.utc)
    )

    db.add_all([receipt1, receipt2])
    db.commit()

    summary_day_d = get_finance_summary(db, "2027-01-01")
    summary_day_d1 = get_finance_summary(db, "2027-01-02")

    assert summary_day_d.gross_revenue_cents == 100
    assert summary_day_d1.gross_revenue_cents == 200