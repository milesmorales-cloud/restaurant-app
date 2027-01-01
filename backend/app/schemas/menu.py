from pydantic import BaseModel, EmailStr, Field, ConfigDict, field_validator
from typing import List, Optional
from app.schemas.common import validate_image_url, validate_dietary_tags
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
    price_cents: int = Field(..., ge=0, le=100_000_000)
    currency: str
    dietary_tags: List[str]
    image_url: Optional[str]
    is_available: bool

    model_config = ConfigDict(from_attributes=True)

class MenuItemCreate(BaseModel):
    image_url: Optional[str] = None
    dietary_tags: List[str] = []

    @field_validator("image_url")
    @classmethod
    def _validate_image_url(cls, v: Optional[str]) -> Optional[str]:
        return validate_image_url(v)

    @field_validator("dietary_tags")
    @classmethod
    def _validate_dietary_tags(cls, v: List[str]) -> List[str]:
        return validate_dietary_tags(v)

    category_id: int
    name: str
    description: Optional[str] = Field(None, max_length=1000)
    price_cents: int = Field(..., ge=0, le=100_000_000)
    currency: str = "TZS"
    is_available: bool = True

class MenuItemUpdate(BaseModel):
    image_url: Optional[str] = None
    dietary_tags: Optional[List[str]] = None

    @field_validator("image_url")
    @classmethod
    def _validate_image_url(cls, v: Optional[str]) -> Optional[str]:
        return validate_image_url(v)

    @field_validator("dietary_tags")
    @classmethod
    def _validate_dietary_tags(cls, v: Optional[List[str]]) -> Optional[List[str]]:
        return validate_dietary_tags(v)

    name: Optional[str] = None
    description: Optional[str] = Field(None, max_length=1000)
    price_cents: Optional[int] = Field(None, ge=0, le=100_000_000)
    is_available: Optional[bool] = None
