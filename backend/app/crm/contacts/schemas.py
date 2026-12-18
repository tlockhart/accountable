from typing import Literal

from pydantic import BaseModel, field_validator

from app.core import validation as v

Status = Literal["lead", "qualified", "customer"]


class _ContactFields(BaseModel):
    @field_validator("name", mode="before", check_fields=False)
    @classmethod
    def _name(cls, value):
        return v.required_text(value, "Name")

    @field_validator("email", mode="before", check_fields=False)
    @classmethod
    def _email(cls, value):
        return v.optional_email(value)

    @field_validator("phone", "job_title", mode="before", check_fields=False)
    @classmethod
    def _text(cls, value):
        return v.clean_text(value)


class ContactIn(_ContactFields):
    name: str
    email: str | None = None
    phone: str | None = None
    job_title: str | None = None
    organization_id: int
    status: Status = "lead"
    confirm_duplicate: bool = False


class ContactPatch(_ContactFields):
    name: str | None = None
    email: str | None = None
    phone: str | None = None
    job_title: str | None = None
    organization_id: int | None = None
    status: Status | None = None
    confirm_duplicate: bool = False

    @field_validator("organization_id", "status", mode="before")
    @classmethod
    def _not_null(cls, value):
        if value is None:
            raise ValueError("This field is required")
        return value
