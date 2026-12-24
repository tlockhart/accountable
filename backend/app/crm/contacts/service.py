from sqlalchemy import Connection, delete, func, insert, select, update

from app.core import dates
from app.core.dates import serialize_row
from app.core.errors import ApiError, invalid, not_found
from app.core.listing import ListParams, contains, fetch_page, order_clause
from app.crm.activities.tables import activities
from app.crm.deals.tables import deals
from app.crm.organizations.tables import organizations as orgs

from .tables import contacts


def _item_query():
    return select(*contacts.c, orgs.c.name.label("organization_name")).select_from(
        contacts.join(orgs, orgs.c.id == contacts.c.organization_id)
    )


def list_contacts(conn: Connection, params: ListParams, status: str | None) -> dict:
    stmt = _item_query()
    sort_map = {
        "name": func.lower(contacts.c.name),
        "organization_name": func.lower(orgs.c.name),
        "job_title": func.lower(func.coalesce(contacts.c.job_title, "")),
        "email": func.lower(func.coalesce(contacts.c.email, "")),
        "phone": func.coalesce(contacts.c.phone, ""),
        "status": contacts.c.status,
    }
    condition = contains([contacts.c.name, contacts.c.email, orgs.c.name], params.q)
    if condition is not None:
        stmt = stmt.where(condition)
    if status:
        if status not in ("lead", "qualified", "customer"):
            raise invalid({"status": "Unknown status"})
        stmt = stmt.where(contacts.c.status == status)
    stmt = stmt.order_by(*order_clause(params, sort_map, "name", contacts.c.id))
    page = fetch_page(conn, stmt, params.page, params.page_size)
    page["items"] = [serialize_row(row) for row in page["items"]]
    return page


def _row(conn: Connection, contact_id: int) -> dict:
    row = (
        conn.execute(_item_query().where(contacts.c.id == contact_id))
        .mappings()
        .first()
    )
    if row is None:
        raise not_found("Contact")
    return serialize_row(row)


def get_contact(conn: Connection, contact_id: int) -> dict:
    from app.crm.deals import service as deal_service

    item = _row(conn, contact_id)
    item["deals"] = deal_service.deals_for(conn, deals.c.contact_id == contact_id)
    item["deals_count"] = len(item["deals"])
    return item


def _check_organization(conn: Connection, organization_id: int) -> None:
    if (
        conn.execute(select(orgs.c.id).where(orgs.c.id == organization_id)).first()
        is None
    ):
        raise invalid({"organization_id": "Choose an existing organization"})


def _duplicates(
    conn: Connection, email: str | None, own_id: int | None = None
) -> list[str]:
    if not email:
        return []
    stmt = select(contacts.c.name).where(func.lower(contacts.c.email) == email.lower())
    if own_id is not None:
        stmt = stmt.where(contacts.c.id != own_id)
    other = conn.execute(stmt.limit(1)).first()
    if other:
        return [f"A contact with the email {email} already exists ({other[0]})."]
    return []


def create_contact(conn: Connection, data) -> dict:
    _check_organization(conn, data.organization_id)
    warnings = _duplicates(conn, data.email)
    if warnings and not data.confirm_duplicate:
        raise ApiError(409, "Possible duplicate", {}, warnings=warnings)
    now = dates.utc_now()
    result = conn.execute(
        insert(contacts).values(
            name=data.name,
            email=data.email,
            phone=data.phone,
            job_title=data.job_title,
            organization_id=data.organization_id,
            status=data.status,
            created_at=now,
            updated_at=now,
        )
    )
    primary_key = result.inserted_primary_key
    assert primary_key is not None
    contact_id = primary_key[0]
    return {**get_contact(conn, contact_id), "warnings": warnings}


def update_contact(conn: Connection, contact_id: int, patch) -> dict:
    current = _row(conn, contact_id)
    changes = patch.model_dump(
        exclude={"confirm_duplicate"}, include=patch.model_fields_set
    )
    warnings: list[str] = []
    if "email" in changes:
        warnings = _duplicates(conn, changes["email"], contact_id)
        if warnings and not patch.confirm_duplicate:
            raise ApiError(409, "Possible duplicate", {}, warnings=warnings)
    if (
        "organization_id" in changes
        and changes["organization_id"] != current["organization_id"]
    ):
        _check_organization(conn, changes["organization_id"])
        # A deal's contact must belong to the deal's organization.
        conn.execute(
            update(deals)
            .where(deals.c.contact_id == contact_id)
            .values(contact_id=None, updated_at=dates.utc_now())
        )
    if changes:
        conn.execute(
            update(contacts)
            .where(contacts.c.id == contact_id)
            .values(**changes, updated_at=dates.utc_now())
        )
    return {**get_contact(conn, contact_id), "warnings": warnings}


def delete_impact(conn: Connection, contact_id: int) -> dict:
    contact = _row(conn, contact_id)
    deal_count = conn.scalar(
        select(func.count()).select_from(deals).where(deals.c.contact_id == contact_id)
    )
    linked = activities.c.contact_id == contact_id
    deleted = conn.scalar(
        select(func.count())
        .select_from(activities)
        .where(linked, activities.c.deal_id.is_(None))
    )
    cleared = conn.scalar(
        select(func.count())
        .select_from(activities)
        .where(linked, activities.c.deal_id.is_not(None))
    )
    return {
        "name": contact["name"],
        "deals_count": deal_count,
        "activities_cleared_count": cleared,
        "activities_deleted_count": deleted,
    }


def delete_contact(conn: Connection, contact_id: int) -> None:
    _row(conn, contact_id)
    # An activity left with no deal and no contact would show on no timeline.
    conn.execute(
        delete(activities).where(
            activities.c.contact_id == contact_id, activities.c.deal_id.is_(None)
        )
    )
    conn.execute(delete(contacts).where(contacts.c.id == contact_id))


def contact_options(
    conn: Connection, organization_id: int | None, q: str | None
) -> list[dict]:
    stmt = (
        select(contacts.c.id, contacts.c.name)
        .order_by(func.lower(contacts.c.name))
        .limit(50)
    )
    if organization_id is not None:
        stmt = stmt.where(contacts.c.organization_id == organization_id)
    condition = contains([contacts.c.name, contacts.c.email], q)
    if condition is not None:
        stmt = stmt.where(condition)
    return [dict(r) for r in conn.execute(stmt).mappings()]
