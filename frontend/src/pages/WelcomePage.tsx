import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api";
import { getRole } from "../auth";
import Home from "./Home";
import "./WelcomePage.css";

// Welcome page: the first page that unregistered users see ("/").
// It shows the landing (Home) and lets visitors search the cars for rent (use case View Listings):
// published listings whose car is not under maintenance, from the public endpoint GET /listings.

type CarListing = {
  id: number;
  price: string; // per day
  description: string | null;
  car: { id: number; brand: string; model: string; year: number; seats: number };
};

type Filters = { brand: string; minSeats: string; minYear: string; maxPrice: string };
const NO_FILTERS: Filters = { brand: "", minSeats: "", minYear: "", maxPrice: "" };

// Filters -> query string of GET /listings
function toQuery(f: Filters): string {
  const params = new URLSearchParams();
  if (f.brand) params.set("brand", f.brand);
  if (f.minSeats) params.set("min_seats", f.minSeats);
  if (f.minYear) params.set("min_year", f.minYear);
  if (f.maxPrice) params.set("max_price", f.maxPrice);
  const query = params.toString();
  return query ? `?${query}` : "";
}

const message = (e: unknown) => (e instanceof Error ? e.message : "Could not load the cars.");

export default function WelcomePage() {
  const role = getRole(); // null = unregistered user
  const navigate = useNavigate();

  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [brands, setBrands] = useState<string[]>([]);
  const [cars, setCars] = useState<CarListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // First visit: every car for rent, and its brands for the brand filter
  useEffect(() => {
    let cancelled = false;
    api<CarListing[]>("/listings")
      .then((list) => {
        if (cancelled) return;
        setCars(list);
        setBrands([...new Set(list.map((l) => l.car.brand))].sort());
      })
      .catch((e) => !cancelled && setError(message(e)))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  const search = async (f: Filters) => {
    setLoading(true);
    setError("");
    try {
      setCars(await api<CarListing[]>(`/listings${toQuery(f)}`));
    } catch (e) {
      setError(message(e));
    } finally {
      setLoading(false);
    }
  };

  const set = (key: keyof Filters, value: string) => setFilters((f) => ({ ...f, [key]: value }));

  const handleSearch = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    search(filters);
  };

  const handleClear = () => {
    setFilters(NO_FILTERS);
    search(NO_FILTERS);
  };

  // Visitors must log in before booking; customers go to the order form
  const handleBook = () => navigate(role === "customer" ? "/my-rentals/new" : "/login");

  return (
    <div className="welcome-page">
      <Home />

      <section className="welcome-search" aria-labelledby="welcome-search-title">
        <h2 id="welcome-search-title">Find your car</h2>
        <p>
          Search the cars available for rent.
          {!role && (
            <> To book one, <Link to="/login">log in</Link> or <Link to="/register">create an account</Link>.</>
          )}
        </p>

        <form className="filters" onSubmit={handleSearch}>
          <select className="select" value={filters.brand} onChange={(e) => set("brand", e.target.value)} aria-label="Brand">
            <option value="">Any brand</option>
            {brands.map((b) => (
              <option key={b} value={b}>{b}</option>
            ))}
          </select>
          <input
            className="search"
            type="number"
            min={1}
            placeholder="Min. seats"
            aria-label="Minimum number of seats"
            value={filters.minSeats}
            onChange={(e) => set("minSeats", e.target.value)}
          />
          <input
            className="search"
            type="number"
            min={1990}
            placeholder="Year from"
            aria-label="Model year from"
            value={filters.minYear}
            onChange={(e) => set("minYear", e.target.value)}
          />
          <input
            className="search"
            type="number"
            min={1}
            step="0.01"
            placeholder="Max. € / day"
            aria-label="Maximum price per day"
            value={filters.maxPrice}
            onChange={(e) => set("maxPrice", e.target.value)}
          />
          <button type="submit" className="btn primary" disabled={loading}>Search</button>
          <button type="button" className="btn" onClick={handleClear} disabled={loading}>Clear</button>
        </form>

        {error && <p className="form-error">{error}</p>}
        {loading && <p className="empty">Searching cars…</p>}
        {!loading && !error && (
          <p className="welcome-count">{cars.length} car{cars.length === 1 ? "" : "s"} available</p>
        )}
        {!loading && !error && cars.length === 0 && <p className="empty">No cars match your search.</p>}

        {!loading && cars.length > 0 && (
          <div className="car-results">
            {cars.map((l) => (
              <article key={l.id} className="car-card">
                <div className="car-icon" aria-hidden="true">🚗</div>
                <h3>{l.car.brand} {l.car.model}</h3>
                <p className="car-meta">{l.car.year} · {l.car.seats} seats</p>
                {l.description && <p>{l.description}</p>}
                <p className="car-price">
                  {Number(l.price).toFixed(2)} € <span>/ day</span>
                </p>
                {(role === null || role === "customer") && (
                  <button className="btn primary" onClick={handleBook}>Book this car</button>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
