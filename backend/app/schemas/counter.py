"""Schemas for Counterman API."""
import datetime as dt
from typing import List, Optional
from pydantic import BaseModel, Field, ConfigDict, field_validator



class OrderItemOut(BaseModel):
    """Order item output schema."""
    id: int
    menu_item_id: int
    item_name: Optional[str] = None
    quantity: int
    unit_price_cents: int
    line_total_cents: int

    model_config = ConfigDict(from_attributes=True)


class CounterMenuItemOut(BaseModel):
    """Menu item output for counter stock control."""
    id: int
    category_id: int
    category_name: str
    name: str
    description: Optional[str] = None
    price_cents: int
    cost_cents: int
    currency: str
    dietary_tags: List[str] = []
    image_url: Optional[str] = None
    is_available: bool

    model_config = ConfigDict(from_attributes=True)


class CounterMenuItemsOut(BaseModel):
    """List of menu items with availability for counter."""
    items: List[CounterMenuItemOut]


class ToggleAvailabilityRequest(BaseModel):
    """Request to toggle menu item availability."""
    is_available: bool


class CounterOrderOut(BaseModel):
    """Order output schema for counter dashboard."""
    id: int
    order_type: str
    status: str
    customer_name: str
    customer_phone: str
    customer_email: Optional[str] = None
    delivery_address: Optional[str] = None
    reservation_id: Optional[int] = None
    total_cents: int
    currency: str = "TZS"
    notes: Optional[str] = None
    estimated_minutes: Optional[int] = Field(None, ge=1, le=240)
    confirmed_by_id: Optional[int] = None
    confirmed_at: Optional[str] = None
    void_reason: Optional[str] = Field(None, max_length=1000)
    created_at: str
    receipt_number: Optional[str] = None
    items: List[OrderItemOut] = Field(default_factory=list)

    model_config = ConfigDict(from_attributes=True)


class CounterOrderList(BaseModel):
    """List of orders for counter."""
    orders: List[CounterOrderOut]


class ConfirmOrderRequest(BaseModel):
    """Request to confirm a pending order."""
    estimated_minutes: int = Field(..., ge=1, le=240, description="Estimated preparation time in minutes")


class StatusUpdateRequest(BaseModel):
    """Request to update order kitchen status."""
    status: str = Field(..., description="New status: preparing | ready | completed")

    @field_validator("status")
    @classmethod
    def validate_status(cls, v: str) -> str:
        valid = {"preparing", "ready", "completed"}
        if v not in valid:
            raise ValueError(f"status must be one of {valid}")
        return v


class VoidOrderRequest(BaseModel):
    """Request to void an order."""
    reason: str = Field(..., min_length=1, max_length=1000, description="Reason for voiding the order")


class ReservationOut(BaseModel):
    """Reservation output for counter dashboard."""
    id: int
    table_id: int
    table_number: str
    customer_name: str
    customer_phone: str
    customer_email: Optional[str] = None
    party_size: int
    reservation_start: str
    reservation_end: str
    status: str
    special_requests: Optional[str] = None
    decline_reason: Optional[str] = Field(None, max_length=1000)
    suggested_slots: List["AvailableSlotOut"] = Field(default_factory=list)
    preorders: List[CounterOrderOut] = Field(default_factory=list)

    model_config = ConfigDict(from_attributes=True)


class AvailableSlotOut(BaseModel):
    """Available slot for suggested alternatives."""
    start: str
    end: str
    table_id: int
    table_number: str

    model_config = ConfigDict(from_attributes=True)


class DeclineReservationRequest(BaseModel):
    """Request to decline a reservation."""
    reason: Optional[str] = Field(None, max_length=1000)

    model_config = ConfigDict(from_attributes=True)


class ReservationsListRequest(BaseModel):
    """Query params for reservations list."""
    date: Optional[dt.date] = Field(default=None, description="Date in YYYY-MM-DD (defaults to today EAT)")




class CounterFeedbackOut(BaseModel):
    id: int
    order_id: int
    customer_name: str
    order_type: str
    item_names: List[str] = Field(default_factory=list)
    rating: int
    comment: str
    acknowledged_at: Optional[str] = None
    acknowledged_by: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)
