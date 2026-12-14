"""Diagnostic du rappel de maintenance. Usage :  python diagnose_mail.py"""
import datetime as dt
import logging
import os

from dotenv import load_dotenv

load_dotenv()
logging.basicConfig(level=logging.INFO)

from database import SessionLocal
from models import Employee, Maintenance, Notification
from services.maintenance_reminder import _reminder_days, send_email, upcoming_maintenances

print("=== 1. Réglages .env ===")
for k in ("SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_FROM", "MAINTENANCE_REMINDER_DAYS"):
    print(f"{k} = {os.getenv(k)!r}")
pw = os.getenv("SMTP_PASSWORD") or ""
print(f"SMTP_PASSWORD : {len(pw)} caractères (un mot de passe d'application Gmail en fait 16, sans espaces)")

db = SessionLocal()
today = dt.date.today()
days = _reminder_days()
print(f"\n=== 2. Maintenances prévues du {today} au {today + dt.timedelta(days=days)} ===")
ms = upcoming_maintenances(db, today, days)
for m in ms:
    print(f"- #{m.id} le {m.maintenance_date} : {m.car.brand} {m.car.model} ({m.car.plate}), {m.maintenance_type}")
if not ms:
    print("AUCUNE : aucune maintenance (non terminée) dans cette période -> aucun mail n'est envoyé.")
    print("Toutes les maintenances :", [(m.id, str(m.maintenance_date), m.status) for m in db.query(Maintenance).all()])

print("\n=== 3. Employés destinataires ===")
emps = db.query(Employee).all()
for e in emps:
    print(f"- {e.user.email}")
if not emps:
    print("AUCUN employé en base.")

print("\n=== 4. Notifications déjà créées (un récapitulatif déjà envoyé aujourd'hui n'est pas renvoyé) ===")
for n in db.query(Notification).filter(Notification.subject.like("Upcoming maintenances%")).all():
    print(f"- #{n.id} employé {n.employee_id} maintenance {n.maintenance_id} : {n.subject}")

print("\n=== 5. Envoi d'un e-mail de test ===")
dest = emps[0].user.email if emps else os.getenv("SMTP_USER")
ok = send_email(dest, "Test Car Rental", "Si vous lisez ce message, l'envoi SMTP fonctionne.")
print("Résultat :", "ENVOYÉ à " + str(dest) if ok else "ÉCHEC (voir l'erreur au-dessus)")
db.close()