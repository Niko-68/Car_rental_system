
from decimal import Decimal
from typing import Literal
from uuid import uuid4

from fastapi import FastAPI
from pydantic import BaseModel, Field

app = FastAPI(title="Payment Service API")


class PaymentRequest(BaseModel):
    reservation_id: int = Field(gt=0)
    amount: Decimal = Field(gt=0)
    currency: Literal["EUR"] = "EUR"
    method: Literal["card", "cash"]
    scenario: Literal["approved", "declined"] = "approved"


@app.post("/payments/process")
def process_transaction(data: PaymentRequest):
    transaction_id = str(uuid4())

    if data.scenario == "declined":
        return {
            "success": False,
            "transaction_id": transaction_id,
            "status": "failed",
            "failure_reason": "Payment declined by provider"
        }

    return {
        "success": True,
        "transaction_id": transaction_id,
        "status": "paid",
        "amount": str(data.amount),
        "currency": data.currency
    }
