import pytest
from app.models.restaurant import Category, MenuItem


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

    # Create item via POST
    response = client.post(
        "/api/menu/items",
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
        f"/api/menu/items/{item_id}",
        json={"price_cents": 12500, "is_available": True},
    )
    assert response.status_code == 200
    assert response.json()["price_cents"] == 12500
