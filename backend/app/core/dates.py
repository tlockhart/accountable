"""One place for "today" and "now", so tests can pin the clock.

Dates and "late" use the local calendar day. Timestamps are stored as naive UTC.
"""

from datetime import date, datetime, time, timedelta, timezone

_now_override: datetime | None = None


def set_now(value: datetime | None) -> None:
    """Pin the clock (naive UTC). Pass None to go back to the real clock."""
    global _now_override
    _now_override = value


def utc_now() -> datetime:
    if _now_override is not None:
        return _now_override
    return datetime.now(timezone.utc).replace(tzinfo=None)


def today() -> date:
    if _now_override is not None:
        return _now_override.replace(tzinfo=timezone.utc).astimezone().date()
    return datetime.now().date()


def local_midnight_utc(day: date) -> datetime:
    """The UTC moment at which the local calendar day begins."""
    return datetime.combine(day, time.min).astimezone(timezone.utc).replace(tzinfo=None)


def add_months(day: date, months: int) -> date:
    index = day.year * 12 + day.month - 1 + months
    return date(index // 12, index % 12 + 1, 1)


def month_start(day: date) -> date:
    return day.replace(day=1)


def days_ahead(day: date, days: int) -> date:
    return day + timedelta(days=days)


def iso(value):
    """Datetimes are stored as naive UTC; send them with a Z so browsers read them as UTC."""
    if isinstance(value, datetime):
        return value.isoformat(timespec="seconds") + "Z"
    return value


def serialize_row(row) -> dict:
    return {key: iso(value) for key, value in dict(row).items()}
