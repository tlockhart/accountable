import pytest
from fastapi.testclient import TestClient

from app.core import db, dates
from app.main import app


@pytest.fixture(autouse=True)
def database(tmp_path, monkeypatch):
    monkeypatch.setenv("ACCOUNTABLE_DB", str(tmp_path / "test.db"))
    db.create_tables()
    yield
    dates.set_now(None)
    db.get_engine().dispose()


@pytest.fixture
def client():
    # Server errors come back as 500 responses so rollback behaviour can be checked.
    return TestClient(app, raise_server_exceptions=False)


@pytest.fixture
def conn():
    with db.get_engine().begin() as connection:
        yield connection


class Api:
    def __init__(self, client):
        self.c = client

    def org(self, name="Acme Ltd", **extra):
        r = self.c.post(
            "/api/organizations",
            json={"name": name, "confirm_duplicate": True, **extra},
        )
        assert r.status_code == 201, r.text
        return r.json()

    def contact(self, org_id, name="Jo Bloggs", **extra):
        r = self.c.post(
            "/api/contacts",
            json={
                "name": name,
                "organization_id": org_id,
                "confirm_duplicate": True,
                **extra,
            },
        )
        assert r.status_code == 201, r.text
        return r.json()

    def deal(self, name="Big deal", **extra):
        r = self.c.post("/api/deals", json={"name": name, **extra})
        assert r.status_code == 201, r.text
        return r.json()

    def activity(self, **body):
        body.setdefault("kind", "note")
        body.setdefault("description", "Spoke to them")
        body.setdefault("occurred_at", "2026-03-01T10:00:00Z")
        r = self.c.post("/api/activities", json=body)
        assert r.status_code == 201, r.text
        return r.json()


@pytest.fixture
def api(client):
    return Api(client)
