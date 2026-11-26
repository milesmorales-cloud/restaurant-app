from pydantic import BaseModel, EmailStr, Field, ConfigDict
from typing import List, Optional
from datetime import datetime

class CategoryOut(BaseModel):
    id: int
    name: str
    slug: str
    display_order: int
    is_active: bool

    model_config = ConfigDict(from_attributes=True)

class MenuItemOut(BaseModel):
    id: int
    category_id: int
    name: str
    description: Optional[str]
    price_cents: int
    currency: str
    dietary_tags: List[str]
    image_url: Optional[str]
    is_available: bool

    model_config = ConfigDict(from_attributes=True)

class MenuItemCreate(BaseModel):
    category_id: int
    name: str
    description: Optional[str] = None
    price_cents: int
    currency: str = "TZS"
    dietary_tags: List[str] = []
    image_url: Optional[str] = None
    is_available: bool = True

class MenuItemUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    price_cents: Optional[int] = None
    is_available: Optional[bool] = None
