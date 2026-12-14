// «boundary» ListingsPage — use cases "View listings" and "Sort based on previous rentals".
// Catalogue of the published listings with the filters of the UI mock-up (brand or model, brand chips,
// free dates, max price, seats) and the sort; customers with previous rentals get "Recommended for you".
// The filters live in the URL (?q=&brand=&start=&end=&min_seats=&max_price=&sort=), so the search card
// of the welcome page can open this page already filtered.
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import Icon from "../components/Icon";
import ListingCard from "../components/ListingCard";
import { listingsApi, SEAT_OPTIONS, SORT_LABEL } from "../data/listingsApi";
import type { Listing, SortKey, SuggestionProfile } from "../data/listingsApi";
import { getRole } from "../auth";
import { dateRange, euro, todayIso } from "../format";

const FILTER_KEYS = ["q", "brand", "start", "end", "min_seats", "max_price"] as const;

function suggestionText(p: SuggestionProfile): string {
  const parts: string[] = [];
  if (p.brands.length) parts.push(p.brands.join(" and "));
  if (p.seats.length) parts.push(`${p.seats.join(" or ")} seats`);
  if (p.year_from) parts.push(p.year_from === p.year_to ? `model year ${p.year_from}` : `model years ${p.year_from}–${p.year_to}`);
  const rentals = p.rentals === 1 ? "previous rental" : `${p.rentals} previous rentals`;
  return `Based on your ${rentals}, cars like these come first: ${parts.join(", ")}.`;
}

export default function ListingsPage() {
  const isCustomer = getRole() === "customer";
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const brand = params.get("brand") ?? "";
  const start = params.get("start") ?? "";
  const end = params.get("end") ?? "";
  const minSeats = params.get("min_seats") ?? "";
  const maxPrice = params.get("max_price") ?? "";
  const sortParam = params.get("sort");

  const [profile, setProfile] = useState<SuggestionProfile | null>(null);
  const [catalogue, setCatalogue] = useState<Listing[]>([]); // every published listing: brand chips + price range
  const [ready, setReady] = useState(false);
  const [result, setResult] = useState<{ key: string; items: Listing[] } | null>(null);
  const [error, setError] = useState("");
  const [text, setText] = useState(q);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const hasHistory = isCustomer && (profile?.rentals ?? 0) > 0;
  const sort: SortKey =
    sortParam && sortParam in SORT_LABEL && (sortParam !== "recommended" || hasHistory)
      ? (sortParam as SortKey)
      : hasHistory ? "recommended" : "price-asc";
  const datesInvalid = Boolean(start && end && end <= start);

  const update = (patch: Record<string, string>) =>
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
      return next;
    }, { replace: true });

  // once: what "Recommended for you" is based on + the whole catalogue
  useEffect(() => {
    let ignore = false;
    Promise.all([
      isCustomer ? listingsApi.suggestionProfile() : Promise.resolve(null),
      listingsApi.browse({ sort: "price-asc" }),
    ])
      .then(([p, all]) => {
        if (ignore) return;
        setProfile(p);
        setCatalogue(all);
      })
      .catch((e: Error) => !ignore && setError(e.message))
      .finally(() => !ignore && setReady(true));
    return () => { ignore = true; };
  }, [isCustomer]);

  // results: every time a filter or the sort changes
  const resultKey = JSON.stringify([q, brand, start, end, minSeats, maxPrice, sort]);
  useEffect(() => {
    if (!ready || datesInvalid) return;
    let ignore = false;
    listingsApi
      .browse({
        q, brand, start, end,
        min_seats: minSeats ? Number(minSeats) : undefined,
        max_price: maxPrice ? Number(maxPrice) : undefined,
        sort,
      })
      .then((rows) => {
        if (ignore) return;
        setResult({ key: resultKey, items: rows });
        setError("");
      })
      .catch((e: Error) => !ignore && setError(e.message));
    return () => { ignore = true; };
  }, [ready, datesInvalid, resultKey, q, brand, start, end, minSeats, maxPrice, sort]);
  const items = result?.items ?? [];
  const loading = !datesInvalid && (!result || result.key !== resultKey) && !error;

  // the search box waits for the user to stop typing
  useEffect(() => {
    if (text.trim() === q) return;
    const timer = setTimeout(() => {
      setParams((prev) => {
        const next = new URLSearchParams(prev);
        if (text.trim()) next.set("q", text.trim());
        else next.delete("q");
        return next;
      }, { replace: true });
    }, 300);
    return () => clearTimeout(timer);
  }, [text, q, setParams]);

  const brands = useMemo(() => [...new Set(catalogue.map((l) => l.car.brand))].sort(), [catalogue]);
  const prices = catalogue.map((l) => Number(l.price));
  const priceMin = prices.length ? Math.floor(Math.min(...prices)) : 0;
  const priceMax = prices.length ? Math.ceil(Math.max(...prices)) : 0;
  const priceValue = maxPrice ? Math.min(Number(maxPrice), priceMax) : priceMax;
  const activeFilters = FILTER_KEYS.filter((k) => params.get(k)).length;

  const clearFilters = () => {
    setText("");
    const next = new URLSearchParams();
    if (sortParam) next.set("sort", sortParam);
    setParams(next, { replace: true });
  };

  const count = `${items.length} ${items.length === 1 ? "car" : "cars"}`;

  return (
    <>
      <div className="page-head">
        <div className="page-head__text">
          <h1>Browse cars</h1>
          <p>
            {start && end && !datesInvalid
              ? `Cars free from ${dateRange(start, end)}.`
              : "Every car you can rent, with its price per day."}
          </p>
        </div>
      </div>

      <div className="catalogue">
        <aside className={`catalogue-filters${filtersOpen ? " is-open" : ""}`} aria-label="Filters">
          <div className="catalogue-filters__head">
            <h2>Filters</h2>
            <button type="button" className="catalogue-filters__close" aria-label="Close the filters"
              onClick={() => setFiltersOpen(false)}>
              <Icon name="x" />
            </button>
          </div>

          <label className="field">
            <span className="field__label">Brand or model</span>
            <span className="input-group">
              <Icon name="search" />
              <input className="input" type="search" placeholder="For example Toyota" value={text}
                onChange={(e) => setText(e.target.value)} />
            </span>
          </label>

          {brands.length > 1 && (
            <fieldset className="fieldset">
              <legend className="field__label">Brand</legend>
              <div className="chips">
                <button type="button" className="chip" aria-pressed={!brand} onClick={() => update({ brand: "" })}>All</button>
                {brands.map((b) => (
                  <button key={b} type="button" className="chip" aria-pressed={brand === b}
                    onClick={() => update({ brand: brand === b ? "" : b })}>
                    {b}
                  </button>
                ))}
              </div>
            </fieldset>
          )}

          <label className="field">
            <span className="field__label">Free from</span>
            <input className="input" type="date" min={todayIso()} value={start}
              onChange={(e) => update({ start: e.target.value })} />
          </label>
          <label className="field">
            <span className="field__label">Free until</span>
            <input className="input" type="date" min={start || todayIso()} value={end}
              aria-invalid={datesInvalid || undefined} onChange={(e) => update({ end: e.target.value })} />
            {datesInvalid && <span className="field__error">The return date must be after the pick-up date.</span>}
          </label>

          {priceMax > priceMin && (
            <label className="field">
              <span className="field__label">Maximum price per day</span>
              <input className="range" type="range" min={priceMin} max={priceMax} step={1} value={priceValue}
                onChange={(e) => update({ max_price: Number(e.target.value) >= priceMax ? "" : e.target.value })} />
              <span className="field__hint">{maxPrice ? `Up to ${euro(priceValue)} per day` : "Any price"}</span>
            </label>
          )}

          <label className="field">
            <span className="field__label">Seats</span>
            <select className="select" value={minSeats} onChange={(e) => update({ min_seats: e.target.value })}>
              {SEAT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.value ? o.label : "Any"}</option>)}
            </select>
          </label>

          <button type="button" className="btn btn--ghost" onClick={clearFilters} disabled={activeFilters === 0}>
            Clear filters
          </button>
          <button type="button" className="btn btn--primary catalogue-filters__done" onClick={() => setFiltersOpen(false)}>
            Show {count}
          </button>
        </aside>

        <section aria-label="Results">
          <div className="results__bar">
            <span className="results__count" aria-live="polite">{loading ? "Searching…" : count}</span>
            <button type="button" className="btn btn--secondary catalogue-filters__toggle" onClick={() => setFiltersOpen(true)}>
              <Icon name="sliders" /> Filters{activeFilters > 0 ? ` (${activeFilters})` : ""}
            </button>
            <label className="sort">
              <span className="muted small">Sort by</span>
              <select className="select" value={sort} onChange={(e) => update({ sort: e.target.value })}>
                {(Object.keys(SORT_LABEL) as SortKey[])
                  .filter((k) => k !== "recommended" || hasHistory)
                  .map((k) => <option key={k} value={k}>{SORT_LABEL[k]}</option>)}
              </select>
            </label>
          </div>

          {sort === "recommended" && profile && profile.rentals > 0 && (
            <p className="suggestion-note">
              <Icon name="sparkles" />
              <span>{suggestionText(profile)}</span>
            </p>
          )}

          {error && <p className="alert alert--danger" role="alert">{error}</p>}

          {!ready || (loading && items.length === 0) ? (
            <div className="listing-grid" aria-label="Loading">
              {[0, 1, 2].map((i) => <div key={i} className="skeleton" style={{ height: 300 }} />)}
            </div>
          ) : items.length === 0 ? (
            !error && <div className="panel empty-state">
              <Icon name="car" />
              <h3>No car matches these filters</h3>
              <p>Try other dates, a higher price or fewer seats.</p>
              <button type="button" className="btn btn--secondary" onClick={clearFilters}>Clear filters</button>
            </div>
          ) : (
            <div className={`listing-grid${loading ? " is-refreshing" : ""}`}>
              {items.map((l) => (
                <ListingCard key={l.id} listing={l} to={`/browse/${l.id}`}
                  note={start && end && !datesInvalid ? <span className="badge badge--ok">Free on your dates</span> : null} />
              ))}
            </div>
          )}

          {getRole() === null && items.length > 0 && (
            <p className="muted small section-gap">
              <Link to="/login">Log in</Link> or <Link to="/register">create an account</Link> to book a car.
              Customers see the cars that look like their previous rentals first.
            </p>
          )}
        </section>
      </div>
    </>
  );
}
