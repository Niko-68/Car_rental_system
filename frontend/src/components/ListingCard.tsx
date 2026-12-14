import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { CarMedia } from "./CarPhoto";
import Icon from "./Icon";
import type { Listing } from "../data/listingsApi";
import { euro } from "../format";

const km = new Intl.NumberFormat("en-GB");

// Card of one listing in the catalogue (also used as the preview of the listing form).
export default function ListingCard({ listing, to, note }: {
  listing: Pick<Listing, "price" | "description" | "car">;
  to?: string;
  note?: ReactNode;
}) {
  const { car } = listing;
  const body = (
    <>
      <CarMedia car={car} />
      <div className="listing-card__body">
        <div className="listing-card__title">
          <h3>{car.brand} {car.model}</h3>
          <span className="muted small num">{car.year}</span>
        </div>
        <div className="listing-card__meta">
          <span className="meta-item"><Icon name="users" />{car.seats} seats</span>
          <span className="meta-item"><Icon name="gauge" />{km.format(car.kilometer)} km</span>
          {note}
        </div>
        {listing.description && <p className="small muted clamp-2">{listing.description}</p>}
        <div className="listing-card__price">
          <strong>{Number(listing.price) > 0 ? euro(listing.price) : "€ –"}</strong>
          <span>per day</span>
        </div>
      </div>
    </>
  );
  return to ? <Link to={to} className="listing-card">{body}</Link> : <article className="listing-card">{body}</article>;
}
