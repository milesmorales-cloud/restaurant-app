---
name: backend-api-db
description: FastAPI, SQLAlchemy, Alembic, and PostgreSQL engineering standards for menu and reservation APIs. Use when creating or editing backend models, migrations, endpoints, or tests.
paths:
  - "backend/**"
---

# Backend & Database Engineering Standards

## Architecture
- `app/models/`: SQLAlchemy 2.0 declarative models (`Category`, `MenuItem`, `RestaurantTable`, `Reservation`).
- `app/schemas/`: Pydantic v2 request/response schemas (explicit input validation, never expose raw ORM models).
- `app/services/`: Business logic (slot availability calculation, table assignment, overlap checks).
- `app/routers/`: Thin FastAPI route handlers delegating to services.

## Database & Concurrency Rules
- **Money:** Store `price_cents` (`INTEGER`, `CHECK (price_cents >= 0)`) and `currency` (`VARCHAR(3)`).
- **Time:** Store `reservation_start`, `reservation_end`, and `created_at` as `TIMESTAMPTZ` in UTC.
- **Double-Booking Prevention:**
  - Enable `btree_gist` in PostgreSQL and add an `EXCLUDE USING gist` constraint on `(table_id WITH =, tstzrange(reservation_start, reservation_end) WITH &&)` where `status IN ('pending', 'confirmed')`.
  - Also check availability inside a transaction (`SELECT ... FOR UPDATE` on candidate tables) so API errors return clean `409 Conflict` responses.

## Migrations, Testing & Ops
- Generate an Alembic migration for every schema change; never use `Base.metadata.create_all()` in production paths.
- Write focused `pytest` tests covering:
  - Overlapping vs. back-to-back reservations on the same table.
  - Cancelled reservations freeing up the time slot.
  - Party size exceeding table capacity.
- Load config via `pydantic-settings` from `.env`; restrict CORS to configured frontend origins; provide `GET /health` checking DB connectivity.
