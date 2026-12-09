"""Daily reminder: one e-mail per employee with a table of all maintenances planned in the next 7 days."""
import datetime as dt
import html
import logging
import os
import smtplib
import time
from email.message import EmailMessage

from dotenv import load_dotenv
from sqlalchemy.orm import Session, joinedload

from models import Employee, Maintenance, Notification

load_dotenv()
log = logging.getLogger("maintenance_reminder")


def _reminder_days() -> int:
    return int(os.getenv("MAINTENANCE_REMINDER_DAYS", "7"))


def send_email(to: str, subject: str, body: str, html_body: str | None = None) -> bool:
    """Send one e-mail through SMTP (settings come from .env): plain text + optional HTML.
    Returns True if sent."""
    host = os.getenv("SMTP_HOST")
    if not host:
        log.warning("SMTP_HOST is not set: e-mail to %s not sent", to)
        return False
    port = int(os.getenv("SMTP_PORT", "587"))
    user = os.getenv("SMTP_USER")
    password = os.getenv("SMTP_PASSWORD")
    sender = os.getenv("SMTP_FROM") or user or "no-reply@carrental.local"

    msg = EmailMessage()
    msg["From"], msg["To"], msg["Subject"] = sender, to, subject
    msg.set_content(body)
    if html_body:
        msg.add_alternative(html_body, subtype="html")

    for attempt in range(1, 4):  # 3 tries, the SMTP server can be busy
        try:
            smtp_cls = smtplib.SMTP_SSL if os.getenv("SMTP_SSL", "false").lower() == "true" else smtplib.SMTP
            with smtp_cls(host, port, timeout=15) as smtp:
                if smtp_cls is smtplib.SMTP and os.getenv("SMTP_STARTTLS", "true").lower() == "true":
                    smtp.starttls()
                if user and password:
                    smtp.login(user, password)
                smtp.send_message(msg)
            return True
        except Exception as exc:  # noqa: BLE001
            log.error("E-mail to %s failed (try %d/3): %s", to, attempt, exc)
            time.sleep(2 * attempt)
    return False


def upcoming_maintenances(db: Session, today: dt.date, days: int) -> list[Maintenance]:
    """Maintenances not done yet, from today to today + days (included), soonest first."""
    return (db.query(Maintenance).options(joinedload(Maintenance.car))
            .filter(Maintenance.status != "done",
                    Maintenance.maintenance_date >= today,
                    Maintenance.maintenance_date <= today + dt.timedelta(days=days))
            .order_by(Maintenance.maintenance_date, Maintenance.id).all())


def _when(d: dt.date, today: dt.date) -> str:
    n = (d - today).days
    return "today" if n == 0 else "tomorrow" if n == 1 else f"in {n} days"


def build_digest(name: str, rows: list[Maintenance], today: dt.date, days: int) -> tuple[str, str, str]:
    """Returns (subject, plain text, html) with the table of upcoming maintenances."""
    n = len(rows)
    subject = f"{n} maintenance{'s' if n > 1 else ''} planned in the next {days} days"

    lines = [f"{r.maintenance_date}  ({_when(r.maintenance_date, today)})  "
             f"{r.car.brand} {r.car.model} [{r.car.plate}]  {r.maintenance_type}" for r in rows]
    text = (f"Hello {name},\n\nHere are the maintenances planned in the next {days} days:\n\n"
            + "\n".join(lines) + "\n\nCar Rental")

    th = "padding:10px 14px;text-align:left;background:#ff5a1f;color:#fff;font-size:13px"
    td = "padding:10px 14px;border-bottom:1px solid #e5e7eb;font-size:14px"
    body_rows = "".join(
        f"<tr><td style='{td}'><b>{r.maintenance_date}</b></td>"
        f"<td style='{td}'>{_when(r.maintenance_date, today)}</td>"
        f"<td style='{td}'>{html.escape(r.car.brand)} {html.escape(r.car.model)}</td>"
        f"<td style='{td}'>{html.escape(r.car.plate)}</td>"
        f"<td style='{td}'>{html.escape(r.maintenance_type.capitalize())}</td></tr>"
        for r in rows)
    html_body = (
        "<div style=\"font-family:Arial,Helvetica,sans-serif;color:#12162b\">"
        f"<p>Hello {html.escape(name)},</p>"
        f"<p>Here are the maintenances planned in the next <b>{days} days</b>:</p>"
        "<table style='border-collapse:collapse;border:1px solid #e5e7eb;border-radius:8px'>"
        f"<tr><th style='{th}'>Date</th><th style='{th}'>When</th><th style='{th}'>Car</th>"
        f"<th style='{th}'>Plate</th><th style='{th}'>Type</th></tr>{body_rows}</table>"
        "<p style='color:#5a6180;font-size:13px'>Car Rental</p></div>")
    return subject, text, html_body


def send_maintenance_reminders(db: Session, today: dt.date | None = None,
                               only_email: str | None = None, force: bool = False) -> int:
    """Sends each employee ONE e-mail with the table of all maintenances planned in the next
    MAINTENANCE_REMINDER_DAYS days (today included). Nothing is sent if there are none.

    A digest notification (subject 'Upcoming maintenances <date>') is stored per employee and per
    day: running the job twice in the same day never sends the same mail twice.
    only_email: restrict to one employee (tests). force: send again even if already sent today.
    Returns the number of e-mails sent."""
    days = _reminder_days()
    today = today or dt.date.today()
    rows = upcoming_maintenances(db, today, days)
    if not rows:
        return 0

    employees = db.query(Employee).options(joinedload(Employee.user)).all()
    if only_email:
        employees = [e for e in employees if e.user.email.lower() == only_email.lower()]

    notif_subject = f"Upcoming maintenances {today}"
    ids = ", ".join(f"#{r.id}" for r in rows)
    sent = 0
    for emp in employees:
        existing = db.query(Notification).filter(
            Notification.employee_id == emp.user_id,
            Notification.maintenance_id.is_(None),
            Notification.subject == notif_subject).first()
        if existing and not force:
            continue
        if existing:
            db.delete(existing)
            db.commit()
        notif = Notification(employee_id=emp.user_id, maintenance_id=None, subject=notif_subject,
                             message=f"{len(rows)} maintenance(s) in the next {days} days: {ids}")
        db.add(notif)
        db.commit()
        subject, text, html_body = build_digest(emp.user.name, rows, today, days)
        if send_email(emp.user.email, subject, text, html_body):
            sent += 1
        else:
            # e-mail failed: forget the notification so the next run tries again
            db.delete(notif)
            db.commit()
    log.info("Maintenance digest: %d e-mail(s) sent (%d maintenance(s))", sent, len(rows))
    return sent


def activate_due_maintenances(db: Session, today: dt.date | None = None) -> int:
    """Maintenances whose day has come (and that are not done) are 'in progress':
    the car is taken out of the available fleet. A car that is currently rented is left
    alone and will be picked up by a later run once it is returned."""
    today = today or dt.date.today()
    rows = (db.query(Maintenance).options(joinedload(Maintenance.car))
            .filter(Maintenance.status != "done", Maintenance.maintenance_date <= today).all())
    changed = 0
    for m in rows:
        if m.car.status == "available":
            m.car.status = "maintenance"
            changed += 1
    db.commit()
    return changed