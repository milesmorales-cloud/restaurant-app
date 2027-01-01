# Saffron & Stone

> Contemporary Mediterranean dining in Dar es Salaam, Tanzania. A portfolio-grade, full-stack restaurant platform bridging customer hospitality, kitchen queue management, and anti-corruption financial audit trails.

---

## Overview

**Saffron & Stone** is engineered to operate a modern, high-volume restaurant. Beyond a public-facing menu and booking engine, the platform includes real-time kitchen order dispatch, table overlap protection, live ETA updates for guests, and an administrative control suite with real-time P&L reporting and audit logs.

---

## Tech Stack

- **Frontend:**
  - [Next.js 16](https://nextjs.org/) (App Router, Turbopack, TypeScript)
  - [Tailwind CSS v4](https://tailwindcss.com/)
  - [`glisse`](https://github.com/0kzh/glisse) for tactile Liquid Glass UI primitives
  - Context-driven persistent cart & real-time auto-polling client
- **Backend:**
  - [FastAPI](https://fastapi.tiangolo.com/) (Python 3.12+)
  - [SQLAlchemy 2.0](https://www.sqlalchemy.org/) & [Alembic](https://alembic.sqlalchemy.org/)
  - Pydantic v2 validation & JWT authentication with role-based access control (`admin`, `counterman`)
- **Database & Infrastructure:**
  - [PostgreSQL 18](https://www.postgresql.org/) via Docker
  - PostgreSQL `btree_gist` extension for exclusion constraints (zero double-bookings)
  - Strict integer-cent accounting (`price_cents`, `cost_cents`, `amount_cents` in `TZS`)

---

## Key Features

1. **Editorial Menu & Dietary Filtering**
   - Category-organized menu with high-contrast dish presentation.
   - Dietary tag filtering (`vegan`, `vegetarian`, `gluten-free`, `dairy-free`, `seafood`).
   - Sticky floating category navigation with tactile `glisse` primitives.

2. **Reservations with PostgreSQL Overlap Prevention**
   - Step-by-step guest booking workflow (party size, date, available time slots).
   - Database-level `EXCLUDE USING gist` constraint and service-layer validation enforcing a 90-minute dining window per table.
   - Immediate rejection of conflicting reservations with HTTP 409 and slot availability recalculation.

3. **Multi-Channel Fulfillment (Pickup, Delivery, Pre-order)**
   - **Pickup / Takeaway:** Prepared for counter collection.
   - **Delivery:** Captures validated delivery address and customer contact details.
   - **Reservation Pre-order:** Associates pre-ordered dishes with an existing confirmed table booking.
   - Server-side price calculation and database item availability enforcement.

4. **Live Customer Order Status & ETA Tracking**
   - Route `/orders/[id]` features automatic 5-second polling across active stages (`pending`, `confirmed`, `preparing`, `ready`).
   - Visual progress stepper: **Order Placed &rarr; Confirmed (ETA) &rarr; Preparing &rarr; Ready &rarr; Completed**.
   - Live kitchen wait time updates (`estimated_minutes`) reflected instantly without page refresh.
   - Clean void reason display if an order is cancelled.

5. **Counterman Kitchen Queue (`/counter`)**
   - Real-time queue for pending, active, and completed orders.
   - One-click confirmation with configurable prep ETA (`estimated_minutes`).
   - Stepwise kitchen status transitions: `confirmed` &rarr; `preparing` &rarr; `ready` &rarr; `completed`.
   - Immutable receipt generation on confirmation.
   - Order cancellation/voiding with mandatory reason logging.

6. **Admin Financial Dashboard & Anti-Corruption Audit Trail (`/admin`)**
   - **Daily P&L Analytics:** Real-time Gross Revenue, COGS (Cost of Goods Sold), Operating Expenses, and Net Profit.
   - **Void Reconciliation:** Voided orders are isolated from gross revenue calculations and highlighted for manager review.
   - **Immutable Receipts & Tamper-Evident Audit Log:** Every menu change, status advance, and void records actor ID, username, action type, entity ID, and timestamp.

---

## Quick-Start Commands

### 1. Database (Docker Compose)
Runs PostgreSQL 18 on host port `5433`:
```bash
docker compose up -d
```

### 2. Backend (FastAPI + Alembic)
```bash
cd backend

# Create & activate virtual environment (if not already set up)
python3 -m venv .venv
source .venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Run migrations
alembic upgrade head

# Seed menu, tables, and staff accounts (idempotent).
# Staff passwords are needed only while those accounts do not exist yet.
# Each `read` waits for you to type a password (hidden), then press Enter.
read -rsp "Admin password: " SEED_ADMIN_PASSWORD; echo
read -rsp "Counter password: " SEED_COUNTER_PASSWORD; echo
export SEED_ADMIN_PASSWORD SEED_COUNTER_PASSWORD
python -m app.seed
unset SEED_ADMIN_PASSWORD SEED_COUNTER_PASSWORD

# Start backend server on port 8000
uvicorn app.main:app --reload --port 8000
```
- API Documentation: `http://localhost:8000/docs`

### 3. Frontend (Next.js 16)
```bash
cd frontend

# Install dependencies
npm install

# Start development server on port 3001
npm run dev
```
- Customer Portal: `http://localhost:3001`
- Staff Login: `http://localhost:3001/staff/login`

---

## Staff Accounts

There are no default passwords. You choose them when seeding (see above).

| Role | Username | Password set by | Default Portal Route | Capabilities |
| :--- | :--- | :--- | :--- | :--- |
| **Administrator** | `admin` | `SEED_ADMIN_PASSWORD` | `/admin` | Daily P&L, expense logging, menu/COGS management, receipt review, full audit log |
| **Counterman** | `counter` | `SEED_COUNTER_PASSWORD` | `/counter` | Live order queue, ETA confirmation, kitchen status workflow, order voiding |

Passwords must be at least 12 characters and at most 72 UTF-8 bytes.

### Changing a password

```bash
cd backend
.venv/bin/python -m app.set_password --username admin
```

The command prompts twice without echoing. For non-interactive use, supply the password in the `NEW_PASSWORD` environment variable.

> **Existing databases:** re-running the seed does not change existing accounts. If yours was seeded with the earlier demo passwords, change both `admin` and `counter` with this command. Sessions already signed in stay valid until their token expires (`JWT_EXPIRE_MINUTES`).

> Note: A subtle "Staff Portal" link is also available in the site footer pointing to `/staff/login`.

---

## Test & Verification Suites

```bash
# Backend pytest suite (38+ tests)
cd backend && .venv/bin/pytest tests/ -v

# Frontend lint & production build
cd frontend && npm run lint && npm run build
```
