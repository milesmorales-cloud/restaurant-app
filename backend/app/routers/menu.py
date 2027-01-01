from typing import Optional
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import select

from app.config import settings
from app.db import get_db
from app.models.restaurant import Category, MenuItem
from app.schemas.menu import (
    CategoryOut,
)
from app.services.menu_service import (
    list_active_categories_with_items,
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
