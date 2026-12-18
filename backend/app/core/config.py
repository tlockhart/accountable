import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]


def db_path() -> Path:
    return Path(os.environ.get("ACCOUNTABLE_DB") or ROOT / "data" / "accountable.db")
