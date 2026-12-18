from sqlalchemy import (
    CheckConstraint,
    Column,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Table,
)

from app.core.db import metadata

STAGES = ("new", "qualified", "proposal", "negotiation", "won", "lost")
OPEN_STAGES = ("new", "qualified", "proposal", "negotiation")

deals = Table(
    "deals",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String, nullable=False),
    Column("organization_id", ForeignKey("organizations.id", ondelete="SET NULL")),
    Column("contact_id", ForeignKey("contacts.id", ondelete="SET NULL")),
    Column("stage", String, nullable=False, server_default="new"),
    Column("value_cents", Integer, nullable=False, server_default="0"),
    Column("probability", Integer, nullable=False, server_default="5"),
    Column("close_date", Date),
    Column("won_at", DateTime),
    Column("position", Float, nullable=False, server_default="0"),
    Column("created_at", DateTime, nullable=False),
    Column("updated_at", DateTime, nullable=False),
    CheckConstraint(
        "stage in ('new', 'qualified', 'proposal', 'negotiation', 'won', 'lost')",
        name="ck_deal_stage",
    ),
    CheckConstraint("value_cents >= 0", name="ck_deal_value"),
    CheckConstraint("probability between 0 and 100", name="ck_deal_probability"),
    Index("ix_deals_organization_id", "organization_id"),
    Index("ix_deals_contact_id", "contact_id"),
    Index("ix_deals_stage_position", "stage", "position"),
    Index("ix_deals_won_at", "won_at"),
    Index("ix_deals_close_date", "close_date"),
)
