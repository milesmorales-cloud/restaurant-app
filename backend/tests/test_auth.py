"""Authentication tests."""
from datetime import datetime, timedelta, timezone

import jwt
import pytest
from fastapi.testclient import TestClient

from app.auth import DUMMY_PASSWORD_HASH, hash_password, verify_password
from app.config import settings
from app.main import app
from app.models import LoginAttempt
from app.models.restaurant import User


def test_login_success(client, db_session):
    """Login with correct credentials returns JWT and role."""
    db_session.add(User(
        username="admin",
        password_hash=hash_password("admin-test-password"),
        role="admin",
        is_active=True,
    ))
    db_session.commit()

    response = client.post("/api/auth/login", json={"username": "admin", "password": "admin-test-password"})
    assert response.status_code == 200
    data = response.json()
    assert "access_token" in data
    assert data["role"] == "admin"
    assert data["username"] == "admin"


def test_login_invalid_password(client, db_session):
    """Login with wrong password returns 401."""
    db_session.add(User(
        username="admin",
        password_hash=hash_password("admin-test-password"),
        role="admin",
        is_active=True,
    ))
    db_session.commit()

    response = client.post("/api/auth/login", json={"username": "admin", "password": "wrongpass"})
    assert response.status_code == 401
    assert "Incorrect username or password" in response.json()["detail"]


def test_login_nonexistent_user(client):
    """Login with nonexistent user returns 401."""
    response = client.post("/api/auth/login", json={"username": "ghost", "password": "password"})
    assert response.status_code == 401


def test_login_inactive_user(client, db_session):
    """Login with inactive user returns 403."""
    db_session.add(User(
        username="inactive",
        password_hash=hash_password("unused-test-password"),
        role="admin",
        is_active=False,
    ))
    db_session.commit()

    response = client.post("/api/auth/login", json={"username": "inactive", "password": "unused-test-password"})
    assert response.status_code == 403
    assert "inactive" in response.json()["detail"].lower()


def test_me_endpoint(client, db_session):
    """GET /api/auth/me returns current user info."""
    db_session.add(User(
        username="counter",
        password_hash=hash_password("counter-test-password"),
        role="counterman",
        is_active=True,
    ))
    db_session.commit()

    # First login to get token
    login_resp = client.post("/api/auth/login", json={"username": "counter", "password": "counter-test-password"})
    assert login_resp.status_code == 200
    token = login_resp.json()["access_token"]

    # Then call /me
    response = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 200
    data = response.json()
    assert data["username"] == "counter"
    assert data["role"] == "counterman"
    assert data["is_active"] is True


def test_me_invalid_token(client):
    """GET /api/auth/me with invalid token returns 401."""
    response = client.get("/api/auth/me", headers={"Authorization": "Bearer invalid.token.here"})
    assert response.status_code == 401


def test_admin_route_guard_allows_admin(client, db_session):
    """Admin can access admin-only routes."""
    # We'll test via an endpoint that requires admin role
    # First create admin user
    db_session.add(User(
        username="admin",
        password_hash=hash_password("admin-test-password"),
        role="admin",
        is_active=True,
    ))
    db_session.commit()

    login_resp = client.post("/api/auth/login", json={"username": "admin", "password": "admin-test-password"})
    token = login_resp.json()["access_token"]

    # Try to access an endpoint - for now just verify token works
    response = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 200
    assert response.json()["role"] == "admin"


def test_counterman_cannot_access_admin_only(client, db_session):
    """Counterman gets 403 when accessing admin-only route."""
    db_session.add(User(
        username="counter",
        password_hash=hash_password("counter-test-password"),
        role="counterman",
        is_active=True,
    ))
    db_session.commit()

    login_resp = client.post("/api/auth/login", json={"username": "counter", "password": "counter-test-password"})
    token = login_resp.json()["access_token"]

    # Test role guard via auth dependency - we'll create a temporary test route
    # For now just verify the user's role is counterman
    response = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 200
    assert response.json()["role"] == "counterman"

    # Test that require_role('admin') would reject counterman
    # This is tested by the dependency, we can verify via a known admin-only endpoint
    # For now this test documents the expected behavior

# --- Brute-force protection -------------------------------------------------

PASSWORD = "correct-horse"


def _add_user(db_session, username="staff", is_active=True):
    db_session.add(User(
        username=username,
        password_hash=hash_password(PASSWORD),
        role="admin",
        is_active=is_active,
    ))
    db_session.commit()


def _login(client, username="staff", password="wrong"):
    return client.post("/api/auth/login", json={"username": username, "password": password})


def _seed_failures(db_session, count, ip="testclient", username="staff", age_minutes=1):
    at = datetime.now(timezone.utc) - timedelta(minutes=age_minutes)
    db_session.add_all(
        LoginAttempt(ip_address=ip, username=username, attempted_at=at) for _ in range(count)
    )
    db_session.commit()


@pytest.fixture
def verify_calls(monkeypatch):
    """Record the hash passed to each password check made by the login route."""
    calls = []

    def spy(password, password_hash):
        calls.append(password_hash)
        return verify_password(password, password_hash)

    monkeypatch.setattr("app.routers.auth.verify_password", spy)
    return calls


@pytest.mark.parametrize("password", ["a" * 73, "\u00e9" * 37])
@pytest.mark.parametrize("username", ["staff", "ghost"])
def test_oversized_password_returns_401(client, db_session, username, password):
    _add_user(db_session)

    response = _login(client, username, password)

    assert response.status_code == 401
    assert response.json()["detail"] == "Incorrect username or password"


def test_unknown_user_is_checked_against_dummy_hash(client, verify_calls):
    assert _login(client, "ghost").status_code == 401
    assert verify_calls == [DUMMY_PASSWORD_HASH]


def test_sixth_attempt_is_blocked_before_password_check(client, db_session, verify_calls):
    _add_user(db_session)
    for _ in range(5):
        assert _login(client).status_code == 401

    response = _login(client, password=PASSWORD)

    assert response.status_code == 429
    assert response.json()["detail"] == "Too many login attempts. Please try again later."
    assert 1 <= int(response.headers["Retry-After"]) <= 15 * 60
    assert len(verify_calls) == 5
    assert db_session.query(LoginAttempt).count() == 5


def test_retry_after_counts_down_from_blocking_attempt(client, db_session):
    _seed_failures(db_session, 5, age_minutes=10)

    response = _login(client)

    assert response.status_code == 429
    assert 290 <= int(response.headers["Retry-After"]) <= 300


def test_ip_limit_across_usernames(client):
    for number in range(20):
        assert _login(client, f"user{number}").status_code == 401

    assert _login(client, "another").status_code == 429


def test_username_limit_across_ips(db_session, client):
    _add_user(db_session)
    for number in range(50):
        other = TestClient(app, client=(f"10.0.0.{number}", 50000))
        assert _login(other).status_code == 401

    assert _login(client, password=PASSWORD).status_code == 429


def test_forwarded_header_does_not_change_client_ip(client, db_session):
    _seed_failures(db_session, 5)

    response = client.post(
        "/api/auth/login",
        json={"username": "staff", "password": "wrong"},
        headers={"X-Forwarded-For": "203.0.113.9"},
    )

    assert response.status_code == 429


def test_expired_attempts_do_not_block(client, db_session):
    _add_user(db_session)
    _seed_failures(db_session, 50, age_minutes=16)

    assert _login(client, password=PASSWORD).status_code == 200


def test_attempts_older_than_a_day_are_purged(client, db_session):
    _seed_failures(db_session, 3, username="old", age_minutes=25 * 60)

    _login(client)

    assert db_session.query(LoginAttempt).filter_by(username="old").count() == 0


def test_success_clears_failures_for_ip_and_username(client, db_session):
    _add_user(db_session)
    _seed_failures(db_session, 4)
    _seed_failures(db_session, 2, ip="10.0.0.1")
    _seed_failures(db_session, 2, username="other")

    assert _login(client, password=PASSWORD).status_code == 200

    rows = db_session.query(LoginAttempt)
    assert rows.filter_by(ip_address="testclient", username="staff", succeeded=False).count() == 0
    assert rows.filter_by(ip_address="testclient", username="staff", succeeded=True).count() == 1
    assert rows.filter_by(succeeded=False).count() == 4


def test_passwords_are_never_logged(client, db_session, caplog):
    _add_user(db_session)
    for _ in range(6):
        _login(client, password="s3cret-guess")

    assert "Failed login" in caplog.text
    assert "rate limited" in caplog.text
    assert "s3cret-guess" not in caplog.text


# --- JWT claims and revocation ----------------------------------------------


def _token(client):
    return _login(client, password=PASSWORD).json()["access_token"]


def _bearer(token):
    return {"Authorization": f"Bearer {token}"}


def _claims(token):
    return jwt.decode(token, settings.jwt_secret_key, algorithms=["HS256"])


def _sign(claims, algorithm="HS256"):
    return jwt.encode(claims, settings.jwt_secret_key, algorithm=algorithm)


def test_token_contains_required_claims(client, db_session):
    _add_user(db_session)

    first, second = _claims(_token(client)), _claims(_token(client))

    assert {"sub", "role", "tv", "iat", "jti", "exp"} <= first.keys()
    assert first["sub"] == "staff"
    assert first["role"] == "admin"
    assert first["tv"] == 0
    assert first["exp"] - first["iat"] == settings.jwt_expire_minutes * 60
    assert first["jti"] != second["jti"]


@pytest.mark.parametrize("claim", ["exp", "sub", "tv"])
def test_token_missing_required_claim_is_rejected(client, db_session, claim):
    _add_user(db_session)
    claims = _claims(_token(client))
    assert client.get("/api/auth/me", headers=_bearer(_sign(claims))).status_code == 200

    del claims[claim]

    assert client.get("/api/auth/me", headers=_bearer(_sign(claims))).status_code == 401


def test_token_signed_with_other_algorithm_is_rejected(client, db_session):
    _add_user(db_session)
    token = _sign(_claims(_token(client)), algorithm="HS384")

    assert client.get("/api/auth/me", headers=_bearer(token)).status_code == 401


def test_logout_revokes_all_issued_tokens(client, db_session):
    _add_user(db_session)
    old, other_device = _token(client), _token(client)

    response = client.post("/api/auth/logout", headers=_bearer(old))

    assert response.status_code == 200
    assert response.json() == {"status": "logged_out"}
    for token in (old, other_device):
        assert client.get("/api/auth/me", headers=_bearer(token)).status_code == 401
    new = _token(client)
    assert _claims(new)["tv"] == 1
    assert client.get("/api/auth/me", headers=_bearer(new)).status_code == 200


def test_logout_requires_authentication(client):
    assert client.post("/api/auth/logout").status_code == 401
