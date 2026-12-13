# User management + Generate PDF invoice (Nicolas Lopez)

## How to run

The invoice needs the **PDF Generation Service** (external actor of the use case). From the `backend`
folder, with the venv active, start three processes:

```
uvicorn main:app --reload --port 8000                     # Car Rental API
uvicorn services.payment_service:app --port 8001          # Payment Service
uvicorn services.pdf_generation_service:app --port 8002   # PDF Generation Service
```

No new table and no new package. Optional settings in `.env`:
`PDF_SERVICE_URL` (default `http://127.0.0.1:8002`), `PDF_SERVICE_TIMEOUT` (30 s),
`INVOICE_VAT_RATE` (0.21), `INVOICE_PDF_DIR` (`generated_invoices`).

## Architecture (MVC)

| Use case | «boundary» (frontend) | «control» (backend) | «entity» |
|---|---|---|---|
| View user | UserListPage, UserDetailsPage | ViewUserController: `GET /users`, `GET /users/{id}` | User, Reservation |
| Create user | UserListPage, UserForm | CreateUserController: `POST /users` | User |
| Edit user | UserListPage, UserDetailsPage, UserForm | EditUserController: `PUT /users/{id}` | User |
| Remove user | UserDetailsPage | RemoveUserController: `DELETE /users/{id}` | User, Reservation |
| Generate PDF invoice | OrderManagementPage, InvoicePage, PdfGenerationServiceInterface | GenerateInvoiceController: `GET /invoices/{id}`, `PUT /invoices/{id}/return-report`, `POST /invoices/{id}/generate`, `GET /invoices/{id}/pdf` | Reservation, ReturnReport, Invoice, ExtraFee lines |

Files: `backend/routers/users.py`, `backend/routers/invoices.py`,
`backend/services/pdf_generation_interface.py`, `backend/services/pdf_generation_service.py`,
`frontend/src/data/usersApi.ts`, `frontend/src/data/invoicesApi.ts`, `UserListPage.tsx`,
`UserDetailsPage.tsx`, `UserForm.tsx`, `InvoicePage.tsx`.

## Rules implemented

- Employees can view users; only admins create, edit and remove them. An admin cannot change
  their own role or remove their own account. A customer cannot become staff (and the other way round).
- A customer must be at least 18 (same rule as the registration page).
- Remove user is refused when the user has active orders (pending, confirmed, picked up, or
  returned and waiting for the final invoice). It is also refused when the user has past orders
  (they are kept with their invoices) or registered cars / created listings.
- Order status: `picked_up` = active, `completed` = returned, `completed` + invoice with
  `pdf_path` = closed.
- Extra fees, calculated from the ReturnReport: late return (more than 59 minutes after
  `end_date` + `return_time`, 10:00 when empty) = daily rate × started 24-hour periods;
  refuel 40 € when the tank is not full; damage = cost entered by the employee.
  VAT 21 % is added to the subtotal. The sum of the extra fees is saved in `invoices.extra_fees`.
- If the PDF Generation Service returns an error or does not answer within 30 seconds, nothing
  is saved and the order stays returned. The PDF files are stored in `backend/generated_invoices/`.

## Other changes

- **Welcome page for unregistered users** (`/`, `pages/WelcomePage.tsx` + `WelcomePage.css`): the landing
  of `Home.tsx` (unchanged) followed by a car search (brand, minimum seats, year from, maximum price per day)
  on the public endpoint `GET /listings` (published listings, cars not under maintenance). "Book this car"
  goes to the login page for visitors and to the order form for customers; staff see no button.
- **Payment fix** (`schemas.py`): `PayIn` now has the `scenario` field ("approved" or "declined") that
  `pay()` sends to the Payment Service. Before, every payment returned error 500.
