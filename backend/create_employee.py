"""Ajoute la colonne 'status' a la table maintenances (a lancer une seule fois).
Usage (venv active, dans le dossier backend) :  python add_status_column.py
Sans danger si vous le relancez : il ne fait rien si la colonne existe deja."""
from sqlalchemy import inspect, text

from database import engine

colonnes = [c["name"] for c in inspect(engine).get_columns("maintenances")]
if "status" in colonnes:
    print("OK : la colonne 'status' existe deja, rien a faire.")
else:
    with engine.begin() as conn:
        conn.execute(text("ALTER TABLE maintenances ADD COLUMN status VARCHAR(30) NOT NULL DEFAULT 'planned'"))
    print("OK : colonne 'status' ajoutee a la table maintenances.")