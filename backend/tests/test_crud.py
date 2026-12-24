from datetime import datetime

import pytest
from sqlalchemy import text

from app.core import dates, db


def test_foreign_keys_are_enabled():
    with db.get_engine().connect() as c:
        assert c.execute(text("PRAGMA foreign_keys")).scalar() == 1


# --- validation -------------------------------------------------------------


def test_required_fields_and_error_shape(client):
    r = client.post("/api/organizations", json={})
    assert r.status_code == 422
    assert r.json()["fields"]["name"]
    r = client.post("/api/contacts", json={"name": "A"})
    assert r.status_code == 422 and "organization_id" in r.json()["fields"]
    r = client.post("/api/organizations", json={"name": "   "})
    assert r.status_code == 422 and r.json()["fields"]["name"] == "Name is required"
    assert "detail" in r.json()


def test_email_is_checked(client, api):
    org = api.org()
    r = client.post(
        "/api/contacts",
        json={"name": "A", "organization_id": org["id"], "email": "nope"},
    )
    assert r.status_code == 422 and "email" in r.json()["fields"]


def test_website_gets_https_and_bad_ones_are_rejected(client):
    r = client.post(
        "/api/organizations", json={"name": "Site", "website": "example.com"}
    )
    assert r.json()["website"] == "https://example.com"
    r = client.post("/api/organizations", json={"name": "Bad", "website": "not a url"})
    assert r.status_code == 422 and "website" in r.json()["fields"]


@pytest.mark.parametrize(
    "body",
    [
        {"value_cents": -1},
        {"probability": 101},
        {"probability": -1},
        {"probability": 12.5},
    ],
)
def test_deal_number_rules(client, body):
    r = client.post("/api/deals", json={"name": "D", **body})
    assert r.status_code == 422
    assert set(r.json()["fields"]) <= {"value_cents", "probability"}


def test_deal_contact_must_belong_to_the_deals_organization(client, api):
    a, b = api.org("A Co"), api.org("B Co")
    contact = api.contact(a["id"])
    ok = client.post(
        "/api/deals",
        json={"name": "D", "organization_id": a["id"], "contact_id": contact["id"]},
    )
    assert ok.status_code == 201
    bad = client.post(
        "/api/deals",
        json={"name": "D", "organization_id": b["id"], "contact_id": contact["id"]},
    )
    assert bad.status_code == 422 and "contact_id" in bad.json()["fields"]
    deal = ok.json()
    bad = client.patch(f"/api/deals/{deal['id']}", json={"organization_id": b["id"]})
    assert bad.status_code == 422


def test_missing_record_is_404(client):
    assert client.get("/api/deals/999").status_code == 404
    assert client.delete("/api/contacts/999").status_code == 404


# --- duplicate warnings -------------------------------------------------------


def test_duplicate_organization_name_warns_then_saves_when_confirmed(client, api):
    api.org("Acme Ltd")
    r = client.post("/api/organizations", json={"name": "ACME LTD"})
    assert r.status_code == 409 and r.json()["warnings"]
    r = client.post(
        "/api/organizations", json={"name": "ACME LTD", "confirm_duplicate": True}
    )
    assert r.status_code == 201 and r.json()["warnings"]
    assert client.get("/api/organizations").json()["total"] == 2


def test_duplicate_contact_email_warns_then_saves_when_confirmed(client, api):
    org = api.org()
    api.contact(org["id"], email="jo@acme.com")
    body = {"name": "Other", "organization_id": org["id"], "email": "JO@acme.com"}
    r = client.post("/api/contacts", json=body)
    assert r.status_code == 409 and r.json()["warnings"]
    assert (
        client.post(
            "/api/contacts", json={**body, "confirm_duplicate": True}
        ).status_code
        == 201
    )


def test_editing_a_record_does_not_warn_about_itself(client, api):
    org = api.org("Acme Ltd")
    assert (
        client.patch(
            f"/api/organizations/{org['id']}", json={"name": "Acme Ltd", "notes": "x"}
        ).status_code
        == 200
    )


# --- delete rules -------------------------------------------------------------


def test_organization_with_contacts_cannot_be_deleted(client, api):
    org = api.org("Acme Ltd")
    api.contact(org["id"], "Jo")
    api.contact(org["id"], "Sam")
    impact = client.get(f"/api/organizations/{org['id']}/delete-impact").json()
    assert impact["blocked"] and impact["contacts_count"] == 2
    r = client.delete(f"/api/organizations/{org['id']}")
    assert r.status_code == 409
    assert "Acme Ltd has 2 contacts. Move or delete them first." == r.json()["detail"]
    assert {c["name"] for c in r.json()["contacts"]} == {"Jo", "Sam"}


def test_organization_without_contacts_is_cleared_from_its_deals(client, api):
    dates.set_now(datetime(2026, 3, 1, 9, 0))
    org = api.org()
    deal = api.deal(organization_id=org["id"])
    impact = client.get(f"/api/organizations/{org['id']}/delete-impact").json()
    assert not impact["blocked"] and impact["deals_count"] == 1
    dates.set_now(datetime(2026, 3, 2, 9, 0))
    assert client.delete(f"/api/organizations/{org['id']}").status_code == 204
    got = client.get(f"/api/deals/{deal['id']}").json()
    assert got["organization_id"] is None and got["contact_id"] is None
    assert got["updated_at"] > deal["updated_at"]


def test_deleting_a_contact_clears_deals_and_activities(client, api):
    org = api.org()
    contact = api.contact(org["id"])
    deal = api.deal(organization_id=org["id"], contact_id=contact["id"])
    with_deal = api.activity(deal_id=deal["id"], contact_id=contact["id"])
    contact_only = api.activity(contact_id=contact["id"])
    impact = client.get(f"/api/contacts/{contact['id']}/delete-impact").json()
    assert impact == {
        "name": "Jo Bloggs",
        "deals_count": 1,
        "activities_cleared_count": 1,
        "activities_deleted_count": 1,
    }
    assert client.delete(f"/api/contacts/{contact['id']}").status_code == 204
    assert client.get(f"/api/deals/{deal['id']}").json()["contact_id"] is None
    timeline = client.get(f"/api/deals/{deal['id']}/timeline").json()["items"]
    assert [a["id"] for a in timeline] == [with_deal["id"]]
    assert timeline[0]["contact_id"] is None
    # The contact-only activity is gone, so no activity is left on no timeline.
    assert (
        client.patch(
            f"/api/activities/{contact_only['id']}", json={"description": "x"}
        ).status_code
        == 404
    )


def test_changing_a_contacts_organization_clears_it_from_deals(client, api):
    a, b = api.org("A Co"), api.org("B Co")
    contact = api.contact(a["id"])
    deal = api.deal(organization_id=a["id"], contact_id=contact["id"])
    assert client.get(f"/api/contacts/{contact['id']}").json()["deals_count"] == 1
    r = client.patch(
        f"/api/contacts/{contact['id']}", json={"organization_id": b["id"]}
    )
    assert r.status_code == 200
    assert client.get(f"/api/deals/{deal['id']}").json()["contact_id"] is None


def test_deleting_a_deal_removes_all_its_activities(client, api):
    deal = api.deal()
    api.activity(deal_id=deal["id"])
    api.activity(deal_id=deal["id"], kind="call")
    client.patch(
        f"/api/deals/{deal['id']}", json={"stage": "qualified"}
    )  # writes a stage entry
    assert (
        client.get(f"/api/deals/{deal['id']}/delete-impact").json()["activities_count"]
        == 3
    )
    assert client.delete(f"/api/deals/{deal['id']}").status_code == 204
    from app.crm.activities.tables import activities

    with db.get_engine().connect() as c:
        assert c.execute(activities.select()).fetchall() == []


# --- lists --------------------------------------------------------------------


def test_search_is_case_insensitive_contains_across_the_right_fields(client, api):
    o1 = api.org("Harbor Foods", industry="Hospitality")
    api.org("Other Co", industry="Retail")
    c1 = api.contact(o1["id"], "Jo Bloggs", email="jo@harbor.com")
    api.deal("Big Website", organization_id=o1["id"], contact_id=c1["id"])
    assert client.get("/api/organizations?q=HARB").json()["total"] == 1
    assert client.get("/api/organizations?q=hospital").json()["total"] == 1  # industry
    assert client.get("/api/contacts?q=jo@harbor").json()["total"] == 1  # email
    assert client.get("/api/contacts?q=bloggs").json()["total"] == 1
    assert client.get("/api/deals?q=website").json()["total"] == 1
    assert client.get("/api/deals?q=zzz").json()["total"] == 0
    assert (
        client.get("/api/organizations?q=100%25").json()["total"] == 0
    )  # % is literal


def test_sort_both_ways_and_unknown_sort(client, api):
    for name in ("Bravo", "alpha", "Charlie"):
        api.org(name)

    def names(query):
        return [
            i["name"] for i in client.get(f"/api/organizations?{query}").json()["items"]
        ]

    assert names("sort=name&order=asc") == ["alpha", "Bravo", "Charlie"]
    assert names("sort=name&order=desc") == ["Charlie", "Bravo", "alpha"]
    assert client.get("/api/organizations?sort=bogus").status_code == 422


def test_status_and_stage_filters(client, api):
    org = api.org()
    api.contact(org["id"], "A", status="lead")
    api.contact(org["id"], "B", status="customer")
    api.deal("D1", stage="won")
    api.deal("D2")
    assert [
        c["name"] for c in client.get("/api/contacts?status=customer").json()["items"]
    ] == ["B"]
    assert [d["name"] for d in client.get("/api/deals?stage=won").json()["items"]] == [
        "D1"
    ]


def test_paging_and_totals(client, api):
    for i in range(7):
        api.org(f"Org {i}")
    page = client.get("/api/organizations?page_size=3&page=3&sort=name").json()
    assert page["total"] == 7 and page["page"] == 3 and len(page["items"]) == 1


def test_organization_counts_in_list(client, api):
    org = api.org()
    contact = api.contact(org["id"])
    api.deal(
        "Open", organization_id=org["id"], value_cents=100_00, contact_id=contact["id"]
    )
    api.deal("Won", organization_id=org["id"], value_cents=900_00, stage="won")
    row = client.get("/api/organizations").json()["items"][0]
    assert (
        row["contacts_count"],
        row["open_deals_count"],
        row["open_value_cents"],
    ) == (1, 1, 10_000)


def test_options_endpoints(client, api):
    a, b = api.org("Alpha"), api.org("Beta")
    api.contact(a["id"], "Jo")
    api.contact(b["id"], "Sam")
    assert [
        o["name"] for o in client.get("/api/options/organizations?q=alp").json()
    ] == ["Alpha"]
    assert [
        o["name"]
        for o in client.get(f"/api/options/contacts?organization_id={b['id']}").json()
    ] == ["Sam"]
