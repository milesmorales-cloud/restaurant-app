import re
import logging
from fastapi import Request
from fastapi.testclient import TestClient

from app.main import app, request_id_ctx
from app.logging_config import JSONFormatter


def _boom(request: Request):
    raise RuntimeError("boom-traceback-secret")


@app.get("/__boom")
def _boom_route():
    raise RuntimeError("boom-traceback-secret")


def test_generated_request_id():
    client = TestClient(app)
    res = client.get("/health")
    assert "x-request-id" in res.headers
    assert re.fullmatch(r"[0-9a-f]{32}", res.headers["x-request-id"])


def test_valid_incoming_request_id_echoed():
    client = TestClient(app)
    res = client.get("/health", headers={"X-Request-ID": "abc-123._"})
    assert res.headers["x-request-id"] == "abc-123._"


def test_invalid_request_id_replaced():
    for bad in ["has space", "a" * 65, "evil\r\nX-Injected: y", "bad!"]:
        client = TestClient(app)
        res = client.get("/health", headers={"X-Request-ID": bad})
        assert res.headers["x-request-id"] != bad
        assert re.fullmatch(r"[0-9a-f]{32}", res.headers["x-request-id"])


def test_access_log_omits_secrets(caplog):
    client = TestClient(app)
    with caplog.at_level(logging.INFO):
        res = client.get(
            "/health?token=supersecret",
            headers={"Authorization": "Bearer secretjwt", "X-Access-Token": "secretaccess"},
        )
    assert res.status_code in (200, 503)
    text = "\n".join(r.getMessage() for r in caplog.records)
    # structured record present
    rec = next(r for r in caplog.records if r.getMessage() == "request completed")
    assert getattr(rec, "method", None) == "GET"
    assert getattr(rec, "path", None) == "/health"
    assert getattr(rec, "status_code", None) in (200, 503)
    assert isinstance(getattr(rec, "duration_ms", None), (int, float))
    assert getattr(rec, "request_id", None) == res.headers["x-request-id"]
    # secrets never logged
    full = caplog.text
    assert "supersecret" not in full
    assert "secretjwt" not in full
    assert "secretaccess" not in full
    assert "?token=" not in full


def test_unhandled_exception_returns_500(caplog):
    client = TestClient(app, raise_server_exceptions=False)
    with caplog.at_level(logging.ERROR):
        res = client.get("/__boom")
    assert res.status_code == 500
    body = res.json()
    assert body["detail"] == "Internal server error"
    assert body["request_id"] == res.headers["x-request-id"]
    assert "boom-traceback-secret" not in res.text
    assert "Traceback" not in res.text
    assert any("unhandled server error" in r.getMessage() for r in caplog.records)
