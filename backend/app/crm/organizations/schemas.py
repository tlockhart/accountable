from pydantic import BaseModel, field_validator

from app.core import validation as v


class OrganizationIn(BaseModel):
    name: str
    website: str | None = None
    industry: str | None = None
    notes: str | None = None
    confirm_duplicate: bool = False

    @field_validator("name", mode="before")
    @classmethod
    def _name(cls, value):
        return v.required_text(value, "Name")

    @field_validator("website", mode="before")
    @classmethod
    def _website(cls, value):
        return v.optional_website(value)

    @field_validator("industry", "notes", mode="before")
    @classmethod
    def _text(cls, value):
        return v.clean_text(value)


class OrganizationPatch(BaseModel):
    name: str | None = None
    website: str | None = None
    industry: str | None = None
    notes: str | None = None
    confirm_duplicate: bool = False

    @field_validator("name", mode="before")
    @classmethod
    def _name(cls, value):
        return v.required_text(value, "Name")

    @field_validator("website", mode="before")
    @classmethod
    def _website(cls, value):
        return v.optional_website(value)

    @field_validator("industry", "notes", mode="before")
    @classmethod
    def _text(cls, value):
        return v.clean_text(value)
