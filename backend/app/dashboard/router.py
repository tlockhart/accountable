from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy import Connection

from app.core.db import get_conn

from . import service

router = APIRouter(tags=["dashboard"])
Conn = Annotated[Connection, Depends(get_conn)]


@router.get("/dashboard")
def get_dashboard(conn: Conn, period: str = "this_year"):
    return service.dashboard(conn, period)
