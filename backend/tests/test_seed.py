from fastapi.testclient import TestClient
from sqlalchemy import func, select

from app import seed
from app.core import db
from app.crm.activities.tables import activities
from app.crm.contacts.tables import contacts
from app.crm.deals.tables import STAGES, deals
from app.crm.organizations.tables import organizations
from app.main import app


def counts():
    with db.get_engine().connect() as c:
        return [
            c.scalar(select(func.count()).select_from(t))
            for t in (organizations, contacts, deals, activities)
        ]


def test_sample_data_shape(client):
    seed.reset()
    orgs, ppl, dls, acts = counts()
    assert (orgs, ppl, dls, acts) == (12, 30, 40, 60)
    with db.get_engine().connect() as c:
        industries = c.scalar(
            select(func.count(func.distinct(organizations.c.industry)))
        )
        assert industries is not None and industries >= 6
        assert {r[0] for r in c.execute(select(contacts.c.status))} == {
            "lead",
            "qualified",
            "customer",
        }
        assert {r[0] for r in c.execute(select(deals.c.stage))} == set(STAGES)
        won = c.execute(select(deals.c.won_at).where(deals.c.stage == "won")).fetchall()
        assert all(r[0] is not None for r in won)
        assert c.scalar(select(func.count(func.distinct(activities.c.kind)))) == 4
    pipeline = client.get("/api/deals?page_size=200").json()["items"]
    assert sum(1 for d in pipeline if d["late"]) >= 3
    follow = client.get("/api/dashboard").json()["follow_ups"]
    assert follow["overdue"] and follow["coming_up"]


def test_deal_contacts_belong_to_the_deal_organization(client):
    seed.reset()
    with db.get_engine().connect() as c:
        rows = c.execute(
            select(deals.c.organization_id, contacts.c.organization_id).select_from(
                deals.join(contacts, contacts.c.id == deals.c.contact_id)
            )
        ).fetchall()
    assert rows and all(a == b for a, b in rows)


def test_reset_is_repeatable():
    seed.reset()
    first = counts()
    seed.reset()
    assert counts() == first


def test_new_database_seeds_itself(tmp_path, monkeypatch):
    monkeypatch.setenv("ACCOUNTABLE_DB", str(tmp_path / "fresh.db"))
    with TestClient(app) as c:
        assert c.get("/api/organizations").json()["total"] == 12
    # An existing database is left alone, not seeded again.
    with TestClient(app) as c:
        c.delete("/api/deals/1")
    with TestClient(app) as c:
        assert c.get("/api/deals/1").status_code == 404
