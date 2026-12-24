from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy import Connection

from app.core.db import get_conn

from . import service
from .schemas import ActivityIn, ActivityPatch

router = APIRouter(tags=["activities"])
Conn = Annotated[Connection, Depends(get_conn)]
Page = Annotated[int, Query(ge=1)]
PageSize = Annotated[int, Query(ge=1, le=200)]


@router.post("/activities", status_code=201)
def create_activity(body: ActivityIn, conn: Conn):
    return service.create_activity(conn, body)


@router.patch("/activities/{activity_id}")
def update_activity(activity_id: int, body: ActivityPatch, conn: Conn):
    return service.update_activity(conn, activity_id, body)


@router.delete("/activities/{activity_id}", status_code=204)
def delete_activity(activity_id: int, conn: Conn):
    service.delete_activity(conn, activity_id)


@router.get("/organizations/{org_id}/timeline")
def organization_timeline(
    org_id: int, conn: Conn, page: Page = 1, page_size: PageSize = 50
):
    return service.organization_timeline(conn, org_id, page, page_size)


@router.get("/contacts/{contact_id}/timeline")
def contact_timeline(
    contact_id: int, conn: Conn, page: Page = 1, page_size: PageSize = 50
):
    return service.contact_timeline(conn, contact_id, page, page_size)


@router.get("/deals/{deal_id}/timeline")
def deal_timeline(deal_id: int, conn: Conn, page: Page = 1, page_size: PageSize = 50):
    return service.deal_timeline(conn, deal_id, page, page_size)
