
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ordersApi } from "../data/ordersApi";
import type { Order } from "../data/ordersApi";

const STATUSES = [
  "pending",
  "confirmed",
  "picked_up",
  "completed",
  "cancelled",
  "rejected",
];

export default function OrderManagementPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("All");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);

  useEffect(() => {
    ordersApi
      .getOrders()
      .then(setOrders)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  function customerName(order: Order) {
    return `${order.customer.user.name} ${order.customer.user.last_name}`;
  }

  function carName(order: Order) {
    const car = order.listing.car;
    return `${car.brand} ${car.model} (${car.plate})`;
  }

  const text = search.trim().toLowerCase();

  const filteredOrders = orders.filter(
    (order) =>
      (status === "All" || order.status === status) &&
      (customerName(order).toLowerCase().includes(text) ||
        carName(order).toLowerCase().includes(text))
  );

  async function handleApprove(id: number) {
    setError("");
    setSuccess("");
    setBusyId(id);

    try {
      const updated = await ordersApi.approveOrder(id);

      setOrders((previous) =>
        previous.map((order) =>
          order.id === id ? updated : order
        )
      );

      setSuccess(`Order #${id} confirmed successfully.`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not confirm order."
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <div className="page-header">
        <h1>Orders</h1>
      </div>

      <div className="filters">
        <input
          className="search"
          type="search"
          placeholder="Search by customer or car"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        <select
          className="select"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="All">All statuses</option>

          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {loading && <p>Loading orders...</p>}

      {error && (
        <p style={{ color: "#ff7777" }}>
          {error}
        </p>
      )}

      {success && (
        <p style={{ color: "#6ee7b7" }}>
          {success}
        </p>
      )}

      {!loading && (
        <table className="table">
          <thead>
            <tr>
              <th>#</th>
              <th>Customer</th>
              <th>Car</th>
              <th>Dates</th>
              <th>Total</th>
              <th>Status</th>
              <th>Payment</th>
              <th>Actions</th>
            </tr>
          </thead>

          <tbody>
            {filteredOrders.map((order) => {
              const paid = order.payments.some(
                (payment) => payment.status === "paid"
              );

              return (
                <tr key={order.id}>
                  <td>{order.id}</td>

                  <td>{customerName(order)}</td>

                  <td>{carName(order)}</td>

                  <td className="nowrap">
                    {order.start_date}
                    <br />
                    {order.end_date}
                  </td>

                  <td className="nowrap">
                    {Number(order.total_price).toFixed(2)} €
                  </td>

                  <td>
                    <span
                      className={
                        order.status === "confirmed" ||
                          order.status === "completed"
                          ? "badge ok"
                          : "badge warn"
                      }
                    >
                      {order.status}
                    </span>
                  </td>

                  <td>
                    <span className={paid ? "badge ok" : "badge warn"}>
                      {paid ? "Paid" : "Unpaid"}
                    </span>
                  </td>

                  <td>
                    <div className="row-actions">
                      {order.status === "pending" && (
                        <button
                          className="btn small primary"
                          disabled={busyId !== null}
                          onClick={() => handleApprove(order.id)}
                        >
                          {busyId === order.id
                            ? "Confirming..."
                            : "Approve"}
                        </button>
                      )}

                      {order.status === "confirmed" && !paid && (
                        <Link
                          to={`/orders/${order.id}/payment`}
                          className="btn small primary"
                        >
                          Pay
                        </Link>
                      )}

                      {paid && (
                        <Link
                          to={`/orders/${order.id}/invoice`}
                          className="btn small"
                        >
                          Invoice
                        </Link>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      {!loading && filteredOrders.length === 0 && !error && (
        <p className="empty">
          No orders match these filters.
        </p>
      )}
    </>
  );
}
