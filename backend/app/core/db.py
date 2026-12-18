from collections.abc import Iterator
from pathlib import Path

from sqlalchemy import Connection, MetaData, create_engine, event
from sqlalchemy.engine import Engine

from .config import db_path

metadata = MetaData()

_engine: Engine | None = None
_engine_path: Path | None = None


def _enable_foreign_keys(dbapi_connection, _record) -> None:
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.close()


def get_engine() -> Engine:
    """The engine for the current ACCOUNTABLE_DB; rebuilt when the path changes."""
    global _engine, _engine_path
    path = db_path()
    if _engine is None or _engine_path != path:
        if _engine is not None:
            _engine.dispose()
        path.parent.mkdir(parents=True, exist_ok=True)
        _engine = create_engine(
            f"sqlite:///{path}", connect_args={"check_same_thread": False}
        )
        event.listen(_engine, "connect", _enable_foreign_keys)
        _engine_path = path
    return _engine


def get_conn() -> Iterator[Connection]:
    """One transaction per request: commits on success, rolls back on any error."""
    with get_engine().begin() as conn:
        yield conn


def create_tables() -> None:
    # Importing the table modules registers them on the shared metadata.
    from app.crm.activities import tables as _a  # noqa: F401
    from app.crm.contacts import tables as _c  # noqa: F401
    from app.crm.deals import tables as _d  # noqa: F401
    from app.crm.organizations import tables as _o  # noqa: F401

    metadata.create_all(get_engine())
