
from app.core import db

from .sample import seed_sample, seed_scale


def reset(scale: int | None = None) -> None:
    """Drop everything and refill the database with the sample data."""
    engine = db.get_engine()
    db.metadata.drop_all(engine)
    db.create_tables()
    with engine.begin() as conn:
        seed_sample(conn)
        if scale:
            seed_scale(conn, scale)
