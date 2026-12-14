// Welcome page of the staff (/welcome for employees and admins): what needs attention today.
// It only reads the existing endpoints: cars, reservations, maintenances, listings, invoices, notifications.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Icon from "../components/Icon";
import type { IconName } from "../components/Icon";
import Plate from "../components/Plate";
import { api } from "../api";
import { getRole, getUser } from "../auth";
import { invoicesApi } from "../data/invoicesApi";
import { listingsApi } from "../data/listingsApi";
import type { ManagedListing } from "../data/listingsApi";
import { ORDER_STATUS } from "../data/orderStatus";
import { addDays, longDate, parseDay, todayIso, weekdayDate } from "../format";

type Car = { id: number; brand: string; model: string; plate: string; status: "available" | "rented" | "maintenance" };
type Reservation = {
  id: number;
  status: string;
  start_date: string;
  end_date: string;
  pickup_time: string | null;
  return_time: string | null;
  pickup_location: string | null;
  payments: { status: string }[];
  listing: { car: Car };
  customer: { user: { name: string; last_name: string } };
};
type MaintenanceRow = {
  id: number;
  car_id: number;
  maintenance_date: string;
  next_maintenance: string | null;
  maintenance_type: string;
  phase: "planned" | "in_progress" | "done";
  car: Car;
};
type Notification = { id: number; subject: string; message: string | null; date: string; status: string };
type Due = { key: string; car: Car; date: string; what: string; badge: string; label: string };

const daysFromToday = (iso: string) => Math.round((parseDay(iso).getTime() - parseDay(todayIso()).getTime()) / 86400000);

function inDays(n: number): { label: string; badge: string } {
  if (n < 0) return { label: `${-n} ${n === -1 ? "day" : "days"} late`, badge: "badge--danger" };
  if (n === 0) return { label: "Today", badge: "badge--warn" };
  if (n === 1) return { label: "Tomorrow", badge: "badge--warn" };
  return { label: `In ${n} days`, badge: n <= 3 ? "badge--warn" : "badge--neutral" };
}

/** Maintenances of the next 7 days: planned services + next service of each car (latest maintenance). */
function dueMaintenances(rows: MaintenanceRow[]): Due[] {
  const limit = addDays(todayIso(), 7);
  const due: Due[] = [];
  for (const m of rows) {
    if (m.phase === "in_progress") {
      due.push({ key: `m${m.id}`, car: m.car, date: m.maintenance_date, what: `${m.maintenance_type} in progress`, badge: "badge--info", label: "In the garage" });
    } else if (m.phase === "planned" && m.maintenance_date <= limit) {
      due.push({ key: `m${m.id}`, car: m.car, date: m.maintenance_date, what: `${m.maintenance_type} planned`, ...inDays(daysFromToday(m.maintenance_date)) });
    }
  }
  const latest = new Map<number, MaintenanceRow>();
  for (const m of [...rows].sort((a, b) => a.maintenance_date.localeCompare(b.maintenance_date) || a.id - b.id)) latest.set(m.car_id, m);
  for (const m of latest.values()) {
    if (m.next_maintenance && m.next_maintenance <= limit && !due.some((d) => d.car.id === m.car_id && d.date === m.next_maintenance)) {
      due.push({ key: `n${m.id}`, car: m.car, date: m.next_maintenance, what: "next service due", ...inDays(daysFromToday(m.next_maintenance)) });
    }
  }
  return due.sort((a, b) => a.date.localeCompare(b.date));
}

const hhmm = (t: string | null) => (t ? t.slice(0, 5) : "");

export default function StaffDashboard() {
  const user = getUser();
  const name = typeof user?.name === "string" ? user.name : "";
  const isAdmin = getRole() === "admin";
  const [cars, setCars] = useState<Car[]>([]);
  const [orders, setOrders] = useState<Reservation[]>([]);
  const [maintenances, setMaintenances] = useState<MaintenanceRow[]>([]);
  const [listings, setListings] = useState<ManagedListing[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [toInvoice, setToInvoice] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [todayLabel] = useState(() => weekdayDate(new Date()));

  useEffect(() => {
    let ignore = false;
    (async () => {
      try {
        const [c, o, m, l, n] = await Promise.all([
          api<Car[]>("/cars"),
          api<Reservation[]>("/reservations"),
          api<MaintenanceRow[]>("/maintenances").catch(() => [] as MaintenanceRow[]),
          listingsApi.manage(),
          api<Notification[]>("/notifications").catch(() => [] as Notification[]),
        ]);
        if (ignore) return;
        setCars(c);
        setOrders(o);
        setMaintenances(m);
        setListings(l);
        setNotifications(n);
        // returned cars whose final invoice is not generated yet (Generate PDF invoice)
        const returned = o.filter((r) => r.status === "completed").slice(0, 30);
        const drafts = await Promise.all(returned.map((r) => invoicesApi.open(r.id).catch(() => null)));
        if (!ignore) setToInvoice(drafts.filter((d) => d && d.stage !== "closed").length);
      } catch (e) {
        if (!ignore) setError((e as Error).message);
      } finally {
        if (!ignore) setLoading(false);
      }
    })();
    return () => { ignore = true; };
  }, []);

  if (loading) return <div className="loading"><span className="spinner" /> Loading the dashboard…</div>;

  const today = todayIso();
  const count = (s: Car["status"]) => cars.filter((c) => c.status === s).length;
  const fleet = [
    { key: "available", label: "available", n: count("available") },
    { key: "rented", label: "rented", n: count("rented") },
    { key: "maintenance", label: "in maintenance", n: count("maintenance") },
  ];
  const pending = orders.filter((o) => o.status === "pending");
  const unpaid = orders.filter((o) => o.status === "confirmed" && !o.payments.some((p) => p.status === "paid"));
  const pickups = orders.filter((o) => o.status === "confirmed" && o.start_date === today);
  const returns = orders.filter((o) => o.status === "picked_up" && o.end_date <= today);
  const due = dueMaintenances(maintenances);
  const published = listings.filter((l) => l.status === "published").length;
  const listedCars = new Set(listings.filter((l) => l.status === "published").map((l) => l.car.id));
  const unlisted = cars.filter((c) => !listedCars.has(c.id)).length;

  const attention: { n: number; text: string; to: string; icon: IconName }[] = [
    { n: pending.length, text: pending.length === 1 ? "order to approve" : "orders to approve", to: "/orders", icon: "clipboard" },
    { n: unpaid.length, text: unpaid.length === 1 ? "order waiting for payment" : "orders waiting for payment", to: "/orders", icon: "card" },
    { n: toInvoice ?? 0, text: toInvoice === 1 ? "returned order to invoice" : "returned orders to invoice", to: "/orders", icon: "file" },
    { n: due.length, text: due.length === 1 ? "car needs maintenance this week" : "cars need maintenance this week", to: "/maintenance", icon: "wrench" },
  ];

  return (
    <>
      <div className="page-head">
        <div className="page-head__text">
          <h1>Hello{name ? `, ${name}` : ""}</h1>
          <p>{todayLabel}. This is what needs attention today.</p>
        </div>
      </div>

      {error && <p className="alert alert--danger" role="alert">{error}</p>}

      <section className="panel">
        <div className="panel__body fleet-status">
          <div className="row-between">
            <h2>Fleet right now</h2>
            <Link to="/cars">Open the fleet</Link>
          </div>
          {cars.length > 0 ? (
            <div className="fleet-bar" role="img" aria-label={fleet.map((f) => `${f.n} ${f.label}`).join(", ")}>
              {fleet.filter((f) => f.n > 0).map((f) => (
                <span key={f.key} className={`fleet-bar__part fleet-bar__part--${f.key}`} style={{ flexGrow: f.n }} />
              ))}
            </div>
          ) : (
            <p className="muted">No car in the fleet yet.</p>
          )}
          <ul className="fleet-legend">
            {fleet.map((f) => (
              <li key={f.key}>
                <span className={`fleet-legend__dot fleet-bar__part--${f.key}`} />
                <strong>{f.n}</strong> {f.label}
              </li>
            ))}
            <li className="muted">{cars.length} cars in total</li>
          </ul>
        </div>
      </section>

      <div className="attention">
        {attention.map((a) => (
          <Link key={a.text} to={a.to} className={`attention__item${a.n > 0 ? " is-hot" : ""}`}>
            <Icon name={a.icon} />
            <span className="attention__value">{a.n}</span>
            <span>{a.text}</span>
          </Link>
        ))}
      </div>

      <div className="dashboard-grid">
        <section className="panel">
          <div className="panel__head">
            <h2>Today</h2>
            <span className="muted small">Pick-ups and returns</span>
          </div>
          <div className="panel__body stack">
            <div>
              <h3 className="today__title">Pick-ups</h3>
              {pickups.length === 0 ? <p className="muted small">No pick-up today.</p> : (
                <ul className="today-list">
                  {pickups.map((o) => (
                    <li key={o.id}>
                      <span className="today-list__time">{hhmm(o.pickup_time) || "—"}</span>
                      <span className="grow">
                        <Link to={`/orders/${o.id}/invoice`} className="cell-title">{o.customer.user.name} {o.customer.user.last_name}</Link>
                        <span className="cell-sub" style={{ display: "block" }}>
                          {o.listing.car.brand} {o.listing.car.model}{o.pickup_location ? `, ${o.pickup_location}` : ""}
                        </span>
                      </span>
                      <Plate value={o.listing.car.plate} />
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <h3 className="today__title">Returns</h3>
              {returns.length === 0 ? <p className="muted small">No return today.</p> : (
                <ul className="today-list">
                  {returns.map((o) => (
                    <li key={o.id}>
                      <span className="today-list__time">{o.end_date < today ? "Late" : hhmm(o.return_time) || "—"}</span>
                      <span className="grow">
                        <Link to={`/orders/${o.id}/invoice`} className="cell-title">{o.customer.user.name} {o.customer.user.last_name}</Link>
                        <span className="cell-sub" style={{ display: "block" }}>
                          {o.listing.car.brand} {o.listing.car.model}, due {longDate(o.end_date)}
                        </span>
                      </span>
                      <Plate value={o.listing.car.plate} />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>

        <section className="panel">
          <div className="panel__head">
            <h2>Maintenance in the next 7 days</h2>
            <Link to="/maintenance" className="small">All maintenance</Link>
          </div>
          <div className="panel__body">
            {due.length === 0 ? <p className="muted small">Nothing planned this week.</p> : (
              <ul className="due-list">
                {due.map((d) => (
                  <li key={d.key}>
                    <Icon name="calendar" />
                    <span className="grow">
                      <span className="cell-title">{d.car.brand} {d.car.model}</span>
                      <span className="cell-sub" style={{ display: "block" }}>{longDate(d.date)}, {d.what}</span>
                    </span>
                    <Plate value={d.car.plate} />
                    <span className={`badge ${d.badge}`}>{d.label}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <section className="panel">
          <div className="panel__head">
            <h2>Listings</h2>
            <Link to="/listings" className="small">Manage listings</Link>
          </div>
          <div className="panel__body stack">
            <dl className="facts">
              <div><dt>Published</dt><dd>{published}</dd></div>
              <div><dt>Not published</dt><dd>{listings.length - published}</dd></div>
              <div><dt>Cars without an offer</dt><dd>{unlisted}</dd></div>
            </dl>
            {unlisted > 0 && (
              <Link to="/listings/new" className="btn btn--secondary"><Icon name="plus" /> Create a listing</Link>
            )}
          </div>
        </section>

        <section className="panel">
          <div className="panel__head">
            <h2>Notifications</h2>
            <span className="muted small">{isAdmin ? "Admin" : "Employee"} reminders</span>
          </div>
          <div className="panel__body">
            {notifications.length === 0 ? <p className="muted small">No notification.</p> : (
              <ul className="notification-list">
                {notifications.slice(0, 4).map((n) => (
                  <li key={n.id}>
                    <Icon name="bell" />
                    <span className="grow">
                      <span className="cell-title">{n.subject}</span>
                      {n.message && <span className="cell-sub" style={{ display: "block" }}>{n.message}</span>}
                    </span>
                    <span className="muted small nowrap">{longDate(n.date.slice(0, 10))}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>

      {orders.length > 0 && (
        <p className="muted small section-gap">
          Latest order: #{orders[0].id}, {ORDER_STATUS[orders[0].status]?.label.toLowerCase() ?? orders[0].status}.{" "}
          <Link to="/orders">Open the orders</Link>
        </p>
      )}
    </>
  );
}
