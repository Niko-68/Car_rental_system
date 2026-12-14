
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ordersApi } from "../data/ordersApi";
import { LITHUANIAN_CITIES } from "../data/cities";
import type { OrderDetails } from "../data/ordersApi";

export default function OrderEditForm() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [form, setForm] = useState<OrderDetails>({
    start_date: "",
    end_date: "",
    pickup_location: "",
    return_location: "",
    notes: "",
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editable, setEditable] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    ordersApi
      .getOrder(Number(id))
      .then((order) => {
        if (order.status !== "pending") {
          setError("Only pending orders can be edited.");
          return;
        }

        setForm({
          start_date: order.start_date,
          end_date: order.end_date,
          pickup_location: LITHUANIAN_CITIES.includes(order.pickup_location || "") ? (order.pickup_location || "") : "",
          return_location: LITHUANIAN_CITIES.includes(order.return_location || "") ? (order.return_location || "") : "",
          notes: order.notes || "",
        });

        setEditable(true);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [id]);

  function updateField(
    field: keyof OrderDetails,
    value: string
  ) {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");

    if (form.end_date <= form.start_date) {
      setError("End date must be after start date.");
      return;
    }

    setSaving(true);

    try {
      await ordersApi.updateOrder(Number(id), form);
      navigate(`/my-rentals/${id}`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not update order."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className="page-header">
        <h1>Edit order #{id}</h1>

        <Link to={`/my-rentals/${id}`} className="btn">
          Back
        </Link>
      </div>

      {loading && <p>Loading order...</p>}

      {error && (
        <p style={{ color: "#ff7777" }}>
          {error}
        </p>
      )}

      {!loading && editable && (
        <form
          onSubmit={handleSubmit}
          style={{
            maxWidth: 650,
            display: "grid",
            gap: 18,
          }}
        >
          <label>
            Start date
            <input
              className="search"
              style={{ width: "100%", marginTop: 8 }}
              type="date"
              value={form.start_date}
              onChange={(e) =>
                updateField("start_date", e.target.value)
              }
              required
            />
          </label>

          <label>
            End date
            <input
              className="search"
              style={{ width: "100%", marginTop: 8 }}
              type="date"
              value={form.end_date}
              onChange={(e) =>
                updateField("end_date", e.target.value)
              }
              required
            />
          </label>

          <label>
            Pickup location
            <select
              className="select"
              style={{ width: "100%", marginTop: 8 }}
              value={form.pickup_location}
              onChange={(e) =>
                updateField("pickup_location", e.target.value)
              }
 required>
<option value="">Select a city</option>
{LITHUANIAN_CITIES.map((city) => (
<option key={city} value={city}>{city}</option>
))}
</select>
          </label>

          <label>
            Return location
            <select
              className="select"
              style={{ width: "100%", marginTop: 8 }}
              value={form.return_location}
              onChange={(e) =>
                updateField("return_location", e.target.value)
              }
 required>
<option value="">Select a city</option>
{LITHUANIAN_CITIES.map((city) => (
<option key={city} value={city}>{city}</option>
))}
</select>
          </label>

          <label>
            Notes
            <textarea
              className="search"
              style={{ width: "100%", marginTop: 8 }}
              value={form.notes}
              onChange={(e) =>
                updateField("notes", e.target.value)
              }
              rows={3}
            />
          </label>

          <button
            type="submit"
            className="btn primary"
            disabled={saving}
          >
            {saving ? "Saving..." : "Save changes"}
          </button>
        </form>
      )}
    </>
  );
}
