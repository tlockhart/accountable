from datetime import date
from typing import Literal

from pydantic import BaseModel, field_validator

from app.core import validation as v

Stage = Literal["new", "qualified", "proposal", "negotiation", "won", "lost"]


class _DealFields(BaseModel):
    @field_validator("name", mode="before", check_fields=False)
    @classmethod
    def _name(cls, value):
        return v.required_text(value, "Name")

    @field_validator("value_cents", mode="before", check_fields=False)
    @classmethod
    def _value(cls, value):
        return v.whole_number(value, "Value", 0)

    @field_validator("probability", mode="before", check_fields=False)
    @classmethod
    def _probability(cls, value):
        if value is None:
            return None
        return v.whole_number(value, "Probability", 0, 100)


class DealIn(_DealFields):
    name: str
    organization_id: int | None = None
    contact_id: int | None = None
    stage: Stage = "new"
    value_cents: int = 0
    probability: int | None = None
    close_date: date | None = None


class DealPatch(_DealFields):
    name: str | None = None
    organization_id: int | None = None
    contact_id: int | None = None
    stage: Stage | None = None
    value_cents: int | None = None
    probability: int | None = None
    close_date: date | None = None

    @field_validator("stage", "value_cents", mode="before")
    @classmethod
    def _not_null(cls, value):
        if value is None:
            raise ValueError("This field is required")
        return value


class MoveIn(BaseModel):
    stage: Stage
    before_id: int | None = None
    after_id: int | None = None
