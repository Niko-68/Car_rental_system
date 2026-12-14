
import json
import os

from decimal import Decimal
from urllib.request import Request, urlopen
from urllib.error import URLError


class PaymentGatewayError(Exception):
    pass


class PaymentGateway:

    def __init__(self):
        self.base_url = os.getenv(
            "PAYMENT_SERVICE_URL",
            "http://127.0.0.1:8001"
        )

    def process_payment(
        self,
        reservation_id: int,
        amount: Decimal,
        method: str,
        scenario: str = "approved"
    ) -> dict:

        payload = {
            "reservation_id": reservation_id,
            "amount": str(amount),
            "currency": "EUR",
            "method": method,
            "scenario": scenario
        }

        request = Request(
            f"{self.base_url}/payments/process",
            data=json.dumps(payload).encode("utf-8"),
            headers={
                "Content-Type": "application/json"
            },
            method="POST"
        )

        try:
            with urlopen(request, timeout=10) as response:
                result = json.loads(response.read())

            if (
                not isinstance(result, dict)
                or not isinstance(result.get("success"), bool)
                or result.get("status") != (
                    "paid" if result.get("success") else "failed"
                )
            ):
                raise PaymentGatewayError(
                    "Invalid payment service response"
                )

            return result

        except (URLError, TimeoutError, ValueError) as error:
            raise PaymentGatewayError(
                "Payment service unavailable or invalid response"
            ) from error
