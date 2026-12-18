from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.core import db
from app.core.config import db_path
from app.core.errors import install_handlers
from app.crm.activities.router import router as activities_router
from app.crm.contacts.router import router as contacts_router
from app.crm.deals.router import router as deals_router
from app.crm.organizations.router import router as organizations_router
from app.dashboard.router import router as dashboard_router
from app.pipeline.router import router as pipeline_router


@asynccontextmanager
async def lifespan(_: FastAPI):
    is_new = not db_path().exists()
    db.create_tables()
    if is_new:
        from app import seed

        seed.reset()
    yield


app = FastAPI(title="Accountable", lifespan=lifespan)
install_handlers(app)

for router in (
    organizations_router,
    contacts_router,
    deals_router,
    activities_router,
    pipeline_router,
    dashboard_router,
):
    app.include_router(router, prefix="/api")


@app.get("/api/health")
def health():
    return {"status": "ok"}
