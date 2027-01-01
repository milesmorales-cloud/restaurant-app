import pytest
from app.auth import hash_password
from app.models.restaurant import Category, MenuItem, User


def _auth_headers(client, db_session, role):
    username = f"menu_test_{role}"
    password = f"{role}-test-password"
    db_session.add(User(username=username, password_hash=hash_password(password), role=role, is_active=True))
    db_session.commit()
    res = client.post("/api/auth/login", json={"username": username, "password": password})
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_get_menu_empty(client, db_session):
    response = client.get("/api/menu/")
    assert response.status_code == 200
    data = response.json()
    assert "menu" in data
    assert isinstance(data["menu"], list)


def test_get_categories(client, db_session):
    cat = Category(name="Starters", slug="starters", display_order=1, is_active=True)
    db_session.add(cat)
    db_session.commit()

    response = client.get("/api/menu/categories")
    assert response.status_code == 200
    data = response.json()
    assert "categories" in data
    assert len(data["categories"]) >= 1


def test_menu_filtering_and_crud(client, db_session):
    cat = Category(name="Mains", slug="mains", display_order=2, is_active=True)
    db_session.add(cat)
    db_session.commit()
    headers = _auth_headers(client, db_session, "admin")

    # Create item via the admin API
    response = client.post(
        "/api/admin/menu/items",
        headers=headers,
        json={
            "category_id": cat.id,
            "name": "Vegan Burger",
            "description": "Plant-based patty with fries",
            "price_cents": 12000,
            "currency": "TZS",
            "dietary_tags": ["vegan"],
            "is_available": True,
        },
    )
    assert response.status_code == 201
    item_data = response.json()
    item_id = item_data["id"]

    # Test filtering by dietary_tag
    response = client.get("/api/menu/?dietary_tag=vegan")
    assert response.status_code == 200
    menu = response.json()["menu"]
    found = False
    for c in menu:
        for item in c["items"]:
            if item["id"] == item_id:
                found = True
    assert found

    # Test updating item
    response = client.patch(
        f"/api/admin/menu/items/{item_id}",
        headers=headers,
        json={"price_cents": 12500, "is_available": True},
    )
    assert response.status_code == 200
    assert response.json()["price_cents"] == 12500


@pytest.fixture
def menu_item(db_session):
    cat = Category(name="Guarded", slug="guarded", display_order=3, is_active=True)
    db_session.add(cat)
    db_session.commit()
    item = MenuItem(category_id=cat.id, name="Guarded Dish", price_cents=10000, currency="TZS", is_available=True)
    db_session.add(item)
    db_session.commit()
    return item


def _write_requests(prefix, item):
    return [
        ("POST", f"{prefix}/items", {"category_id": item.category_id, "name": "Intruder Dish", "price_cents": 1}),
        ("PATCH", f"{prefix}/items/{item.id}", {"price_cents": 1}),
    ]


def _assert_menu_unchanged(db_session, item):
    db_session.expire_all()
    assert db_session.get(MenuItem, item.id).price_cents == 10000
    assert db_session.query(MenuItem).filter(MenuItem.name == "Intruder Dish").count() == 0


def test_public_menu_write_routes_are_not_exposed(client, db_session, menu_item):
    for method, url, body in _write_requests("/api/menu", menu_item):
        response = client.request(method, url, json=body)
        assert response.status_code in (404, 405), f"{method} {url} returned {response.status_code}"
    _assert_menu_unchanged(db_session, menu_item)


@pytest.mark.parametrize("role, expected_status", [(None, 401), ("counterman", 403)])
def test_admin_menu_write_routes_reject_non_admins(client, db_session, menu_item, role, expected_status):
    headers = _auth_headers(client, db_session, role) if role else {}
    for method, url, body in _write_requests("/api/admin/menu", menu_item):
        response = client.request(method, url, json=body, headers=headers)
        assert response.status_code == expected_status, f"{method} {url} returned {response.status_code}"
    _assert_menu_unchanged(db_session, menu_item)
