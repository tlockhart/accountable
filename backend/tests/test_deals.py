from datetime import datetime

from sqlalchemy import update

from app.core import dates, db
from app.crm.deals.tables import deals


def _stages(client, stage):
    return [d["id"] for d in client.get(f"/api/pipeline/{stage}/cards").json()["items"]]


def test_new_deal_defaults(api):
    deal = api.deal()
    assert (
        deal["stage"] == "new" and deal["probability"] == 5 and deal["won_at"] is None
    )


def test_new_deal_in_a_stage_starts_with_its_probability_unless_entered(api):
    assert api.deal(stage="proposal")["probability"] == 40
    assert api.deal(stage="proposal", probability=55)["probability"] == 55


def test_creating_a_won_deal_fills_close_date_and_won_at(api):
    dates.set_now(datetime(2026, 6, 15, 15, 0))
    deal = api.deal(stage="won")
    assert deal["close_date"] == dates.today().isoformat()
    assert deal["won_at"] == "2026-06-15T15:00:00Z" and deal["probability"] == 100


def test_manual_probability_is_kept_until_the_stage_changes(client, api):
    deal = api.deal()
    r = client.patch(f"/api/deals/{deal['id']}", json={"probability": 33})
    assert r.json()["probability"] == 33
    r = client.patch(f"/api/deals/{deal['id']}", json={"name": "Renamed"})
    assert r.json()["probability"] == 33
    r = client.patch(f"/api/deals/{deal['id']}", json={"stage": "qualified"})
    assert r.json()["probability"] == 20


def test_won_lost_close_date_and_won_at_through_patch(client, api):
    dates.set_now(datetime(2026, 6, 15, 15, 0))
    blank = api.deal()
    won = client.patch(f"/api/deals/{blank['id']}", json={"stage": "won"}).json()
    assert (
        won["close_date"] == dates.today().isoformat()
        and won["won_at"]
        and won["probability"] == 100
    )
    back = client.patch(f"/api/deals/{blank['id']}", json={"stage": "proposal"}).json()
    assert (
        back["won_at"] is None and back["close_date"] == dates.today().isoformat()
    )  # kept
    again = client.patch(f"/api/deals/{blank['id']}", json={"stage": "won"}).json()
    assert again["won_at"] is not None

    dated = api.deal(close_date="2026-01-31")
    lost = client.patch(f"/api/deals/{dated['id']}", json={"stage": "lost"}).json()
    assert (
        lost["close_date"] == "2026-01-31"
        and lost["probability"] == 0
        and lost["won_at"] is None
    )


def test_patch_stage_change_writes_a_timeline_entry(client, api):
    deal = api.deal()
    client.patch(f"/api/deals/{deal['id']}", json={"stage": "proposal"})
    entry = client.get(f"/api/deals/{deal['id']}/timeline").json()["items"][0]
    assert (entry["kind"], entry["from_stage"], entry["to_stage"]) == (
        "stage_change",
        "new",
        "proposal",
    )


def test_late_flag_and_expected_revenue(client, api):
    dates.set_now(datetime(2026, 6, 15, 12, 0))
    late = api.deal(close_date="2026-06-14", value_cents=100_000, stage="qualified")
    ok = api.deal("ok", close_date="2026-06-15")
    won = api.deal("won", close_date="2026-01-01", stage="won")
    assert late["late"] and late["expected_revenue_cents"] == 20_000
    assert not ok["late"] and not won["late"]


# --- move and ordering ------------------------------------------------------


def _move(client, deal, stage, before=None, after=None):
    r = client.post(
        f"/api/deals/{deal['id']}/move",
        json={"stage": stage, "before_id": before, "after_id": after},
    )
    assert r.status_code == 200, r.text
    return r.json()


def test_move_into_an_empty_column_sets_stage_probability_and_entry(client, api):
    deal = api.deal()
    body = _move(client, deal, "negotiation")
    assert body["deal"]["stage"] == "negotiation" and body["deal"]["probability"] == 70
    columns = {c["stage"]: c for c in body["columns"]}
    assert columns["new"]["count"] == 0 and columns["negotiation"]["count"] == 1
    entries = client.get(f"/api/deals/{deal['id']}/timeline").json()["items"]
    assert entries[0]["to_stage"] == "negotiation"


def test_move_returns_updated_totals(client, api):
    a = api.deal("a", value_cents=100_000)
    b = api.deal("b", value_cents=50_000)
    body = _move(client, a, "proposal")
    columns = {c["stage"]: c for c in body["columns"]}
    assert columns["proposal"]["total_value"] == 100_000
    assert columns["proposal"]["expected_revenue"] == 40_000
    assert columns["new"]["total_value"] == 50_000
    assert (
        body["open_total_value"] == 150_000
        and body["open_expected_revenue"] == 40_000 + 2_500
    )
    _move(client, b, "won")
    assert (
        client.post(f"/api/deals/{b['id']}/move", json={"stage": "won"}).json()[
            "open_total_value"
        ]
        == 100_000
    )


def test_drop_between_first_and_last(client, api):
    a, b, c = (api.deal(n) for n in "abc")
    assert _stages(client, "new") == [a["id"], b["id"], c["id"]]
    _move(client, c, "new", before=a["id"])  # first
    assert _stages(client, "new") == [c["id"], a["id"], b["id"]]
    _move(client, c, "new", after=b["id"])  # last
    assert _stages(client, "new") == [a["id"], b["id"], c["id"]]
    _move(client, c, "new", before=b["id"], after=a["id"])  # between
    assert _stages(client, "new") == [a["id"], c["id"], b["id"]]


def test_drop_in_another_column_between_cards_and_no_stage_entry_within_a_column(
    client, api
):
    p1, p2 = api.deal("p1", stage="proposal"), api.deal("p2", stage="proposal")
    mover = api.deal("m")
    _move(client, mover, "proposal", before=p2["id"], after=p1["id"])
    assert _stages(client, "proposal") == [p1["id"], mover["id"], p2["id"]]
    _move(client, mover, "proposal", before=p1["id"])
    assert (
        len(client.get(f"/api/deals/{mover['id']}/timeline").json()["items"]) == 1
    )  # only the first move


def test_positions_that_get_too_close_are_renumbered(client, api):
    a, b, c = (api.deal(n) for n in "abc")
    with db.get_engine().begin() as conn:
        conn.execute(update(deals).where(deals.c.id == a["id"]).values(position=1.0))
        conn.execute(
            update(deals).where(deals.c.id == b["id"]).values(position=1.0000001)
        )
        conn.execute(update(deals).where(deals.c.id == c["id"]).values(position=5.0))
    _move(client, c, "new", before=b["id"], after=a["id"])
    cards = client.get("/api/pipeline/new/cards").json()["items"]
    assert [d["id"] for d in cards] == [a["id"], c["id"], b["id"]]
    assert len({d["position"] for d in cards}) == 3
    assert max(d["position"] for d in cards) - min(d["position"] for d in cards) > 1


def test_a_neighbour_from_another_column_is_rejected(client, api):
    a = api.deal("a")
    other = api.deal("other", stage="won")
    r = client.post(
        f"/api/deals/{a['id']}/move", json={"stage": "new", "after_id": other["id"]}
    )
    assert r.status_code == 422


def test_move_is_one_transaction(client, api, monkeypatch):
    deal = api.deal(stage="qualified")

    def boom(*_args, **_kwargs):
        raise RuntimeError("write failed")

    # Totals are read after the deal and its timeline entry are written.
    monkeypatch.setattr("app.pipeline.service.board_totals", boom)
    r = client.post(f"/api/deals/{deal['id']}/move", json={"stage": "won"})
    assert r.status_code == 500
    got = client.get(f"/api/deals/{deal['id']}").json()
    assert got["stage"] == "qualified" and got["won_at"] is None
    assert client.get(f"/api/deals/{deal['id']}/timeline").json()["total"] == 0


def test_move_to_won_matches_the_patch_rules(client, api):
    dates.set_now(datetime(2026, 6, 15, 15, 0))
    deal = api.deal()
    won = _move(client, deal, "won")["deal"]
    assert (
        won["won_at"] == "2026-06-15T15:00:00Z"
        and won["close_date"] == dates.today().isoformat()
    )
    back = _move(client, deal, "negotiation")["deal"]
    assert back["won_at"] is None and back["close_date"] == dates.today().isoformat()


def test_pipeline_board_and_paging(client, api):
    for i in range(55):
        api.deal(f"d{i}")
    board = client.get("/api/pipeline").json()
    new = next(c for c in board["columns"] if c["stage"] == "new")
    assert new["count"] == 55 and len(new["cards"]) == 50
    page2 = client.get("/api/pipeline/new/cards?page=2").json()
    assert len(page2["items"]) == 5 and page2["total"] == 55
