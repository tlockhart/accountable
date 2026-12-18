from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy import Connection

from app.core.db import get_conn
from app.core.listing import ListQuery
from app.pipeline import service as pipeline

from . import service
from .schemas import DealIn, DealPatch, MoveIn

router = APIRouter(tags=["deals"])
Conn = Annotated[Connection, Depends(get_conn)]


@router.get("/deals")
def list_deals(conn: Conn, params: ListQuery, stage: str | None = None):
    return service.list_deals(conn, params, stage)


@router.post("/deals", status_code=201)
def create_deal(body: DealIn, conn: Conn):
    return service.create_deal(conn, body)


@router.get("/deals/{deal_id}")
def get_deal(deal_id: int, conn: Conn):
    return service.get_deal(conn, deal_id)


@router.patch("/deals/{deal_id}")
def update_deal(deal_id: int, body: DealPatch, conn: Conn):
    return service.update_deal(conn, deal_id, body)


@router.get("/deals/{deal_id}/delete-impact")
def delete_impact(deal_id: int, conn: Conn):
    return service.delete_impact(conn, deal_id)


@router.delete("/deals/{deal_id}", status_code=204)
def delete_deal(deal_id: int, conn: Conn):
    service.delete_deal(conn, deal_id)


@router.post("/deals/{deal_id}/move")
def move_deal(deal_id: int, body: MoveIn, conn: Conn):
    deal = service.move_deal(conn, deal_id, body.stage, body.before_id, body.after_id)
    return {"deal": deal, **pipeline.board_totals(conn)}
