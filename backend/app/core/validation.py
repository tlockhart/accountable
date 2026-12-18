import re
from urllib.parse import urlparse

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def clean_text(value):
    if value is None:
        return None
    value = str(value).strip()
    return value or None


def required_text(value, label: str) -> str:
    value = clean_text(value)
    if value is None:
        raise ValueError(f"{label} is required")
    return value


def optional_email(value):
    value = clean_text(value)
    if value is not None and not EMAIL_RE.match(value):
        raise ValueError("Enter a valid email address")
    return value


def optional_website(value):
    value = clean_text(value)
    if value is None:
        return None
    if "://" not in value:
        value = "https://" + value
    parsed = urlparse(value)
    host = parsed.hostname or ""
    valid = (
        parsed.scheme in ("http", "https")
        and not re.search(r"\s", value)
        and ("." in host or host == "localhost")
        and not host.startswith(".")
        and not host.endswith(".")
    )
    if not valid:
        raise ValueError("Enter a valid website address")
    return value


def whole_number(value, label: str, low: int, high: int | None = None) -> int:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise ValueError(f"{label} must be a whole number")
    if isinstance(value, float):
        if not value.is_integer():
            raise ValueError(f"{label} must be a whole number")
        value = int(value)
    if value < low or (high is not None and value > high):
        if high is None:
            raise ValueError(f"{label} must be zero or more")
        raise ValueError(f"{label} must be from {low} to {high}")
    return value
