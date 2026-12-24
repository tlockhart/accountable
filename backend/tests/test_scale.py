import time

import pytest

from app import seed

LIMIT_SECONDS = 1.0


@pytest.fixture
def big(client):
    seed.reset(scale=10_000)
    return client


@pytest.mark.parametrize(
    "path",
    [
        "/api/organizations?q=Organization 9&sort=open_value_cents&order=desc",
        "/api/organizations?sort=contacts_count&order=desc&page=50",
        "/api/contacts?q=contact1&status=lead",
        "/api/deals?stage=won&sort=close_date&page=30",
        "/api/deals?q=deal 5&sort=organization_name",
        "/api/pipeline",
        "/api/pipeline/new/cards?page=40",
        "/api/dashboard?period=last_12_months",
        "/api/organizations/5/timeline",
    ],
)
def test_screens_load_in_about_a_second(big, path):
    start = time.perf_counter()
    r = big.get(path)
    elapsed = time.perf_counter() - start
    assert r.status_code == 200
    assert elapsed < LIMIT_SECONDS, f"{path} took {elapsed:.2f}s"


def test_a_move_completes_in_about_a_second(big):
    cards = big.get("/api/pipeline/new/cards?page=3").json()["items"]
    start = time.perf_counter()
    r = big.post(
        f"/api/deals/{cards[5]['id']}/move",
        json={"stage": "proposal", "after_id": None, "before_id": None},
    )
    assert r.status_code == 200
    assert time.perf_counter() - start < LIMIT_SECONDS
