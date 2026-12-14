"""Listing management subsystem: the public offers through which the cars are rented.

Each use case has its own «control» (robustness analysis); here each one is a group of endpoints:
    ViewListingController   GET    /listings                 everybody (published listings only)
                            GET    /listings/{id}            everybody (+ booked dates of the car)
                            GET    /listings/manage          Employee, Admin (all listings + orders)
    SortListingsController  GET    /listings?sort=recommended  Customer: "Sort based on previous
                            GET    /listings/suggestion-profile  rentals" (services/recommendation.py)
    CreateListingController GET    /listings/car-options     Employee, Admin
                            POST   /listings                 Employee, Admin
    UpdateListingController PUT    /listings/{id}            Employee, Admin
                            PATCH  /listings/{id}/status     Employee, Admin (publish / unpublish)
    RemoveListingController DELETE /listings/{id}            Employee, Admin
«boundary» pages (frontend): ListingsPage, ListingDetailsPage, ListingManagementPage, ListingForm.
«entity»: Listing, Car, Reservation.

Rules
- The catalogue shows published listings whose car is not under maintenance.
- A car can have only one published listing at a time.
- A listing with active orders (pending, confirmed, picked up) cannot be removed.
  A listing with only past orders is archived: it leaves the catalogue and the management list,
  but its orders and invoices keep pointing to it. A listing without orders is deleted.
"""
import datetime as dt

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict
from sqlalchemy import func, or_
from sqlalchemy.orm import Session, joinedload

from database import get_db
from models import Car, Listing, Reservation, User
from routers.reservations import BLOCKING
from schemas import ListingCreate, ListingOut, ListingUpdate
from security import optional_user, require_employee
from services.recommendation import rank_listings, suggestion_profile

router = APIRouter(prefix="/listings", tags=["Listings"])

ACTIVE = ("pending", "confirmed", "picked_up")  # orders that stop a listing from being removed
ARCHIVED = "archived"
SORTS = "^(recommended|price-asc|price-desc|newest)$"


# ---------- Schemas of the listing pages ----------
class ListingManageOut(ListingOut):
    active_orders: int = 0  # pending + confirmed + picked up
    orders: int = 0         # all orders, past ones included


class BookedRange(BaseModel):
    start_date: dt.date
    end_date: dt.date


class ListingDetailsOut(ListingOut):
    booked: list[BookedRange] = []  # upcoming confirmed / picked-up orders of the car


class CarOptionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    brand: str
    model: str
    year: int
    seats: int
    plate: str
    kilometer: int
    status: str
    published_listing_id: int | None = None  # the car already has a published listing


class SuggestionProfileOut(BaseModel):
    rentals: int
    brands: list[str]
    seats: list[int]
    year_from: int | None
    year_to: int | None


class RemoveListingOut(BaseModel):
    id: int
    result: str  # deleted | archived
    message: str


# ---------- helpers ----------
def _q(db: Session):
    return db.query(Listing).options(joinedload(Listing.car))


def _get(db: Session, listing_id: int) -> Listing:
    l = _q(db).filter(Listing.id == listing_id).first()
    if not l or l.status == ARCHIVED:
        raise HTTPException(404, "Listing not found")
    return l


def _check_one_published(db: Session, car_id: int, exclude: int | None = None):
    q = db.query(Listing).filter(Listing.car_id == car_id, Listing.status == "published")
    if exclude is not None:
        q = q.filter(Listing.id != exclude)
    if q.first():
        raise HTTPException(409, "This car already has a published listing. Unpublish it first.")


def _order_counts(db: Session, statuses: tuple[str, ...] | None = None) -> dict[int, int]:
    q = db.query(Reservation.listing_id, func.count(Reservation.id))
    if statuses:
        q = q.filter(Reservation.status.in_(statuses))
    return dict(q.group_by(Reservation.listing_id).all())


# ---------- ViewListingController + SortListingsController ----------
@router.get("", response_model=list[ListingOut])
def browse(
    brand: str | None = None,
    q: str | None = Query(None, max_length=100, description="brand or model contains"),
    min_year: int | None = None,
    min_seats: int | None = None,
    max_price: float | None = None,
    start: dt.date | None = Query(None, description="free from (pick-up date)"),
    end: dt.date | None = Query(None, description="free until (return date)"),
    sort: str | None = Query(None, pattern=SORTS),
    personalized: bool = True,
    db: Session = Depends(get_db),
    user: User | None = Depends(optional_user),
):
    """Public catalogue: published listings whose car is not under maintenance.
    For a customer with previous rentals the default order is "recommended" (most similar first)."""
    qry = _q(db).join(Car, Car.id == Listing.car_id).filter(
        Listing.status == "published", Car.status != "maintenance")
    if brand:
        qry = qry.filter(Car.brand == brand)
    if q and q.strip():
        like = f"%{q.strip()}%"
        qry = qry.filter(or_(Car.brand.ilike(like), Car.model.ilike(like),
                             func.concat(Car.brand, " ", Car.model).ilike(like)))
    if min_year:
        qry = qry.filter(Car.year >= min_year)
    if min_seats:
        qry = qry.filter(Car.seats >= min_seats)
    if max_price is not None:
        qry = qry.filter(Listing.price <= max_price)
    if start or end:  # only cars free on these dates
        start = start or end - dt.timedelta(days=1)
        end = end or start + dt.timedelta(days=1)
        if end <= start:
            raise HTTPException(400, "The return date must be after the pick-up date")
        busy = (db.query(Listing.car_id).join(Reservation, Reservation.listing_id == Listing.id)
                .filter(Reservation.status.in_(BLOCKING),
                        Reservation.start_date < end, Reservation.end_date > start))
        qry = qry.filter(Listing.car_id.not_in(busy))
    items = qry.order_by(Listing.id.desc()).all()

    is_customer = user is not None and user.role == "customer"
    if sort == "price-asc":
        items.sort(key=lambda l: (float(l.price), -l.car.year))
    elif sort == "price-desc":
        items.sort(key=lambda l: (-float(l.price), -l.car.year))
    elif sort == "newest":
        items.sort(key=lambda l: (-l.car.year, float(l.price)))
    elif personalized and is_customer:  # sort is "recommended" or not given
        items = rank_listings(db, items, user.id)
    return items


@router.get("/suggestion-profile", response_model=SuggestionProfileOut)
def get_suggestion_profile(db: Session = Depends(get_db), user: User | None = Depends(optional_user)):
    """What "Recommended for you" is based on (0 rentals for visitors and staff)."""
    if user is None or user.role != "customer":
        return SuggestionProfileOut(rentals=0, brands=[], seats=[], year_from=None, year_to=None)
    return SuggestionProfileOut(**suggestion_profile(db, user.id))


@router.get("/manage", response_model=list[ListingManageOut])
def manage(db: Session = Depends(get_db), _: User = Depends(require_employee)):
    """All listings except removed (archived) ones, with their number of orders."""
    active, total = _order_counts(db, ACTIVE), _order_counts(db)
    rows = _q(db).filter(Listing.status != ARCHIVED).order_by(Listing.id.desc()).all()
    return [ListingManageOut(**ListingOut.model_validate(l).model_dump(),
                             active_orders=active.get(l.id, 0), orders=total.get(l.id, 0))
            for l in rows]


# ---------- CreateListingController ----------
@router.get("/car-options", response_model=list[CarOptionOut])
def car_options(db: Session = Depends(get_db), _: User = Depends(require_employee)):
    """Cars of the fleet for the listing form; cars with a published listing are marked."""
    published = dict(db.query(Listing.car_id, Listing.id).filter(Listing.status == "published").all())
    cars = db.query(Car).order_by(Car.brand, Car.model, Car.id).all()
    return [CarOptionOut(**CarOptionOut.model_validate(c).model_dump(exclude={"published_listing_id"}),
                         published_listing_id=published.get(c.id)) for c in cars]


@router.post("", response_model=ListingOut, status_code=201)
def create_listing(data: ListingCreate, db: Session = Depends(get_db), emp: User = Depends(require_employee)):
    if not db.get(Car, data.car_id):
        raise HTTPException(404, "Car not found")
    if data.status == "published":
        _check_one_published(db, data.car_id)
    payload = data.model_dump()
    payload["description"] = (payload["description"] or "").strip() or None
    l = Listing(**payload, created_by=emp.id)
    db.add(l)
    db.commit()
    return _q(db).filter(Listing.id == l.id).one()


# ---------- ViewListingController (details) ----------
@router.get("/{listing_id}", response_model=ListingDetailsOut)
def get_listing(listing_id: int, db: Session = Depends(get_db), user: User | None = Depends(optional_user)):
    l = _get(db, listing_id)
    is_staff = user is not None and user.role in ("employee", "admin")
    if l.status != "published" and not is_staff:
        raise HTTPException(404, "Listing not found")
    booked = (db.query(Reservation).join(Listing, Listing.id == Reservation.listing_id)
              .filter(Listing.car_id == l.car_id, Reservation.status.in_(BLOCKING),
                      Reservation.end_date >= dt.date.today())
              .order_by(Reservation.start_date).all())
    return ListingDetailsOut(**ListingOut.model_validate(l).model_dump(),
                             booked=[BookedRange(start_date=r.start_date, end_date=r.end_date) for r in booked])


# ---------- UpdateListingController ----------
@router.put("/{listing_id}", response_model=ListingOut)
def update_listing(listing_id: int, data: ListingUpdate, db: Session = Depends(get_db),
                   _: User = Depends(require_employee)):
    l = _get(db, listing_id)
    payload = data.model_dump(exclude_unset=True)
    if payload.get("price") is None:
        payload.pop("price", None)  # the price cannot be emptied
    if payload.get("status") is None:
        payload.pop("status", None)
    if payload.get("status") == "published":
        _check_one_published(db, l.car_id, exclude=l.id)
    if "description" in payload:
        payload["description"] = (payload["description"] or "").strip() or None
    for k, v in payload.items():
        setattr(l, k, v)
    db.commit()
    return _q(db).filter(Listing.id == l.id).one()


@router.patch("/{listing_id}/status", response_model=ListingOut)
def set_status(listing_id: int, status: str, db: Session = Depends(get_db), _: User = Depends(require_employee)):
    """Publish / unpublish: status = draft | published | unpublished."""
    if status not in ("draft", "published", "unpublished"):
        raise HTTPException(422, "status must be draft, published or unpublished")
    l = _get(db, listing_id)
    if status == "published":
        _check_one_published(db, l.car_id, exclude=l.id)
    l.status = status
    db.commit()
    return _q(db).filter(Listing.id == l.id).one()


# ---------- RemoveListingController ----------
@router.delete("/{listing_id}", response_model=RemoveListingOut)
def delete_listing(listing_id: int, db: Session = Depends(get_db), _: User = Depends(require_employee)):
    l = _get(db, listing_id)
    if any(r.status in ACTIVE for r in l.reservations):
        raise HTTPException(409, "This listing has active orders and cannot be removed. Unpublish it instead.")
    if l.reservations:  # only past orders: keep it for the order history and the invoices
        l.status = ARCHIVED
        db.commit()
        return RemoveListingOut(id=listing_id, result="archived",
                                message="Listing removed. Its past orders are kept in the history.")
    db.delete(l)
    db.commit()
    return RemoveListingOut(id=listing_id, result="deleted", message="Listing removed.")
