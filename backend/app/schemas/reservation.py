from pydantic import BaseModel, Field, ConfigDict
from typing import List, Optional
from datetime import datetime

class TableOut(BaseModel):
    id: int
    table_number: str
    capacity: int
    location: str
    is_active: bool

    model_config = ConfigDict(from_attributes=True)

class AvailabilityQuery(BaseModel):
    date: str = Field(..., description="YYYY-MM-DD format")
    party_size: int = Field(..., ge=1, le=20, description="Number of people")

class AvailableSlotOut(BaseModel):
    start: str  # ISO 8601 UTC
    end: str    # ISO 8601 UTC
    table_id: int
    table_number: str

    model_config = ConfigDict(from_attributes=True)

class ReservationCreate(BaseModel):
    table_id: int
    customer_name: str = Field(..., min_length=1, max_length=120)
    customer_phone: str = Field(..., min_length=1, max_length=30)
    customer_email: Optional[str] = Field(None, max_length=120)
    party_size: int = Field(..., ge=1, le=20)
    reservation_start: str  # ISO 8601 UTC
    reservation_end: str    # ISO 8601 UTC
    special_requests: Optional[str] = Field(None, max_length=1000)

class ReservationOut(BaseModel):
    id: int
    table_id: int
    table_number: str
    customer_name: str
    customer_phone: str
    customer_email: Optional[str]
    party_size: int
    reservation_start: str  # ISO 8601 UTC
    reservation_end: str    # ISO 8601 UTC
    status: str
    special_requests: Optional[str]
    decline_reason: Optional[str] = Field(None, max_length=1000)
    suggested_slots: List[AvailableSlotOut] = Field(default_factory=list)
    created_at: str  # ISO 8601 UTC

    model_config = ConfigDict(from_attributes=True)

class ReservationCreateOut(ReservationOut):
    """Returned only on creation; carries the guest's unguessable access token."""
    access_token: str


class ReservationStatusUpdate(BaseModel):
    status: str = Field(..., description="New status, e.g. 'cancelled'")

    model_config = ConfigDict(from_attributes=True)

class DeclineReservationRequest(BaseModel):
    reason: Optional[str] = Field(None, max_length=1000)

    model_config = ConfigDict(from_attributes=True)