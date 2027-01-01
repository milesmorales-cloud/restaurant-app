"""Authentication module: JWT issuance/password verification and FastAPI dependencies."""
import datetime as dt
from typing import Callable
from uuid import uuid4

import bcrypt
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.db import get_db
from app.models.restaurant import User

MIN_PASSWORD_CHARS = 12
MAX_PASSWORD_BYTES = 72  # bcrypt ignores (4.x) or rejects (5.x) anything longer

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")

# Verified against when the username is unknown, so both cases cost one bcrypt
# check. Its cost factor (12) must match bcrypt.gensalt() in hash_password.
DUMMY_PASSWORD_HASH = "$2b$12$1nuDvzFmv57uqN.UyYD4teAK6fnBwy9SsLTA3yTz/hjhIOFIb96da"


def hash_password(password: str) -> str:
    """Return a bcrypt hash of *password*.

    Raises ValueError if it is shorter than 12 characters or longer than 72 UTF-8 bytes.
    """
    if len(password) < MIN_PASSWORD_CHARS:
        raise ValueError(f"Password must be at least {MIN_PASSWORD_CHARS} characters long.")
    encoded = password.encode("utf-8")
    if len(encoded) > MAX_PASSWORD_BYTES:
        raise ValueError(f"Password must be at most {MAX_PASSWORD_BYTES} bytes when UTF-8 encoded.")
    return bcrypt.hashpw(encoded, bcrypt.gensalt()).decode("utf-8")


def verify_password(plain_password: str, password_hash: str) -> bool:
    """Check *plain_password* against *password_hash*.

    Returns False where bcrypt raises ValueError, e.g. over 72 UTF-8 bytes.
    """
    try:
        return bcrypt.checkpw(plain_password.encode("utf-8"), password_hash.encode("utf-8"))
    except ValueError:
        return False


def create_access_token(user: User) -> str:
    """Create a JWT for *user* that expires after *jwt_expire_minutes*."""
    now = dt.datetime.now(dt.timezone.utc)
    claims = {
        "sub": user.username,
        "role": user.role,
        "tv": user.token_version,
        "iat": now,
        "jti": uuid4().hex,
        "exp": now + dt.timedelta(minutes=settings.jwt_expire_minutes),
    }
    return jwt.encode(claims, settings.jwt_secret_key, algorithm="HS256")


def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
) -> User:
    """Return the *User* associated with the bearer token, raising 401 otherwise."""
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(
            token,
            settings.jwt_secret_key,
            algorithms=["HS256"],
            options={"require": ["exp", "sub", "tv"]},
        )
    except jwt.PyJWTError:
        raise credentials_exception

    user = db.execute(select(User).where(User.username == payload["sub"])).scalar_one_or_none()
    if user is None or not user.is_active or payload["tv"] != user.token_version:
        raise credentials_exception
    return user


def require_role(*roles: str) -> Callable[[User], User]:
    """Return a dependency that requires *current_user.role* to be in *roles*."""

    def role_dependency(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role not in roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Required role: one of {', '.join(roles)}",
            )
        return current_user

    return role_dependency
