"""User management subsystem (Nicolas Lopez): View user, Create user, Edit user, Remove user.

Each use case has its own «control» class in the robustness diagrams. Here each one is the
group of endpoints below:
    ViewUserController   GET    /users, GET /users/{id}   Employee, Admin
    CreateUserController POST   /users                    Admin
    EditUserController   PUT    /users/{id}               Admin
    RemoveUserController DELETE /users/{id}               Admin
«boundary» pages that call them (frontend): UserListPage, UserDetailsPage, UserForm.
«entity»: User (+ Customer / Employee / Admin / Address, tables of schema.sql) and Reservation.

A user is a customer, an employee or an admin (one table per class, as in schema.sql).
"""
import datetime as dt
from decimal import Decimal
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, EmailStr, Field
from sqlalchemy import func, or_
from sqlalchemy.orm import Session, joinedload, selectinload

from database import get_db
from models import Address, Admin, Car, Customer, Employee, Listing, Reservation, User
from routers.invoices import is_closed, is_open_order
from schemas import AddressIn, AddressOut
from security import hash_password, require_admin, require_employee

router = APIRouter(prefix="/users", tags=["Users (User management)"])

Role = Literal["customer", "employee", "admin"]
MIN_AGE = 18  # same rule as the registration page


# ---------- Schemas (data of the UserListPage, UserDetailsPage and UserForm) ----------
class UserRow(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    last_name: str
    email: str
    role: Role


class RentalOut(BaseModel):
    """One order of the rental history."""
    id: int
    car: str
    start_date: dt.date
    end_date: dt.date
    total_price: Decimal
    status: str
    is_open: bool
    invoiced: bool


class UserDetailsOut(UserRow):
    birthdate: dt.date | None = None        # customers only
    customer_since: dt.datetime | None = None
    address: AddressOut | None = None
    rentals: list[RentalOut] = []
    open_orders: int = 0


class UserIn(BaseModel):
    """Data of the UserForm (create and edit)."""
    model_config = ConfigDict(str_strip_whitespace=True)
    name: str = Field(min_length=1, max_length=100)
    last_name: str = Field(min_length=1, max_length=100)
    email: EmailStr
    role: Role
    birthdate: dt.date | None = None   # required for customers
    address: AddressIn | None = None


class UserCreateIn(UserIn):
    password: str = Field(min_length=6)


# ---------- Helpers ----------
def _query(db: Session):
    return db.query(User).options(
        selectinload(User.customer), selectinload(User.employee).selectinload(Employee.admin),
        selectinload(User.address))


def _get_user(db: Session, user_id: int) -> User:
    user = _query(db).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(404, "User not found")
    return user


def _rentals(db: Session, user: User) -> list[Reservation]:
    if user.customer is None:
        return []
    return (db.query(Reservation)
            .options(joinedload(Reservation.listing).joinedload(Listing.car),
                     joinedload(Reservation.invoice))
            .filter(Reservation.customer_id == user.id)
            .order_by(Reservation.start_date.desc(), Reservation.id.desc()).all())


def _details(db: Session, user: User) -> UserDetailsOut:
    rentals = _rentals(db, user)
    return UserDetailsOut(
        id=user.id, name=user.name, last_name=user.last_name, email=user.email, role=user.role,
        birthdate=user.customer.birthdate if user.customer else None,
        customer_since=user.customer.created_at if user.customer else None,
        address=AddressOut.model_validate(user.address) if user.address else None,
        rentals=[RentalOut(
            id=r.id, car=f"{r.listing.car.brand} {r.listing.car.model} ({r.listing.car.plate})",
            start_date=r.start_date, end_date=r.end_date, total_price=r.total_price, status=r.status,
            is_open=is_open_order(r), invoiced=is_closed(r)) for r in rentals],
        open_orders=sum(1 for r in rentals if is_open_order(r)),
    )


def _check_email_free(db: Session, email: str, except_id: int | None = None):
    q = db.query(User).filter(func.lower(User.email) == email.lower())
    if except_id is not None:
        q = q.filter(User.id != except_id)
    if q.first():
        raise HTTPException(409, "There is already a user with this email.")


def _check_birthdate(data: UserIn):
    if data.role != "customer":
        return
    if data.birthdate is None:
        raise HTTPException(400, "The date of birth is required for a customer.")
    today = dt.date.today()
    if data.birthdate > today:
        raise HTTPException(400, "The date of birth cannot be in the future.")
    age = today.year - data.birthdate.year - ((today.month, today.day) < (data.birthdate.month, data.birthdate.day))
    if age < MIN_AGE:
        raise HTTPException(400, f"A customer must be at least {MIN_AGE} years old.")


def _set_address(user: User, address: AddressIn | None):
    if address is None:
        user.address = None  # delete-orphan: the old address row is deleted
    elif user.address is None:
        user.address = Address(**address.model_dump())
    else:
        for k, v in address.model_dump().items():
            setattr(user.address, k, v)


# ---------- ViewUserController ----------
@router.get("", response_model=list[UserRow])
def search_users(search: str | None = None, role: Role | None = None,
                 db: Session = Depends(get_db), _: User = Depends(require_employee)):
    """User list, searched by name or email and filtered by role."""
    q = _query(db)
    text = (search or "").strip()
    if text:
        like = f"%{text}%"
        q = q.filter(or_(User.name.like(like), User.last_name.like(like), User.email.like(like),
                         (User.name + " " + User.last_name).like(like)))
    users = q.order_by(User.id).all()
    if role:
        users = [u for u in users if u.role == role]
    return users


@router.get("/{user_id}", response_model=UserDetailsOut)
def view_user(user_id: int, db: Session = Depends(get_db), _: User = Depends(require_employee)):
    """User details and rental history."""
    return _details(db, _get_user(db, user_id))


# ---------- CreateUserController ----------
@router.post("", response_model=UserDetailsOut, status_code=201)
def create_user(data: UserCreateIn, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    """Validate the user data and save the new user with its role."""
    _check_email_free(db, data.email)
    _check_birthdate(data)
    user = User(name=data.name, last_name=data.last_name, email=data.email,
                password=hash_password(data.password))
    if data.role == "customer":
        user.customer = Customer(birthdate=data.birthdate)
    else:
        user.employee = Employee()
        if data.role == "admin":
            user.employee.admin = Admin()
    _set_address(user, data.address)
    db.add(user)
    db.commit()
    return _details(db, _get_user(db, user.id))


# ---------- EditUserController ----------
@router.put("/{user_id}", response_model=UserDetailsOut)
def edit_user(user_id: int, data: UserIn, db: Session = Depends(get_db), me: User = Depends(require_admin)):
    """Validate the modified data and save it. Employee <-> admin can be changed;
    a customer stays a customer and a staff member stays staff (different tables)."""
    user = _get_user(db, user_id)
    _check_email_free(db, data.email, except_id=user.id)
    if data.role != user.role:
        if user.id == me.id:
            raise HTTPException(400, "You cannot change your own role.")
        if "customer" in (data.role, user.role):
            raise HTTPException(409, "A customer cannot become staff, and staff cannot become a customer. "
                                     "Create a new account instead.")
    _check_birthdate(data)

    user.name, user.last_name, user.email = data.name, data.last_name, data.email
    if user.customer is not None:
        user.customer.birthdate = data.birthdate
    else:
        if data.role == "admin" and user.employee.admin is None:
            user.employee.admin = Admin()
        elif data.role == "employee" and user.employee.admin is not None:
            user.employee.admin = None  # delete-orphan: the admins row is deleted
    _set_address(user, data.address)
    db.commit()
    db.expire_all()
    return _details(db, _get_user(db, user.id))


# ---------- RemoveUserController ----------
@router.delete("/{user_id}", status_code=204)
def remove_user(user_id: int, db: Session = Depends(get_db), me: User = Depends(require_admin)):
    """Check that the user has no active orders, then delete the account."""
    user = _get_user(db, user_id)
    full_name = f"{user.name} {user.last_name}"
    if user.id == me.id:
        raise HTTPException(400, "You cannot remove your own account.")

    rentals = _rentals(db, user)
    open_orders = [r for r in rentals if is_open_order(r)]
    if open_orders:
        raise HTTPException(409, f"{full_name} has {len(open_orders)} active order(s) and cannot be removed.")
    if rentals:
        # reservations.customer_id is a foreign key: the closed orders and their invoices must be kept
        raise HTTPException(409, f"{full_name} has {len(rentals)} past order(s). They are kept with their "
                                 f"invoices, so the account cannot be removed.")
    if user.employee is not None:
        cars = db.query(Car).filter(Car.registered_by == user.id).count()
        listings = db.query(Listing).filter(Listing.created_by == user.id).count()
        if cars or listings:
            raise HTTPException(409, f"{full_name} registered {cars} car(s) and created {listings} listing(s), "
                                     f"so the account cannot be removed.")

    db.delete(user)  # cascades: address, customers / employees / admins rows
    db.commit()
