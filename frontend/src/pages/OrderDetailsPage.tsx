
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ordersApi } from "../data/ordersApi";
import type { Order } from "../data/ordersApi";

export default function OrderDetailsPage() {
    const { id } = useParams();
    const [order, setOrder] = useState<Order | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [cancelling, setCancelling] = useState(false);
    const [success, setSuccess] = useState("");

    useEffect(() => {
        ordersApi
            .getOrder(Number(id))
            .then(setOrder)
            .catch((err) => setError(err.message))
            .finally(() => setLoading(false));
    }, [id]);


    async function handleCancel() {
        if (!order) return;

        const confirmed = window.confirm(
            "Are you sure you want to cancel this order?"
        );

        if (!confirmed) return;

        setCancelling(true);
        setError("");
        setSuccess("");

        try {
            const updatedOrder = await ordersApi.cancelOrder(
                order.id,
                "Cancelled by customer"
            );

            setOrder(updatedOrder);
            setSuccess("Order cancelled successfully.");
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Could not cancel order."
            );
        } finally {
            setCancelling(false);
        }
    }


    return (
        <>
            <div className="page-header">
                <h1>Order #{id}</h1>

                <Link to="/my-rentals" className="btn">
                    Back
                </Link>
            </div>

            {loading && <p>Loading order...</p>}

            {error && (
                <p style={{ color: "#ff7777" }}>
                    {error}
                </p>
            )}

            {order && (
                <div style={{ maxWidth: 750 }}>
                    <h2>
                        {order.listing.car.brand}{" "}
                        {order.listing.car.model}
                    </h2>

                    <table className="table">
                        <tbody>
                            <tr>
                                <th>Registration plate</th>
                                <td>{order.listing.car.plate}</td>
                            </tr>
                            <tr>
                                <th>Status</th>
                                <td>
                                    <span className="badge">
                                        {order.status}
                                    </span>
                                </td>
                            </tr>
                            <tr>
                                <th>Start date</th>
                                <td>{order.start_date}</td>
                            </tr>
                            <tr>
                                <th>End date</th>
                                <td>{order.end_date}</td>
                            </tr>
                            <tr>
                                <th>Pickup location</th>
                                <td>{order.pickup_location || "Not specified"}</td>
                            </tr>
                            <tr>
                                <th>Return location</th>
                                <td>{order.return_location || "Not specified"}</td>
                            </tr>
                            <tr>
                                <th>Notes</th>
                                <td>{order.notes || "No notes"}</td>
                            </tr>
                            <tr>
                                <th>Total price</th>
                                <td>
                                    {Number(order.total_price).toFixed(2)} €
                                </td>
                            </tr>
                            <tr>
                                <th>Payment status</th>
                                <td>
                                    {order.payments.some(
                                        (payment) => payment.status === "paid"
                                    )
                                        ? "Paid"
                                        : "Unpaid"}
                                </td>
                            </tr>
                        </tbody>
                    </table>

                    {order.status === "confirmed" &&
                        !order.payments.some(
                            (payment) => payment.status === "paid"
                        ) && (
                        <div style={{ marginTop: 24 }}>
                            <Link
                                to={`/my-rentals/${order.id}/payment`}
                                className="btn btn--primary"
                            >
                                Pay
                            </Link>
                        </div>
                    )}
                    {order.status === "pending" && (
                        <div style={{ marginTop: 24 }}>
                            <Link
                                to={`/my-rentals/${order.id}/edit`}
                                className="btn primary"
                            >
                                Edit order
                            </Link>
                        </div>
                    )}


                    {["pending", "confirmed"].includes(order.status) && (
                        <div style={{ marginTop: 16 }}>
                            <button
                                className="btn"
                                style={{
                                    color: "#ff7777",
                                    border: "1px solid #ff7777",
                                }}
                                onClick={handleCancel}
                                disabled={cancelling}
                            >
                                {cancelling ? "Cancelling..." : "Cancel order"}
                            </button>
                        </div>
                    )}

                    {success && (
                        <p style={{ color: "#6ee7b7", marginTop: 20 }}>
                            {success}
                        </p>
                    )}

                </div>
            )}
        </>
    );
}
