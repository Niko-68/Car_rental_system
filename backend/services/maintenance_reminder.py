"""Daily reminder: warn every employee by e-mail about maintenances planned in 7 days."""
import datetime as dt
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


def send_email(to: str, subject: str, body: str) -> bool:
    """Send one plain-text e-mail through SMTP (settings come from .env). Returns True if sent."""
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


def send_maintenance_reminders(db: Session, today: dt.date | None = None) -> int:
    """For every maintenance planned exactly {days} days from today, create an in-app
    notification + send an e-mail to each employee. A notification already created for the same
    (employee, maintenance) means the reminder was already sent, so running this twice a day is safe.
    Returns the number of e-mails sent."""
    days = _reminder_days()
    today = today or dt.date.today()
    target = today + dt.timedelta(days=days)

    maintenances = (db.query(Maintenance).options(joinedload(Maintenance.car))
                    .filter(Maintenance.maintenance_date == target).all())
    if not maintenances:
        return 0
    employees = db.query(Employee).options(joinedload(Employee.user)).all()

    sent = 0
    for m in maintenances:
        car = m.car
        subject = f"Maintenance in {days} days: {car.brand} {car.model} ({car.plate})"
        message = f"{m.maintenance_type} is planned on {m.maintenance_date}."
        for emp in employees:
            already = db.query(Notification).filter(
                Notification.employee_id == emp.user_id,
                Notification.maintenance_id == m.id,
                Notification.subject == subject).first()
            if already:
                continue
            notif = Notification(employee_id=emp.user_id, maintenance_id=m.id,
                                 subject=subject, message=message)
            db.add(notif)
            db.commit()
            body = (f"Hello {emp.user.name},\n\n"
                    f"Reminder: a maintenance is planned in {days} days.\n\n"
                    f"Car: {car.brand} {car.model} ({car.plate})\n"
                    f"Type: {m.maintenance_type}\n"
                    f"Date: {m.maintenance_date}\n\n"
                    f"Car Rental")
            if send_email(emp.user.email, subject, body):
                sent += 1
            else:
                # e-mail failed: forget the notification so the next run tries again
                db.delete(notif)
                db.commit()
    log.info("Maintenance reminders: %d e-mail(s) sent for %s", sent, target)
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
