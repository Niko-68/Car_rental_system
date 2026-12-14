
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ordersApi } from "../data/ordersApi";
import type { Order } from "../data/ordersApi";

export default function PaymentPage() {
    const { id } = useParams();

    const [order, setOrder] = useState<Order | null>(null);
    const [amount, setAmount] = useState("");
    const [currency, setCurrency] = useState("EUR");
    const [method, setMethod] = useState("card");
    const [scenario, setScenario] = useState("approved");
    const [loading, setLoading] = useState(true);
    const [processing, setProcessing] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    useEffect(() => {
        Promise.all([
            ordersApi.getOrder(Number(id)),
            ordersApi.getPaymentPreview(Number(id)),
        ])
            .then(([orderData, preview]) => {
                setOrder(orderData);
                setAmount(preview.amount);
                setCurrency(preview.currency);
            })
            .catch((err) => setError(err.message))
            .finally(() => setLoading(false));
    }, [id]);

    async function handlePayment() {
        if (!order) return;

        if (!window.confirm("Confirm this payment?")) return;

        setProcessing(true);
        setError("");

        try {
            const updated = await ordersApi.processPayment(
                order.id,
                method,
                scenario
            );

            setOrder(updated);
            setSuccess("Payment processed successfully.");
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Payment failed."
            );
        } finally {
            setProcessing(false);
        }
    }

    return (
        <>
            <div className="page-header">
                <h1>Payment #{id}</h1>

                <Link to={`/my-rentals/${id}`} className="btn">
                    Back
                </Link>
            </div>

            {loading && <p>Loading payment details...</p>}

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

            {order && (
                <div style={{ maxWidth: 650 }}>
                    <table className="table">
                        <tbody>
                            <tr>
                                <th>Customer</th>
                                <td>
                                    {order.customer.user.name}{" "}
                                    {order.customer.user.last_name}
                                </td>
                            </tr>

                            <tr>
                                <th>Vehicle</th>
                                <td>
                                    {order.listing.car.brand}{" "}
                                    {order.listing.car.model}
                                </td>
                            </tr>

                            <tr>
                                <th>Order status</th>
                                <td>{order.status}</td>
                            </tr>

                            <tr>
                                <th>Amount to pay</th>
                                <td>
                                    {Number(amount).toFixed(2)} {currency}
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

                    {!order.payments.some(
                        (payment) => payment.status === "paid"
                    ) && (
                            <div
                                style={{
                                    display: "grid",
                                    gap: 20,
                                    marginTop: 24,
                                }}
                            >
                                <label>
                                    Payment method

                                    <select
                                        className="select"
                                        style={{
                                            width: "100%",
                                            marginTop: 8,
                                        }}
                                        value={method}
                                        onChange={(e) => setMethod(e.target.value)}
                                    >
                                        <option value="card">Card</option>
                                        <option value="cash">Cash</option>
                                    </select>
                                </label>


                                <label>
                                    Test payment scenario

                                    <select
                                        className="select"
                                        style={{
                                            width: "100%",
                                            marginTop: 8,
                                        }}
                                        value={scenario}
                                        onChange={(e) => setScenario(e.target.value)}
                                        disabled={processing}
                                    >
                                        <option value="approved">
                                            Successful payment
                                        </option>

                                        <option value="declined">
                                            Declined payment
                                        </option>
                                    </select>
                                </label>


                                <p>
                                    Demo payment — no real money will be charged.
                                </p>

                                <button
                                    className="btn primary"
                                    onClick={handlePayment}
                                    disabled={processing || loading}
                                >
                                    {processing
                                        ? "Processing payment..."
                                        : "Confirm payment"}
                                </button>
                            </div>
                        )}
                </div>
            )}
        </>
    );
}
