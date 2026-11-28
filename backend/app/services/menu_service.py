from typing import List, Optional
from sqlalchemy.orm import Session
from sqlalchemy import or_, and_, cast, String
from app.models.restaurant import Category, MenuItem
from app.schemas.menu import CategoryOut, MenuItemOut, MenuItemCreate, MenuItemUpdate


def list_active_categories_with_items(
    db: Session,
    dietary_tag: Optional[str] = None,
    category_slug: Optional[str] = None,
) -> List[CategoryOut]:
    """List active categories with their menu items (including unavailable items in active categories),
    optionally filtered by dietary tag and/or category slug."""
    query = db.query(Category).filter(Category.is_active == True)

    if category_slug:
        query = query.filter(Category.slug == category_slug)

    categories = query.all()

    result = []
    for cat in categories:
        cat_query = db.query(MenuItem).filter(
            MenuItem.category_id == cat.id,
            # Include all items (available and unavailable) in active categories
            # is_available filter removed to show unavailable items
        )
        if dietary_tag:
            # Use JSON search for the dietary_tags array (works with both PG ARRAY and JSON text)
            cat_query = cat_query.filter(
                cast(MenuItem.dietary_tags, String).like(f'%"{dietary_tag}"%')
            )
        items = cat_query.all()
        # Build CategoryOut with items - we need to construct manually
        category_out = CategoryOut(
            id=cat.id,
            name=cat.name,
            slug=cat.slug,
            display_order=cat.display_order,
            is_active=cat.is_active,
        )
        # Add items as a simple list of dicts
        category_out_dict = category_out.model_dump()
        category_out_dict["items"] = [
            {
                "id": item.id,
                "name": item.name,
                "price_cents": item.price_cents,
                "currency": item.currency,
                "dietary_tags": item.dietary_tags,
                "is_available": item.is_available,
            }
            for item in items
        ]
        result.append(category_out_dict)

    return result


def get_category_by_slug(db: Session, slug: str) -> Optional[CategoryOut]:
    """Get a single active category by slug."""
    from app.models.restaurant import Category
    cat = db.query(Category).filter(Category.slug == slug, Category.is_active == True).first()
    if not cat:
        return None
    return CategoryOut(
        id=cat.id,
        name=cat.name,
        slug=cat.slug,
        display_order=cat.display_order,
        is_active=cat.is_active,
    )


def create_menu_item(db: Session, item: MenuItemCreate) -> MenuItemOut:
    """Create a new menu item."""
    from app.models.restaurant import MenuItem
    db_item = MenuItem(
        category_id=item.category_id,
        name=item.name,
        description=item.description,
        price_cents=item.price_cents,
        currency=item.currency,
        dietary_tags=item.dietary_tags,
        image_url=item.image_url,
        is_available=item.is_available,
    )
    db.add(db_item)
    db.commit()
    db.refresh(db_item)
    return MenuItemOut(
        id=db_item.id,
        category_id=db_item.category_id,
        name=db_item.name,
        description=db_item.description,
        price_cents=db_item.price_cents,
        currency=db_item.currency,
        dietary_tags=db_item.dietary_tags,
        image_url=db_item.image_url,
        is_available=db_item.is_available,
    )


def update_menu_item(db: Session, item_id: int, item_update: MenuItemUpdate) -> Optional[MenuItemOut]:
    """Update a menu item by ID."""
    from app.models.restaurant import MenuItem
    db_item = db.query(MenuItem).filter(MenuItem.id == item_id).first()
    if not db_item:
        return None
    if item_update.name is not None:
        db_item.name = item_update.name
    if item_update.description is not None:
        db_item.description = item_update.description
    if item_update.price_cents is not None:
        db_item.price_cents = item_update.price_cents
    if item_update.is_available is not None:
        db_item.is_available = item_update.is_available
    db.commit()
    db.refresh(db_item)
    return MenuItemOut(
        id=db_item.id,
        category_id=db_item.category_id,
        name=db_item.name,
        description=db_item.description,
        price_cents=db_item.price_cents,
        currency=db_item.currency,
        dietary_tags=db_item.dietary_tags,
        image_url=db_item.image_url,
        is_available=db_item.is_available,
    )


def delete_menu_item(db: Session, item_id: int) -> bool:
    """Soft-delete a menu item by setting is_available to False."""
    from app.models.restaurant import MenuItem
    db_item = db.query(MenuItem).filter(MenuItem.id == item_id).first()
    if not db_item:
        return False
    db_item.is_available = False
    db.commit()
    return True