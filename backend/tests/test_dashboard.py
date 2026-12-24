import os
import time
from datetime import datetime, timedelta

import pytest
from sqlalchemy import insert

from app.core import dates, db
from app.crm.activities.tables import activities
from app.crm.deals.tables import deals

NOW = datetime(2026, 6, 15, 12, 0)  # a Monday in June


@pytest.fixture(autouse=True)
def clock():
    dates.set_now(NOW)


def add_deal(stage="new", value=100_00, probability=None, won_at=None, close=None):
    from app.crm.deals.service import STAGE_PROBABILITY

    with db.get_engine().begin() as conn:
        result = conn.execute(
            insert(deals).values(
                name="d",
                stage=stage,
                value_cents=value,
                probability=STAGE_PROBABILITY[stage]
                if probability is None
                else probability,
                won_at=won_at,
                close_date=close,
                position=1.0,
                created_at=NOW,
                updated_at=NOW,
            )
        )
        primary_key = result.inserted_primary_key
        assert primary_key is not None
        return primary_key[0]


def add_activity(
    occurred=NOW, follow_up=None, done=False, kind="note", description="x", deal_id=None
):
    with db.get_engine().begin() as conn:
        result = conn.execute(
            insert(activities).values(
                kind=kind,
                deal_id=deal_id,
                contact_id=None,
                description=description,
                occurred_at=occurred,
                follow_up_on=follow_up,
                follow_up_done=done,
                created_at=NOW,
                updated_at=NOW,
            )
        )
        primary_key = result.inserted_primary_key
        assert primary_key is not None
        return primary_key[0]


def get(client, period="this_year"):
    r = client.get(f"/api/dashboard?period={period}")
    assert r.status_code == 200, r.text
    return r.json()


def months(body):
    return {
        m["month"]: (m["deals_won"], m["revenue_cents"])
        for m in body["revenue_won_by_month"]
    }


def test_won_deals_are_counted_in_the_month_of_won_at_with_zero_months_present(client):
    add_deal("won", 100_00, won_at=datetime(2026, 3, 10))
    add_deal("won", 200_00, won_at=datetime(2026, 3, 20))
    add_deal("won", 50_00, won_at=datetime(2026, 6, 2, 12))
    add_deal("won", 999_00, won_at=datetime(2025, 12, 31, 12))  # last year
    add_deal("lost", 999_00)
    body = get(client)
    assert list(months(body)) == [
        "2026-01",
        "2026-02",
        "2026-03",
        "2026-04",
        "2026-05",
        "2026-06",
    ]
    assert months(body)["2026-03"] == (2, 300_00)
    assert months(body)["2026-02"] == (0, 0)
    assert months(body)["2026-06"] == (1, 50_00)
    assert (body["deals_won"], body["revenue_won_cents"]) == (3, 350_00)


def test_every_period_preset(client):
    add_deal("won", 10_00, won_at=datetime(2026, 6, 2))
    add_deal("won", 20_00, won_at=datetime(2026, 4, 2))
    add_deal("won", 40_00, won_at=datetime(2026, 1, 20))
    add_deal("won", 80_00, won_at=datetime(2025, 8, 5))
    add_deal("won", 160_00, won_at=datetime(2025, 3, 5))
    expected = {
        "this_month": (1, ["2026-06"]),
        "this_quarter": (2, ["2026-04", "2026-05", "2026-06"]),
        "this_year": (3, None),
        "last_12_months": (4, None),
        "last_year": (2, None),
    }
    # won figures: month / quarter / year / 12 months from 2025-07 / calendar 2025
    totals = {
        "this_month": 10_00,
        "this_quarter": 30_00,
        "this_year": 70_00,
        "last_12_months": 150_00,
        "last_year": 240_00,
    }
    for period, (_, month_list) in expected.items():
        body = get(client, period)
        assert body["revenue_won_cents"] == totals[period], period
        if month_list:
            assert [m["month"] for m in body["revenue_won_by_month"]] == month_list
    assert len(get(client, "last_12_months")["revenue_won_by_month"]) == 12
    assert (
        get(client, "last_12_months")["revenue_won_by_month"][0]["month"] == "2025-07"
    )
    assert [m["month"] for m in get(client, "last_year")["revenue_won_by_month"]][
        0
    ] == "2025-01"
    assert len(get(client, "last_year")["revenue_won_by_month"]) == 12
    assert client.get("/api/dashboard?period=bogus").status_code == 422


def test_month_buckets_use_local_time():
    old_tz = os.environ.get("TZ")
    os.environ["TZ"] = "America/New_York"
    time.tzset()
    try:
        # 02:00 UTC on 1 April is 22:00 on 31 March in New York.
        add_deal("won", 100_00, won_at=datetime(2026, 4, 1, 2, 0))
        from fastapi.testclient import TestClient
        from app.main import app

        body = TestClient(app).get("/api/dashboard?period=this_year").json()
        assert months(body)["2026-03"] == (1, 100_00)
        assert months(body)["2026-04"] == (0, 0)
    finally:
        if old_tz is None:
            del os.environ["TZ"]
        else:
            os.environ["TZ"] = old_tz
        time.tzset()


def test_headline_open_pipeline_and_expected_revenue(client):
    add_deal("qualified", 1000_00)  # 20%
    add_deal("negotiation", 500_00)  # 70%
    add_deal("won", 9999_00, won_at=datetime(2026, 5, 1))
    add_deal("lost", 7777_00)
    body = get(client)
    assert body["open_pipeline_value_cents"] == 1500_00
    assert body["expected_revenue_cents"] == 200_00 + 350_00
    by_stage = {s["stage"]: s for s in body["open_pipeline_by_stage"]}
    assert list(by_stage) == ["new", "qualified", "proposal", "negotiation"]
    assert (
        by_stage["qualified"]["count"] == 1
        and by_stage["qualified"]["value_cents"] == 1000_00
    )
    assert by_stage["new"]["count"] == 0


def test_value_reaching_each_stage_excludes_lost(client):
    add_deal("new", 10_00)
    add_deal("qualified", 20_00)
    add_deal("proposal", 40_00)
    add_deal("negotiation", 80_00)
    add_deal("won", 160_00, won_at=datetime(2026, 5, 1))
    add_deal("lost", 1000_00)
    reach = {r["stage"]: r["value_cents"] for r in get(client)["value_reaching_stage"]}
    assert reach == {
        "new": 310_00,
        "qualified": 300_00,
        "proposal": 280_00,
        "negotiation": 240_00,
        "won": 160_00,
    }


def test_follow_ups_overdue_coming_up_and_done_excluded(client):
    today = dates.today()
    overdue = add_activity(follow_up=today - timedelta(days=1), description="overdue")
    due_today = add_activity(follow_up=today, description="today")
    edge = add_activity(follow_up=today + timedelta(days=30), description="day 30")
    add_activity(follow_up=today + timedelta(days=31), description="too far")
    add_activity(follow_up=today - timedelta(days=3), done=True, description="done")
    add_activity(follow_up=None, description="none")
    body = get(client)["follow_ups"]
    assert [a["id"] for a in body["overdue"]] == [overdue]
    assert [a["id"] for a in body["coming_up"]] == [due_today, edge]


def test_recent_activity_is_the_latest_ten(client):
    ids = [
        add_activity(occurred=NOW - timedelta(hours=i), description=f"a{i}")
        for i in range(12)
    ]
    recent = get(client)["recent_activity"]
    assert len(recent) == 10
    assert [a["id"] for a in recent] == ids[:10]


def test_marking_follow_up_done_removes_it_from_the_dashboard(client):
    a = add_activity(follow_up=dates.today(), deal_id=add_deal())
    assert get(client)["follow_ups"]["coming_up"]
    client.patch(f"/api/activities/{a}", json={"follow_up_done": True})
    assert not get(client)["follow_ups"]["coming_up"]
