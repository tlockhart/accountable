from sqlalchemy import (
    Connection,
    ColumnElement,
    delete,
    insert,
    or_,
    select,
    update,
)

from app.core import dates
from app.core.dates import serialize_row
from app.core.errors import ApiError, invalid, not_found
from app.core.listing import fetch_page
from app.crm.contacts.tables import contacts
from app.crm.deals.tables import deals

from .tables import activities


def item_query():
    return select(
        *activities.c,
        deals.c.name.label("deal_name"),
        contacts.c.name.label("contact_name"),
    ).select_from(
        activities.outerjoin(deals, deals.c.id == activities.c.deal_id).outerjoin(
            contacts, contacts.c.id == activities.c.contact_id
        )
    )


def to_item(row, today=None) -> dict:
    today = today or dates.today()
    item = serialize_row(row)
    due = row["follow_up_on"]
    item["follow_up_overdue"] = bool(due and not row["follow_up_done"] and due < today)
    return item


def _row(conn: Connection, activity_id: int):
    row = (
        conn.execute(item_query().where(activities.c.id == activity_id))
        .mappings()
        .first()
    )
    if row is None:
        raise not_found("Activity")
    return row


def _editable(row) -> None:
    if row["kind"] == "stage_change":
        raise ApiError(
            403,
            "Stage changes are recorded automatically and can't be edited or deleted",
        )


def _check_links(conn: Connection, deal_id, contact_id) -> None:
    if deal_id is None and contact_id is None:
        raise invalid({"deal_id": "Link the activity to a deal or a contact"})
    if (
        deal_id is not None
        and conn.execute(select(deals.c.id).where(deals.c.id == deal_id)).first()
        is None
    ):
        raise invalid({"deal_id": "Choose an existing deal"})
    if (
        contact_id is not None
        and conn.execute(
            select(contacts.c.id).where(contacts.c.id == contact_id)
        ).first()
        is None
    ):
        raise invalid({"contact_id": "Choose an existing contact"})


def create_activity(conn: Connection, data) -> dict:
    contact_id = data.contact_id
    if data.deal_id is not None and "contact_id" not in data.model_fields_set:
        # Logging from a deal links the deal's main contact unless the caller clears it.
        contact_id = conn.scalar(
            select(deals.c.contact_id).where(deals.c.id == data.deal_id)
        )
    _check_links(conn, data.deal_id, contact_id)
    now = dates.utc_now()
    result = conn.execute(
        insert(activities).values(
            kind=data.kind,
            deal_id=data.deal_id,
            contact_id=contact_id,
            description=data.description,
            occurred_at=data.occurred_at,
            follow_up_on=data.follow_up_on,
            follow_up_done=data.follow_up_done,
            created_at=now,
            updated_at=now,
        )
    )
    primary_key = result.inserted_primary_key
    assert primary_key is not None
    activity_id = primary_key[0]
    return to_item(_row(conn, activity_id))


def update_activity(conn: Connection, activity_id: int, patch) -> dict:
    current = _row(conn, activity_id)
    _editable(current)
    changes = patch.model_dump(include=patch.model_fields_set)
    _check_links(
        conn,
        changes.get("deal_id", current["deal_id"]),
        changes.get("contact_id", current["contact_id"]),
    )
    if changes:
        conn.execute(
            update(activities)
            .where(activities.c.id == activity_id)
            .values(**changes, updated_at=dates.utc_now())
        )
    return to_item(_row(conn, activity_id))


def delete_activity(conn: Connection, activity_id: int) -> None:
    _editable(_row(conn, activity_id))
    conn.execute(delete(activities).where(activities.c.id == activity_id))


def _timeline(
    conn: Connection, condition: ColumnElement, page: int, page_size: int
) -> dict:
    stmt = (
        item_query()
        .where(condition)
        .order_by(activities.c.occurred_at.desc(), activities.c.id.desc())
    )
    result = fetch_page(conn, stmt, page, page_size)
    today = dates.today()
    result["items"] = [to_item(r, today) for r in result["items"]]
    return result


def _exists(conn: Connection, table, record_id: int, label: str) -> None:
    if conn.execute(select(table.c.id).where(table.c.id == record_id)).first() is None:
        raise not_found(label)


def organization_timeline(
    conn: Connection, org_id: int, page: int, page_size: int
) -> dict:
    from app.crm.organizations.tables import organizations

    _exists(conn, organizations, org_id, "Organization")
    # One WHERE with OR prevents duplicate entries for shared deal/contact links.
    condition = or_(
        activities.c.deal_id.in_(
            select(deals.c.id).where(deals.c.organization_id == org_id)
        ),
        activities.c.contact_id.in_(
            select(contacts.c.id).where(contacts.c.organization_id == org_id)
        ),
    )
    return _timeline(conn, condition, page, page_size)


def contact_timeline(
    conn: Connection, contact_id: int, page: int, page_size: int
) -> dict:
    _exists(conn, contacts, contact_id, "Contact")
    return _timeline(conn, activities.c.contact_id == contact_id, page, page_size)


def deal_timeline(conn: Connection, deal_id: int, page: int, page_size: int) -> dict:
    _exists(conn, deals, deal_id, "Deal")
    return _timeline(conn, activities.c.deal_id == deal_id, page, page_size)
