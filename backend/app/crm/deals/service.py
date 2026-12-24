from datetime import date, datetime

from sqlalchemy import Connection, delete, func, insert, select, update

from app.core import dates
from app.core.dates import serialize_row
from app.core.errors import invalid, not_found
from app.core.listing import ListParams, contains, fetch_page, order_clause
from app.crm.activities.tables import activities
from app.crm.contacts.tables import contacts
from app.crm.organizations.tables import organizations as orgs

from .tables import OPEN_STAGES, STAGES, deals

STAGE_PROBABILITY = {
    "new": 5,
    "qualified": 20,
    "proposal": 40,
    "negotiation": 70,
    "won": 100,
    "lost": 0,
}
POSITION_STEP = 1024.0
MIN_GAP = 1e-3


# --- rules (pure functions) -------------------------------------------------


def is_late(stage: str, close_date: date | None, today: date) -> bool:
    return stage in OPEN_STAGES and close_date is not None and close_date < today


def expected_revenue_cents(value_cents: int, probability: int) -> int:
    return (value_cents * probability + 50) // 100


def stage_effects(
    old_stage: str | None,
    new_stage: str,
    close_date: date | None,
    won_at: datetime | None,
    today: date,
    now: datetime,
) -> dict:
    """What changing to `new_stage` does to probability, close date and won date."""
    effects: dict = {"probability": STAGE_PROBABILITY[new_stage]}
    if new_stage in ("won", "lost") and close_date is None:
        effects["close_date"] = today
    if new_stage == "won" and old_stage != "won":
        effects["won_at"] = now
    elif old_stage == "won" and new_stage != "won":
        effects["won_at"] = None
    return effects


# --- reading ----------------------------------------------------------------


def item_query():
    return select(
        *deals.c,
        orgs.c.name.label("organization_name"),
        contacts.c.name.label("contact_name"),
    ).select_from(
        deals.outerjoin(orgs, orgs.c.id == deals.c.organization_id).outerjoin(
            contacts, contacts.c.id == deals.c.contact_id
        )
    )


def to_item(row, today: date | None = None) -> dict:
    today = today or dates.today()
    item = serialize_row(row)
    item["late"] = is_late(row["stage"], row["close_date"], today)
    item["expected_revenue_cents"] = expected_revenue_cents(
        row["value_cents"], row["probability"]
    )
    return item


def deals_for(conn: Connection, condition) -> list[dict]:
    rows = conn.execute(
        item_query()
        .where(condition)
        .order_by(deals.c.created_at.desc(), deals.c.id.desc())
        .limit(200)
    ).mappings()
    today = dates.today()
    return [to_item(r, today) for r in rows]


def _row(conn: Connection, deal_id: int):
    row = conn.execute(item_query().where(deals.c.id == deal_id)).mappings().first()
    if row is None:
        raise not_found("Deal")
    return row


def get_deal(conn: Connection, deal_id: int) -> dict:
    return to_item(_row(conn, deal_id))


def list_deals(conn: Connection, params: ListParams, stage: str | None) -> dict:
    stmt = item_query()
    sort_map = {
        "name": func.lower(deals.c.name),
        "organization_name": func.lower(func.coalesce(orgs.c.name, "")),
        "contact_name": func.lower(func.coalesce(contacts.c.name, "")),
        "stage": deals.c.stage,
        "value_cents": deals.c.value_cents,
        "probability": deals.c.probability,
        "close_date": deals.c.close_date,
    }
    condition = contains([deals.c.name, orgs.c.name, contacts.c.name], params.q)
    if condition is not None:
        stmt = stmt.where(condition)
    if stage:
        if stage not in STAGES:
            raise invalid({"stage": "Unknown stage"})
        stmt = stmt.where(deals.c.stage == stage)
    stmt = stmt.order_by(*order_clause(params, sort_map, "name", deals.c.id))
    page = fetch_page(conn, stmt, params.page, params.page_size)
    today = dates.today()
    page["items"] = [to_item(r, today) for r in page["items"]]
    return page


# --- validation -------------------------------------------------------------


def _check_links(
    conn: Connection, organization_id: int | None, contact_id: int | None
) -> None:
    if organization_id is not None:
        if (
            conn.execute(select(orgs.c.id).where(orgs.c.id == organization_id)).first()
            is None
        ):
            raise invalid({"organization_id": "Choose an existing organization"})
    if contact_id is not None:
        contact = conn.execute(
            select(contacts.c.organization_id).where(contacts.c.id == contact_id)
        ).first()
        if contact is None:
            raise invalid({"contact_id": "Choose an existing contact"})
        if contact[0] != organization_id:
            raise invalid(
                {"contact_id": "The contact must belong to the deal's organization"}
            )


# --- stage changes (shared by PATCH and move) ---------------------------------


def _next_position(conn: Connection, stage: str) -> float:
    top = conn.scalar(select(func.max(deals.c.position)).where(deals.c.stage == stage))
    return (top or 0.0) + POSITION_STEP


def _write_stage_change(
    conn: Connection, deal_id: int, old: str, new: str, now: datetime
) -> None:
    conn.execute(
        insert(activities).values(
            kind="stage_change",
            deal_id=deal_id,
            description=f"Moved from {old.capitalize()} to {new.capitalize()}",
            occurred_at=now,
            from_stage=old,
            to_stage=new,
            created_at=now,
            updated_at=now,
        )
    )


def change_stage(
    conn: Connection, deal, new_stage: str, overrides: dict | None = None
) -> dict:
    """Apply a stage change and write its timeline entry. Returns the column updates."""
    overrides = overrides or {}
    now, today = dates.utc_now(), dates.today()
    close_date = (
        overrides["close_date"] if "close_date" in overrides else deal["close_date"]
    )
    updates = stage_effects(
        deal["stage"], new_stage, close_date, deal["won_at"], today, now
    )
    updates.update(
        {k: v for k, v in overrides.items() if k in ("probability", "close_date")}
    )
    updates["stage"] = new_stage
    _write_stage_change(conn, deal["id"], deal["stage"], new_stage, now)
    return updates


# --- create / update --------------------------------------------------------


def create_deal(conn: Connection, data) -> dict:
    _check_links(conn, data.organization_id, data.contact_id)
    now, today = dates.utc_now(), dates.today()
    effects = stage_effects(None, data.stage, data.close_date, None, today, now)
    values = {
        "name": data.name,
        "organization_id": data.organization_id,
        "contact_id": data.contact_id,
        "stage": data.stage,
        "value_cents": data.value_cents,
        "probability": data.probability
        if data.probability is not None
        else effects["probability"],
        "close_date": data.close_date or effects.get("close_date"),
        "won_at": effects.get("won_at"),
        "position": _next_position(conn, data.stage),
        "created_at": now,
        "updated_at": now,
    }
    result = conn.execute(insert(deals).values(**values))
    primary_key = result.inserted_primary_key
    assert primary_key is not None
    deal_id = primary_key[0]
    return get_deal(conn, deal_id)


def update_deal(conn: Connection, deal_id: int, patch) -> dict:
    deal = _row(conn, deal_id)
    changes = patch.model_dump(include=patch.model_fields_set)
    org = changes.get("organization_id", deal["organization_id"])
    contact = changes.get("contact_id", deal["contact_id"])
    if {"organization_id", "contact_id"} & changes.keys():
        _check_links(conn, org, contact)
    new_stage = changes.get("stage")
    if new_stage and new_stage != deal["stage"]:
        changes.update(change_stage(conn, deal, new_stage, changes))
        changes["position"] = _next_position(conn, new_stage)
    if changes:
        conn.execute(
            update(deals)
            .where(deals.c.id == deal_id)
            .values(**changes, updated_at=dates.utc_now())
        )
    return get_deal(conn, deal_id)


# --- move -------------------------------------------------------------------


def _renumber(conn: Connection, stage: str, skip_id: int) -> None:
    ids = conn.scalars(
        select(deals.c.id)
        .where(deals.c.stage == stage, deals.c.id != skip_id)
        .order_by(deals.c.position, deals.c.id)
    ).all()
    for index, deal_id in enumerate(ids, start=1):
        conn.execute(
            update(deals)
            .where(deals.c.id == deal_id)
            .values(position=index * POSITION_STEP)
        )


def _neighbour(
    conn: Connection, neighbour_id: int | None, stage: str, deal_id: int, field: str
):
    if neighbour_id is None:
        return None
    row = conn.execute(
        select(deals.c.id, deals.c.stage, deals.c.position).where(
            deals.c.id == neighbour_id
        )
    ).first()
    if row is None or row.stage != stage or row.id == deal_id:
        raise invalid({field: "That card is not in the column the deal is moving to"})
    return row


def _drop_position(
    conn: Connection, stage: str, deal_id: int, before_id, after_id
) -> float:
    """`after_id` is above and `before_id` is below the dropped card."""
    above = _neighbour(conn, after_id, stage, deal_id, "after_id")
    below = _neighbour(conn, before_id, stage, deal_id, "before_id")
    if above and below and abs(below.position - above.position) < MIN_GAP:
        _renumber(conn, stage, deal_id)
        above = _neighbour(conn, after_id, stage, deal_id, "after_id")
        below = _neighbour(conn, before_id, stage, deal_id, "before_id")
    if above and below:
        return (above.position + below.position) / 2
    if above:
        return above.position + POSITION_STEP
    if below:
        return below.position - POSITION_STEP
    return _next_position(conn, stage)


def move_deal(conn: Connection, deal_id: int, stage: str, before_id, after_id) -> dict:
    deal = _row(conn, deal_id)
    changes: dict = {
        "position": _drop_position(conn, stage, deal_id, before_id, after_id)
    }
    if stage != deal["stage"]:
        changes.update(change_stage(conn, deal, stage))
    conn.execute(
        update(deals)
        .where(deals.c.id == deal_id)
        .values(**changes, updated_at=dates.utc_now())
    )
    return get_deal(conn, deal_id)


# --- delete -----------------------------------------------------------------


def delete_impact(conn: Connection, deal_id: int) -> dict:
    deal = _row(conn, deal_id)
    count = conn.scalar(
        select(func.count())
        .select_from(activities)
        .where(activities.c.deal_id == deal_id)
    )
    return {"name": deal["name"], "activities_count": count}


def delete_deal(conn: Connection, deal_id: int) -> None:
    _row(conn, deal_id)
    conn.execute(delete(deals).where(deals.c.id == deal_id))
