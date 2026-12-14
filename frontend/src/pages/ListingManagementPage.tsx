// «boundary» ListingManagementPage (employee, admin) — use cases "View listing", "Update listing"
// (publish / unpublish) and "Remove listing". Create and edit open the ListingForm.
import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import CarPhoto from "../components/CarPhoto";
import Dialog from "../components/Dialog";
import Icon from "../components/Icon";
import Plate from "../components/Plate";
import Toast from "../components/Toast";
import { LISTING_STATUS_LABEL, listingsApi } from "../data/listingsApi";
import type { ListingStatus, ManagedListing } from "../data/listingsApi";
import { euro } from "../format";

type Tab = "all" | "published" | "hidden";
const STATUS_BADGE: Record<ListingStatus, string> = {
  published: "badge--ok",
  unpublished: "badge--neutral",
  draft: "badge--neutral",
};

export default function ListingManagementPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [rows, setRows] = useState<ManagedListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("all");
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [toast, setToast] = useState<string>(() => (location.state as { toast?: string } | null)?.toast ?? "");
  const [removing, setRemoving] = useState<ManagedListing | null>(null);
  const [problem, setProblem] = useState<{ title: string; text: string; listing?: ManagedListing } | null>(null);

  const [version, setVersion] = useState(0); // +1 = load the list again
  const reload = () => setVersion((v) => v + 1);

  useEffect(() => {
    let ignore = false;
    listingsApi
      .manage()
      .then((r) => {
        if (ignore) return;
        setRows(r);
        setError("");
      })
      .catch((e: Error) => !ignore && setError(e.message))
      .finally(() => !ignore && setLoading(false));
    return () => { ignore = true; };
  }, [version]);

  // the toast sent by the form ("Listing created") is shown once, not again after a reload
  useEffect(() => {
    if (location.state) navigate(location.pathname, { replace: true, state: null });
  }, [location.state, location.pathname, navigate]);

  const clearToast = useCallback(() => setToast(""), []);

  const setStatus = async (l: ManagedListing, status: ListingStatus) => {
    setBusyId(l.id);
    try {
      await listingsApi.setStatus(l.id, status);
      setToast(status === "published" ? "Listing published" : "Listing unpublished");
      setProblem(null);
      reload();
    } catch (e) {
      setProblem({ title: "This action is not possible", text: (e as Error).message });
    } finally {
      setBusyId(null);
    }
  };

  const askRemove = (l: ManagedListing) => {
    if (l.active_orders > 0) {
      setProblem({
        title: "This listing cannot be removed",
        text: `The ${l.car.brand} ${l.car.model} has ${l.active_orders} active ${l.active_orders === 1 ? "order" : "orders"} (waiting, confirmed or on the road). Wait until ${l.active_orders === 1 ? "it is" : "they are"} finished or cancelled, or unpublish the listing so nobody else books it.`,
        listing: l.status === "published" ? l : undefined,
      });
    } else {
      setRemoving(l);
    }
  };

  const remove = async () => {
    if (!removing) return;
    setBusyId(removing.id);
    try {
      const result = await listingsApi.remove(removing.id);
      setToast(result.result === "archived" ? "Listing removed, its past orders are kept" : "Listing removed");
      setRemoving(null);
      reload();
    } catch (e) {
      setRemoving(null);
      setProblem({ title: "This action is not possible", text: (e as Error).message });
    } finally {
      setBusyId(null);
    }
  };

  const term = search.trim().toLowerCase();
  const matches = (l: ManagedListing) =>
    !term || `${l.car.brand} ${l.car.model} ${l.car.plate}`.toLowerCase().includes(term);
  const published = rows.filter((l) => l.status === "published");
  const shown = rows
    .filter((l) => (tab === "all" ? true : tab === "published" ? l.status === "published" : l.status !== "published"))
    .filter(matches);

  const tabs: { key: Tab; label: string; count: number }[] = [
    { key: "all", label: "All", count: rows.length },
    { key: "published", label: "Published", count: published.length },
    { key: "hidden", label: "Not published", count: rows.length - published.length },
  ];

  return (
    <>
      <Toast message={toast} onDone={clearToast} />
      <div className="page-head">
        <div className="page-head__text">
          <h1>Listings</h1>
          <p>The offers customers see in the catalogue. A car can have one published listing at a time.</p>
        </div>
        <Link to="/listings/new" className="btn btn--primary"><Icon name="plus" /> Create listing</Link>
      </div>

      <div className="toolbar">
        <div className="tabs" role="tablist" aria-label="Filter listings">
          {tabs.map((t) => (
            <button key={t.key} type="button" role="tab" className="tab" aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}>
              {t.label} <span className="tab__count">{t.count}</span>
            </button>
          ))}
        </div>
        <label className="input-group">
          <span className="visually-hidden">Search a car or a plate</span>
          <Icon name="search" />
          <input className="input" type="search" placeholder="Search a car or a plate" value={search}
            onChange={(e) => setSearch(e.target.value)} />
        </label>
      </div>

      {error && <p className="alert alert--danger" role="alert">{error}</p>}

      <section className="panel">
        {loading ? (
          <div className="loading"><span className="spinner" /> Loading the listings…</div>
        ) : shown.length === 0 ? (
          <div className="empty-state">
            <Icon name="tag" />
            <h3>{rows.length === 0 ? "No listings yet" : "No listing matches"}</h3>
            <p>{rows.length === 0 ? "Create the first offer for a car of the fleet." : "Try another tab or search."}</p>
            {rows.length === 0 && <Link to="/listings/new" className="btn btn--primary"><Icon name="plus" /> Create listing</Link>}
          </div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Car</th>
                  <th>Plate</th>
                  <th className="cell-num">Price per day</th>
                  <th>Status</th>
                  <th className="cell-num">Active orders</th>
                  <th className="cell-actions"><span className="visually-hidden">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {shown.map((l) => (
                  <tr key={l.id}>
                    <td>
                      <div className="car-name">
                        <CarPhoto car={l.car} size="thumb" className="car-thumb" />
                        <div className="car-name__text">
                          <Link to={`/browse/${l.id}`} className="row-link"><span className="cell-title">{l.car.brand} {l.car.model}</span></Link>
                          <div className="cell-sub clamp-2" style={{ maxWidth: 260 }}>{l.description || "No description"}</div>
                        </div>
                      </div>
                    </td>
                    <td><Plate value={l.car.plate} /></td>
                    <td className="cell-num">{euro(l.price)}</td>
                    <td>
                      <span className={`badge ${STATUS_BADGE[l.status]}`}>{LISTING_STATUS_LABEL[l.status]}</span>
                      {l.status === "published" && l.car.status === "maintenance" && (
                        <div className="cell-sub">Hidden while the car is in maintenance</div>
                      )}
                    </td>
                    <td className="cell-num">
                      {l.active_orders}
                      {l.orders > l.active_orders && <div className="cell-sub">{l.orders - l.active_orders} past</div>}
                    </td>
                    <td className="cell-actions">
                      <div className="row">
                        {l.status === "published" ? (
                          <button type="button" className="btn btn--ghost btn--small" disabled={busyId === l.id}
                            onClick={() => setStatus(l, "unpublished")}>Unpublish</button>
                        ) : (
                          <button type="button" className="btn btn--ghost btn--small" disabled={busyId === l.id}
                            onClick={() => setStatus(l, "published")}>Publish</button>
                        )}
                        <Link to={`/listings/${l.id}/edit`} className="btn btn--secondary btn--small"
                          aria-label={`Edit the listing of ${l.car.brand} ${l.car.model}`}>
                          <Icon name="pencil" /> Edit
                        </Link>
                        <button type="button" className="btn btn--danger-outline btn--small" disabled={busyId === l.id}
                          aria-label={`Remove the listing of ${l.car.brand} ${l.car.model}`} onClick={() => askRemove(l)}>
                          <Icon name="trash" /> Remove
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {removing && (
        <Dialog tone="danger" title="Remove this listing?" confirmLabel="Remove listing" confirmClass="btn--danger"
          busy={busyId === removing.id} onConfirm={remove} onClose={() => setRemoving(null)}>
          {removing.orders > 0 ? (
            <p>
              The listing of the {removing.car.brand} {removing.car.model} ({removing.car.plate}) will disappear from the
              catalogue and from this list. Its {removing.orders} past {removing.orders === 1 ? "order is" : "orders are"} kept
              in the history with their invoices. The car stays in the fleet.
            </p>
          ) : (
            <p>
              The listing of the {removing.car.brand} {removing.car.model} ({removing.car.plate}) will be deleted.
              The car stays in the fleet.
            </p>
          )}
        </Dialog>
      )}

      {problem && (
        <Dialog tone="warn" title={problem.title} onClose={() => setProblem(null)}
          extra={problem.listing && (
            <button type="button" className="btn btn--primary" disabled={busyId === problem.listing.id}
              onClick={() => problem.listing && setStatus(problem.listing, "unpublished")}>
              Unpublish instead
            </button>
          )}>
          <p>{problem.text}</p>
        </Dialog>
      )}
    </>
  );
}
