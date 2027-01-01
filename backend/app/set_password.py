"""Rotate an existing user's password: python -m app.set_password --username NAME

The new password comes from the NEW_PASSWORD environment variable if set,
otherwise from a hidden interactive prompt. It is never accepted as an argument
or printed.
"""
import argparse
import getpass
import os
import sys
import warnings

from sqlalchemy import select

from app.auth import hash_password
from app.db import SessionLocal
from app.models.restaurant import User

PASSWORD_ENV = "NEW_PASSWORD"


def _read_password() -> str:
    password = os.environ.get(PASSWORD_ENV)
    if password is not None:
        return password
    with warnings.catch_warnings():
        # Without a terminal, getpass would fall back to echoing the input
        warnings.simplefilter("error", getpass.GetPassWarning)
        try:
            password = getpass.getpass("New password: ")
            confirmation = getpass.getpass("Confirm new password: ")
        except (getpass.GetPassWarning, EOFError):
            raise ValueError(f"No terminal for a hidden prompt. Set {PASSWORD_ENV} instead.") from None
    if password != confirmation:
        raise ValueError("Passwords do not match.")
    return password


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(
        prog="python -m app.set_password", description="Rotate an existing user's password."
    )
    parser.add_argument("--username", required=True)
    args = parser.parse_args(argv)

    db = SessionLocal()
    try:
        user = db.execute(select(User).where(User.username == args.username)).scalar_one_or_none()
        if user is None:
            sys.exit(f"Error: no user named '{args.username}'.")
        try:
            user.password_hash = hash_password(_read_password())
        except ValueError as exc:
            sys.exit(f"Error: {exc}")
        user.token_version += 1
        db.commit()
    finally:
        db.close()
    print(f"Password updated for '{args.username}'.")


if __name__ == "__main__":
    main()
