"""Runs the maintenance reminder once a day, inside the FastAPI process (no extra dependency)."""
import asyncio
import datetime as dt
import logging
import os

from dotenv import load_dotenv

from database import SessionLocal
from services.maintenance_reminder import activate_due_maintenances, send_maintenance_reminders

load_dotenv()
log = logging.getLogger("scheduler")


def _job() -> None:
    db = SessionLocal()
    try:
        activate_due_maintenances(db)
        send_maintenance_reminders(db)
    finally:
        db.close()


def _seconds_until_next_run() -> float:
    hour = int(os.getenv("REMINDER_HOUR", "8"))  # local server time, 0-23
    now = dt.datetime.now()
    nxt = now.replace(hour=hour, minute=0, second=0, microsecond=0)
    if nxt <= now:
        nxt += dt.timedelta(days=1)
    return (nxt - now).total_seconds()


async def _loop() -> None:
    while True:
        try:
            # also runs at startup: the reminder never sends the same mail twice
            await asyncio.to_thread(_job)
        except Exception:  # noqa: BLE001
            log.exception("Maintenance reminder job failed")
        await asyncio.sleep(_seconds_until_next_run())


def start_scheduler() -> asyncio.Task:
    return asyncio.create_task(_loop())
