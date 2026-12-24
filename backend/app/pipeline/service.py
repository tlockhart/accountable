from typing import Any, NotRequired, TypedDict

from sqlalchemy import Connection, func, select

from app.core import dates
from app.core.errors import invalid
from app.core.listing import fetch_page
from app.crm.deals import service as deal_service
from app.crm.deals.tables import OPEN_STAGES, STAGES, deals

PAGE_SIZE = 50


class BoardColumn(TypedDict):
    stage: str
    count: int
    total_value: int
    expected_revenue: int
    cards: NotRequired[list[dict[str, Any]]]
    page: NotRequired[int]
    page_size: NotRequired[int]


def board_totals(conn: Connection) -> dict:
    rows = conn.execute(
        select(
            deals.c.stage,
            func.count().label("count"),
            func.sum(deals.c.value_cents).label("value"),
            func.sum((deals.c.value_cents * deals.c.probability + 50) // 100).label(
                "expected"
            ),
        ).group_by(deals.c.stage)
    ).mappings()
    by_stage = {r["stage"]: r for r in rows}
    columns: list[BoardColumn] = []
    for stage in STAGES:
        r = by_stage.get(stage)
        columns.append(
            {
                "stage": stage,
                "count": r["count"] if r else 0,
                "total_value": int(r["value"]) if r else 0,
                "expected_revenue": int(r["expected"] or 0) if r else 0,
            }
        )
    open_columns = [c for c in columns if c["stage"] in OPEN_STAGES]
    return {
        "columns": columns,
        "open_count": sum(c["count"] for c in open_columns),
        "open_total_value": sum(c["total_value"] for c in open_columns),
        "open_expected_revenue": sum(c["expected_revenue"] for c in open_columns),
    }


def column_cards(
    conn: Connection, stage: str, page: int, page_size: int = PAGE_SIZE
) -> dict:
    if stage not in STAGES:
        raise invalid({"stage": "Unknown stage"})
    stmt = (
        deal_service.item_query()
        .where(deals.c.stage == stage)
        .order_by(deals.c.position, deals.c.id)
    )
    result = fetch_page(conn, stmt, page, page_size)
    today = dates.today()
    result["items"] = [deal_service.to_item(r, today) for r in result["items"]]
    return result


def board(conn: Connection) -> dict:
    totals = board_totals(conn)
    for column in totals["columns"]:
        page = column_cards(conn, column["stage"], 1)
        column["cards"] = page["items"]
        column["page"] = 1
        column["page_size"] = PAGE_SIZE
    return totals
