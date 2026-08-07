from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.database import Base, engine
from app.routers import auth, users, work_orders
from app.seed import seed_demo_users

# Importing models is what registers the tables on Base.metadata.
from app import models  # noqa: F401


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Runs once when the server starts: create the tables, then add the demo
    accounts when RUN_SEED is set. Tests leave RUN_SEED off and build their own
    data."""
    Base.metadata.create_all(bind=engine)
    if settings.RUN_SEED:
        seed_demo_users()
    yield


app = FastAPI(title="Work Order Management API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(work_orders.router)
app.include_router(users.router)


@app.get("/health")
def health():
    return {"status": "ok"}
