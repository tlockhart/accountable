from sqlalchemy import (
    CheckConstraint,
    Column,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Table,
)

from app.core.db import metadata

CONTACT_STATUSES = ("lead", "qualified", "customer")

contacts = Table(
    "contacts",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String, nullable=False),
    Column("email", String),
    Column("phone", String),
    Column("job_title", String),
    Column(
        "organization_id",
        ForeignKey("organizations.id", ondelete="RESTRICT"),
        nullable=False,
    ),
    Column("status", String, nullable=False, server_default="lead"),
    Column("created_at", DateTime, nullable=False),
    Column("updated_at", DateTime, nullable=False),
    CheckConstraint(
        "status in ('lead', 'qualified', 'customer')", name="ck_contact_status"
    ),
    Index("ix_contacts_organization_id", "organization_id"),
    Index("ix_contacts_status", "status"),
)
