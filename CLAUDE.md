# Restaurant Menu & Reservation System

Portfolio-grade full-stack web app designed to scale into a real restaurant platform.

## Stack
- **Frontend:** Next.js (App Router, TypeScript, Tailwind CSS, [`glisse`](https://github.com/0kzh/glisse) for Liquid Glass UI primitives) in `frontend/`
- **Backend:** FastAPI + SQLAlchemy + Alembic in `backend/`
- **Database:** PostgreSQL 18 (via Docker Compose)

## Core Commands
```bash
# Start DB & backend
docker compose up -d

# Backend migrations & tests (run targeted tests first)
cd backend && alembic upgrade head
cd backend && pytest tests/test_reservations.py -v

# Frontend dev & checks
cd frontend && npm run dev
cd frontend && npm run lint && npm run build
```

## Token & Resource Rules (Strict)
1. **Never read or search ignored directories:** `node_modules/`, `.next/`, `.venv/`, `__pycache__/`, `dist/`, `build/`, `.git/`, or `alembic/versions/` (unless debugging a specific migration).
2. **Search before reading:** Use targeted `rg` or glob patterns to locate files/symbols before opening them. Read only relevant line ranges on large files.
3. **Minimal test & command output:** Run single-file or `-k` filtered tests during iteration. Only run full test suites at milestone completion.
4. **Terse responses:** Do not paste full file contents back into chat. Summarize changes in 2-4 short bullets plus verification results.
5. **One milestone at a time:** Complete and verify the current milestone before starting the next. Suggest `/clear` when switching between unrelated tasks or milestones.

## Architecture & Conventions
- **Prices:** Store as integer `price_cents` + `currency` (never floats).
- **Times:** Store all reservation timestamps in UTC (`TIMESTAMPTZ`); format to restaurant local time on the frontend.
- **No double-booking:** Enforce table/time-slot overlap protection in PostgreSQL and the service layer.
- **Frontend UI & Polish:**
  - Use `glisse` (`import { Button, Switch } from "glisse"`) selectively for floating controls, category bars, and interactive actions—keep dish cards and text high-contrast.
  - Run `/unslop` (from `heydamir/unslop`) after building key screens to remove generic AI styling.
- **Domain skills:** Load `.claude/skills/pro-ui-design/SKILL.md` for `frontend/**` and `.claude/skills/backend-api-db/SKILL.md` for `backend/**`.
