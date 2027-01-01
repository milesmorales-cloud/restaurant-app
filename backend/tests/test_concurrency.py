import re
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from types import SimpleNamespace
from zoneinfo import ZoneInfo

import pytest
from fastapi import HTTPException
from sqlalchemy import create_engine, text, select
from sqlalchemy.orm import sessionmaker

from app.config import settings
from app.db import Base
import app.models  # noqa: F401
from app.models import (
    AuditLog,
    Category,
    MenuItem,
    Order,
    OrderItem,
    Receipt,
    RestaurantTable,
    Reservation,
    User,
)
from app.schemas.counter import (
    ConfirmOrderRequest,
    StatusUpdateRequest,
    VoidOrderRequest,
)
from app.services.counter_service import confirm_order, update_order_status, void_order
from app.services.order_service import cancel_order
from app.services.reservation_service import approve_reservation, cancel_reservation

pytestmark = pytest.mark.skipif(
    not settings.database_url.startswith("postgresql+"),
    reason="Concurrency tests require PostgreSQL",
)

EAT = ZoneInfo("Africa/Dar_es_Salaam")


def _call(session_factory, fn, *args):
    db = session_factory()
    try:
        result = fn(db, *args)
        return {"ok": True, "result": result}
    except Exception as exc:
        if isinstance(exc, HTTPException):
            return {"ok": False, "status_code": exc.status_code, "detail": exc.detail}
        return {"ok": False, "status_code": 500, "detail": f"{type(exc).__name__}: {exc}"}
    finally:
        db.close()


def _actor(ctx):
    return SimpleNamespace(id=ctx.user_id, username=ctx.username)


def _make_order(ctx, status="pending", total_cents=30000, quantity=3):
    with ctx.SessionLocal() as db:
        order = Order(
            order_type="pickup",
            status=status,
            customer_name="Conc Customer",
            customer_phone="+1234567890",
            total_cents=total_cents,
            currency="TZS",
        )
        db.add(order)
        db.flush()
        db.add(
            OrderItem(
                order_id=order.id,
                menu_item_id=ctx.item_id,
                quantity=quantity,
                unit_price_cents=10000,
                line_total_cents=10000 * quantity,
            )
        )
        db.commit()
        return order.id


def _make_reservation(ctx, start=None, end=None, table_id=None, party_size=2):
    with ctx.SessionLocal() as db:
        if table_id is None:
            table_id = ctx.table_id
        if start is None:
            start = datetime(2030, 6, 20, 8, 0, tzinfo=timezone.utc)
        if end is None:
            end = datetime(2030, 6, 20, 9, 30, tzinfo=timezone.utc)
        reservation = Reservation(
            table_id=table_id,
            customer_name="Conc Guest",
            customer_phone="+1234567890",
            party_size=party_size,
            reservation_start=start,
            reservation_end=end,
            status="pending",
        )
        db.add(reservation)
        db.commit()
        return reservation.id


@pytest.fixture(scope="session")
def pg_engine():
    schema = f"conc_test_{uuid.uuid4().hex[:16]}"
    admin_engine = create_engine(settings.database_url, isolation_level="AUTOCOMMIT")
    try:
        with admin_engine.connect() as conn:
            conn.execute(text(f'CREATE SCHEMA IF NOT EXISTS "{schema}"'))
    finally:
        admin_engine.dispose()

    engine = create_engine(
        settings.database_url,
        connect_args={"options": f"-csearch_path={schema}"},
        pool_size=10,
        max_overflow=10,
    )
    Base.metadata.create_all(bind=engine)
    with engine.begin() as conn:
        conn.execute(text("CREATE EXTENSION IF NOT EXISTS btree_gist"))
        conn.execute(
            text(
                """
                DO $$
                BEGIN
                    IF NOT EXISTS (
                        SELECT 1 FROM pg_constraint WHERE conname = 'uq_no_overlapping_reservations'
                    ) THEN
                        ALTER TABLE reservations ADD CONSTRAINT uq_no_overlapping_reservations
                        EXCLUDE USING gist (
                            table_id WITH =,
                            tstzrange(reservation_start, reservation_end) WITH &&
                        )
                        WHERE (status IN ('pending', 'confirmed'));
                    END IF;
                END $$;
                """
            )
        )

    yield engine

    engine.dispose()
    admin_engine = create_engine(settings.database_url, isolation_level="AUTOCOMMIT")
    try:
        with admin_engine.connect() as conn:
            conn.execute(text(f'DROP SCHEMA IF EXISTS "{schema}" CASCADE'))
    finally:
        admin_engine.dispose()


@pytest.fixture()
def ctx(pg_engine):
    SessionLocal = sessionmaker(bind=pg_engine, expire_on_commit=False)
    table_names = ", ".join(f'"{table.name}"' for table in Base.metadata.sorted_tables)
    with pg_engine.begin() as conn:
        conn.execute(text(f"TRUNCATE {table_names} RESTART IDENTITY CASCADE"))

    with SessionLocal() as db:
        user = User(
            username=f"conc_counter_{uuid.uuid4().hex[:8]}",
            password_hash="x",
            role="counterman",
            is_active=True,
        )
        db.add(user)
        db.flush()

        category = Category(
            name="Conc Category",
            slug=f"conc-cat-{uuid.uuid4().hex[:8]}",
            display_order=1,
            is_active=True,
        )
        db.add(category)
        db.flush()

        item = MenuItem(
            category_id=category.id,
            name="Conc Item",
            description="Concurrency test item",
            price_cents=10000,
            cost_cents=4000,
            currency="TZS",
            dietary_tags=[],
            is_available=True,
        )
        db.add(item)
        db.flush()

        table = RestaurantTable(
            table_number=f"CONC-T{uuid.uuid4().hex[:6]}",
            capacity=4,
            location="indoor",
            is_active=True,
        )
        db.add(table)
        db.commit()
        db.refresh(user)
        db.refresh(item)
        db.refresh(table)

        return SimpleNamespace(
            engine=pg_engine,
            SessionLocal=SessionLocal,
            user_id=user.id,
            username=user.username,
            item_id=item.id,
            table_id=table.id,
        )


def test_concurrent_confirm_same_order(ctx):
    order_id = _make_order(ctx)
    actor = _actor(ctx)

    with ThreadPoolExecutor(max_workers=2) as pool:
        futures = [
            pool.submit(
                _call,
                ctx.SessionLocal,
                confirm_order,
                order_id,
                ConfirmOrderRequest(estimated_minutes=20),
                actor,
            )
            for _ in range(2)
        ]
        results = [future.result() for future in futures]

    successes = [result for result in results if result["ok"]]
    failures = [result for result in results if not result["ok"]]

    assert len(successes) == 1
    assert len(failures) == 1
    assert failures[0]["status_code"] in (400, 409)
    assert all(result["status_code"] != 500 for result in failures)

    with ctx.SessionLocal() as db:
        receipts = db.execute(select(Receipt).where(Receipt.order_id == order_id)).scalars().all()
        order = db.get(Order, order_id)

    assert len(receipts) == 1
    assert order.status == "preparing"


def test_concurrent_confirm_five_distinct_orders(ctx):
    order_ids = [_make_order(ctx) for _ in range(5)]
    actor = _actor(ctx)

    with ThreadPoolExecutor(max_workers=5) as pool:
        futures = [
            pool.submit(
                _call,
                ctx.SessionLocal,
                confirm_order,
                order_id,
                ConfirmOrderRequest(estimated_minutes=15),
                actor,
            )
            for order_id in order_ids
        ]
        results = [future.result() for future in futures]

    assert all(result["ok"] for result in results), results

    numbers = [result["result"].receipt_number for result in results]
    assert len(set(numbers)) == 5
    assert all(re.fullmatch(r"RCP-\d{8}-\d{4}", number) for number in numbers)

    today_eat = datetime.now(EAT).strftime("%Y%m%d")
    assert all(number.startswith(f"RCP-{today_eat}-") for number in numbers)

    with ctx.SessionLocal() as db:
        receipts = db.execute(
            select(Receipt).where(Receipt.order_id.in_(order_ids))
        ).scalars().all()

    assert len(receipts) == 5
    assert len({receipt.receipt_number for receipt in receipts}) == 5
    assert {receipt.order_id for receipt in receipts} == set(order_ids)


def test_concurrent_void_vs_complete(ctx):
    order_id = _make_order(ctx, status="ready")
    actor = _actor(ctx)

    with ThreadPoolExecutor(max_workers=2) as pool:
        futures = [
            pool.submit(
                _call,
                ctx.SessionLocal,
                void_order,
                order_id,
                VoidOrderRequest(reason="test void"),
                actor,
            ),
            pool.submit(
                _call,
                ctx.SessionLocal,
                update_order_status,
                order_id,
                StatusUpdateRequest(status="completed"),
                actor,
            ),
        ]
        results = [future.result() for future in futures]

    successes = [result for result in results if result["ok"]]
    failures = [result for result in results if not result["ok"]]

    assert len(successes) == 1
    assert len(failures) == 1
    assert failures[0]["status_code"] in (400, 409)
    assert all(result["status_code"] != 500 for result in failures)

    with ctx.SessionLocal() as db:
        order = db.get(Order, order_id)
        audits = (
            db.execute(
                select(AuditLog).where(
                    AuditLog.entity_type == "order",
                    AuditLog.entity_id == order_id,
                )
            )
            .scalars()
            .all()
        )

    actions = [audit.action for audit in audits]
    if order.status == "cancelled":
        assert actions == ["order.voided"]
        assert order.void_reason == "test void"
    elif order.status == "completed":
        assert actions == ["order.completed"]
    else:
        pytest.fail(f"Unexpected final status: {order.status}")


def test_concurrent_cancel_vs_confirm(ctx):
    order_id = _make_order(ctx)
    actor = _actor(ctx)

    with ThreadPoolExecutor(max_workers=2) as pool:
        futures = [
            pool.submit(_call, ctx.SessionLocal, cancel_order, order_id),
            pool.submit(
                _call,
                ctx.SessionLocal,
                confirm_order,
                order_id,
                ConfirmOrderRequest(estimated_minutes=20),
                actor,
            ),
        ]
        results = [future.result() for future in futures]

    successes = [result for result in results if result["ok"]]
    failures = [result for result in results if not result["ok"]]

    assert len(successes) == 1
    assert len(failures) == 1
    assert failures[0]["status_code"] in (400, 409)
    assert all(result["status_code"] != 500 for result in failures)

    with ctx.SessionLocal() as db:
        order = db.get(Order, order_id)
        receipts = db.execute(select(Receipt).where(Receipt.order_id == order_id)).scalars().all()

    if order.status == "cancelled":
        assert len(receipts) == 0
    elif order.status == "preparing":
        assert len(receipts) == 1
    else:
        pytest.fail(f"Unexpected final status: {order.status}")


def test_concurrent_approve_vs_cancel_reservation(ctx):
    reservation_id = _make_reservation(ctx)
    actor = _actor(ctx)

    with ThreadPoolExecutor(max_workers=2) as pool:
        futures = [
            pool.submit(_call, ctx.SessionLocal, approve_reservation, reservation_id, actor),
            pool.submit(_call, ctx.SessionLocal, cancel_reservation, reservation_id),
        ]
        results = [future.result() for future in futures]

    successes = [result for result in results if result["ok"]]
    failures = [result for result in results if not result["ok"]]

    assert len(successes) == 1
    assert len(failures) == 1
    assert failures[0]["status_code"] in (400, 409)
    assert all(result["status_code"] != 500 for result in failures)

    with ctx.SessionLocal() as db:
        reservation = db.get(Reservation, reservation_id)
        audits = (
            db.execute(
                select(AuditLog).where(
                    AuditLog.entity_type == "reservation",
                    AuditLog.entity_id == reservation_id,
                )
            )
            .scalars()
            .all()
        )

    if reservation.status == "confirmed":
        assert [audit.action for audit in audits] == ["reservation.approved"]
    elif reservation.status == "cancelled":
        assert audits == []
    else:
        pytest.fail(f"Unexpected final status: {reservation.status}")


def test_cancel_reservation_missing_id_returns_false(ctx):
    with ctx.SessionLocal() as db:
        assert cancel_reservation(db, 2**31 - 1) is False