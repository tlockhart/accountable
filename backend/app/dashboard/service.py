from datetime import date

from sqlalchemy import Connection, case, func, select

from app.core import dates
from app.core.errors import invalid
from app.crm.activities import service as activity_service
from app.crm.activities.tables import activities
from app.crm.deals.tables import OPEN_STAGES, deals
from app.pipeline import service as pipeline_service

PERIODS = ("this_month", "this_quarter", "this_year", "last_12_months", "last_year")
FOLLOW_UP_WINDOW_DAYS = 30
FOLLOW_UP_LIMIT = 25
RECENT_LIMIT = 10
REACH_STAGES = ("new", "qualified", "proposal", "negotiation", "won")


def period_range(period: str, today: date) -> tuple[date, date]:
    """First day and last day of the period, in local dates."""
    first_of_month = dates.month_start(today)
    if period == "this_month":
        start, end = first_of_month, dates.add_months(first_of_month, 1)
    elif period == "this_quarter":
        start = date(today.year, 3 * ((today.month - 1) // 3) + 1, 1)
        end = dates.add_months(start, 3)
    elif period == "this_year":
        start, end = date(today.year, 1, 1), date(today.year + 1, 1, 1)
    elif period == "last_12_months":
        start, end = (
            dates.add_months(first_of_month, -11),
            dates.add_months(first_of_month, 1),
        )
    elif period == "last_year":
        start, end = date(today.year - 1, 1, 1), date(today.year, 1, 1)
    else:
        raise invalid({"period": f"Period must be one of: {', '.join(PERIODS)}"})
    return start, end  # end is exclusive


def months_in_period(start: date, end: date, today: date) -> list[date]:
    """Every month of the period up to the current month; none are skipped."""
    last = min(end, dates.add_months(dates.month_start(today), 1))
    months, current = [], start
    while current < last:
        months.append(current)
        current = dates.add_months(current, 1)
    return months


def _won_by_month(conn: Connection, months: list[date]) -> list[dict]:
    """Bucket won_at into local months using each month's UTC boundaries."""
    result = [
        {"month": m.strftime("%Y-%m"), "revenue_cents": 0, "deals_won": 0}
        for m in months
    ]
    if not months:
        return result
    bounds = [dates.local_midnight_utc(m) for m in months]
    bounds.append(dates.local_midnight_utc(dates.add_months(months[-1], 1)))
    bucket = case(
        *[
            ((deals.c.won_at >= bounds[i]) & (deals.c.won_at < bounds[i + 1]), i)
            for i in range(len(months))
        ],
        else_=-1,
    ).label("bucket")
    rows = conn.execute(
        select(
            bucket,
            func.count().label("n"),
            func.sum(deals.c.value_cents).label("value"),
        )
        .where(
            deals.c.stage == "won",
            deals.c.won_at >= bounds[0],
            deals.c.won_at < bounds[-1],
        )
        .group_by(bucket)
    ).mappings()
    for r in rows:
        if r["bucket"] >= 0:
            result[r["bucket"]]["deals_won"] = r["n"]
            result[r["bucket"]]["revenue_cents"] = int(r["value"] or 0)
    return result


def _follow_ups(conn: Connection, today: date) -> dict:
    open_follow_up = (
        activities.c.follow_up_on.is_not(None),
        activities.c.follow_up_done.is_(False),
    )
    base = activity_service.item_query().where(*open_follow_up)
    order = (activities.c.follow_up_on, activities.c.id)
    overdue = conn.execute(
        base.where(activities.c.follow_up_on < today)
        .order_by(*order)
        .limit(FOLLOW_UP_LIMIT)
    ).mappings()
    upcoming = conn.execute(
        base.where(
            activities.c.follow_up_on >= today,
            activities.c.follow_up_on <= dates.days_ahead(today, FOLLOW_UP_WINDOW_DAYS),
        )
        .order_by(*order)
        .limit(FOLLOW_UP_LIMIT)
    ).mappings()
    return {
        "overdue": [activity_service.to_item(r, today) for r in overdue],
        "coming_up": [activity_service.to_item(r, today) for r in upcoming],
    }


def _stage_figures(conn: Connection) -> tuple[list[dict], list[dict]]:
    rows = conn.execute(
        select(
            deals.c.stage,
            func.count().label("n"),
            func.sum(deals.c.value_cents).label("value"),
        ).group_by(deals.c.stage)
    ).mappings()
    by_stage = {r["stage"]: (r["n"], int(r["value"] or 0)) for r in rows}
    open_by_stage = [
        {
            "stage": s,
            "count": by_stage.get(s, (0, 0))[0],
            "value_cents": by_stage.get(s, (0, 0))[1],
        }
        for s in OPEN_STAGES
    ]
    # Count each deal through its current stage, but exclude Lost deals.
    reaching = []
    for i, stage in enumerate(REACH_STAGES):
        reached = REACH_STAGES[i:]
        reaching.append(
            {
                "stage": stage,
                "count": sum(by_stage.get(s, (0, 0))[0] for s in reached),
                "value_cents": sum(by_stage.get(s, (0, 0))[1] for s in reached),
            }
        )
    return open_by_stage, reaching


def dashboard(conn: Connection, period: str) -> dict:
    today = dates.today()
    start, end = period_range(period, today)
    by_month = _won_by_month(conn, months_in_period(start, end, today))
    open_by_stage, reaching = _stage_figures(conn)
    totals = pipeline_service.board_totals(conn)
    recent = conn.execute(
        activity_service.item_query()
        .order_by(activities.c.occurred_at.desc(), activities.c.id.desc())
        .limit(RECENT_LIMIT)
    ).mappings()
    return {
        "period": period,
        "range": {
            "start": start.isoformat(),
            "end": dates.days_ahead(end, -1).isoformat(),
        },
        "revenue_won_by_month": by_month,
        "deals_won": sum(m["deals_won"] for m in by_month),
        "revenue_won_cents": sum(m["revenue_cents"] for m in by_month),
        "open_pipeline_value_cents": totals["open_total_value"],
        "expected_revenue_cents": totals["open_expected_revenue"],
        "open_pipeline_by_stage": open_by_stage,
        "value_reaching_stage": reaching,
        "follow_ups": _follow_ups(conn, today),
        "recent_activity": [activity_service.to_item(r, today) for r in recent],
    }
