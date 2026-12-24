"""Sample data. Dates are relative to the day the seed runs."""

import random
from datetime import datetime, timedelta

from sqlalchemy import Connection, insert

from app.core import dates
from app.crm.activities.tables import activities
from app.crm.contacts.tables import contacts
from app.crm.deals.service import STAGE_PROBABILITY
from app.crm.deals.tables import deals
from app.crm.organizations.tables import organizations

ORGANIZATIONS = [
    ("Northwind Traders", "northwindtraders.com", "Retail"),
    ("Harbor & Vine", "harborandvine.com", "Hospitality"),
    ("Brightline Dental", "brightlinedental.com", "Healthcare"),
    ("Keystone Logistics", "keystonelogistics.com", "Transport"),
    ("Pinecrest Realty", "pinecrestrealty.com", "Real estate"),
    ("Lumen Studio", "lumenstudio.io", "Design"),
    ("Cobalt Manufacturing", "cobaltmfg.com", "Manufacturing"),
    ("Fernhill Academy", "fernhillacademy.org", "Education"),
    ("Redwood Accounting", "redwoodaccounting.com", "Finance"),
    ("Summit Outdoor Co", "summitoutdoor.com", "Retail"),
    ("Tidewater Health", "tidewaterhealth.org", "Healthcare"),
    ("Orchard Software", "orchardsoftware.dev", "Technology"),
]

FIRST = [
    "Ava",
    "Liam",
    "Maya",
    "Noah",
    "Zoe",
    "Ethan",
    "Priya",
    "Lucas",
    "Nina",
    "Owen",
    "Sofia",
    "Caleb",
    "Hana",
    "Marcus",
    "Elena",
    "Theo",
    "Ruby",
    "Dev",
    "Clara",
    "Isaac",
    "Tara",
    "Jonas",
    "Mei",
    "Felix",
    "Grace",
    "Omar",
    "Lena",
    "Diego",
    "Ivy",
    "Sam",
]
LAST = [
    "Alvarez",
    "Bennett",
    "Chen",
    "Dalton",
    "Evans",
    "Foster",
    "Gupta",
    "Hughes",
    "Ito",
    "Jensen",
    "Kaur",
    "Lopez",
    "Morgan",
    "Nguyen",
    "Okafor",
    "Patel",
    "Quinn",
    "Reyes",
    "Singh",
    "Turner",
    "Usman",
    "Vega",
    "Walsh",
    "Xu",
    "Young",
    "Zhang",
    "Baker",
    "Cole",
    "Dixon",
    "Ellis",
]
TITLES = [
    "Owner",
    "Operations Manager",
    "Finance Director",
    "Head of Sales",
    "Office Manager",
    "Procurement Lead",
    "Managing Director",
    "IT Manager",
]
DEAL_NAMES = [
    "Website redesign",
    "Annual support plan",
    "Equipment upgrade",
    "Training package",
    "Software licences",
    "Fit-out project",
    "Fleet contract",
    "Marketing retainer",
    "Data migration",
    "Branch rollout",
]
NOTES = [
    "Sent over the proposal.",
    "Talked through pricing and next steps.",
    "Asked for a revised quote.",
    "Left a voicemail.",
    "Introduced the wider team.",
    "Confirmed the budget with finance.",
    "Reviewed the contract terms.",
    "Shared case studies by email.",
    "Booked a demo for next week.",
    "Waiting on sign-off from their director.",
]
STAGE_COUNTS = {
    "new": 8,
    "qualified": 7,
    "proposal": 6,
    "negotiation": 6,
    "won": 8,
    "lost": 5,
}
ORDER = ["new", "qualified", "proposal", "negotiation", "won", "lost"]


def seed_sample(conn: Connection, rng_seed: int = 42) -> None:
    rng = random.Random(rng_seed)
    now = dates.utc_now()
    today = dates.today()

    def at(days_ago: float) -> datetime:
        return now - timedelta(days=days_ago, hours=rng.randint(0, 8))

    org_ids = []
    for name, site, industry in ORGANIZATIONS:
        result = conn.execute(
            insert(organizations).values(
                name=name,
                website=f"https://{site}",
                industry=industry,
                notes=None,
                created_at=at(300),
                updated_at=now,
            )
        )
        primary_key = result.inserted_primary_key
        assert primary_key is not None
        org_ids.append(primary_key[0])

    contact_rows = []
    for i in range(30):
        org_index = i % len(org_ids)
        name = f"{FIRST[i]} {LAST[i]}"
        email = f"{FIRST[i].lower()}.{LAST[i].lower()}@{ORGANIZATIONS[org_index][1]}"
        result = conn.execute(
            insert(contacts).values(
                name=name,
                email=email,
                phone=f"555-01{i:02d}",
                job_title=rng.choice(TITLES),
                organization_id=org_ids[org_index],
                status=["lead", "qualified", "customer"][i % 3],
                created_at=at(250),
                updated_at=now,
            )
        )
        primary_key = result.inserted_primary_key
        assert primary_key is not None
        cid = primary_key[0]
        contact_rows.append((cid, org_ids[org_index]))

    stage_list = [s for s in ORDER for _ in range(STAGE_COUNTS[s])]
    positions = {s: 0.0 for s in ORDER}
    deal_rows = []
    late_left = 4
    for i, stage in enumerate(stage_list):
        contact_id, org_id = rng.choice(contact_rows)
        won_at = close = None
        if stage == "won":
            days = 8 + i * 7 % 225  # spread over the past 8 months
            won_at = at(days)
            close = won_at.date()
        elif stage == "lost":
            close = today - timedelta(days=rng.randint(10, 200))
        elif late_left and i % 3 == 0:
            close = today - timedelta(days=rng.randint(3, 40))
            late_left -= 1
        else:
            close = today + timedelta(days=rng.randint(5, 120))
        positions[stage] += 1024.0
        result = conn.execute(
            insert(deals).values(
                name=f"{rng.choice(DEAL_NAMES)} {i + 1}",
                organization_id=org_id,
                contact_id=contact_id if rng.random() < 0.8 else None,
                stage=stage,
                value_cents=rng.randint(8, 150) * 50_000,
                probability=STAGE_PROBABILITY[stage],
                close_date=close,
                won_at=won_at,
                position=positions[stage],
                created_at=at(rng.randint(30, 260)),
                updated_at=now,
            )
        )
        primary_key = result.inserted_primary_key
        assert primary_key is not None
        deal_id = primary_key[0]
        deal_rows.append((deal_id, stage, won_at, contact_id))
    entries = []
    moved = [d for d in deal_rows if d[1] != "new"][:15]
    for deal_id, stage, won_at, _ in moved:
        previous = (
            ORDER[max(ORDER.index(stage) - 1, 0)] if stage != "lost" else "negotiation"
        )
        when = won_at or at(rng.randint(1, 120))
        entries.append(
            dict(
                kind="stage_change",
                deal_id=deal_id,
                contact_id=None,
                description=(
                    f"Moved from {previous.capitalize()} to {stage.capitalize()}"
                ),
                occurred_at=when,
                from_stage=previous,
                to_stage=stage,
                follow_up_on=None,
                follow_up_done=False,
            )
        )
    for i in range(45):
        deal_id, _, _, deal_contact = rng.choice(deal_rows)
        contact_id = deal_contact if rng.random() < 0.7 else rng.choice(contact_rows)[0]
        link_deal = rng.random() < 0.8
        follow_up = None
        done = False
        if i < 8:
            follow_up = today - timedelta(days=rng.randint(1, 12))
        elif i < 18:
            follow_up = today + timedelta(days=rng.randint(0, 14))
        elif i < 22:
            follow_up = today - timedelta(days=rng.randint(5, 30))
            done = True
        entries.append(
            dict(
                kind=rng.choice(["note", "call", "email"]),
                deal_id=deal_id if link_deal or contact_id is None else None,
                contact_id=contact_id,
                description=rng.choice(NOTES),
                occurred_at=at(rng.randint(0, 90)),
                from_stage=None,
                to_stage=None,
                follow_up_on=follow_up,
                follow_up_done=done,
            )
        )
    for e in entries:
        conn.execute(
            insert(activities).values(**e, created_at=e["occurred_at"], updated_at=now)
        )


def seed_scale(conn: Connection, n: int = 10_000, rng_seed: int = 7) -> None:
    """Bulk data for speed checks: n records of each kind."""
    rng = random.Random(rng_seed)
    now = dates.utc_now()
    today = dates.today()
    stamps = {"created_at": now, "updated_at": now}
    conn.execute(
        insert(organizations),
        [
            dict(
                name=f"Organization {i}",
                website=f"https://org{i}.example.com",
                industry=f"Industry {i % 40}",
                notes=None,
                **stamps,
            )
            for i in range(n)
        ],
    )
    conn.execute(
        insert(contacts),
        [
            dict(
                name=f"Contact {i}",
                email=f"contact{i}@example.com",
                phone=None,
                job_title="Manager",
                organization_id=rng.randint(1, n),
                status=["lead", "qualified", "customer"][i % 3],
                **stamps,
            )
            for i in range(n)
        ],
    )
    deal_rows, per_stage = [], {s: 0 for s in ORDER}
    for i in range(n):
        stage = rng.choice(ORDER)
        per_stage[stage] += 1
        deal_rows.append(
            dict(
                name=f"Deal {i}",
                organization_id=rng.randint(1, n),
                contact_id=None,
                stage=stage,
                value_cents=rng.randint(1, 500) * 10_000,
                probability=STAGE_PROBABILITY[stage],
                close_date=today + timedelta(days=rng.randint(-90, 120)),
                won_at=now - timedelta(days=rng.randint(0, 700))
                if stage == "won"
                else None,
                position=per_stage[stage] * 1024.0,
                **stamps,
            )
        )
    conn.execute(insert(deals), deal_rows)
    conn.execute(
        insert(activities),
        [
            dict(
                kind="note",
                deal_id=rng.randint(1, n),
                contact_id=rng.randint(1, n),
                description=f"Note {i}",
                occurred_at=now - timedelta(days=rng.randint(0, 400)),
                follow_up_on=today + timedelta(days=rng.randint(-20, 40))
                if i % 3 == 0
                else None,
                follow_up_done=False,
                from_stage=None,
                to_stage=None,
                **stamps,
            )
            for i in range(n)
        ],
    )
