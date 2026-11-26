from typing import Optional
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import select

from app.config import settings
from app.db import get_db
from app.models.restaurant import Category, MenuItem
from app.schemas.menu import (
    CategoryOut,
    MenuItemOut,
    MenuItemCreate,
    MenuItemUpdate,
)
from app.services.menu_service import (
    list_active_categories_with_items,
    create_menu_item as create_menu_item_service,
    update_menu_item,
    get_category_by_slug,
)

router = APIRouter(prefix="/api/menu", tags=["menu"])


@router.get("/", response_model=dict)
def get_menu(
    category: Optional[str] = None,
    dietary_tag: Optional[str] = None,
    db: Session = Depends(get_db),
):
    """Get the full menu, optionally filtered by category slug and dietary tag."""
    result = list_active_categories_with_items(db, category_slug=category, dietary_tag=dietary_tag)
    return {"menu": result}


@router.get("/categories", response_model=dict)
def get_categories(db: Session = Depends(get_db)):
    """Get all active categories."""
    from app.models.restaurant import Category
    categories = db.execute(select(Category).where(Category.is_active == True)).scalars().all()
    return {"categories": [
        {"id": c.id, "name": c.name, "slug": c.slug}
        for c in categories
    ]}


@router.post("/items", response_model=MenuItemOut, status_code=201)
def create_menu_item_route(
    item: MenuItemCreate,
    db: Session = Depends(get_db),
):
    """Create a new menu item (admin only)."""
    return create_menu_item_service(db, item)


@router.patch("/items/{item_id}", response_model=MenuItemOut)
def update_menu_item_route(
    item_id: int,
    item_update: MenuItemUpdate,
    db: Session = Depends(get_db),
):
    """Update a menu item (admin only)."""
    updated = update_menu_item(db, item_id, item_update)
    if updated is None:
        raise HTTPException(status_code=404, detail="Menu item not found")
    return updated