"""Password length bounds, seed env requirements, and the set_password CLI."""
import getpass

import pytest
from sqlalchemy import func, select

from app import set_password
from app.auth import create_access_token, hash_password, verify_password
from app.models.restaurant import Category, User
from app.seed import seed

ADMIN_PASSWORD = "admin-seed-password"
COUNTER_PASSWORD = "counter-seed-password"


@pytest.mark.parametrize("password", ["a" * 12, "a" * 72, "\u00e9" * 36])
def test_hash_password_accepts_bounds(password):
    assert verify_password(password, hash_password(password))


@pytest.mark.parametrize("password", ["", "a" * 11, "\u00e9" * 11])
def test_hash_password_rejects_short(password):
    with pytest.raises(ValueError, match="at least 12 characters"):
        hash_password(password)


@pytest.mark.parametrize("password", ["a" * 73, "\u00e9" * 37])
def test_hash_password_rejects_over_72_bytes(password):
    with pytest.raises(ValueError, match="at most 72 bytes"):
        hash_password(password)


@pytest.fixture
def seed_env(monkeypatch):
    monkeypatch.setenv("SEED_ADMIN_PASSWORD", ADMIN_PASSWORD)
    monkeypatch.setenv("SEED_COUNTER_PASSWORD", COUNTER_PASSWORD)


def _count(db, model):
    return db.execute(select(func.count()).select_from(model)).scalar_one()


def _user(db, username):
    return db.execute(select(User).where(User.username == username)).scalar_one()


@pytest.mark.parametrize("name", ["SEED_ADMIN_PASSWORD", "SEED_COUNTER_PASSWORD"])
@pytest.mark.parametrize("value", [None, "", "too-short"])
def test_seed_fails_without_valid_env_var(db_session, seed_env, monkeypatch, name, value):
    if value is None:
        monkeypatch.delenv(name)
    else:
        monkeypatch.setenv(name, value)

    with pytest.raises(ValueError, match=name):
        seed(db_session)

    assert _count(db_session, User) == 0
    assert _count(db_session, Category) == 0


def test_seed_uses_env_passwords_and_reruns_without_them(db_session, seed_env, monkeypatch):
    seed(db_session)
    assert verify_password(ADMIN_PASSWORD, _user(db_session, "admin").password_hash)
    assert verify_password(COUNTER_PASSWORD, _user(db_session, "counter").password_hash)

    monkeypatch.delenv("SEED_ADMIN_PASSWORD")
    monkeypatch.delenv("SEED_COUNTER_PASSWORD")
    seed(db_session)
    assert _count(db_session, User) == 2


@pytest.fixture
def staff_user(db_session, monkeypatch):
    monkeypatch.delenv("NEW_PASSWORD", raising=False)
    monkeypatch.setattr(set_password, "SessionLocal", lambda: db_session)
    db_session.add(User(
        username="rotate-me",
        password_hash=hash_password("original-password"),
        role="admin",
        is_active=True,
    ))
    db_session.commit()
    return "rotate-me"


def test_set_password_from_env(db_session, staff_user, monkeypatch, capsys):
    monkeypatch.setenv("NEW_PASSWORD", "replacement-password")
    set_password.main(["--username", staff_user])

    password_hash = _user(db_session, staff_user).password_hash
    assert verify_password("replacement-password", password_hash)
    assert not verify_password("original-password", password_hash)
    output = capsys.readouterr()
    assert "replacement-password" not in output.out + output.err


def test_set_password_revokes_issued_tokens(client, db_session, staff_user, monkeypatch):
    headers = {"Authorization": f"Bearer {create_access_token(_user(db_session, staff_user))}"}
    assert client.get("/api/auth/me", headers=headers).status_code == 200

    monkeypatch.setenv("NEW_PASSWORD", "replacement-password")
    set_password.main(["--username", staff_user])

    assert client.get("/api/auth/me", headers=headers).status_code == 401
    assert _user(db_session, staff_user).token_version == 1


def test_set_password_from_prompt(db_session, staff_user, monkeypatch):
    monkeypatch.setattr(getpass, "getpass", lambda prompt: "prompted-password")
    set_password.main(["--username", staff_user])
    assert verify_password("prompted-password", _user(db_session, staff_user).password_hash)


@pytest.mark.parametrize("answers, message", [
    (["first-password-x", "second-password-x"], "do not match"),
    (["short", "short"], "at least 12"),
])
def test_set_password_rejects_bad_input(db_session, staff_user, monkeypatch, answers, message):
    replies = iter(answers)
    monkeypatch.setattr(getpass, "getpass", lambda prompt: next(replies))
    with pytest.raises(SystemExit, match=message):
        set_password.main(["--username", staff_user])
    assert verify_password("original-password", _user(db_session, staff_user).password_hash)


def test_set_password_refuses_echoing_fallback(staff_user, monkeypatch):
    def no_terminal(prompt):
        import warnings
        warnings.warn("echo", getpass.GetPassWarning)
        return "echoed-password"

    monkeypatch.setattr(getpass, "getpass", no_terminal)
    with pytest.raises(SystemExit, match="NEW_PASSWORD"):
        set_password.main(["--username", staff_user])


def test_set_password_unknown_user(staff_user):
    with pytest.raises(SystemExit, match="no user named"):
        set_password.main(["--username", "ghost"])
