
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useNavigate, Link, useSearchParams } from "react-router-dom";
import { ordersApi } from "../data/ordersApi";
import { LITHUANIAN_CITIES } from "../data/cities";
import type { Listing } from "../data/ordersApi";

export default function OrdersForm() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const carId = searchParams.get("carId");

  const [listings, setListings] = useState<Listing[]>([]);
  const [listingId, setListingId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [pickupLocation, setPickupLocation] = useState("");
  const [returnLocation, setReturnLocation] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    ordersApi
      .getListings()
      .then((items) => {
        const availableListings = carId
          ? items.filter(
              (listing) => String(listing.car.id) === carId
            )
          : items;

        setListings(availableListings);
        setListingId("");

        if (carId) {
          if (availableListings.length > 0) {
            setListingId(String(availableListings[0].id));
          } else {
            setError("This vehicle has no available rental listing.");
          }
        }
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [carId]);

  const selectedListing = listings.find(
    (listing) => listing.id === Number(listingId)
  );

  const days = startDate && endDate
    ? Math.max(
        (Date.parse(endDate) - Date.parse(startDate))
        / 86400000,
        0
      )
    : 0;

  const totalPrice = selectedListing
    ? Number(selectedListing.price) * days
    : 0;

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");

    if (!selectedListing || !startDate || !endDate) {
      setError("Please complete all required fields.");
      return;
    }

    if (endDate <= startDate) {
      setError("End date must be after start date.");
      return;
    }

    setSaving(true);

    try {
      const createdOrder = await ordersApi.createOrder({
        listing_id: Number(listingId),
        start_date: startDate,
        end_date: endDate,
        pickup_location: pickupLocation,
        return_location: returnLocation,
        notes,
      });

      navigate(`/my-rentals/${createdOrder.id}`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not create order."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className="page-header">
        <h1>Create order</h1>
        <Link to={carId ? "/cars" : "/my-rentals"} className="btn">
          Back
        </Link>
      </div>

      {error && (
        <p style={{ color: "#ff7777" }}>
          {error}
        </p>
      )}

      <form
        onSubmit={handleSubmit}
        style={{
          maxWidth: 650,
          display: "grid",
          gap: 18,
        }}
      >
        <label>
          Vehicle
          <select
            className="select"
            style={{ width: "100%", marginTop: 8 }}
            value={listingId}
            onChange={(e) => setListingId(e.target.value)}
            required
            disabled={loading}
          >
            <option value="">
              {loading ? "Loading cars..." : "Select a car"}
            </option>

            {listings.map((listing) => (
              <option key={listing.id} value={listing.id}>
                {listing.car.brand} {listing.car.model}
                {" - "}
                {listing.price} €/day
              </option>
            ))}
          </select>
        </label>

        <label>
          Start date
          <input
            className="search"
            style={{ width: "100%", marginTop: 8 }}
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            required
          />
        </label>

        <label>
          End date
          <input
            className="search"
            style={{ width: "100%", marginTop: 8 }}
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            required
          />
        </label>

        <label>
          Pickup location
          <select
            className="select"
            style={{ width: "100%", marginTop: 8 }}
            value={pickupLocation}
            onChange={(e) => setPickupLocation(e.target.value)}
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
            value={returnLocation}
            onChange={(e) => setReturnLocation(e.target.value)}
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
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Additional information"
            rows={3}
          />
        </label>

        <div>
          <h3>
            Estimated total: {totalPrice.toFixed(2)} €
          </h3>
          <p>Rental duration: {days} days</p>
        </div>

        <button
          type="submit"
          className="btn primary"
          disabled={saving || loading || !selectedListing}
        >
          {saving ? "Creating order..." : "Create order"}
        </button>
      </form>
    </>
  );
}
