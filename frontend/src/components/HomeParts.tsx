// Pieces of the home pages (public welcome page and customer welcome page), from the UI mock-up.
import { useId, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import CarArt from "./CarArt";
import CarPhoto from "./CarPhoto";
import Icon from "./Icon";
import type { IconName } from "./Icon";
import ListingCard from "./ListingCard";
import { fullPhotoUrl, HERO_PHOTO } from "../data/carPhotos";
import { SEAT_OPTIONS } from "../data/listingsApi";
import type { Listing } from "../data/listingsApi";
import { addDays, euro, todayIso } from "../format";

/** Pick-up date, return date and size -> opens the catalogue (/browse) with these filters. */
export function SearchCard() {
  const navigate = useNavigate();
  const today = todayIso();
  const [start, setStart] = useState(addDays(today, 1));
  const [end, setEnd] = useState(addDays(today, 4));
  const [seats, setSeats] = useState("");
  const [error, setError] = useState("");

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!start || !end) return setError("Choose the pick-up and the return date.");
    if (start < today) return setError("The pick-up date cannot be in the past.");
    if (end <= start) return setError("The return date must be after the pick-up date.");
    const params = new URLSearchParams({ start, end });
    if (seats) params.set("min_seats", seats);
    navigate(`/browse?${params}`);
  };

  return (
    <form className="search-card" onSubmit={submit} aria-label="Search cars" noValidate>
      <label className="field">
        <span className="field__label">Pick-up date</span>
        <input className="input" type="date" min={today} value={start}
          onChange={(e) => { setStart(e.target.value); setError(""); }} />
      </label>
      <label className="field">
        <span className="field__label">Return date</span>
        <input className="input" type="date" min={start || today} value={end}
          onChange={(e) => { setEnd(e.target.value); setError(""); }} />
      </label>
      <label className="field">
        <span className="field__label">Car size</span>
        <select className="select" value={seats} onChange={(e) => setSeats(e.target.value)}>
          {SEAT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </label>
      <button type="submit" className="btn btn--primary">
        <Icon name="search" /> Search cars
      </button>
      {error && <p className="alert alert--danger search-card__error" role="alert">{error}</p>}
    </form>
  );
}

/** Top of the welcome pages: a real car photo on the right that fades into the page on the left,
 *  where the title and the search are (on phones the photo is a band above them).
 *  Without internet the drawn car of the UI mock-up takes its place. */
export function PhotoHero({ children }: { children: ReactNode }) {
  const [failed, setFailed] = useState(false);
  const url = (w: number) => fullPhotoUrl(HERO_PHOTO, w);
  return (
    <section className={`hero hero--photo${failed ? " hero--no-photo" : ""}`}>
      {failed ? (
        <CarArt car={{ id: 4, brand: "BMW", model: "X5" }} className="hero__drawing" />
      ) : (
        <img
          className="hero__photo"
          src={url(1600)}
          srcSet={`${url(900)} 900w, ${url(1600)} 1600w, ${url(2400)} 2400w`}
          sizes="(max-width: 900px) 100vw, 64vw"
          alt=""
          fetchPriority="high"
          onError={() => setFailed(true)}
        />
      )}
      <div className="container hero__content">
        <div className="hero__intro">{children}</div>
      </div>
      {!failed && (
        <a className="hero__credit" href={HERO_PHOTO.page} target="_blank" rel="noreferrer">
          Photo: {HERO_PHOTO.by} / Unsplash
        </a>
      )}
    </section>
  );
}

/** Row of three car cards under the hero (cars free today, or recommended for the customer). */
export function CarsSection({ icon, title, subtitle, listings, loading, error, empty, actions }: {
  icon: IconName;
  title: string;
  subtitle: string;
  listings: Listing[];
  loading: boolean;
  error?: string;
  empty: string;
  actions: ReactNode;
}) {
  const titleId = useId();
  return (
    <section className="section" aria-labelledby={titleId}>
      <div className="section__head">
        <div>
          <h2 id={titleId} className="section__title"><Icon name={icon} /> {title}</h2>
          <p className="section__lede">{subtitle}</p>
        </div>
        <div className="section__actions">{actions}</div>
      </div>
      {loading ? (
        <div className="listing-grid listing-grid--row" aria-label="Loading">
          {[0, 1, 2].map((i) => <div key={i} className="skeleton skeleton--card" />)}
        </div>
      ) : error ? (
        <p className="alert alert--danger">{error}</p>
      ) : listings.length === 0 ? (
        <div className="panel empty-state">
          <Icon name="car" />
          <p>{empty}</p>
        </div>
      ) : (
        <div className="listing-grid listing-grid--row">
          {listings.map((l) => <ListingCard key={l.id} listing={l} to={`/browse/${l.id}`} />)}
        </div>
      )}
    </section>
  );
}

/** "Choose by brand" tiles: one per brand with its cheapest price. */
export function BrandTiles({ listings }: { listings: Listing[] }) {
  const brands = new Map<string, Listing>();
  for (const l of listings) {
    const best = brands.get(l.car.brand);
    if (!best || Number(l.price) < Number(best.price)) brands.set(l.car.brand, l);
  }
  const tiles = [...brands.values()].sort((a, b) => Number(a.price) - Number(b.price)).slice(0, 6);
  if (tiles.length === 0) return null;
  return (
    <div className="type-grid">
      {tiles.map((l) => (
        <Link key={l.car.brand} to={`/browse?brand=${encodeURIComponent(l.car.brand)}`} className="type-tile">
          <CarPhoto car={l.car} size="card" className="type-tile__photo" />
          <span className="type-tile__name">{l.car.brand}</span>
          <span className="muted small">from {euro(l.price)} per day</span>
        </Link>
      ))}
    </div>
  );
}

/** The three steps of a rental. */
export function HowItWorks({ signedIn }: { signedIn: boolean }) {
  return (
    <section className="section" aria-labelledby="how-title">
      <h2 id="how-title">How it works</h2>
      <ol className="how-steps">
        <li>
          <h3>Find a car</h3>
          <p>Browse the catalogue, filter it by dates, size and price, or look for the car parked closest to you.</p>
        </li>
        <li>
          <h3>Book it</h3>
          <p>Choose the dates and where you pick the car up. Our staff confirms the order and takes the payment.</p>
        </li>
        <li>
          <h3>Drive</h3>
          <p>Pick the car up at the agreed time. After the return you receive the final invoice as a PDF.</p>
        </li>
      </ol>
      {!signedIn && (
        <p className="how-steps__login muted">
          Already a customer? <Link to="/login">Log in</Link> to see your rentals.
        </p>
      )}
    </section>
  );
}
