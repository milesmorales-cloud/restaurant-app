from pydantic import BaseModel, Field, ConfigDict, field_validator, model_validator
from typing import List, Optional
from datetime import datetime


class OrderItemIn(BaseModel):
    """Input schema for an order item."""
    menu_item_id: int = Field(..., gt=0)
    quantity: int = Field(..., ge=1, le=50)


class OrderCreate(BaseModel):
    """Input schema for creating an order."""
    order_type: str = Field(..., description="pickup | delivery | reservation_preorder")
    customer_name: str = Field(..., min_length=1, max_length=120)
    customer_phone: str = Field(..., min_length=1, max_length=30)
    customer_email: Optional[str] = Field(None, max_length=120)
    delivery_address: Optional[str] = Field(None, max_length=500)
    reservation_id: Optional[int] = None
    items: List[OrderItemIn] = Field(..., min_length=1, max_length=50)
    notes: Optional[str] = Field(None, max_length=1000)

    @field_validator("order_type")
    @classmethod
    def validate_order_type(cls, v: str) -> str:
        valid_types = {"pickup", "delivery", "reservation_preorder"}
        if v not in valid_types:
            raise ValueError(f"order_type must be one of {valid_types}")
        return v

    @model_validator(mode="after")
    def validate_conditional_fields(self) -> "OrderCreate":
        if self.order_type == "delivery" and not self.delivery_address:
            raise ValueError("delivery_address is required for delivery orders")
        if self.order_type == "reservation_preorder" and not self.reservation_id:
            raise ValueError("reservation_id is required for reservation_preorder orders")
        return self


class OrderItemOut(BaseModel):
    """Output schema for an order item."""
    id: int
    menu_item_id: int
    quantity: int
    unit_price_cents: int
    line_total_cents: int

    model_config = ConfigDict(from_attributes=True)


class OrderOut(BaseModel):
    """Output schema for an order."""
    id: int
    order_type: str
    status: str
    customer_name: str
    customer_phone: str
    customer_email: Optional[str]
    delivery_address: Optional[str]
    reservation_id: Optional[int]
    total_cents: int
    currency: str
    notes: Optional[str] = Field(None, max_length=1000)
    estimated_minutes: Optional[int] = Field(None, ge=1, le=240)
    confirmed_at: Optional[str] = None  # ISO 8601 UTC
    void_reason: Optional[str] = None
    created_at: str  # ISO 8601 UTC
    items: List[OrderItemOut]
    feedback: Optional["OrderFeedbackOut"] = None

    model_config = ConfigDict(from_attributes=True)

class OrderCreateOut(OrderOut):
    """Returned only on creation; carries the guest's unguessable access token."""
    access_token: str


class OrderFeedbackCreate(BaseModel):
    rating: int = Field(..., ge=1, le=5)
    comment: str = Field(..., min_length=1, max_length=1000)


class OrderFeedbackOut(BaseModel):
    id: int
    order_id: int
    rating: int
    comment: str
    acknowledged_by_id: Optional[int] = None
    acknowledged_at: Optional[str] = None
    created_at: str

    model_config = ConfigDict(from_attributes=True)
