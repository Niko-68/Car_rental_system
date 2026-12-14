"""Envoie le récapitulatif des maintenances MAINTENANT (test).
Usage (venv active, dossier backend) :
    python send_reminder_now.py                       -> tous les employés
    python send_reminder_now.py manoncolard781@gmail.com   -> un seul destinataire
Ce script renvoie le mail meme s'il a deja ete envoye aujourd'hui (force=True)."""
import logging
import sys

from dotenv import load_dotenv

load_dotenv()
logging.basicConfig(level=logging.INFO)

from database import SessionLocal
from services.maintenance_reminder import send_maintenance_reminders

only = sys.argv[1] if len(sys.argv) > 1 else None
db = SessionLocal()
n = send_maintenance_reminders(db, only_email=only, force=True)
db.close()
print(f"\nmails envoyés : {n}")
if n == 0:
    print("Aucun mail : pas de maintenance dans les 7 prochains jours, adresse inconnue parmi les employés, "
          "ou envoi SMTP en échec (voir l'erreur au-dessus).")