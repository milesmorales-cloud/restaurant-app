"""Public currency exchange rates router.

TZS (Tanzanian Shilling) remains the single source of truth in PostgreSQL,
orders, immutable receipts, and Admin P&L. This endpoint is strictly a
customer-facing display layer and requires no authentication.
"""

from __future__ import annotations

from fastapi import APIRouter

from app.services.currency_service import get_rates

router = APIRouter()


@router.get("/api/currency/rates", tags=["currency"])
async def get_currency_rates():
    """Return live TZS-based exchange rates for foreign-customer display.

    Response shape:
      {
        "base": "TZS",
        "rates": { "TZS": 1, "USD": ..., "EUR": ..., "GBP": ..., "KES": ..., "ZAR": ... },
        "updated_at": "<ISO-8601 UTC>",
        "source": "<string>",
        "is_fallback": <bool>
      }
    """
    return await get_rates()
