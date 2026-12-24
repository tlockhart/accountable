from sqlalchemy import Connection, delete, func, insert, select, update

from app.core import dates
from app.core.dates import serialize_row
from app.core.errors import ApiError, not_found
from app.core.listing import ListParams, contains, fetch_page, order_clause
from app.crm.contacts.tables import contacts
from app.crm.deals.tables import OPEN_STAGES, deals

from .tables import organizations as orgs


def _counts():
    contact_counts = (
        select(contacts.c.organization_id.label("oid"), func.count().label("n"))
        .group_by(contacts.c.organization_id)
        .subquery()
    )
    open_deals = (
        select(
            deals.c.organization_id.label("oid"),
            func.count().label("n"),
            func.sum(deals.c.value_cents).label("value"),
        )
        .where(deals.c.stage.in_(OPEN_STAGES))
        .group_by(deals.c.organization_id)
        .subquery()
    )
    return contact_counts, open_deals


def _item_query():
    cc, od = _counts()
    columns = [
        *orgs.c,
        func.coalesce(cc.c.n, 0).label("contacts_count"),
        func.coalesce(od.c.n, 0).label("open_deals_count"),
        func.coalesce(od.c.value, 0).label("open_value_cents"),
    ]
    stmt = select(*columns).select_from(
        orgs.outerjoin(cc, cc.c.oid == orgs.c.id).outerjoin(od, od.c.oid == orgs.c.id)
    )
    return stmt, cc, od


def list_organizations(conn: Connection, params: ListParams) -> dict:
    stmt, cc, od = _item_query()
    sort_map = {
        "name": func.lower(orgs.c.name),
        "industry": func.lower(func.coalesce(orgs.c.industry, "")),
        "website": func.lower(func.coalesce(orgs.c.website, "")),
        "contacts_count": func.coalesce(cc.c.n, 0),
        "open_deals_count": func.coalesce(od.c.n, 0),
        "open_value_cents": func.coalesce(od.c.value, 0),
    }
    condition = contains([orgs.c.name, orgs.c.industry], params.q)
    if condition is not None:
        stmt = stmt.where(condition)
    stmt = stmt.order_by(*order_clause(params, sort_map, "name", orgs.c.id))
    page = fetch_page(conn, stmt, params.page, params.page_size)
    page["items"] = [serialize_row(row) for row in page["items"]]
    return page


def _row(conn: Connection, org_id: int) -> dict:
    stmt, _, _ = _item_query()
    row = conn.execute(stmt.where(orgs.c.id == org_id)).mappings().first()
    if row is None:
        raise not_found("Organization")
    return serialize_row(row)


def get_organization(conn: Connection, org_id: int) -> dict:
    from app.crm.deals import service as deal_service

    item = _row(conn, org_id)
    item["contacts"] = [
        dict(r)
        for r in conn.execute(
            select(
                contacts.c.id,
                contacts.c.name,
                contacts.c.email,
                contacts.c.job_title,
                contacts.c.status,
            )
            .where(contacts.c.organization_id == org_id)
            .order_by(func.lower(contacts.c.name), contacts.c.id)
        ).mappings()
    ]
    item["deals"] = deal_service.deals_for(conn, deals.c.organization_id == org_id)
    return item


def _duplicates(conn: Connection, name: str, own_id: int | None = None) -> list[str]:
    stmt = select(orgs.c.id).where(func.lower(orgs.c.name) == name.lower())
    if own_id is not None:
        stmt = stmt.where(orgs.c.id != own_id)
    if conn.execute(stmt.limit(1)).first():
        return [f"An organization named {name} already exists."]
    return []


def create_organization(conn: Connection, data) -> dict:
    warnings = _duplicates(conn, data.name)
    if warnings and not data.confirm_duplicate:
        raise ApiError(409, "Possible duplicate", {}, warnings=warnings)
    now = dates.utc_now()
    result = conn.execute(
        insert(orgs).values(
            name=data.name,
            website=data.website,
            industry=data.industry,
            notes=data.notes,
            created_at=now,
            updated_at=now,
        )
    )
    primary_key = result.inserted_primary_key
    assert primary_key is not None
    org_id = primary_key[0]
    return {**get_organization(conn, org_id), "warnings": warnings}


def update_organization(conn: Connection, org_id: int, patch) -> dict:
    _row(conn, org_id)
    changes = patch.model_dump(
        exclude={"confirm_duplicate"}, include=patch.model_fields_set
    )
    warnings: list[str] = []
    if "name" in changes:
        warnings = _duplicates(conn, changes["name"], org_id)
        if warnings and not patch.confirm_duplicate:
            raise ApiError(409, "Possible duplicate", {}, warnings=warnings)
    if changes:
        conn.execute(
            update(orgs)
            .where(orgs.c.id == org_id)
            .values(**changes, updated_at=dates.utc_now())
        )
    return {**get_organization(conn, org_id), "warnings": warnings}


def delete_impact(conn: Connection, org_id: int) -> dict:
    org = _row(conn, org_id)
    contact_rows = [
        dict(r)
        for r in conn.execute(
            select(contacts.c.id, contacts.c.name)
            .where(contacts.c.organization_id == org_id)
            .order_by(func.lower(contacts.c.name), contacts.c.id)
        ).mappings()
    ]
    deal_count = conn.scalar(
        select(func.count()).select_from(deals).where(deals.c.organization_id == org_id)
    )
    return {
        "name": org["name"],
        "blocked": bool(contact_rows),
        "contacts": contact_rows,
        "contacts_count": len(contact_rows),
        "deals_count": deal_count,
    }


def delete_organization(conn: Connection, org_id: int) -> None:
    impact = delete_impact(conn, org_id)
    if impact["blocked"]:
        n = impact["contacts_count"]
        noun = "contact" if n == 1 else "contacts"
        raise ApiError(
            409,
            f"{impact['name']} has {n} {noun}. Move or delete them first.",
            contacts=impact["contacts"],
        )
    # A deal's contact must belong to its organization, so clear it as well.
    conn.execute(
        update(deals)
        .where(deals.c.organization_id == org_id)
        .values(contact_id=None, updated_at=dates.utc_now())
    )
    conn.execute(delete(orgs).where(orgs.c.id == org_id))


def organization_options(conn: Connection, q: str | None) -> list[dict]:
    stmt = select(orgs.c.id, orgs.c.name).order_by(func.lower(orgs.c.name)).limit(50)
    condition = contains([orgs.c.name], q)
    if condition is not None:
        stmt = stmt.where(condition)
    return [dict(r) for r in conn.execute(stmt).mappings()]
