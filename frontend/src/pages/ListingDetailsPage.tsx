// «boundary» ListingDetailsPage — use case "View listing": the car, its description, the booked dates
// and the "Book this car" action (customers -> order form of Order management; visitors -> log in).
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CarMedia } from "../components/CarPhoto";
import Icon from "../components/Icon";
import Plate from "../components/Plate";
import { CAR_STATUS_LABEL, LISTING_STATUS_LABEL, listingsApi } from "../data/listingsApi";
import type { ListingDetails } from "../data/listingsApi";
import { getRole, isStaff } from "../auth";
import { dateRange, euro } from "../format";

const km = new Intl.NumberFormat("en-GB");
const CAR_BADGE = { available: "badge--ok", rented: "badge--info", maintenance: "badge--warn" } as const;

export default function ListingDetailsPage() {
  const { id } = useParams();
  const role = getRole();
  const [listing, setListing] = useState<ListingDetails | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "missing" | "error">("loading");
  const [error, setError] = useState("");

  useEffect(() => {
    let ignore = false;
    listingsApi
      .get(Number(id))
      .then((l) => {
        if (ignore) return;
        setListing(l);
        setState("ok");
      })
      .catch((e: Error) => {
        if (ignore) return;
        setError(e.message);
        setState(/not found/i.test(e.message) ? "missing" : "error");
      });
    return () => { ignore = true; };
  }, [id]);

  if (state === "loading") {
    return <div className="loading"><span className="spinner" /> Loading the car…</div>;
  }
  if (state !== "ok" || !listing) {
    return (
      <div className="panel empty-state">
        <Icon name="car" />
        <h3>{state === "missing" ? "This car is not in the catalogue any more" : "The car could not be loaded"}</h3>
        <p>{state === "missing" ? "The listing was removed or unpublished." : error}</p>
        <Link to="/browse" className="btn btn--secondary">See all cars</Link>
      </div>
    );
  }

  const { car } = listing;
  const inMaintenance = car.status === "maintenance";
  const hidden = listing.status !== "published";

  return (
    <>
      <div className="page-head">
        <div className="page-head__text">
          <Link to="/browse" className="back-link"><Icon name="chevronLeft" /> All cars</Link>
          <h1>{car.brand} {car.model}</h1>
          <p>{car.year} · {car.seats} seats · {km.format(car.kilometer)} km</p>
        </div>
      </div>

      {hidden && (
        <p className="alert alert--warn section-gap" style={{ marginBottom: 16 }}>
          <Icon name="eyeOff" />
          <span>Staff view: this listing is <strong>{LISTING_STATUS_LABEL[listing.status].toLowerCase()}</strong>, customers cannot see it.</span>
        </p>
      )}

      <div className="details-layout">
        <div className="stack stack--l">
          <CarMedia car={car} hero />
          <section className="panel">
            <div className="panel__body stack">
              <div className="row-between">
                <h2>About this car</h2>
                <Plate value={car.plate} large />
              </div>
              <p>{listing.description || "No description yet."}</p>
              <dl className="facts">
                <div><dt>Brand</dt><dd>{car.brand}</dd></div>
                <div><dt>Model</dt><dd>{car.model}</dd></div>
                <div><dt>Model year</dt><dd>{car.year}</dd></div>
                <div><dt>Seats</dt><dd>{car.seats}</dd></div>
                <div><dt>Kilometres</dt><dd>{km.format(car.kilometer)} km</dd></div>
                <div><dt>Right now</dt><dd><span className={`badge ${CAR_BADGE[car.status]}`}>{CAR_STATUS_LABEL[car.status]}</span></dd></div>
              </dl>
            </div>
          </section>
        </div>

        <aside className="booking-box" aria-label="Booking">
          <div className="booking-box__price">
            <strong>{euro(listing.price)}</strong>
            <span>per day</span>
          </div>
          <p className="muted small">VAT (21 %) and any extra fees are added on the final invoice.</p>

          <div className="booked">
            <h3><Icon name="calendarX" /> Booked dates</h3>
            {listing.booked.length > 0 ? (
              <ul>
                {listing.booked.map((b) => <li key={`${b.start_date}-${b.end_date}`}>{dateRange(b.start_date, b.end_date)}</li>)}
              </ul>
            ) : (
              <p className="muted small"><Icon name="calendarCheck" className="inline-icon" /> No bookings yet. Every date is free.</p>
            )}
          </div>

          {inMaintenance && (
            <p className="alert alert--warn"><Icon name="wrench" /> This car is in maintenance. It cannot be booked right now.</p>
          )}

          {isStaff(role) ? (
            <>
              <Link to={`/listings/${listing.id}/edit`} className="btn btn--primary btn--block">
                <Icon name="pencil" /> Edit listing
              </Link>
              <p className="muted small booking-box__hint">Customers book this car from this page.</p>
            </>
          ) : role === "customer" ? (
            inMaintenance || hidden ? (
              <button type="button" className="btn btn--primary btn--block" disabled>Book this car</button>
            ) : (
              <Link to={`/my-rentals/new?carId=${car.id}`} className="btn btn--primary btn--block">Book this car</Link>
            )
          ) : (
            <>
              <Link to="/login" className="btn btn--primary btn--block">Book this car</Link>
              <p className="muted small booking-box__hint">
                <Icon name="info" className="inline-icon" /> You will log in or <Link to="/register">create an account</Link> before booking.
              </p>
            </>
          )}
        </aside>
      </div>
    </>
  );
}
