"""PdfGenerationServiceInterface: «boundary» between the Car Rental System and the external
PDF Generation Service (actor of the use case "Generate PDF invoice").

It sends the invoice data as JSON and receives the PDF file. Same idea as PaymentGateway
(services/payment_gateway.py) for the Payment Service. If the service answers with an error
or does not answer within 30 seconds, a PdfGenerationError is raised.
"""
import json
import os
import socket
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


class PdfGenerationError(Exception):
    pass


class PdfGenerationTimeout(PdfGenerationError):
    pass


class PdfGenerationServiceInterface:

    def __init__(self):
        self.base_url = os.getenv("PDF_SERVICE_URL", "http://127.0.0.1:8002")
        self.timeout = float(os.getenv("PDF_SERVICE_TIMEOUT", "30"))  # seconds

    def generate_invoice_pdf(self, invoice_data: dict) -> bytes:
        request = Request(
            f"{self.base_url}/pdf/invoice",
            data=json.dumps(invoice_data).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            with urlopen(request, timeout=self.timeout) as response:
                pdf = response.read()
        except HTTPError as error:
            detail = error.read().decode("utf-8", errors="replace")[:300]
            raise PdfGenerationError(
                f"The PDF Generation Service returned an error ({error.code}): {detail}") from error
        except (TimeoutError, socket.timeout) as error:
            raise PdfGenerationTimeout(
                f"The PDF Generation Service did not answer within {self.timeout:.0f} seconds.") from error
        except URLError as error:
            if isinstance(error.reason, (TimeoutError, socket.timeout)):
                raise PdfGenerationTimeout(
                    f"The PDF Generation Service did not answer within {self.timeout:.0f} seconds.") from error
            raise PdfGenerationError("The PDF Generation Service is not available.") from error

        if not pdf.startswith(b"%PDF"):
            raise PdfGenerationError("The PDF Generation Service did not return a PDF file.")
        return pdf
