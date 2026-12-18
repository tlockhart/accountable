from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy import Connection

from app.core.db import get_conn

from . import service

router = APIRouter(tags=["pipeline"])
Conn = Annotated[Connection, Depends(get_conn)]


@router.get("/pipeline")
def get_board(conn: Conn):
    return service.board(conn)


@router.get("/pipeline/{stage}/cards")
def get_cards(stage: str, conn: Conn, page: Annotated[int, Query(ge=1)] = 1):
    return service.column_cards(conn, stage, page)
