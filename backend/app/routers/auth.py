"""Authentication router."""
import logging

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth import (
    DUMMY_PASSWORD_HASH,
    create_access_token,
    get_current_user,
    verify_password,
)
from app.db import get_db
from app.models.restaurant import User
from app.schemas.auth import LoginRequest, LoginResponse, MeResponse
from app.services.login_rate_limit import client_ip, record_success, reserve_attempt

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/login", response_model=LoginResponse)
def login(credentials: LoginRequest, request: Request, db: Session = Depends(get_db)):
    ip_address = client_ip(request)
    attempt_id = reserve_attempt(db, ip_address, credentials.username)
    user = db.execute(
        select(User).where(User.username == credentials.username)
    ).scalar_one_or_none()
    password_ok = verify_password(
        credentials.password, user.password_hash if user else DUMMY_PASSWORD_HASH
    )
    if user is None or not password_ok:
        logger.warning("Failed login: ip=%s username=%r", ip_address, credentials.username)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
        )
    if not user.is_active:
        logger.warning("Login to inactive account: ip=%s username=%r", ip_address, user.username)
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is inactive",
        )
    record_success(db, attempt_id, ip_address, credentials.username)
    access_token = create_access_token(user)
    return LoginResponse(
        access_token=access_token,
        role=user.role,
        username=user.username,
    )


@router.get("/me", response_model=MeResponse)
def read_me(current_user: User = Depends(get_current_user)):
    return MeResponse(
        id=current_user.id,
        username=current_user.username,
        role=current_user.role,
        is_active=current_user.is_active,
    )


@router.post("/logout")
def logout(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Revoke every token issued to the current user, on all devices."""
    current_user.token_version += 1
    db.commit()
    return {"status": "logged_out"}
