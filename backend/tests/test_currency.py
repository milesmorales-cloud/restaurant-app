import asyncio

import httpx
import pytest

from app.services.currency_service import (
    SUPPORTED_CURRENCIES,
    TTL_SECONDS,
    get_rates,
    reset_cache,
)


class _MockResponse:
    def __init__(self, json_data, status_code=200):
        self._json = json_data
        self.status_code = status_code

    def raise_for_status(self):
        if self.status_code >= 400:
            raise httpx.HTTPStatusError("boom", request=None, response=self)

    def json(self):
        return self._json


class _MockAsyncClient:
    def __init__(self, response=None, exc=None):
        self._response = response
        self._exc = exc
        self.calls = 0

    async def __aenter__(self):
        return self

    async def __aexit__(self, *args):
        return False

    async def get(self, url, **kwargs):
        self.calls += 1
        if self._exc is not None:
            raise self._exc
        return self._response


@pytest.fixture(autouse=True)
def clear_cache():
    reset_cache()
    yield
    reset_cache()


def _install_mock(monkeypatch, response=None, exc=None):
    client = _MockAsyncClient(response=response, exc=exc)
    monkeypatch.setattr(
        "app.services.currency_service.httpx.AsyncClient", lambda *a, **k: client
    )
    return client


def test_currency_rates_successful_fetch_and_shape(monkeypatch):
    client = _install_mock(
        monkeypatch,
        response=_MockResponse(
            {
                "tzs": {
                    "usd": 0.00038,
                    "eur": 0.00035,
                    "gbp": 0.00030,
                    "kes": 0.05,
                    "zar": 0.007,
                },
                "date": "2026-12-29",
            }
        ),
    )

    result = asyncio.run(get_rates())

    assert result["base"] == "TZS"
    assert result["is_fallback"] is False
    assert result["source"] == "currency-api (cdn.jsdelivr.net)"
    assert "updated_at" in result
    # TZS base is exactly 1.
    assert result["rates"]["TZS"] == 1
    for code in SUPPORTED_CURRENCIES:
        assert code in result["rates"]
    assert result["rates"]["USD"] == 0.00038
    assert client.calls == 1


def test_currency_cache_hit_second_call_does_not_refetch(monkeypatch):
    client = _install_mock(
        monkeypatch,
        response=_MockResponse(
            {"tzs": {"usd": 0.00038, "eur": 0.00035}, "date": "2026-12-29"}
        ),
    )

    first = asyncio.run(get_rates())
    second = asyncio.run(get_rates())

    # Same payload returned from cache (no upstream re-fetch within TTL).
    assert first == second
    assert client.calls == 1, "Upstream should only be fetched once within the 12h TTL"


def test_currency_graceful_fallback_when_upstream_fails(monkeypatch):
    _install_mock(monkeypatch, exc=httpx.ConnectError("network down"))

    result = asyncio.run(get_rates())

    assert result["is_fallback"] is True
    assert result["source"] == "static fallback"
    assert result["base"] == "TZS"
    assert result["rates"]["TZS"] == 1
    # All supported currencies present with static fallback values.
    for code in SUPPORTED_CURRENCIES:
        assert code in result["rates"]
        assert isinstance(result["rates"][code], (int, float))


def test_currency_ttl_constant_is_12_hours():
    assert TTL_SECONDS == 43200


def test_currency_rates_endpoint_shape(client, monkeypatch):
    _install_mock(
        monkeypatch,
        response=_MockResponse(
            {
                "tzs": {
                    "usd": 0.00038,
                    "eur": 0.00035,
                    "gbp": 0.00030,
                    "kes": 0.05,
                    "zar": 0.007,
                }
            }
        ),
    )
    reset_cache()

    resp = client.get("/api/currency/rates")

    assert resp.status_code == 200
    data = resp.json()
    assert data["base"] == "TZS"
    assert data["is_fallback"] is False
    assert data["source"] == "currency-api (cdn.jsdelivr.net)"
    assert data["rates"]["TZS"] == 1
    for code in SUPPORTED_CURRENCIES:
        assert code in data["rates"]
