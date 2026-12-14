"""Sort listings based on previous rentals (complex function of the Listing management subsystem).

Use case "Sort based on previous rentals": for a signed-in customer the catalogue shows first
the cars that look like the cars he or she has already booked or rented.

The report lists these criteria: model date, car brand, car type and colour. The database
(UML model, table cars) has no type and no colour column, so the criteria that can be
computed are:
    brand        same brand as previous rentals (weighted by how often it was rented)  w = 3
    model        exactly the same model as a previous rental                           w = 1.5
    seats        same number of seats ("car type": small car, family car, van...)       w = 2
    model year   close to the average model year of previous rentals (0 at 10 years)   w = 2
    price        close to the average daily price paid before (0 at +-100 %)           w = 1
Ties keep the cheapest listing first.
"""
from collections import Counter
from decimal import Decimal

from sqlalchemy.orm import Session, joinedload

from models import Car, Listing, Reservation

W_BRAND, W_MODEL, W_SEATS, W_YEAR, W_PRICE = 3.0, 1.5, 2.0, 2.0, 1.0
PAST = ("confirmed", "picked_up", "completed")  # orders that count as "rented"


def _history(db: Session, customer_id: int) -> list[Listing]:
    """Listings (with their car) of the customer's previous rentals."""
    rows = (
        db.query(Reservation)
        .options(joinedload(Reservation.listing).joinedload(Listing.car))
        .filter(Reservation.customer_id == customer_id, Reservation.status.in_(PAST))
        .all()
    )
    return [r.listing for r in rows]


def score(car: Car, price: Decimal | float, history: list[Listing]) -> float:
    """Similarity (0 to 9.5) between a car of the catalogue and the rental history."""
    n = len(history)
    cars = [h.car for h in history]
    brands = Counter(c.brand.lower() for c in cars)
    models = {(c.brand.lower(), c.model.lower()) for c in cars}
    seats = Counter(c.seats for c in cars)
    avg_year = sum(c.year for c in cars) / n
    avg_price = sum(float(h.price) for h in history) / n

    s = W_BRAND * brands.get(car.brand.lower(), 0) / n
    s += W_MODEL * ((car.brand.lower(), car.model.lower()) in models)
    s += W_SEATS * seats.get(car.seats, 0) / n
    s += W_YEAR * max(0.0, 1 - abs(car.year - avg_year) / 10)
    if avg_price > 0:
        s += W_PRICE * max(0.0, 1 - abs(float(price) - avg_price) / avg_price)
    return s


def rank_listings(db: Session, listings: list[Listing], user_id: int | None) -> list[Listing]:
    """Most similar first. Without history the order is not changed."""
    if user_id is None:
        return listings
    history = _history(db, user_id)
    if not history:
        return listings
    return sorted(listings, key=lambda l: (-score(l.car, l.price, history), float(l.price)))


def suggestion_profile(db: Session, customer_id: int) -> dict:
    """What the sort is based on, shown to the customer above the catalogue."""
    history = _history(db, customer_id)
    if not history:
        return {"rentals": 0, "brands": [], "seats": [], "year_from": None, "year_to": None}
    cars = [h.car for h in history]
    brands = [b for b, _ in Counter(c.brand for c in cars).most_common(2)]
    seats = sorted({s for s, _ in Counter(c.seats for c in cars).most_common(2)})
    return {
        "rentals": len(history),
        "brands": brands,
        "seats": seats,
        "year_from": min(c.year for c in cars),
        "year_to": max(c.year for c in cars),
    }
