// Welcome page of a signed-in customer (/welcome): next trip, car search, cars recommended from the
// previous rentals (use case "Sort based on previous rentals") and the last rentals.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import CarPhoto from "../components/CarPhoto";
import { CarsSection, HowItWorks, PhotoHero, SearchCard } from "../components/HomeParts";
import Icon from "../components/Icon";
import { api } from "../api";
import { getUser } from "../auth";
import type { Order } from "../data/ordersApi";
import { listingsApi } from "../data/listingsApi";
import type { Listing, SuggestionProfile } from "../data/listingsApi";
import { ORDER_STATUS } from "../data/orderStatus";
import { dateRange, euro, longDate, parseDay, todayIso } from "../format";

function nextTrip(orders: Order[]): Order | undefined {
  const today = todayIso();
  return orders
    .filter((o) => ["pending", "confirmed", "picked_up"].includes(o.status) && o.end_date >= today)
    .sort((a, b) => a.start_date.localeCompare(b.start_date))[0];
}

function tripText(o: Order): string {
  const car = `${o.listing.car.brand} ${o.listing.car.model}`;
  if (o.status === "picked_up") return `You are driving the ${car} until ${longDate(o.end_date)}.`;
  const days = Math.round((parseDay(o.start_date).getTime() - parseDay(todayIso()).getTime()) / 86400000);
  const when = days <= 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`;
  return `Your next trip: ${car}, ${dateRange(o.start_date, o.end_date)} (${when}).`;
}

export default function CustomerHome() {
  const user = getUser();
  const name = typeof user?.name === "string" ? user.name : "";
  const [orders, setOrders] = useState<Order[]>([]);
  const [recommended, setRecommended] = useState<Listing[]>([]);
  const [profile, setProfile] = useState<SuggestionProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let ignore = false;
    Promise.all([api<Order[]>("/reservations"), listingsApi.browse({ sort: "recommended" }), listingsApi.suggestionProfile()])
      .then(([o, l, p]) => {
        if (ignore) return;
        setOrders(o);
        setRecommended(l.slice(0, 3));
        setProfile(p);
      })
      .catch((e: Error) => !ignore && setError(e.message))
      .finally(() => !ignore && setLoading(false));
    return () => { ignore = true; };
  }, []);

  const trip = nextTrip(orders);
  const hasHistory = (profile?.rentals ?? 0) > 0;

  return (
    <>
      <PhotoHero>
        {trip && (
          <div className="next-trip">
            <span><Icon name="calendarCheck" className="inline-icon" /> {tripText(trip)}{" "}
              <span className={`badge ${ORDER_STATUS[trip.status]?.badge ?? ""}`}>{ORDER_STATUS[trip.status]?.label ?? trip.status}</span>
            </span>
            <Link to={`/my-rentals/${trip.id}`}>View the order</Link>
          </div>
        )}
        <h1 className="hero__title">Hello{name ? `, ${name}` : ""}.</h1>
        <p className="hero__lede">Where are we driving next? Search the cars that are free on your dates.</p>
        <SearchCard />

        <div style={{ marginTop: 16 }}>
          <Link
            to="/cars"
            className="btn btn--primary"
          >
            <Icon name="locate" />
            Find Nearest Vehicle
          </Link>
        </div>
      </PhotoHero>

      <div className="container">
        <CarsSection
          icon="sparkles"
          title={hasHistory ? "Recommended for you" : "New in the catalogue"}
          subtitle={hasHistory
            ? `Cars like your ${profile?.rentals === 1 ? "previous rental" : `${profile?.rentals} previous rentals`}`
            : "Rent a car once and we will suggest similar ones"}
          listings={recommended}
          loading={loading}
          error={error}
          empty="No car is published right now."
          actions={<><Link to="/browse">See all cars</Link><Link to="/cars">Nearest car</Link></>}
        />

        <section className="section" aria-labelledby="rentals-title">
          <div className="section__head">
            <h2 id="rentals-title">Your rentals</h2>
            <Link to="/my-rentals">All my rentals</Link>
          </div>
          {loading ? (
            <div className="skeleton" style={{ height: 80 }} />
          ) : orders.length === 0 ? (
            <div className="panel empty-state">
              <Icon name="clipboard" />
              <h3>No rentals yet</h3>
              <p>When you book a car, your orders and their status appear here.</p>
              <Link to="/browse" className="btn btn--primary">Find a car</Link>
            </div>
          ) : (
            <ul className="order-list">
              {[...orders].sort((a, b) => b.start_date.localeCompare(a.start_date)).slice(0, 3).map((o) => (
                <li key={o.id}>
                  <Link to={`/my-rentals/${o.id}`} className="order-row">
                    <CarPhoto car={o.listing.car} size="thumb" className="order-row__art" />
                    <div className="order-row__main">
                      <div className="order-row__title">
                        <strong>{o.listing.car.brand} {o.listing.car.model}</strong>
                        <span className="muted">Order #{o.id}</span>
                      </div>
                      <div className="muted small">{dateRange(o.start_date, o.end_date)}</div>
                    </div>
                    <div className="order-row__side">
                      <span className={`badge ${ORDER_STATUS[o.status]?.badge ?? ""}`}>{ORDER_STATUS[o.status]?.label ?? o.status}</span>
                      <span className="order-row__price">{euro(o.total_price)}</span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <HowItWorks signedIn />
      </div>
    </>
  );
}
