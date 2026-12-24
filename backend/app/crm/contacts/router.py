from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy import Connection

from app.core.db import get_conn
from app.core.listing import ListQuery

from . import service
from .schemas import ContactIn, ContactPatch

router = APIRouter(tags=["contacts"])
Conn = Annotated[Connection, Depends(get_conn)]


@router.get("/contacts")
def list_contacts(conn: Conn, params: ListQuery, status: str | None = None):
    return service.list_contacts(conn, params, status)


@router.post("/contacts", status_code=201)
def create_contact(body: ContactIn, conn: Conn):
    return service.create_contact(conn, body)


@router.get("/contacts/{contact_id}")
def get_contact(contact_id: int, conn: Conn):
    return service.get_contact(conn, contact_id)


@router.patch("/contacts/{contact_id}")
def update_contact(contact_id: int, body: ContactPatch, conn: Conn):
    return service.update_contact(conn, contact_id, body)


@router.get("/contacts/{contact_id}/delete-impact")
def delete_impact(contact_id: int, conn: Conn):
    return service.delete_impact(conn, contact_id)


@router.delete("/contacts/{contact_id}", status_code=204)
def delete_contact(contact_id: int, conn: Conn):
    service.delete_contact(conn, contact_id)


@router.get("/options/contacts")
def contact_options(
    conn: Conn, organization_id: int | None = None, q: str | None = None
):
    return service.contact_options(conn, organization_id, q)
