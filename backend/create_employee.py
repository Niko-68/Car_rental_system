"""Passe un compte existant en employé (ou admin). Usage :  python promote_employee.py"""
from database import SessionLocal
from models import Admin, Employee, User

EMAIL = "manoncolard781@gmail.com"
MAKE_ADMIN = False   # True pour en faire un admin

db = SessionLocal()
user = db.query(User).filter(User.email == EMAIL).first()
if not user:
    print("Aucun compte avec cet e-mail :", EMAIL)
else:
    if user.employee is None:
        user.employee = Employee()
    if MAKE_ADMIN and user.employee.admin is None:
        user.employee.admin = Admin()
    db.commit()
    db.refresh(user)
    print("OK :", user.email, "- rôle :", user.role)
db.close()