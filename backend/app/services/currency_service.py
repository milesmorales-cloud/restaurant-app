"""Multi-currency exchange rate service.

TZS (Tanzanian Shilling) is the single source of truth stored in PostgreSQL.
This service is strictly a customer-facing display layer: it fetches live
TZS-based exchange rates from a free, keyless currency API and caches them in
memory for 12 hours so we never spam the upstream.

Primary source: currency-api (fawazahmed0/currency-api) via jsDelivr
  https://github.com/fawazahmed0/currency-api
  - No API key required
  - HTTPS + CORS enabled
  - 150+ currencies including TZS
  - No rate limits

Endpoint shape (TZS base): returns { tzs: { usd: 0.0004, ... }, date: "..." }
meaning 1 TZS = X of each target currency.
"""

from __future__ import annotations

import time
from datetime import datetime, timezone
from typing import Any

import httpx

# Free, keyless, CORS-enabled currency API supporting TZS (150+ currencies).
CURRENCY_API_URL = (
    "https://cdn.jsdelivr.net/gh/fawazahmed0/currency-api@1/latest/currencies/tzs.json"
)

CURRENCY_API_SOURCE = "currency-api (cdn.jsdelivr.net)"

# Safe static fallback rates (1 TZS = X foreign unit) used only when the
# upstream API is unreachable. Approximate, never stored or used for billing.
STATIC_FALLBACK_RATES: dict[str, float] = {
    "TZS": 1.0,
    "USD": 0.00038,
    "EUR": 0.00035,
    "GBP": 0.00030,
    "KES": 0.05,
    "ZAR": 0.007,
}

SUPPORTED_CURRENCIES: list[str] = ["TZS", "USD", "EUR", "GBP", "KES", "ZAR"]

# In-memory cache TTL: 12 hours (43200 seconds).
TTL_SECONDS = 43200

_cache: dict[str, Any] = {"payload": None, "fetched_at": 0.0}


def _is_cache_fresh() -> bool:
    payload = _cache["payload"]
    if payload is None:
        return False
    return (time.monotonic() - _cache["fetched_at"]) < TTL_SECONDS


def _normalise_rates(raw: dict[str, Any]) -> dict[str, float]:
    """currency-api returns lowercase keys (e.g. ``tzs.usd``). Normalise to
    uppercase ISO codes and coerce to float."""
    rates: dict[str, float] = {}
    for code, value in raw.items():
        key = str(code).upper()
        try:
            rates[key] = float(value)
        except (TypeError, ValueError):
            continue
    return rates


async def _fetch_upstream() -> tuple[dict[str, float], str, bool]:
    """Try the primary keyless API, then fall back to static rates.

    Returns ``(rates, source, is_fallback)`` where rates are keyed by uppercase
    currency code and express how many foreign units equal 1 TZS.
    """
    # --- Primary: currency-api (keyless) ---
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.get(CURRENCY_API_URL)
            response.raise_for_status()
            data = response.json()
        tzs_block = data.get("tzs", {}) if isinstance(data, dict) else {}
        rates = _normalise_rates(tzs_block)
        if rates:
            return rates, CURRENCY_API_SOURCE, False
    except Exception:
        pass

    # --- Safe static fallback (offline / upstream failure) ---
    return dict(STATIC_FALLBACK_RATES), "static fallback", True


async def get_rates() -> dict[str, Any]:
    """Return TZS-based exchange rates, using the in-memory cache when fresh.

    Shape:
      {
        "base": "TZS",
        "rates": { "TZS": 1, "USD": ..., "EUR": ..., "GBP": ..., "KES": ..., "ZAR": ... },
        "updated_at": "<ISO-8601 UTC>",
        "source": "<string>",
        "is_fallback": <bool>
      }
    """
    if _is_cache_fresh() and _cache["payload"] is not None:
        return dict(_cache["payload"])

    rates, source, is_fallback = await _fetch_upstream()

    payload: dict[str, Any] = {
        "base": "TZS",
        "rates": {code: rates.get(code, STATIC_FALLBACK_RATES[code]) for code in SUPPORTED_CURRENCIES},
        "updated_at": datetime.now(timezone.utc).isoformat(),
        "source": source,
        "is_fallback": is_fallback,
    }
    # TZS is the base: always exactly 1.
    payload["rates"]["TZS"] = 1.0

    _cache["payload"] = payload
    _cache["fetched_at"] = time.monotonic()
    return dict(payload)


def reset_cache() -> None:
    """Clear the in-memory cache (used by tests to force a fresh fetch)."""
    _cache["payload"] = None
    _cache["fetched_at"] = 0.0
