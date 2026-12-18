from datetime import date, datetime, timezone
from typing import Literal

from pydantic import BaseModel, field_validator

from app.core import validation as v

Kind = Literal["note", "call", "email"]


class _ActivityFields(BaseModel):
    @field_validator("description", mode="before", check_fields=False)
    @classmethod
    def _description(cls, value):
        return v.required_text(value, "Description")

    @field_validator("occurred_at", mode="after", check_fields=False)
    @classmethod
    def _utc(cls, value: datetime | None):
        # Stored as naive UTC.
        if value is not None and value.tzinfo is not None:
            value = value.astimezone(timezone.utc).replace(tzinfo=None)
        return value


class ActivityIn(_ActivityFields):
    kind: Kind
    deal_id: int | None = None
    contact_id: int | None = None
    description: str
    occurred_at: datetime
    follow_up_on: date | None = None
    follow_up_done: bool = False


class ActivityPatch(_ActivityFields):
    kind: Kind | None = None
    deal_id: int | None = None
    contact_id: int | None = None
    description: str | None = None
    occurred_at: datetime | None = None
    follow_up_on: date | None = None
    follow_up_done: bool | None = None

    @field_validator("kind", "occurred_at", "follow_up_done", mode="before")
    @classmethod
    def _not_null(cls, value):
        if value is None:
            raise ValueError("This field is required")
        return value
