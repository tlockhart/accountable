from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy import Connection

from app.core.db import get_conn
from app.core.listing import ListQuery

from . import service
from .schemas import OrganizationIn, OrganizationPatch

router = APIRouter(tags=["organizations"])
Conn = Annotated[Connection, Depends(get_conn)]


@router.get("/organizations")
def list_organizations(conn: Conn, params: ListQuery):
    return service.list_organizations(conn, params)


@router.post("/organizations", status_code=201)
def create_organization(body: OrganizationIn, conn: Conn):
    return service.create_organization(conn, body)


@router.get("/organizations/{org_id}")
def get_organization(org_id: int, conn: Conn):
    return service.get_organization(conn, org_id)


@router.patch("/organizations/{org_id}")
def update_organization(org_id: int, body: OrganizationPatch, conn: Conn):
    return service.update_organization(conn, org_id, body)


@router.get("/organizations/{org_id}/delete-impact")
def delete_impact(org_id: int, conn: Conn):
    return service.delete_impact(conn, org_id)


@router.delete("/organizations/{org_id}", status_code=204)
def delete_organization(org_id: int, conn: Conn):
    service.delete_organization(conn, org_id)


@router.get("/options/organizations")
def organization_options(conn: Conn, q: str | None = None):
    return service.organization_options(conn, q)
