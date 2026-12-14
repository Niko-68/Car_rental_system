import os
from contextlib import asynccontextmanager

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import inspect

import models  # noqa: F401  (registers the tables)
from database import Base, engine
from routers import auth, cars, listings, maintenance, people, reservations
from routers import invoices, users  # Nicolas: User management + Generate PDF invoice
from services.scheduler import start_scheduler

load_dotenv()


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Leaves tables already created by schema.sql untouched; only creates missing ones.
    # Existing schema.sql databases may use unsigned user IDs.
    inspector = inspect(engine)
    if inspector.has_table("users") and not inspector.has_table("refresh_sessions"):
        user_id_type = next(
            col["type"] for col in inspector.get_columns("users") if col["name"] == "id"
        )
        models.RefreshSession.__table__.c.user_id.type = user_id_type
    Base.metadata.create_all(bind=engine)
    # Daily e-mail reminder: maintenances planned in 7 days -> employees
    reminder_task = start_scheduler()
    yield
    reminder_task.cancel()


app = FastAPI(title="Car Rental API", version="2.0.0", lifespan=lifespan)

origins = [o.strip() for o in os.getenv("FRONTEND_ORIGIN", "http://localhost:5173").split(",")]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins + ["http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

for r in (auth, people, cars, listings, reservations, maintenance, users, invoices):
    app.include_router(r.router)


@app.get("/", tags=["Health"])
def root():
    return {"status": "ok", "docs": "/docs"}
