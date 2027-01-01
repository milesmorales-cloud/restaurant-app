import secrets
from datetime import date, datetime, timezone
from typing import List

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    TypeDecorator,
)
from sqlalchemy.dialects.postgresql import ARRAY as PG_ARRAY
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class ArrayType(TypeDecorator):
    """Custom type that uses PostgreSQL ARRAY and SQLite JSON."""

    impl = Text
    cache_ok = True

    def load_dialect_impl(self, dialect):
        if dialect.name == "postgresql":
            return dialect.type_descriptor(PG_ARRAY(String(32)))
        return dialect.type_descriptor(Text)

    def process_bind_param(self, value: List[str] | None, dialect):
        if value is None:
            return None
        if dialect.name == "postgresql":
            return value
        import json
        return json.dumps(value)

    def process_result_value(self, value, dialect):
        if value is None:
            return []
        if dialect.name == "postgresql":
            return value
        import json
        return json.loads(value)


class Category(Base):
    __tablename__ = "categories"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    slug: Mapped[str] = mapped_column(String(80), unique=True, nullable=False)
    display_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    items: Mapped[list["MenuItem"]] = relationship(back_populates="category")


class MenuItem(Base):
    __tablename__ = "menu_items"
    __table_args__ = (
        CheckConstraint("price_cents >= 0", name="ck_price_non_negative"),
        CheckConstraint("cost_cents >= 0", name="ck_cost_non_negative"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    category_id: Mapped[int] = mapped_column(ForeignKey("categories.id"), nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    price_cents: Mapped[int] = mapped_column(Integer, nullable=False)
    cost_cents: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    currency: Mapped[str] = mapped_column(String(3), default="TZS", nullable=False)
    dietary_tags: Mapped[List[str]] = mapped_column(ArrayType, default=list, nullable=False)
    image_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    is_available: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    category: Mapped["Category"] = relationship(back_populates="items")


class RestaurantTable(Base):
    __tablename__ = "restaurant_tables"
    __table_args__ = (CheckConstraint("capacity > 0", name="ck_capacity_positive"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    table_number: Mapped[str] = mapped_column(String(20), unique=True, nullable=False)
    capacity: Mapped[int] = mapped_column(Integer, nullable=False)
    location: Mapped[str] = mapped_column(String(50), default="indoor", nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    reservations: Mapped[list["Reservation"]] = relationship(back_populates="table")


class Reservation(Base):
    __tablename__ = "reservations"
    __table_args__ = (
        CheckConstraint("party_size > 0", name="ck_party_size_positive"),
        CheckConstraint("reservation_end > reservation_start", name="ck_valid_time_window"),
        CheckConstraint("status IN ('pending', 'confirmed', 'cancelled', 'declined')", name="ck_reservation_status_valid"),
        Index("ix_reservations_table_start", "table_id", "reservation_start"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    table_id: Mapped[int] = mapped_column(ForeignKey("restaurant_tables.id"), nullable=False)
    access_token: Mapped[str] = mapped_column(
        String(64), nullable=False, default=lambda: secrets.token_urlsafe(32)
    )
    customer_name: Mapped[str] = mapped_column(String(120), nullable=False)
    customer_phone: Mapped[str] = mapped_column(String(30), nullable=False)
    customer_email: Mapped[str | None] = mapped_column(String(120), nullable=True)
    party_size: Mapped[int] = mapped_column(Integer, nullable=False)
    reservation_start: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    reservation_end: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="pending", nullable=False)
    special_requests: Mapped[str | None] = mapped_column(Text, nullable=True)
    decline_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    table: Mapped["RestaurantTable"] = relationship(back_populates="reservations")


class User(Base):
    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint("role IN ('admin', 'counterman')", name="ck_user_role_valid"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    username: Mapped[str] = mapped_column(String(60), unique=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(128), nullable=False)
    role: Mapped[str] = mapped_column(String(20), nullable=False)  # "admin" | "counterman"
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    token_version: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    recorded_expenses: Mapped[list["DailyExpense"]] = relationship(back_populates="recorded_by")
    confirmed_orders: Mapped[list["Order"]] = relationship("Order", back_populates="confirmed_by", foreign_keys="Order.confirmed_by_id")
    confirmed_receipts: Mapped[list["Receipt"]] = relationship("Receipt", back_populates="confirmed_by")
    audit_logs: Mapped[list["AuditLog"]] = relationship(back_populates="actor")


class DailyExpense(Base):
    __tablename__ = "daily_expenses"
    __table_args__ = (
        CheckConstraint("amount_cents >= 0", name="ck_expense_amount_non_negative"),
        Index("ix_daily_expenses_date", "expense_date"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    expense_date: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)  # Using DateTime for DATE
    category: Mapped[str] = mapped_column(String(60), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    amount_cents: Mapped[int] = mapped_column(Integer, nullable=False)
    recorded_by_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    recorded_by: Mapped["User"] = relationship(back_populates="recorded_expenses")


class Receipt(Base):
    __tablename__ = "receipts"
    __table_args__ = (
        CheckConstraint("total_cents >= 0", name="ck_receipt_total_non_negative"),
        CheckConstraint("total_cost_cents >= 0", name="ck_receipt_cost_non_negative"),
        Index("ix_receipts_issued_at", "issued_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    receipt_number: Mapped[str] = mapped_column(String(32), unique=True, nullable=False)
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id", ondelete="RESTRICT"), unique=True, nullable=False)
    confirmed_by_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False)
    total_cents: Mapped[int] = mapped_column(Integer, nullable=False)
    total_cost_cents: Mapped[int] = mapped_column(Integer, nullable=False)
    issued_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    confirmed_by: Mapped["User"] = relationship(back_populates="confirmed_receipts")


class ReceiptCounter(Base):
    __tablename__ = "receipt_counters"

    day_key: Mapped[date] = mapped_column(Date, primary_key=True)
    last_seq: Mapped[int] = mapped_column(Integer, nullable=False)


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    actor_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False)
    action: Mapped[str] = mapped_column(String(60), nullable=False)
    entity_type: Mapped[str] = mapped_column(String(40), nullable=False)
    entity_id: Mapped[int] = mapped_column(Integer, nullable=False)
    details: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    actor: Mapped["User"] = relationship(back_populates="audit_logs")