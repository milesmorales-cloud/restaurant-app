"""Shared Pydantic validators and bounds."""
from typing import List, Optional
from pydantic import Field


ALLOWED_IMAGE_PREFIXES = ("https://", "http://", "/uploads/", "/images/")


def validate_image_url(value: Optional[str]) -> Optional[str]:
    if value is None:
        return value
    lowered = value.lower()
    if not lowered.startswith(ALLOWED_IMAGE_PREFIXES):
        raise ValueError(
            "image_url must be an https:// or http:// URL, or start with /uploads/ or /images/"
        )
    return value


def validate_dietary_tags(value: Optional[List[str]]) -> Optional[List[str]]:
    if value is None:
        return value
    if len(value) > 10:
        raise ValueError("dietary_tags may contain at most 10 tags")
    if any(len(tag) > 32 for tag in value):
        raise ValueError("each dietary tag must be at most 32 characters")
    return value
