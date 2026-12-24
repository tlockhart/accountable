from dataclasses import dataclass
from collections.abc import Mapping
from typing import Annotated

from fastapi import Depends, Query
from sqlalchemy import Connection, ColumnElement, Select, func, or_, select

from .errors import invalid


@dataclass
class ListParams:
    q: str | None = None
    sort: str | None = None
    order: str = "asc"
    page: int = 1
    page_size: int = 50


def list_params(
    q: Annotated[str | None, Query()] = None,
    sort: Annotated[str | None, Query()] = None,
    order: Annotated[str, Query(pattern="^(asc|desc)$")] = "asc",
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=200)] = 50,
) -> ListParams:
    return ListParams(q, sort, order, page, page_size)


ListQuery = Annotated[ListParams, Depends(list_params)]


def contains(columns: list[ColumnElement], text: str | None) -> ColumnElement | None:
    """Case-insensitive "contains" across the given columns."""
    text = (text or "").strip()
    if not text:
        return None
    escaped = text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return or_(*[col.ilike(f"%{escaped}%", escape="\\") for col in columns])


def order_clause(
    params: ListParams,
    sort_map: Mapping[str, ColumnElement],
    default: str,
    id_col,
):
    key = params.sort or default
    if key not in sort_map:
        raise invalid({"sort": f"Sort by one of: {', '.join(sort_map)}"})
    column = sort_map[key]
    ordered = column.desc() if params.order == "desc" else column.asc()
    return [ordered, id_col.asc()]


def fetch_page(conn: Connection, stmt: Select, page: int, page_size: int) -> dict:
    total = conn.scalar(
        select(func.count()).select_from(stmt.order_by(None).subquery())
    )
    rows = (
        conn.execute(stmt.limit(page_size).offset((page - 1) * page_size))
        .mappings()
        .all()
    )
    return {"items": rows, "total": total, "page": page, "page_size": page_size}
