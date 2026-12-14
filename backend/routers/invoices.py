"""Use case "Generate PDF invoice" (Order management subsystem, Nicolas Lopez).

This module is the «control» class GenerateInvoiceController of the robustness diagram:
    OrderManagementPage -> InvoicePage («boundary», frontend)
    GenerateInvoiceController (this file)
    PdfGenerationServiceInterface -> PDF Generation Service (external actor, services/)
    Reservation, ReturnReport, Invoice («entity», models.py)

Flow (activity diagram):
 1. The employee opens the invoice of an order                       GET  /invoices/{id}
 2. If the return data is missing, the employee enters it; the
    system validates it and saves the ReturnReport (order returned)  PUT  /invoices/{id}/return-report
 3. The system calculates base price + extra fees + VAT and shows
    the preview (it comes back in the answer of 1 and 2)
 4. The employee confirms: invoice number, PDF Generation Service,
    PDF stored, invoice saved, order closed                          POST /invoices/{id}/generate
 5. The PDF can be downloaded                                        GET  /invoices/{id}/pdf

Order status in the backend (same names as schema.sql) and in the use case specification:
    picked_up = "active"   -> the customer has the car
    completed = "returned" -> ReturnReport saved, final invoice not generated yet
    completed + invoice with pdf_path = "closed"
The ExtraFee lines are not a table: they are calculated from the ReturnReport with the extra
fee rules below, and their sum is saved in invoices.extra_fees.
"""
import datetime as dt
import math
import os
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel, ConfigDict
from sqlalchemy.orm import Session, joinedload

from database import get_db
from models import Customer, Invoice, Listing, Reservation, ReturnReport, User
from security import get_current_user, require_employee
from services.pdf_generation_interface import (
    PdfGenerationError, PdfGenerationServiceInterface, PdfGenerationTimeout,
)

router = APIRouter(prefix="/invoices", tags=["Invoices (Generate PDF invoice)"])

# ---------- Extra fee rules (table "Extra fee rules" of the report) ----------
VAT_RATE = Decimal(os.getenv("INVOICE_VAT_RATE", "0.21"))  # 21 % added on top of the subtotal
GRACE_MINUTES = 59                       # late return is charged after 59 minutes
REFUEL_FEE = Decimal("40.00")            # EUR, when the tank is not full
DEFAULT_RETURN_TIME = dt.time(10, 0)     # used when the order has no return_time

# Where the PDF files are stored (invoices.pdf_path keeps the path relative to the backend folder)
BACKEND_DIR = Path(__file__).resolve().parent.parent
PDF_FOLDER = os.getenv("INVOICE_PDF_DIR", "generated_invoices")

OPEN_STATUSES = ("pending", "confirmed", "picked_up")


# ---------- Helpers shared with User management ----------
def is_closed(r: Reservation) -> bool:
    """The order is closed when its final invoice (PDF) has been generated."""
    return r.invoice is not None and r.invoice.pdf_path is not None


def is_open_order(r: Reservation) -> bool:
    """Booked, rented, or returned but still waiting for the final invoice."""
    return r.status in OPEN_STATUSES or (r.status == "completed" and not is_closed(r))


def _money(x) -> Decimal:
    return Decimal(str(x)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


# ---------- Schemas (data sent to / received from the InvoicePage) ----------
class ReturnDataIn(BaseModel):
    """Return data typed by the employee (ReturnReport)."""
    returned_at: dt.datetime
    kilometer_at_return: int
    fuel_full: bool = True
    damage_description: str | None = None
    damage_fee: Decimal = Decimal("0")


class ReturnReportOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    returned_at: dt.datetime
    kilometer_at_return: int
    fuel_full: bool
    damage_description: str | None
    damage_fee: Decimal


class InvoiceLine(BaseModel):
    """One line of the invoice: the rental itself or an ExtraFee (lateReturn, refuel, damage)."""
    fee_type: Literal["rental", "lateReturn", "refuel", "damage"]
    description: str
    quantity: int
    unit_price: Decimal
    amount: Decimal


class InvoiceCalculation(BaseModel):
    lines: list[InvoiceLine]
    base_amount: Decimal
    extra_fees: Decimal
    subtotal: Decimal
    vat_percent: Decimal
    tax_amount: Decimal
    total_amount: Decimal
    paid_amount: Decimal
    balance: Decimal  # total - paid: > 0 the customer still has to pay, < 0 it is refunded


class InvoiceSummary(BaseModel):
    invoice_number: str
    issue_date: dt.date
    pdf_generated: bool


Stage = Literal["not_ready", "pickup", "return_data", "preview", "closed"]


class InvoiceDraftOut(BaseModel):
    reservation_id: int
    status: str
    stage: Stage
    message: str | None
    customer_name: str
    customer_email: str
    car: str
    car_kilometer: int
    start_date: dt.date
    end_date: dt.date
    agreed_return: dt.datetime
    total_price: Decimal
    paid: bool
    return_report: ReturnReportOut | None
    calculation: InvoiceCalculation | None
    invoice: InvoiceSummary | None


# ---------- Calculation of the invoice ----------
def rental_days(r: Reservation) -> int:
    return max((r.end_date - r.start_date).days, 1)


def agreed_return(r: Reservation) -> dt.datetime:
    """Agreed return date and time = Reservation.end_date + return_time."""
    return dt.datetime.combine(r.end_date, r.return_time or DEFAULT_RETURN_TIME)


def calculate_invoice(r: Reservation, report: ReturnReport) -> InvoiceCalculation:
    """Base price + extra fees (late return, refuel, damage) + VAT on top of the subtotal."""
    days = rental_days(r)
    base = _money(r.total_price)          # price agreed when the order was created
    daily_rate = _money(base / days)
    lines = [InvoiceLine(fee_type="rental", description=f"Rental {r.start_date} to {r.end_date}",
                         quantity=days, unit_price=daily_rate, amount=base)]

    # Late return: one daily rate for each started 24-hour period of delay
    late_minutes = (report.returned_at - agreed_return(r)).total_seconds() / 60
    if late_minutes > GRACE_MINUTES:
        late_days = math.ceil(late_minutes / (24 * 60))
        lines.append(InvoiceLine(fee_type="lateReturn", description="Late return",
                                 quantity=late_days, unit_price=daily_rate,
                                 amount=_money(daily_rate * late_days)))

    if not report.fuel_full:
        lines.append(InvoiceLine(fee_type="refuel", description="Refuel", quantity=1,
                                 unit_price=REFUEL_FEE, amount=REFUEL_FEE))

    damage_fee = _money(report.damage_fee or 0)
    if damage_fee > 0:
        lines.append(InvoiceLine(fee_type="damage", description=f"Damage: {report.damage_description}",
                                 quantity=1, unit_price=damage_fee, amount=damage_fee))

    extra = _money(sum((l.amount for l in lines[1:]), Decimal("0")))
    subtotal = base + extra
    tax = _money(subtotal * VAT_RATE)
    total = subtotal + tax
    paid = _money(sum((Decimal(str(p.amount)) for p in r.payments if p.status == "paid"), Decimal("0")))
    return InvoiceCalculation(
        lines=lines, base_amount=base, extra_fees=extra, subtotal=subtotal,
        vat_percent=_money(VAT_RATE * 100), tax_amount=tax, total_amount=total,
        paid_amount=paid, balance=total - paid,
    )


# ---------- Loading the order ----------
def _load(db: Session, rid: int) -> Reservation:
    r = (db.query(Reservation)
         .options(joinedload(Reservation.listing).joinedload(Listing.car),
                  joinedload(Reservation.customer).joinedload(Customer.user),
                  joinedload(Reservation.payments),
                  joinedload(Reservation.invoice),
                  joinedload(Reservation.return_report))
         .filter(Reservation.id == rid).first())
    if not r:
        raise HTTPException(404, "Order not found")
    return r


def _is_paid(r: Reservation) -> bool:
    return any(p.status == "paid" for p in r.payments)


def _stage(r: Reservation) -> tuple[Stage, str | None]:
    """Which step of the use case the order is in, and why it cannot go on when blocked."""
    if is_closed(r):
        return "closed", None
    if r.status in ("picked_up", "completed"):
        return ("preview" if r.return_report else "return_data"), None
    if r.status == "confirmed" and _is_paid(r):
        return "pickup", "The car has not been handed over to the customer yet, so it cannot be returned."
    if r.status == "confirmed":
        return "not_ready", "This order has not been paid yet."
    return "not_ready", f'This order cannot be invoiced: its status is "{r.status}".'


def _draft(r: Reservation) -> InvoiceDraftOut:
    stage, message = _stage(r)
    car, user = r.listing.car, r.customer.user
    calc = calculate_invoice(r, r.return_report) if r.return_report else None
    inv = None
    if r.invoice is not None:
        inv = InvoiceSummary(invoice_number=r.invoice.invoice_number, issue_date=r.invoice.issue_date,
                             pdf_generated=r.invoice.pdf_path is not None)
    return InvoiceDraftOut(
        reservation_id=r.id, status=r.status, stage=stage, message=message,
        customer_name=f"{user.name} {user.last_name}", customer_email=user.email,
        car=f"{car.brand} {car.model} ({car.plate})", car_kilometer=car.kilometer,
        start_date=r.start_date, end_date=r.end_date, agreed_return=agreed_return(r),
        total_price=_money(r.total_price), paid=_is_paid(r),
        return_report=ReturnReportOut.model_validate(r.return_report) if r.return_report else None,
        calculation=calc, invoice=inv,
    )


# ---------- GenerateInvoiceController ----------
@router.get("/{rid}", response_model=InvoiceDraftOut)
def open_invoice(rid: int, db: Session = Depends(get_db), _: User = Depends(require_employee)):
    """Load the order and its return report. If the return data is complete, the answer also
    contains the calculated invoice (preview)."""
    return _draft(_load(db, rid))


@router.put("/{rid}/return-report", response_model=InvoiceDraftOut)
def save_return_report(rid: int, data: ReturnDataIn, db: Session = Depends(get_db),
                       _: User = Depends(require_employee)):
    """Validate and save the return data. The first time, the order becomes returned
    (status completed) and the car is available again. It can be corrected until the
    invoice is generated."""
    r = _load(db, rid)
    stage, message = _stage(r)
    if stage not in ("return_data", "preview"):
        raise HTTPException(409, message or "The invoice of this order has already been generated.")

    returned_at = data.returned_at.replace(tzinfo=None, second=0, microsecond=0)
    description = (data.damage_description or "").strip() or None
    car = r.listing.car
    first_time = r.return_report is None
    if returned_at.date() < r.start_date:
        raise HTTPException(400, "The return date cannot be before the start of the rental.")
    if data.kilometer_at_return < 0:
        raise HTTPException(400, "The kilometre reading cannot be negative.")
    if first_time and data.kilometer_at_return < car.kilometer:
        raise HTTPException(400, f"The kilometre reading cannot be lower than the reading of the car "
                                 f"before the rental ({car.kilometer} km).")
    if data.damage_fee < 0:
        raise HTTPException(400, "The damage cost cannot be negative.")
    if data.damage_fee > 0 and not description:
        raise HTTPException(400, "Describe the damage.")

    if first_time:
        r.return_report = ReturnReport(returned_at=returned_at, kilometer_at_return=0)
    rep = r.return_report
    rep.returned_at = returned_at
    rep.kilometer_at_return = data.kilometer_at_return
    rep.fuel_full = data.fuel_full
    rep.damage_description = description
    rep.damage_fee = _money(data.damage_fee)

    r.status = "completed"  # = returned: waiting for the final invoice
    car.kilometer = data.kilometer_at_return
    if car.status == "rented":
        car.status = "available"
    db.commit()
    db.expire_all()
    return _draft(_load(db, rid))


@router.post("/{rid}/generate", response_model=InvoiceDraftOut)
def generate_invoice(rid: int, db: Session = Depends(get_db), _: User = Depends(require_employee)):
    """Confirm the invoice: assign the number, ask the PDF Generation Service for the PDF, store
    the file, save the invoice and close the order. If the service fails or does not answer
    in time, nothing is saved and the order stays returned."""
    r = _load(db, rid)
    stage, message = _stage(r)
    if stage == "closed":
        raise HTTPException(409, "The invoice of this order has already been generated.")
    if stage != "preview":
        raise HTTPException(409, message or "Enter the return data first.")

    calc = calculate_invoice(r, r.return_report)
    today = dt.date.today()
    number = r.invoice.invoice_number if r.invoice else f"INV-{today:%Y}-{r.id:06d}"

    try:
        pdf = PdfGenerationServiceInterface().generate_invoice_pdf(
            _pdf_request(r, calc, number, today))
    except PdfGenerationTimeout as e:
        raise HTTPException(504, f"{e} The invoice was not saved and the order stays returned: try again later.")
    except PdfGenerationError as e:
        raise HTTPException(502, f"{e} The invoice was not saved and the order stays returned: try again later.")

    # Store the PDF file, then save the invoice (pdf_path) -> the order is closed
    rel_path = Path(PDF_FOLDER) / f"{number}.pdf"
    file_path = BACKEND_DIR / rel_path
    file_path.parent.mkdir(parents=True, exist_ok=True)
    file_path.write_bytes(pdf)

    inv = r.invoice
    if inv is None:
        inv = Invoice(reservation_id=r.id, invoice_number=number)
        db.add(inv)
    inv.issue_date = today
    inv.base_amount = calc.base_amount
    inv.extra_fees = calc.extra_fees
    inv.tax_amount = calc.tax_amount
    inv.total_amount = calc.total_amount
    inv.pdf_path = rel_path.as_posix()
    try:
        db.commit()
    except Exception:
        db.rollback()
        file_path.unlink(missing_ok=True)
        raise
    db.expire_all()
    return _draft(_load(db, rid))


@router.get("/{rid}/pdf")
def download_pdf(rid: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """The stored PDF. Staff can download every invoice, a customer only the invoices of their orders."""
    r = _load(db, rid)
    if user.role == "customer" and r.customer_id != user.id:
        raise HTTPException(403, "Not your order")
    if not is_closed(r):
        raise HTTPException(404, "The invoice of this order has not been generated yet.")
    file_path = BACKEND_DIR / r.invoice.pdf_path
    if not file_path.is_file():
        raise HTTPException(404, "The PDF file of this invoice is missing on the server.")
    return FileResponse(file_path, media_type="application/pdf",
                        filename=f"{r.invoice.invoice_number}.pdf")


def _pdf_request(r: Reservation, calc: InvoiceCalculation, number: str, issue_date: dt.date) -> dict:
    """Invoice data sent to the PDF Generation Service (JSON)."""
    car, user, rep = r.listing.car, r.customer.user, r.return_report
    address = None
    if user.address is not None:
        a = user.address
        address = f"{a.street} {a.house_nbr}, {a.city}, {a.country}"
    return {
        "invoice_number": number,
        "issue_date": issue_date.isoformat(),
        "reservation_id": r.id,
        "customer_name": f"{user.name} {user.last_name}",
        "customer_email": user.email,
        "customer_address": address,
        "car": f"{car.brand} {car.model} ({car.year})",
        "plate": car.plate,
        "rental_start": r.start_date.isoformat(),
        "rental_end": r.end_date.isoformat(),
        "agreed_return": agreed_return(r).isoformat(timespec="minutes"),
        "returned_at": rep.returned_at.isoformat(timespec="minutes"),
        "kilometer_at_return": rep.kilometer_at_return,
        "fuel_full": rep.fuel_full,
        "lines": [{"description": l.description, "quantity": l.quantity,
                   "unit_price": str(l.unit_price), "amount": str(l.amount)} for l in calc.lines],
        "subtotal": str(calc.subtotal),
        "vat_percent": str(calc.vat_percent),
        "tax_amount": str(calc.tax_amount),
        "total_amount": str(calc.total_amount),
        "paid_amount": str(calc.paid_amount),
        "balance": str(calc.balance),
        "currency": "EUR",
    }
