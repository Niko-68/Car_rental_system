# Listing management, welcome pages, profile and new style (Nicolas Lopez)

Second delivery. It adds the Listing management subsystem (Jokūbas left the course), the page shown
after logging in, the Profile button of the 3 roles and the style of the UI mock-up ("RATAI").
No new table, no new package: `npm install` and `pip install` are not needed again.

## Listing management (MVC)

| Use case | «boundary» (frontend) | «control» (backend, `routers/listings.py`) | «entity» |
|---|---|---|---|
| View listing(s) | ListingsPage (`/browse`), ListingDetailsPage (`/browse/:id`), ListingManagementPage (`/listings`) | ViewListingController: `GET /listings`, `GET /listings/{id}`, `GET /listings/manage` | Listing, Car, Reservation |
| Sort based on previous rentals (complex) | ListingsPage ("Recommended for you"), customer welcome page | SortListingsController: `GET /listings?sort=recommended`, `GET /listings/suggestion-profile` + `services/recommendation.py` | Listing, Car, Reservation |
| Create listing | ListingManagementPage, ListingForm (`/listings/new`) | CreateListingController: `GET /listings/car-options`, `POST /listings` | Listing, Car |
| Update listing | ListingManagementPage, ListingForm (`/listings/:id/edit`) | UpdateListingController: `PUT /listings/{id}`, `PATCH /listings/{id}/status` | Listing |
| Remove listing | ListingManagementPage | RemoveListingController: `DELETE /listings/{id}` | Listing, Reservation |

### Rules

- The catalogue shows the **published** listings whose car is **not under maintenance**.
- Filters of the catalogue: brand or model (`q`), brand (`brand`), free dates (`start`, `end`: cars
  with a confirmed or picked-up order on these dates are hidden, the return day is free again),
  seats (`min_seats`), maximum price per day (`max_price`). Sorts: `recommended`, `price-asc`,
  `price-desc`, `newest`. Without `sort`, a customer with previous rentals gets `recommended`.
- **A car can have only one published listing at a time** (create, edit and publish answer 409).
- Price per day: more than 0, at most 10,000, 2 decimals. Description: at most 2,000 characters.
- **Remove listing**: refused while the listing has active orders (pending, confirmed, picked up):
  the page offers "Unpublish instead". With only past orders the listing is *archived*
  (`status = archived`): it leaves the catalogue and the management list, but its orders and
  invoices keep pointing to it. Without orders it is deleted. The car always stays in the fleet.
- Listing details show the **booked dates** of the car (confirmed / picked-up orders not finished).
  "Book this car" opens the order form of Order management (`/my-rentals/new?carId=…`) for customers,
  the login page for visitors, and "Edit listing" for the staff.

### Sort based on previous rentals (complex function)

The report lists model date, brand, car type and colour. The `cars` table has no type and no colour,
so the score uses what the database has. For every car of the catalogue, compared with the cars of the
customer's orders that count as rentals (confirmed, picked up, completed):

| Criterion | Weight |
|---|---|
| Same brand (share of the rentals with this brand) | 3 |
| Same seats, used as the car type (share of the rentals) | 2 |
| Model year close to the average (0 at 10 years of difference) | 2 |
| Exactly the same model as a rental | 1.5 |
| Daily price close to the average price paid (0 at ±100 %) | 1 |

Most similar first; ties keep the cheapest first. The catalogue explains the order
("Based on your 3 previous rentals, cars like these come first: Toyota and Volkswagen, 5 seats,
model years 2020–2022"). Visitors and staff get the normal order.

## Pages after logging in

- `/welcome` was empty. Now: **staff** (employee, admin) get a dashboard (fleet available / rented /
  in maintenance, orders to approve, waiting for payment, returned orders to invoice, maintenance in the
  next 7 days, today's pick-ups and returns, listings, notifications); **customers** get their home page
  (next trip, car search, a row of three cars recommended from their rentals, last rentals). Only existing endpoints are
  read (the dashboard does not call `/maintenances/due`, which creates notifications).
- **Profile button** next to "Log out" for the 3 roles (header for customers, sidebar for staff).
  "Profile" is no longer in the menu. `/profile` (was an empty page): personal details and address,
  saved with `PUT /auth/me`; the header shows the new name at once.

## Style (UI mock-up "RATAI")

- `index.css` was rewritten with the design system of the mock-up: Barlow fonts (stored in
  `src/assets/fonts`, so no Internet is needed; licence in `OFL.txt`), asphalt / signal yellow / plate
  blue colours, buttons, fields, tables, badges, licence plates, dialogs, light and dark mode.
  The class names of the existing pages (`btn`, `primary`, `card`, `table`, `badge`, `details`,
  `filters`, `search`, `modal`, `register-*`…) are kept, so every page has the new look **without
  changing its code**.
- Layouts: visitors and customers have the top header of the mock-up (tab bar on phones); employees
  and admins have the dark sidebar (drawer on phones). The menus come from `menuFor()` in `auth.ts`.
- The welcome page of the visitors (`/`) is the home page of the mock-up: search card (pick-up date,
  return date, car size → catalogue), cars free today, brands, how it works, why rent with us
  (the texts of `Home.tsx`).

## Car photos

- Every car is shown with a **real photo** (catalogue cards, details page, welcome pages, brand tiles,
  listing management, last rentals). The top of the two welcome pages (`/` and the customer `/welcome`)
  has a big photo on the right that fades into the page, with the title and the search on the left
  (on phones the photo is a band above the title). The cars free today / recommended cars are a row of
  three cards under it (it scrolls sideways on phones).
- The database has no photo per car, so `src/data/carPhotos.ts` gives each car the photo of **its model**
  (Toyota Corolla, Toyota RAV4, BMW X3, BMW X2, VW Polo, Renault Clio, Škoda Octavia, Tesla Model 3,
  Audi A4). Any other model gets a photo of a **similar car** of the same kind (small car, saloon, SUV,
  premium SUV, premium car, van, electric) with the label "Similar model". The seed cars all have their
  own photo except the Renault Trafic (photo of another white van).
- The photos are free photos from [Unsplash](https://unsplash.com/license) (free use, credit not
  required; the footer and the top photo still credit them). The browser loads them from
  `images.unsplash.com` already cropped to 3:2 (16:9 on the details page) at the size it needs.
  **Internet is needed** to see them; without it the drawn cars of the mock-up are shown instead
  (`components/CarArt.tsx`), so no page shows a broken image.
- To change a photo: open it on unsplash.com, copy the `photo-…` part of its image address and put it
  in the `id` of that car in `PHOTOS` (`src/data/carPhotos.ts`); for a new model add a line to `EXACT`.

| Car | Photo (Unsplash) | Photographer |
|---|---|---|
| Top of the welcome pages (white BMW at sunrise) | [FZmeqj4H-ZM](https://unsplash.com/photos/FZmeqj4H-ZM) | Sebastian Huxley |
| Toyota Corolla | [DwNmXuRb1Tk](https://unsplash.com/photos/DwNmXuRb1Tk) | Bestami Sarıkaya |
| Toyota RAV4 | [MN0-x2hDNrc](https://unsplash.com/photos/MN0-x2hDNrc) | Gino Marcelo Hernandez Sanchez |
| BMW X3 | [1_Mha1F-vPQ](https://unsplash.com/photos/1_Mha1F-vPQ) | Alexandr Bendus |
| BMW X2 (also other premium SUVs) | [N4It_SiUD08](https://unsplash.com/photos/N4It_SiUD08) | Nitish Nayak |
| Volkswagen Polo | [j0PtK-YhIyM](https://unsplash.com/photos/j0PtK-YhIyM) | Goutham Binuraj |
| Renault Clio | [ZRuo9qFprXk](https://unsplash.com/photos/ZRuo9qFprXk) | Samy Mounichy |
| Škoda Octavia | [u6AsEEX0uJA](https://unsplash.com/photos/u6AsEEX0uJA) | Joachim Bardua |
| Tesla Model 3 (also other electric cars) | [__AnLu4gQ8M](https://unsplash.com/photos/__AnLu4gQ8M) | Sandra Tan |
| Audi A4 (also other premium cars) | [ZvVNJOnV3ho](https://unsplash.com/photos/ZvVNJOnV3ho) | Arvid Skywalker |
| Vans (Renault Trafic, Mercedes-Benz Vito…) | [shMymEhk86g](https://unsplash.com/photos/shMymEhk86g) | Unsplash |

## Routes

| Path | Who | Page |
|---|---|---|
| `/` | everybody | WelcomePage (home + car search) |
| `/browse`, `/browse/:id` | everybody | ListingsPage, ListingDetailsPage |
| `/welcome` | signed in | StaffDashboard or CustomerHome |
| `/profile` | signed in (3 roles) | Profile |
| `/listings`, `/listings/new`, `/listings/:id/edit` | employee, admin | ListingManagementPage, ListingForm |

## Files

- Backend: `routers/listings.py` (rewritten), `services/recommendation.py`, `schemas.py`
  (ListingCreate / ListingUpdate). `DELETE /listings/{id}` now answers 200 with `{result: deleted | archived}`.
- Frontend new: `components/` CarArt, CarPhoto, Dialog, HomeParts, Icon, ListingCard, Logo, Plate, SiteShell,
  StaffShell, Toast; `pages/` CustomerHome, ListingDetailsPage, ListingForm, ListingManagementPage,
  ListingsPage, StaffDashboard; `data/carPhotos.ts`, `data/listingsApi.ts`, `data/orderStatus.ts`, `format.ts`,
  `useSession.ts`, `assets/fonts/*`.
- Frontend changed: `App.tsx`, `auth.ts`, `index.css`, `index.html`, `public/favicon.svg`,
  `components/PublicLayout.tsx`, `components/UserLayout.tsx`, `pages/Profile.tsx`, `pages/Welcome.tsx`,
  `pages/WelcomePage.tsx`. Deleted: `pages/WelcomePage.css`.
- Not used any more (left in place for their authors): `pages/Home.tsx`, `pages/SimplePage.tsx`,
  `components/Dropdown.tsx`, `App.css`.
