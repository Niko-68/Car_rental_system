"""PDF Generation Service: external actor of the use case "Generate PDF invoice".

It is a separate small API (like the Payment Service in payment_service.py). It receives the
invoice data, validates it and renders the PDF from the invoice template.

Start it from the backend folder (venv active):
    uvicorn services.pdf_generation_service:app --port 8002
"""
import datetime as dt
import os
from decimal import Decimal
from io import BytesIO
from typing import Literal
from xml.sax.saxutils import escape

from fastapi import FastAPI, Response
from pydantic import BaseModel, Field, model_validator
from reportlab.lib import colors
from reportlab.lib.enums import TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import cm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

app = FastAPI(title="PDF Generation Service")


# ---------- Request data (validated before rendering) ----------
class InvoiceLineIn(BaseModel):
    description: str = Field(min_length=1)
    quantity: int = Field(ge=1)
    unit_price: Decimal = Field(ge=0)
    amount: Decimal = Field(ge=0)


class InvoicePdfRequest(BaseModel):
    invoice_number: str = Field(min_length=1)
    issue_date: dt.date
    reservation_id: int = Field(gt=0)
    customer_name: str = Field(min_length=1)
    customer_email: str
    customer_address: str | None = None
    car: str
    plate: str
    rental_start: dt.date
    rental_end: dt.date
    agreed_return: dt.datetime
    returned_at: dt.datetime
    kilometer_at_return: int = Field(ge=0)
    fuel_full: bool
    lines: list[InvoiceLineIn] = Field(min_length=1)
    subtotal: Decimal
    vat_percent: Decimal = Field(ge=0)
    tax_amount: Decimal = Field(ge=0)
    total_amount: Decimal
    paid_amount: Decimal = Field(ge=0)
    balance: Decimal
    currency: Literal["EUR"] = "EUR"

    @model_validator(mode="after")
    def check_totals(self):
        if sum(l.amount for l in self.lines) != self.subtotal:
            raise ValueError("the invoice lines do not add up to the subtotal")
        if self.subtotal + self.tax_amount != self.total_amount:
            raise ValueError("subtotal + VAT is not equal to the total")
        if self.total_amount - self.paid_amount != self.balance:
            raise ValueError("total - paid is not equal to the balance")
        return self


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/pdf/invoice")
def render_invoice(data: InvoicePdfRequest):
    """Valid data -> the PDF file. Invalid data -> 422 error response (automatic)."""
    return Response(content=build_pdf(data), media_type="application/pdf",
                    headers={"Content-Disposition": f'inline; filename="{data.invoice_number}.pdf"'})


# ---------- Invoice template ----------
def _register_font() -> tuple[str, str]:
    """A TrueType font with Lithuanian letters (ė, ū, š...) if one is installed, else Helvetica."""
    candidates = [
        ("C:/Windows/Fonts/arial.ttf", "C:/Windows/Fonts/arialbd.ttf"),
        ("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"),
        ("/System/Library/Fonts/Supplemental/Arial.ttf", "/System/Library/Fonts/Supplemental/Arial Bold.ttf"),
    ]
    for regular, bold in candidates:
        if os.path.isfile(regular) and os.path.isfile(bold):
            pdfmetrics.registerFont(TTFont("InvoiceFont", regular))
            pdfmetrics.registerFont(TTFont("InvoiceFont-Bold", bold))
            return "InvoiceFont", "InvoiceFont-Bold"
    return "Helvetica", "Helvetica-Bold"


FONT, FONT_BOLD = _register_font()
BRAND = colors.HexColor("#ff5a1f")
INK = colors.HexColor("#12162b")
SOFT = colors.HexColor("#5a6180")
LIGHT = colors.HexColor("#f4f5fb")


def _style(name: str, size: float = 9.5, bold: bool = False, color=INK, align: int = 0, leading=None):
    return ParagraphStyle(name, fontName=FONT_BOLD if bold else FONT, fontSize=size,
                          leading=leading or size * 1.35, textColor=color, alignment=align)


def _eur(x: Decimal) -> str:
    return f"{x:,.2f} EUR"


def build_pdf(d: InvoicePdfRequest) -> bytes:
    normal, small = _style("n"), _style("s", 8.5, color=SOFT)
    label = _style("l", 8, bold=True, color=SOFT)
    right = _style("r", 9.5, align=TA_RIGHT)

    buf = BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=2 * cm, rightMargin=2 * cm,
                            topMargin=1.8 * cm, bottomMargin=1.8 * cm,
                            title=f"Invoice {d.invoice_number}", author="Car Rental")
    width = A4[0] - 4 * cm
    story = []

    # Header: company on the left, invoice data on the right
    header = Table([[
        [Paragraph("Car Rental", _style("brand", 20, bold=True, color=BRAND)),
         Paragraph("Car rental system", small)],
        [Paragraph("INVOICE", _style("t", 16, bold=True, align=TA_RIGHT)),
         Paragraph(f"No. <b>{escape(d.invoice_number)}</b>", right),
         Paragraph(f"Issue date: {d.issue_date}", right),
         Paragraph(f"Order #{d.reservation_id}", right)],
    ]], colWidths=[width / 2, width / 2])
    header.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP"),
                                ("LINEBELOW", (0, 0), (-1, 0), 2, BRAND),
                                ("BOTTOMPADDING", (0, 0), (-1, 0), 10)]))
    story += [header, Spacer(1, 0.6 * cm)]

    # Customer and rental data
    customer = [Paragraph("BILL TO", label), Paragraph(f"<b>{escape(d.customer_name)}</b>", normal),
                Paragraph(escape(d.customer_email), normal)]
    if d.customer_address:
        customer.append(Paragraph(escape(d.customer_address), normal))
    rental = [Paragraph("RENTAL", label),
              Paragraph(f"<b>{escape(d.car)}</b> - plate {escape(d.plate)}", normal),
              Paragraph(f"From {d.rental_start} to {d.rental_end}", normal),
              Paragraph(f"Agreed return: {d.agreed_return:%Y-%m-%d %H:%M}", normal),
              Paragraph(f"Returned: {d.returned_at:%Y-%m-%d %H:%M}, {d.kilometer_at_return} km, "
                        f"tank {'full' if d.fuel_full else 'not full'}", normal)]
    info = Table([[customer, rental]], colWidths=[width * 0.45, width * 0.55])
    info.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP"),
                              ("LEFTPADDING", (0, 0), (0, -1), 0)]))
    story += [info, Spacer(1, 0.7 * cm)]

    # Lines: rental + extra fees
    rows = [[Paragraph("DESCRIPTION", _style("h", 8, bold=True, color=colors.white)),
             Paragraph("QTY", _style("h2", 8, bold=True, color=colors.white, align=TA_RIGHT)),
             Paragraph("UNIT PRICE", _style("h3", 8, bold=True, color=colors.white, align=TA_RIGHT)),
             Paragraph("AMOUNT", _style("h4", 8, bold=True, color=colors.white, align=TA_RIGHT))]]
    for l in d.lines:
        rows.append([Paragraph(escape(l.description), normal), Paragraph(str(l.quantity), right),
                     Paragraph(_eur(l.unit_price), right), Paragraph(_eur(l.amount), right)])
    lines = Table(rows, colWidths=[width * 0.52, width * 0.1, width * 0.19, width * 0.19], repeatRows=1)
    lines.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), INK),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, LIGHT]),
        ("LINEBELOW", (0, -1), (-1, -1), 0.6, SOFT),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 6), ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
    ]))
    story += [lines, Spacer(1, 0.3 * cm)]

    # Totals
    balance_label = "Balance due" if d.balance >= 0 else "To refund"
    totals = Table([
        ["Subtotal", _eur(d.subtotal)],
        [f"VAT {d.vat_percent.normalize():f} %", _eur(d.tax_amount)],
        ["Total", _eur(d.total_amount)],
        ["Paid", _eur(d.paid_amount)],
        [balance_label, _eur(abs(d.balance))],
    ], colWidths=[width * 0.25, width * 0.2], hAlign="RIGHT")
    totals.setStyle(TableStyle([
        ("FONTNAME", (0, 0), (-1, -1), FONT), ("FONTSIZE", (0, 0), (-1, -1), 9.5),
        ("TEXTCOLOR", (0, 0), (-1, -1), INK), ("ALIGN", (1, 0), (1, -1), "RIGHT"),
        ("FONTNAME", (0, 2), (-1, 2), FONT_BOLD), ("FONTSIZE", (0, 2), (-1, 2), 11.5),
        ("LINEABOVE", (0, 2), (-1, 2), 1.5, BRAND), ("BACKGROUND", (0, 2), (-1, 2), LIGHT),
        ("FONTNAME", (0, 4), (-1, 4), FONT_BOLD), ("LINEABOVE", (0, 4), (-1, 4), 0.6, SOFT),
        ("TOPPADDING", (0, 0), (-1, -1), 5), ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
    ]))
    story += [totals, Spacer(1, 1 * cm)]

    story.append(Paragraph(
        "Extra fee rules: late return (more than 59 minutes after the agreed time) is charged one daily "
        "rate for each started 24-hour period; refuel 40.00 EUR when the tank is not full; damage as "
        "assessed by the employee. VAT is added to the subtotal. All amounts in EUR.", small))
    doc.build(story)
    return buf.getvalue()
