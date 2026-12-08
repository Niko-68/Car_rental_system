
import { useEffect, useState } from "react";
import { ordersApi } from "../data/ordersApi";
import type { Order } from "../data/ordersApi";
import { Link } from "react-router-dom";

export default function MyRentalsPage() {
    const [orders, setOrders] = useState<Order[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        ordersApi
            .getOrders()
            .then(setOrders)
            .catch((err) => setError(err.message))
            .finally(() => setLoading(false));
    }, []);

    return (
        <>
            <div className="page-header">
                <h1>My rentals</h1>

                <Link to="/my-rentals/new" className="btn primary">
                    + Create order
                </Link>
            </div>

            {loading && <p>Loading orders...</p>}

            {error && (
                <p style={{ color: "#ff7777" }}>{error}</p>
            )}

            {!loading && !error && orders.length === 0 && (
                <p>You do not have any reservations yet.</p>
            )}

            {!loading && !error && orders.length > 0 && (
                <table className="table">
                    <thead>
                        <tr>
                            <th>#</th>
                            <th>Car</th>
                            <th>Start date</th>
                            <th>End date</th>
                            <th>Total price</th>
                            <th>Status</th>
                            <th>Actions</th>
                        </tr>
                    </thead>

                    <tbody>
                        {orders.map((order) => (
                            <tr key={order.id}>
                                <td>{order.id}</td>
                                <td>
                                    {order.listing.car.brand}{" "}
                                    {order.listing.car.model}
                                </td>
                                <td>{order.start_date}</td>
                                <td>{order.end_date}</td>
                                <td>
                                    {Number(order.total_price).toFixed(2)} €
                                </td>
                                <td>
                                    <span className="badge">
                                        {order.status}
                                    </span>
                                </td>
                                <td>
                                    <Link
                                        to={`/my-rentals/${order.id}`}
                                        className="btn small primary"
                                    >
                                        View
                                    </Link>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}
        </>
    );
}
