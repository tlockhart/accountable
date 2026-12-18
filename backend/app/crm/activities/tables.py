from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Table,
    Text,
    false,
)

from app.core.db import metadata

ACTIVITY_KINDS = ("note", "call", "email")

activities = Table(
    "activities",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("kind", String, nullable=False),
    Column("deal_id", ForeignKey("deals.id", ondelete="CASCADE")),
    Column("contact_id", ForeignKey("contacts.id", ondelete="SET NULL")),
    Column("description", Text, nullable=False),
    Column("occurred_at", DateTime, nullable=False),
    Column("follow_up_on", Date),
    Column("follow_up_done", Boolean, nullable=False, server_default="0"),
    Column("from_stage", String),
    Column("to_stage", String),
    Column("created_at", DateTime, nullable=False),
    Column("updated_at", DateTime, nullable=False),
    CheckConstraint(
        "kind in ('note', 'call', 'email', 'stage_change')", name="ck_activity_kind"
    ),
    Index("ix_activities_deal", "deal_id", "occurred_at"),
    Index("ix_activities_contact", "contact_id", "occurred_at"),
    Index("ix_activities_occurred_at", "occurred_at"),
)

Index(
    "ix_activities_follow_up",
    activities.c.follow_up_on,
    sqlite_where=activities.c.follow_up_done == false(),
)
