"""Regression tests for production hardening fixes."""
import io
from app.auth import hash_password
from app.db import get_db
from app.main import app
from app.config import Settings
import pytest
from fastapi.testclient import TestClient
from app.models.restaurant import User, Category, MenuItem, AuditLog, RestaurantTable, Reservation


def _login(client, username, password):
    res = client.post("/api/auth/login", json={"username": username, "password": password})
    assert res.status_code == 200
    return res.json()["access_token"]


def _make_admin(db_session):
    user = User(
        username="hardening_admin",
        password_hash=hash_password("hardening-admin-password"),
        role="admin",
        is_active=True,
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    return user


def test_health_error_does_not_leak_exception(client, db_session):
    """A DB failure returns a generic 503 without exposing internals."""
    broken = db_session.execute

    def broken_execute(*args, **kwargs):
        raise RuntimeError("secret-db-password-hunter2")

    db_session.execute = broken_execute
    try:
        res = client.get("/health")
    finally:
        db_session.execute = broken
    assert res.status_code == 503
    assert res.json()["detail"] == "Database unavailable"
    assert "secret-db-password-hunter2" not in res.text


def test_spoofed_content_type_rejected(client, db_session):
    admin = _make_admin(db_session)
    token = _login(client, "hardening_admin", "hardening-admin-password")
    headers = {"Authorization": f"Bearer {token}"}

    res = client.post(
        "/api/admin/upload-image",
        files={"file": ("fake.png", io.BytesIO(b"this is definitely not a PNG"), "image/png")},
        headers=headers,
    )
    assert res.status_code == 400


def test_oversized_upload_rejected(client, db_session):
    admin = _make_admin(db_session)
    token = _login(client, "hardening_admin", "hardening-admin-password")
    headers = {"Authorization": f"Bearer {token}"}

    payload = b"\x89PNG\r\n\x1a\n" + b"x" * (5 * 1024 * 1024 + 1)
    res = client.post(
        "/api/admin/upload-image",
        files={"file": ("big.png", io.BytesIO(payload), "image/png")},
        headers=headers,
    )
    assert res.status_code in (400, 413)


def test_valid_upload_writes_audit_log(client, db_session):
    admin = _make_admin(db_session)
    token = _login(client, "hardening_admin", "hardening-admin-password")
    headers = {"Authorization": f"Bearer {token}"}

    png = b"\x89PNG\r\n\x1a\n" + b"minimal-png-payload"
    res = client.post(
        "/api/admin/upload-image",
        files={"file": ("photo.png", io.BytesIO(png), "image/png")},
        headers=headers,
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["filename"].endswith(".png")
    assert body["image_url"].endswith(body["filename"])

    log = (
        db_session.query(AuditLog)
        .filter(AuditLog.action == "image.uploaded", AuditLog.actor_id == admin.id)
        .order_by(AuditLog.id.desc())
        .first()
    )
    assert log is not None
    assert log.entity_type == "menu_item_image"
    assert "bytes)" in log.details


def test_party_size_bounds(client, db_session):
    table = RestaurantTable(table_number="T-HARDEN", capacity=10, location="indoor", is_active=True)
    db_session.add(table)
    db_session.commit()

    for bad in (0, -1, 21):
        res = client.get(
            "/api/reservations/availability",
            params={"date": "2031-01-01", "party_size": bad},
        )
        assert res.status_code == 422


def test_order_quantity_bounds_and_image_url_validation(client, db_session):
    cat = Category(name="Hardening Cat", slug="hardening-cat", display_order=1, is_active=True)
    item = MenuItem(
        category_id=cat.id,
        name="Hardening Burger",
        price_cents=1000,
        cost_cents=500,
        currency="TZS",
        dietary_tags=[],
        image_url=None,
        is_available=True,
    )
    db_session.add(cat)
    db_session.commit()
    db_session.refresh(cat)
    item.category_id = cat.id
    db_session.add(item)
    db_session.commit()
    db_session.refresh(item)

    # Oversized quantity -> 422
    res = client.post(
        "/api/orders/",
        json={
            "order_type": "pickup",
            "customer_name": "Test Customer",
            "customer_phone": "+1234567890",
            "items": [{"menu_item_id": item.id, "quantity": 51}],
        },
    )
    assert res.status_code == 422

    # javascript: image_url -> 422 on admin menu item creation
    admin = _make_admin(db_session)
    token = _login(client, "hardening_admin", "hardening-admin-password")
    res = client.post(
        "/api/admin/menu/items",
        json={
            "category_id": cat.id,
            "name": "Bad Image Item",
            "price_cents": 100,
            "image_url": "javascript:alert(1)",
        },
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res.status_code == 422


def test_reservation_party_size_bounds(client, db_session):
    table = RestaurantTable(table_number="T-RSV-PARTY", capacity=10, location="indoor", is_active=True)
    db_session.add(table)
    db_session.commit()

    for bad in (0, 21):
        res = client.post(
            "/api/reservations/",
            json={
                "table_id": table.id,
                "customer_name": "Party Test",
                "customer_phone": "+15550000",
                "party_size": bad,
                "reservation_start": "2031-03-01T08:00:00+00:00",
                "reservation_end": "2031-03-01T09:30:00+00:00",
            },
        )
        assert res.status_code == 422


def test_image_content_type_mismatch_rejected(client, db_session):
    admin = _make_admin(db_session)
    token = _login(client, "hardening_admin", "hardening-admin-password")
    headers = {"Authorization": f"Bearer {token}"}

    png = b"\x89PNG\r\n\x1a\n" + b"payload"
    res = client.post(
        "/api/admin/upload-image",
        files={"file": ("mismatch.png", io.BytesIO(png), "image/jpeg")},
        headers=headers,
    )
    assert res.status_code == 400


def test_tables_endpoint_and_customer_email_persistence(client, db_session):
    table = RestaurantTable(table_number="T-EMAIL", capacity=4, location="indoor", is_active=True)
    db_session.add(table)
    db_session.commit()

    tables = client.get("/api/reservations/tables")
    assert tables.status_code == 200
    assert any(t["table_number"] == "T-EMAIL" for t in tables.json()["tables"])

    res = client.post(
        "/api/reservations/",
        json={
            "table_id": table.id,
            "customer_name": "Email Person",
            "customer_phone": "+15551234",
            "customer_email": "person@example.com",
            "party_size": 2,
            "reservation_start": "2031-02-01T08:00:00+00:00",
            "reservation_end": "2031-02-01T09:30:00+00:00",
        },
    )
    assert res.status_code == 201
    assert res.json()["customer_email"] == "person@example.com"

    saved = db_session.query(Reservation).filter(Reservation.id == res.json()["id"]).first()
    assert saved is not None
    assert saved.customer_email == "person@example.com"

def test_cors_rejects_star():
    with pytest.raises(ValueError):
        Settings(cors_origins="*", jwt_secret_key="a" * 32, database_url="x")


def test_cors_rejects_invalid_scheme():
    with pytest.raises(ValueError):
        Settings(cors_origins="ftp://example.com", jwt_secret_key="a" * 32, database_url="x")


def test_preflight_allowed_origin():
    client = TestClient(app)
    res = client.options(
        "/health",
        headers={
            "Origin": "http://localhost:3001",
            "Access-Control-Request-Method": "GET",
            "Access-Control-Request-Headers": "Authorization, Content-Type, X-Access-Token",
        },
    )
    assert res.status_code == 200
    assert res.headers.get("access-control-allow-origin") == "http://localhost:3001"
    assert "access-control-allow-credentials" not in res.headers or res.headers.get("access-control-allow-credentials") != "true"


def test_preflight_disallowed_origin():
    client = TestClient(app)
    res = client.options(
        "/health",
        headers={
            "Origin": "http://evil.example",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert "access-control-allow-origin" not in res.headers


def test_security_headers():
    client = TestClient(app)
    res = client.get("/health")
    assert res.headers["x-content-type-options"] == "nosniff"
    assert res.headers["x-frame-options"] == "DENY"
    assert res.headers["referrer-policy"] == "strict-origin-when-cross-origin"
    assert res.headers["permissions-policy"] == "camera=(), microphone=(), geolocation=()"


def test_cache_control_sensitive():
    client = TestClient(app)
    res = client.get("/api/orders/1")
    assert res.headers.get("cache-control") == "no-store"


def test_cache_control_not_forced_on_menu():
    client = TestClient(app)
    res = client.get("/api/menu/")
    # may be 200 or error due to db; header should not be no-store
    assert res.headers.get("cache-control") != "no-store"


def test_docs_gated():
    client = TestClient(app)
    assert client.get("/docs").status_code == 404
    assert client.get("/redoc").status_code == 404
    assert client.get("/openapi.json").status_code == 404
