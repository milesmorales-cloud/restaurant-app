"""Idempotent seed script for restaurant menu, items, tables, and staff users."""
import os
import sys

from sqlalchemy import select
from app.db import SessionLocal
from app.models.restaurant import Category as CategoryModel
from app.models.restaurant import MenuItem as MenuItemModel
from app.models.restaurant import RestaurantTable as RestaurantTableModel
from app.models.restaurant import User
from app.auth import hash_password

# Realistic cost basis ~35-45% of price_cents
COST_RATIO = 0.40


STAFF_ACCOUNTS = [
    {"username": "admin", "password_env": "SEED_ADMIN_PASSWORD", "role": "admin"},
    {"username": "counter", "password_env": "SEED_COUNTER_PASSWORD", "role": "counterman"},
]


def _build_missing_staff(db):
    """Return unsaved User rows for staff accounts that do not exist yet."""
    users = []
    for account in STAFF_ACCOUNTS:
        if db.execute(select(User).where(User.username == account["username"])).scalar_one_or_none():
            continue
        env_name = account["password_env"]
        password = os.environ.get(env_name)
        if not password:
            raise ValueError(
                f"{env_name} is not set. Export it to create the '{account['username']}' account."
            )
        try:
            password_hash = hash_password(password)
        except ValueError as exc:
            raise ValueError(f"{env_name} is invalid: {exc}") from None
        users.append(User(
            username=account["username"],
            password_hash=password_hash,
            role=account["role"],
            is_active=True,
        ))
    return users


def seed(db):
    # Validate staff passwords before writing anything, so a failure leaves no partial seed
    new_staff = _build_missing_staff(db)

    # Seed categories (idempotent)
    categories_data = [
        {"name": "Starters", "slug": "starters", "display_order": 1},
        {"name": "Mains", "slug": "mains", "display_order": 2},
        {"name": "Drinks", "slug": "drinks", "display_order": 3},
        {"name": "Desserts", "slug": "desserts", "display_order": 4},
    ]

    categories = {}
    for cat_data in categories_data:
        existing = db.execute(select(CategoryModel).where(CategoryModel.slug == cat_data["slug"])).scalar_one_or_none()
        if existing:
            categories[cat_data["slug"]] = existing
        else:
            cat = CategoryModel(**cat_data, is_active=True)
            db.add(cat)
            db.flush()
            categories[cat_data["slug"]] = cat

    starter = categories["starters"]
    main = categories["mains"]
    drinks = categories["drinks"]
    dessert = categories["desserts"]

    # Seed menu items (idempotent) with realistic cost_cents
    items_data = [
        # Starters
        {"category_id": starter.id, "name": "Grilled Halloumi & Mezze Platter", "description": "Grilled halloumi with hummus, olives, and warm pita", "price_cents": 2200000, "dietary_tags": ["vegetarian"]},
        {"category_id": starter.id, "name": "Spicy Lentil Soup", "description": "Red lentil soup with warm spices", "price_cents": 1200000, "dietary_tags": ["vegan", "vegetarian"]},
        {"category_id": starter.id, "name": "Fried Spring Rolls", "description": "Crispy vegetable spring rolls with dipping sauce", "price_cents": 1500000, "dietary_tags": ["vegetarian", "vegan"]},
        # Mains
        {"category_id": main.id, "name": "Tandoori Chicken", "description": "Char-grilled chicken with yogurt marinade and basmati rice", "price_cents": 3800000, "dietary_tags": ["dairy-free", "gluten-free"]},
        {"category_id": main.id, "name": "Lamb Tagine", "description": "Slow-cooked lamb with apricots and spices over couscous", "price_cents": 4200000, "dietary_tags": ["gluten-free"]},
        {"category_id": main.id, "name": "Mushroom Risotto", "description": "Creamy wild mushroom risotto with parmesan", "price_cents": 3200000, "dietary_tags": ["vegetarian", "gluten-free"]},
        {"category_id": main.id, "name": "Grilled Fish Fillet", "description": "Fresh snapper grilled with lemon and herbs", "price_cents": 4800000, "dietary_tags": ["gluten-free", "seafood"]},
        # Drinks
        {"category_id": drinks.id, "name": "Fresh Mint Lemonade", "description": "House-made lemonade with fresh mint", "price_cents": 800000, "dietary_tags": ["vegan", "vegetarian"]},
        {"category_id": drinks.id, "name": "Arabic Coffee", "description": "Traditional Arabic coffee with cardamom", "price_cents": 600000, "dietary_tags": ["vegan"]},
        {"category_id": drinks.id, "name": "Turkish Tea", "description": "Strong black tea with mint", "price_cents": 500000, "dietary_tags": ["vegan"]},
        # Desserts
        {"category_id": dessert.id, "name": "Baklava", "description": "Layered phyllo pastry with nuts and honey", "price_cents": 1200000, "dietary_tags": ["vegetarian", "gluten-free"]},
        {"category_id": dessert.id, "name": "Rice Pudding", "description": "Traditional rice pudding with rose water", "price_cents": 900000, "dietary_tags": ["vegan", "vegetarian", "gluten-free"]},
    ]

    for item_data in items_data:
        existing = db.execute(select(MenuItemModel).where(
            MenuItemModel.name == item_data["name"],
            MenuItemModel.category_id == item_data["category_id"]
        )).scalar_one_or_none()
        if not existing:
            db.add(MenuItemModel(**item_data, is_available=True, cost_cents=int(item_data["price_cents"] * COST_RATIO)))

    # Seed restaurant tables (idempotent)
    tables_data = [
        {"table_number": "T1", "capacity": 2, "location": "indoor"},
        {"table_number": "T2", "capacity": 2, "location": "indoor"},
        {"table_number": "T3", "capacity": 4, "location": "indoor"},
        {"table_number": "T4", "capacity": 4, "location": "patio"},
        {"table_number": "T5", "capacity": 6, "location": "indoor"},
        {"table_number": "T6", "capacity": 8, "location": "patio"},
    ]

    for table_data in tables_data:
        existing = db.execute(select(RestaurantTableModel).where(
            RestaurantTableModel.table_number == table_data["table_number"]
        )).scalar_one_or_none()
        if not existing:
            db.add(RestaurantTableModel(**table_data, is_active=True))

    # Seed staff users (idempotent)
    db.add_all(new_staff)

    db.commit()

    # Print summary
    print(f"Seeded {starter.name}, {main.name}, {drinks.name}, {dessert.name}")
    print(f"Seeded {len(items_data)} menu items")
    print(f"Seeded {len(tables_data)} restaurant tables")
    print(f"Seeded {len(new_staff)} new staff users")


if __name__ == "__main__":
    db = SessionLocal()
    try:
        seed(db)
    except ValueError as exc:
        sys.exit(f"Seed failed: {exc}")
    finally:
        db.close()
