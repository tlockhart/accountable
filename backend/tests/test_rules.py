from datetime import date, datetime

import pytest

from app.crm.deals.service import (
    STAGE_PROBABILITY,
    expected_revenue_cents,
    is_late,
    stage_effects,
)

TODAY = date(2026, 6, 15)
NOW = datetime(2026, 6, 15, 12, 0)


@pytest.mark.parametrize(
    "stage,probability",
    [
        ("new", 5),
        ("qualified", 20),
        ("proposal", 40),
        ("negotiation", 70),
        ("won", 100),
        ("lost", 0),
    ],
)
def test_default_probability_per_stage(stage, probability):
    assert STAGE_PROBABILITY[stage] == probability
    assert (
        stage_effects("new", stage, None, None, TODAY, NOW)["probability"]
        == probability
    )


def test_won_and_lost_fill_a_blank_close_date_but_keep_an_entered_one():
    assert (
        stage_effects("proposal", "won", None, None, TODAY, NOW)["close_date"] == TODAY
    )
    assert (
        stage_effects("proposal", "lost", None, None, TODAY, NOW)["close_date"] == TODAY
    )
    assert "close_date" not in stage_effects(
        "proposal", "won", date(2026, 1, 1), None, TODAY, NOW
    )


def test_won_at_is_set_cleared_and_set_again():
    assert stage_effects("negotiation", "won", None, None, TODAY, NOW)["won_at"] == NOW
    assert stage_effects("won", "proposal", TODAY, NOW, TODAY, NOW)["won_at"] is None
    assert stage_effects("proposal", "won", TODAY, None, TODAY, NOW)["won_at"] == NOW
    assert "won_at" not in stage_effects("won", "won", TODAY, NOW, TODAY, NOW)


def test_lost_does_not_touch_won_at():
    assert "won_at" not in stage_effects("proposal", "lost", None, None, TODAY, NOW)


def test_late_only_for_open_stages_with_a_past_close_date():
    yesterday, tomorrow = date(2026, 6, 14), date(2026, 6, 16)
    for stage in ("new", "qualified", "proposal", "negotiation"):
        assert is_late(stage, yesterday, TODAY)
        assert not is_late(stage, TODAY, TODAY)
        assert not is_late(stage, tomorrow, TODAY)
    assert not is_late("new", None, TODAY)
    assert not is_late("won", yesterday, TODAY)
    assert not is_late("lost", yesterday, TODAY)


def test_expected_revenue_is_value_times_probability():
    assert expected_revenue_cents(4_800_000, 40) == 1_920_000
    assert expected_revenue_cents(0, 70) == 0


def test_expected_revenue_rounds_half_a_cent_up():
    assert expected_revenue_cents(50, 1) == 1
    assert expected_revenue_cents(149, 1) == 1
