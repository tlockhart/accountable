import pytest


def test_activity_needs_a_deal_or_a_contact(client):
    r = client.post(
        "/api/activities",
        json={
            "kind": "note",
            "description": "x",
            "occurred_at": "2026-03-01T10:00:00Z",
        },
    )
    assert r.status_code == 422 and "deal_id" in r.json()["fields"]


def test_required_activity_fields(client, api):
    deal = api.deal()
    r = client.post("/api/activities", json={"deal_id": deal["id"]})
    assert r.status_code == 422
    assert {"kind", "description", "occurred_at"} <= set(r.json()["fields"])


def test_logging_from_a_deal_links_the_main_contact_unless_cleared(client, api):
    org = api.org()
    contact = api.contact(org["id"])
    deal = api.deal(organization_id=org["id"], contact_id=contact["id"])
    linked = api.activity(deal_id=deal["id"])
    assert (
        linked["contact_id"] == contact["id"] and linked["contact_name"] == "Jo Bloggs"
    )
    cleared = api.activity(deal_id=deal["id"], contact_id=None)
    assert cleared["contact_id"] is None


def test_stage_change_entries_cannot_be_edited_or_deleted(client, api):
    deal = api.deal()
    client.patch(f"/api/deals/{deal['id']}", json={"stage": "qualified"})
    entry = client.get(f"/api/deals/{deal['id']}/timeline").json()["items"][0]
    assert (
        client.patch(
            f"/api/activities/{entry['id']}", json={"description": "x"}
        ).status_code
        == 403
    )
    assert client.delete(f"/api/activities/{entry['id']}").status_code == 403
    assert (
        client.post(
            "/api/activities",
            json={
                "kind": "stage_change",
                "deal_id": deal["id"],
                "description": "x",
                "occurred_at": "2026-03-01T10:00:00Z",
            },
        ).status_code
        == 422
    )


def test_edit_delete_and_follow_up_done(client, api):
    deal = api.deal()
    a = api.activity(deal_id=deal["id"], follow_up_on="2020-01-01")
    assert a["follow_up_overdue"] is True and a["follow_up_done"] is False
    r = client.patch(
        f"/api/activities/{a['id']}",
        json={"follow_up_done": True, "description": "Edited"},
    ).json()
    assert (
        r["follow_up_done"] is True
        and r["follow_up_overdue"] is False
        and r["description"] == "Edited"
    )
    assert client.delete(f"/api/activities/{a['id']}").status_code == 204


def test_timestamps_with_an_offset_are_stored_as_utc(api):
    deal = api.deal()
    a = api.activity(deal_id=deal["id"], occurred_at="2026-03-01T10:00:00+02:00")
    assert a["occurred_at"] == "2026-03-01T08:00:00Z"


# --- timelines ----------------------------------------------------------------


def test_timeline_order_and_paging(client, api):
    deal = api.deal()
    for hour in (9, 12, 10):
        api.activity(
            deal_id=deal["id"],
            occurred_at=f"2026-03-01T{hour:02d}:00:00Z",
            description=f"at {hour}",
        )
    items = client.get(f"/api/deals/{deal['id']}/timeline").json()["items"]
    assert [i["description"] for i in items] == ["at 12", "at 10", "at 9"]
    page = client.get(f"/api/deals/{deal['id']}/timeline?page_size=2&page=2").json()
    assert page["total"] == 3 and [i["description"] for i in page["items"]] == ["at 9"]


def test_organization_timeline_has_deal_and_contact_activities_once_each(client, api):
    org, other = api.org("Acme"), api.org("Other")
    contact = api.contact(org["id"])
    deal = api.deal(organization_id=org["id"])
    both = api.activity(
        deal_id=deal["id"], contact_id=contact["id"], description="both"
    )
    deal_only = api.activity(
        deal_id=deal["id"], contact_id=None, description="deal only"
    )
    contact_only = api.activity(contact_id=contact["id"], description="contact only")
    api.activity(
        deal_id=api.deal(organization_id=other["id"])["id"], description="elsewhere"
    )
    page = client.get(f"/api/organizations/{org['id']}/timeline").json()
    assert sorted(i["id"] for i in page["items"]) == sorted(
        [both["id"], deal_only["id"], contact_only["id"]]
    )
    assert page["total"] == 3


def test_contact_timeline_only_has_direct_activities(client, api):
    org = api.org()
    contact = api.contact(org["id"])
    deal = api.deal(organization_id=org["id"], contact_id=contact["id"])
    direct = api.activity(contact_id=contact["id"], description="direct")
    api.activity(deal_id=deal["id"], contact_id=None, description="deal only")
    items = client.get(f"/api/contacts/{contact['id']}/timeline").json()["items"]
    assert [i["id"] for i in items] == [direct["id"]]


@pytest.mark.parametrize("path", ["organizations", "contacts", "deals"])
def test_timeline_of_missing_record_is_404(client, path):
    assert client.get(f"/api/{path}/999/timeline").status_code == 404
