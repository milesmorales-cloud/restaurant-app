"""PostgreSQL-backed sliding-window rate limiting for login attempts."""
import logging
import math
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException, Request, status
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.config import settings
from app.models.login_attempt import LoginAttempt

logger = logging.getLogger(__name__)

RETENTION = timedelta(hours=24)


def client_ip(request: Request) -> str:
    """Return the peer address. Forwarded headers are deliberately not read here."""
    return request.client.host if request.client else "unknown"


def _lock_keys(db: Session, ip_address: str, username: str) -> None:
    """Serialize check-and-insert for this IP and username until the next commit.

    Every caller locks the IP first and the username second, so two requests
    cannot deadlock. Only PostgreSQL has advisory locks.
    """
    if db.get_bind().dialect.name != "postgresql":
        return
    for key in (f"login:ip:{ip_address}", f"login:user:{username}"):
        db.execute(select(func.pg_advisory_xact_lock(func.hashtextextended(key, 0))))


def _retry_after(db: Session, ip_address: str, username: str, now: datetime) -> tuple[int, list[str]]:
    """Return (seconds to wait, names of the limits hit); (0, []) if allowed."""
    window = timedelta(minutes=settings.login_rate_window_minutes)
    by_ip = LoginAttempt.ip_address == ip_address
    by_user = LoginAttempt.username == username
    limits = (
        ("ip_user", settings.login_max_attempts_ip_user, (by_ip, by_user)),
        ("ip", settings.login_max_attempts_ip, (by_ip,)),
        ("user", settings.login_max_attempts_user, (by_user,)),
    )
    wait, hit = 0, []
    for name, maximum, filters in limits:
        # The maximum-th newest failure: it exists only if the limit is reached,
        # and the block lifts when it leaves the window.
        blocking = db.execute(
            select(LoginAttempt.attempted_at)
            .where(*filters, LoginAttempt.succeeded.is_(False), LoginAttempt.attempted_at > now - window)
            .order_by(LoginAttempt.attempted_at.desc())
            .offset(maximum - 1)
            .limit(1)
        ).scalar_one_or_none()
        if blocking is None:
            continue
        if blocking.tzinfo is None:  # SQLite drops the timezone; values are UTC.
            blocking = blocking.replace(tzinfo=timezone.utc)
        wait = max(wait, math.ceil((blocking + window - now).total_seconds()), 1)
        hit.append(name)
    return wait, hit


def _purge_expired(db: Session, now: datetime) -> None:
    keep = max(RETENTION, timedelta(minutes=settings.login_rate_window_minutes))
    db.execute(
        delete(LoginAttempt)
        .where(LoginAttempt.attempted_at < now - keep)
        .execution_options(synchronize_session=False)
    )
    db.commit()


def reserve_attempt(db: Session, ip_address: str, username: str) -> int:
    """Raise 429 if over a limit; otherwise commit a failed attempt and return its id.

    The attempt counts as failed until record_success() says otherwise, so
    requests still verifying a password already count against the limit.
    """
    _purge_expired(db, datetime.now(timezone.utc))
    _lock_keys(db, ip_address, username)
    now = datetime.now(timezone.utc)
    wait, hit = _retry_after(db, ip_address, username, now)
    if hit:
        db.commit()  # releases the locks; blocked requests are not recorded
        logger.warning(
            "Login rate limited: ip=%s username=%r limit=%s", ip_address, username, ",".join(hit)
        )
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many login attempts. Please try again later.",
            headers={"Retry-After": str(wait)},
        )
    attempt = LoginAttempt(ip_address=ip_address, username=username, succeeded=False, attempted_at=now)
    db.add(attempt)
    db.flush()
    attempt_id = attempt.id
    db.commit()
    return attempt_id


def record_success(db: Session, attempt_id: int, ip_address: str, username: str) -> None:
    """Mark the attempt successful and clear earlier failures for this IP and username."""
    db.get_one(LoginAttempt, attempt_id).succeeded = True
    db.execute(
        delete(LoginAttempt)
        .where(
            LoginAttempt.ip_address == ip_address,
            LoginAttempt.username == username,
            LoginAttempt.succeeded.is_(False),
            LoginAttempt.id < attempt_id,
        )
        .execution_options(synchronize_session=False)
    )
    db.commit()
