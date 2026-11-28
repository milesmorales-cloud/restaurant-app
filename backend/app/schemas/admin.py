"""Pydantic schemas for Admin Controller & Financial Dashboard."""
from datetime import datetime, date
from typing import List, Optional
from pydantic import BaseModel, ConfigDict, Field


class AdminCategoryCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)
    slug: Optional[str] = Field(None, max_length=80)
    display_order: int = 0
    is_active: bool = True


class AdminCategoryUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=80)
    slug: Optional[str] = Field(None, max_length=80)
    display_order: Optional[int] = None
    is_active: Optional[bool] = None


class AdminCategoryOut(BaseModel):
    id: int
    name: str
    slug: str
    display_order: int
    is_active: bool

    model_config = ConfigDict(from_attributes=True)


class ImageUploadResponse(BaseModel):
    image_url: str
    filename: str


class AdminMenuItemCreate(BaseModel):
    category_id: int
    name: str = Field(..., min_length=1, max_length=120)
    description: Optional[str] = None
    price_cents: int = Field(..., ge=0)
    cost_cents: int = Field(0, ge=0)
    currency: str = Field("TZS", max_length=3)
    dietary_tags: List[str] = []
    image_url: Optional[str] = None
    is_available: bool = True


class AdminMenuItemUpdate(BaseModel):
    category_id: Optional[int] = None
    name: Optional[str] = Field(None, min_length=1, max_length=120)
    description: Optional[str] = None
    price_cents: Optional[int] = Field(None, ge=0)
    cost_cents: Optional[int] = Field(None, ge=0)
    currency: Optional[str] = Field(None, max_length=3)
    dietary_tags: Optional[List[str]] = None
    image_url: Optional[str] = None
    is_available: Optional[bool] = None


class AdminMenuItemOut(BaseModel):
    id: int
    category_id: int
    category_name: Optional[str] = None
    name: str
    description: Optional[str]
    price_cents: int
    cost_cents: int
    currency: str
    dietary_tags: List[str]
    image_url: Optional[str]
    is_available: bool
    created_at: str

    model_config = ConfigDict(from_attributes=True)


class FinanceSummaryOut(BaseModel):
    date: str
    gross_revenue_cents: int
    cogs_cents: int
    gross_profit_cents: int
    expenses_cents: int
    net_profit_cents: int
    receipt_count: int
    voided_count: int
    voided_amount_cents: int


class ExpenseCreate(BaseModel):
    category: str = Field(..., min_length=1, max_length=60)
    amount_cents: int = Field(..., gt=0)
    description: Optional[str] = None
    expense_date: Optional[str] = None  # YYYY-MM-DD, defaults to today EAT


class ExpenseOut(BaseModel):
    id: int
    expense_date: str
    category: str
    description: Optional[str]
    amount_cents: int
    recorded_by_id: int
    recorded_by_username: Optional[str] = None
    created_at: str

    model_config = ConfigDict(from_attributes=True)


class AdminReceiptOut(BaseModel):
    id: int
    receipt_number: str
    order_id: int
    order_status: str
    confirmed_by_id: int
    confirmed_by_username: str
    total_cents: int
    total_cost_cents: int
    void_reason: Optional[str] = None
    issued_at: str


class AdminAuditLogOut(BaseModel):
    id: int
    actor_id: int
    actor_username: str
    action: str
    entity_type: str
    entity_id: int
    details: Optional[str] = None
    created_at: str
