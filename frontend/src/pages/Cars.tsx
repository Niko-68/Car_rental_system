import { useEffect, useState, type FormEvent } from "react";
import { API_URL, getRole, getToken, isStaff, authenticatedFetch } from "../auth";
import { Link } from "react-router-dom";

type CarStatus = "available" | "rented" | "maintenance";

interface Car {
  id: number;
  brand: string;
  model: string;
  year: number;
  seats: number;
  plate: string;
  kilometer: number;
  current_latitude: number | null;
  current_longitude: number | null;
  status: CarStatus;
  registered_by: number;
}

interface NearestCar extends Car {
  distance_km: number;
}

interface CarFormState {
  brand: string;
  model: string;
  year: string;
  seats: string;
  plate: string;
  kilometer: string;
  current_latitude: string;
  current_longitude: string;
}

const emptyForm: CarFormState = {
  brand: "",
  model: "",
  year: String(new Date().getFullYear()),
  seats: "5",
  plate: "",
  kilometer: "0",
  current_latitude: "",
  current_longitude: "",
};

const authHeaders = () => {
  const token = getToken();
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
};

async function readError(res: Response, fallback: string): Promise<string> {
  try {
    const data = await res.json();
    if (typeof data?.detail === "string") return data.detail;
    if (Array.isArray(data?.detail) && data.detail[0]?.msg) return data.detail[0].msg;
  } catch {
    /* ignore */
  }
  return fallback;
}

export default function Cars() {
  const role = getRole();
  const staff = isStaff(role);

  // Fleet state (Staff)
  const [cars, setCars] = useState<Car[]>([]);
  const [loadingFleet, setLoadingFleet] = useState(false);
  const [statusFilter, setStatusFilter] = useState("");
  const [brandFilter, setBrandFilter] = useState("");
  const [fleetError, setFleetError] = useState("");
  const [fleetSuccess, setFleetSuccess] = useState("");

  // Modals (Register / Edit / View / Remove)
  const [formOpen, setFormOpen] = useState(false);
  const [editingCar, setEditingCar] = useState<Car | null>(null);
  const [form, setForm] = useState<CarFormState>(emptyForm);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const [viewingCar, setViewingCar] = useState<Car | NearestCar | null>(null);
  const [deletingCar, setDeletingCar] = useState<Car | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Find Nearest Vehicle state (Customer + Staff)
  const [addressQuery, setAddressQuery] = useState("");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locationLabel, setLocationLabel] = useState("");
  const [minSeats, setMinSeats] = useState("");
  const [nearestBrand, setNearestBrand] = useState("");
  const [nearestCars, setNearestCars] = useState<NearestCar[]>([]);
  const [hasSearchedNearest, setHasSearchedNearest] = useState(false);
  const [nearestLoading, setNearestLoading] = useState(false);
  const [nearestError, setNearestError] = useState("");

  const loadFleet = async () => {
    if (!staff) return;
    setLoadingFleet(true);
    setFleetError("");
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.set("status", statusFilter);
      if (brandFilter.trim()) params.set("brand", brandFilter.trim());
      const query = params.toString() ? `?${params.toString()}` : "";
      const res = await authenticatedFetch(`${API_URL}/cars${query}`, { headers: authHeaders() });
      if (!res.ok) throw new Error(await readError(res, "Failed to load vehicles"));
      setCars(await res.json());
    } catch (err) {
      setFleetError(err instanceof Error ? err.message : "Failed to load vehicles");
    } finally {
      setLoadingFleet(false);
    }
  };

  useEffect(() => {
    loadFleet();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [staff, statusFilter]);

  // ---------- Staff: Register & Update ----------
  const openRegister = () => {
    setEditingCar(null);
    setForm(emptyForm);
    setFormError("");
    setFormOpen(true);
  };

  const openEdit = (car: Car) => {
    setEditingCar(car);
    setForm({
      brand: car.brand,
      model: car.model,
      year: String(car.year),
      seats: String(car.seats),
      plate: car.plate,
      kilometer: String(car.kilometer),
      current_latitude: car.current_latitude != null ? String(car.current_latitude) : "",
      current_longitude: car.current_longitude != null ? String(car.current_longitude) : "",
    });
    setFormError("");
    setFormOpen(true);
  };

  const handleSaveCar = async (e: FormEvent) => {
    e.preventDefault();
    setFormError("");
    setFleetSuccess("");

    if (!form.brand.trim() || !form.model.trim() || !form.plate.trim()) {
      setFormError("Brand, model, and license plate are required.");
      return;
    }
    const yearNum = Number(form.year);
    const seatsNum = Number(form.seats);
    const kmNum = Number(form.kilometer || "0");
    if (!Number.isInteger(yearNum) || yearNum < 1950 || yearNum > 2100) {
      setFormError("Please enter a valid manufacturing year.");
      return;
    }
    if (!Number.isInteger(seatsNum) || seatsNum <= 0) {
      setFormError("Seats must be greater than 0.");
      return;
    }
    if (kmNum < 0) {
      setFormError("Kilometer cannot be negative.");
      return;
    }

    const payload = {
      brand: form.brand.trim(),
      model: form.model.trim(),
      year: yearNum,
      seats: seatsNum,
      plate: form.plate.trim(),
      kilometer: kmNum,
      current_latitude: form.current_latitude.trim() ? Number(form.current_latitude) : null,
      current_longitude: form.current_longitude.trim() ? Number(form.current_longitude) : null,
    };

    setSaving(true);
    try {
      const url = editingCar ? `${API_URL}/cars/${editingCar.id}` : `${API_URL}/cars`;
      const method = editingCar ? "PUT" : "POST";
      const res = await authenticatedFetch(url, {
        method,
        headers: authHeaders(),
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error(await readError(res, "Could not save vehicle"));
      setFormOpen(false);
      setFleetSuccess(
        editingCar
          ? `Updated ${payload.brand} ${payload.model} (${payload.plate}).`
          : `Registered ${payload.brand} ${payload.model} (${payload.plate}) as available.`
      );
      await loadFleet();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not save vehicle");
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (car: Car, newStatus: CarStatus) => {
    setFleetError("");
    setFleetSuccess("");
    try {
      const res = await authenticatedFetch(`${API_URL}/cars/${car.id}/status`, {
        method: "PATCH",
        headers: authHeaders(),
        body: JSON.stringify({ status: newStatus }),
      });
      if (!res.ok) throw new Error(await readError(res, "Could not update status"));
      setFleetSuccess(`Status of ${car.brand} ${car.model} changed to "${newStatus}".`);
      await loadFleet();
    } catch (err) {
      setFleetError(err instanceof Error ? err.message : "Could not update status");
    }
  };

  // ---------- Staff: Remove ----------
  const confirmDeleteCar = async () => {
    if (!deletingCar) return;
    setDeleting(true);
    setFleetError("");
    setFleetSuccess("");
    try {
      const res = await authenticatedFetch(`${API_URL}/cars/${deletingCar.id}`, {
        method: "DELETE",
        headers: authHeaders(),
      });
      if (!res.ok) throw new Error(await readError(res, "Could not remove vehicle"));
      setFleetSuccess(`Removed ${deletingCar.brand} ${deletingCar.model} (${deletingCar.plate}).`);
      setDeletingCar(null);
      await loadFleet();
    } catch (err) {
      setFleetError(err instanceof Error ? err.message : "Could not remove vehicle");
      setDeletingCar(null);
    } finally {
      setDeleting(false);
    }
  };

  // ---------- View Car ----------
  const handleViewCar = async (carId: number, fallbackCar?: Car | NearestCar) => {
    if (!staff && fallbackCar) {
      setViewingCar(fallbackCar);
      return;
    }
    try {
      const res = await authenticatedFetch(`${API_URL}/cars/${carId}`, { headers: authHeaders() });
      if (!res.ok) throw new Error(await readError(res, "Car not found"));
      setViewingCar(await res.json());
    } catch (err) {
      if (fallbackCar) {
        setViewingCar(fallbackCar);
      } else {
        setFleetError(err instanceof Error ? err.message : "Car not found");
      }
    }
  };

  // ---------- Find Nearest Vehicle (GPS + Geocoding) ----------
  const fetchNearest = async (latitude: number, longitude: number) => {
    setNearestLoading(true);
    setNearestError("");
    setHasSearchedNearest(true);
    try {
      const params = new URLSearchParams({
        lat: String(latitude),
        lng: String(longitude),
        limit: "10",
      });
      if (minSeats.trim()) params.set("min_seats", minSeats.trim());
      if (nearestBrand.trim()) params.set("brand", nearestBrand.trim());

      const res = await authenticatedFetch(`${API_URL}/cars/nearest?${params.toString()}`, {
        headers: authHeaders(),
      });
      if (!res.ok) throw new Error(await readError(res, "Failed to find nearest vehicles"));
      setNearestCars(await res.json());
    } catch (err) {
      setNearestError(err instanceof Error ? err.message : "Failed to find nearest vehicles");
      setNearestCars([]);
    } finally {
      setNearestLoading(false);
    }
  };

  const handleUseGPS = () => {
    setNearestError("");
    if (!navigator.geolocation) {
      setNearestError("Browser geolocation is not supported. Please enter an address instead.");
      return;
    }
    setNearestLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const userLat = Number(pos.coords.latitude.toFixed(6));
        const userLng = Number(pos.coords.longitude.toFixed(6));
        setCoords({ lat: userLat, lng: userLng });
        setAddressQuery("");
        setLocationLabel("Your current GPS location");
        fetchNearest(userLat, userLng);
      },
      () => {
        setNearestLoading(false);
        setNearestError("Location permission denied. Please enter an address or city instead.");
      }
    );
  };

  const handleSearchNearest = async (e: FormEvent) => {
    e.preventDefault();
    setNearestError("");

    if (addressQuery.trim()) {
      setNearestLoading(true);
      try {
        const geoRes = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(
            addressQuery.trim()
          )}`
        );
        const geoData = await geoRes.json();
        if (!Array.isArray(geoData) || geoData.length === 0) {
          setNearestLoading(false);
          setNearestError(`Address "${addressQuery}" not found. Try a city or street name.`);
          return;
        }
        const resolvedLat = Number(Number(geoData[0].lat).toFixed(6));
        const resolvedLng = Number(Number(geoData[0].lon).toFixed(6));
        setCoords({ lat: resolvedLat, lng: resolvedLng });
        setLocationLabel(addressQuery.trim());
        await fetchNearest(resolvedLat, resolvedLng);
        return;
      } catch {
        setNearestLoading(false);
        setNearestError("Could not look up that address. Please try again or use GPS.");
        return;
      }
    }

    if (!coords) {
      setNearestError("Click 'Use My GPS' or enter an address/city to search.");
      return;
    }

    await fetchNearest(coords.lat, coords.lng);
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1>{staff ? "Car Management" : "Find Nearest Available Cars"}</h1>
          <p>
            {staff
              ? "Register, update, remove and inspect fleet vehicles."
              : "Locate the closest available rental vehicles using GPS or an address."}
          </p>
        </div>
        {staff && (
          <button className="btn primary" onClick={openRegister}>
            + Register car
          </button>
        )}
      </div>

      {/* ---------- Nearest Vehicle Search (Customer Only) ---------- */}
      {role === "customer" && (
      <section className="card" style={{ maxWidth: "100%", marginBottom: "28px" }}>
        <h2>Find Nearest Available Vehicles</h2>
        <form onSubmit={handleSearchNearest}>
          <div className="filters" style={{ marginTop: 0 }}>
            <input
              className="search"
              style={{ flex: "2 1 260px" }}
              placeholder="Enter address or city (e.g. Kaunas, Lithuania)..."
              value={addressQuery}
              onChange={(e) => setAddressQuery(e.target.value)}
            />
            <input
              className="search"
              style={{ maxWidth: "130px" }}
              type="number"
              min="1"
              placeholder="Min seats"
              value={minSeats}
              onChange={(e) => setMinSeats(e.target.value)}
            />
            <input
              className="search"
              style={{ maxWidth: "160px" }}
              placeholder="Brand filter"
              value={nearestBrand}
              onChange={(e) => setNearestBrand(e.target.value)}
            />
          </div>

          <div className="row-actions" style={{ alignItems: "center" }}>
            <button type="button" className="btn" onClick={handleUseGPS} disabled={nearestLoading}>
              📍 Use My GPS
            </button>
            <button type="submit" className="btn primary" disabled={nearestLoading}>
              {nearestLoading ? "Searching..." : "Search Nearest Cars"}
            </button>
            {locationLabel && (
              <span className="badge ok">Location: {locationLabel}</span>
            )}
          </div>
        </form>

        {nearestError && <p className="form-error">{nearestError}</p>}

        {hasSearchedNearest && !nearestLoading && !nearestError && (
          <table className="table">
            <thead>
              <tr>
                <th>Distance</th>
                <th>Brand</th>
                <th>Model</th>
                <th>Year</th>
                <th>Seats</th>
                <th>Plate</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {nearestCars.length === 0 ? (
                <tr>
                  <td colSpan={7} className="empty">
                    No available vehicles match your search.
                  </td>
                </tr>
              ) : (
                nearestCars.map((car) => (
                  <tr key={car.id}>
                    <td>
                      <span className="badge ok">{car.distance_km.toFixed(2)} km</span>
                    </td>
                    <td>{car.brand}</td>
                    <td>{car.model}</td>
                    <td>{car.year}</td>
                    <td>{car.seats}</td>
                    <td>{car.plate}</td>
                    <td>
                      <button
                        className="btn small"
                        onClick={() => handleViewCar(car.id, car)}
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </section>
      )}

      {/* ---------- Fleet Management Table (Staff Only) ---------- */}
      {staff && (
        <>
          <h2>Fleet Vehicles</h2>
          <div className="filters">
            <input
              className="search"
              placeholder="Filter by exact brand (e.g. Toyota)..."
              value={brandFilter}
              onChange={(e) => setBrandFilter(e.target.value)}
            />
            <select
              className="select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="">All statuses</option>
              <option value="available">available</option>
              <option value="rented">rented</option>
              <option value="maintenance">maintenance</option>
            </select>
            <button className="btn" onClick={loadFleet} disabled={loadingFleet}>
              Apply
            </button>
          </div>

          {fleetError && <p className="form-error">{fleetError}</p>}
          {fleetSuccess && <p className="success">{fleetSuccess}</p>}

          <table className="table">
            <thead>
              <tr>
                <th>#</th>
                <th>Brand</th>
                <th>Model</th>
                <th>Year</th>
                <th>Seats</th>
                <th>Plate</th>
                <th>Km</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loadingFleet && (
                <tr>
                  <td colSpan={9} className="empty">Loading vehicles...</td>
                </tr>
              )}
              {!loadingFleet && cars.length === 0 && (
                <tr>
                  <td colSpan={9} className="empty">No vehicles found.</td>
                </tr>
              )}
              {!loadingFleet &&
                cars.map((car) => (
                  <tr key={car.id}>
                    <td>{car.id}</td>
                    <td>{car.brand}</td>
                    <td>{car.model}</td>
                    <td>{car.year}</td>
                    <td>{car.seats}</td>
                    <td>{car.plate}</td>
                    <td>{car.kilometer}</td>
                    <td>
                      <select
                        className="select"
                        value={car.status}
                        onChange={(e) => handleStatusChange(car, e.target.value as CarStatus)}
                      >
                        <option value="available">available</option>
                        <option value="rented">rented</option>
                        <option value="maintenance">maintenance</option>
                      </select>
                    </td>
                    <td>
                      <div className="row-actions">
                        <button className="btn small" onClick={() => handleViewCar(car.id, car)}>
                          View
                        </button>
                        <button className="btn small" onClick={() => openEdit(car)}>
                          Edit
                        </button>
                        <button
                          className="btn small danger"
                          onClick={() => setDeletingCar(car)}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </>
      )}

      {/* ---------- Register / Update Modal ---------- */}
      {formOpen && (
        <div className="modal-backdrop" onClick={() => setFormOpen(false)}>
          <form
            className="card modal"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveCar}
          >
            <h2>{editingCar ? `Edit ${editingCar.brand} ${editingCar.model}` : "Register Vehicle"}</h2>

            <label>
              Brand
              <input
                value={form.brand}
                onChange={(e) => setForm({ ...form, brand: e.target.value })}
                placeholder="Toyota"
                required
              />
            </label>

            <label>
              Model
              <input
                value={form.model}
                onChange={(e) => setForm({ ...form, model: e.target.value })}
                placeholder="Corolla"
                required
              />
            </label>

            <div className="register-row">
              <label style={{ flex: 1 }}>
                Year
                <input
                  type="number"
                  value={form.year}
                  onChange={(e) => setForm({ ...form, year: e.target.value })}
                  required
                />
              </label>
              <label style={{ flex: 1 }}>
                Seats
                <input
                  type="number"
                  min="1"
                  value={form.seats}
                  onChange={(e) => setForm({ ...form, seats: e.target.value })}
                  required
                />
              </label>
            </div>

            <div className="register-row">
              <label style={{ flex: 1 }}>
                License Plate
                <input
                  value={form.plate}
                  onChange={(e) => setForm({ ...form, plate: e.target.value })}
                  placeholder="ABC-123"
                  required
                />
              </label>
              <label style={{ flex: 1 }}>
                Kilometer
                <input
                  type="number"
                  min="0"
                  value={form.kilometer}
                  onChange={(e) => setForm({ ...form, kilometer: e.target.value })}
                  required
                />
              </label>
            </div>

            <div className="register-row">
              <label style={{ flex: 1 }}>
                Latitude (optional)
                <input
                  type="number"
                  step="any"
                  value={form.current_latitude}
                  onChange={(e) => setForm({ ...form, current_latitude: e.target.value })}
                  placeholder="54.8985"
                />
              </label>
              <label style={{ flex: 1 }}>
                Longitude (optional)
                <input
                  type="number"
                  step="any"
                  value={form.current_longitude}
                  onChange={(e) => setForm({ ...form, current_longitude: e.target.value })}
                  placeholder="23.9036"
                />
              </label>
            </div>

            {formError && <p className="form-error">{formError}</p>}

            <div className="form-actions">
              <button type="button" className="btn" onClick={() => setFormOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="btn primary" disabled={saving}>
                {saving ? "Saving..." : editingCar ? "Save Changes" : "Register Vehicle"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ---------- View Car Details Modal ---------- */}
      {viewingCar && (
        <div className="modal-backdrop" onClick={() => setViewingCar(null)}>
          <div className="card modal" onClick={(e) => e.stopPropagation()}>
            <h2>
              {viewingCar.brand} {viewingCar.model}
            </h2>
            <dl className="details" style={{ margin: 0 }}>
              <dt>ID</dt>
              <dd>{viewingCar.id}</dd>
              <dt>Plate</dt>
              <dd>{viewingCar.plate}</dd>
              <dt>Year</dt>
              <dd>{viewingCar.year}</dd>
              <dt>Seats</dt>
              <dd>{viewingCar.seats}</dd>
              <dt>Kilometers</dt>
              <dd>{viewingCar.kilometer} km</dd>
              <dt>Status</dt>
              <dd>
                <span className={viewingCar.status === "available" ? "badge ok" : "badge warn"}>
                  {viewingCar.status}
                </span>
              </dd>
              <dt>Location</dt>
              <dd>
                {viewingCar.current_latitude != null && viewingCar.current_longitude != null
                  ? `${viewingCar.current_latitude}, ${viewingCar.current_longitude}`
                  : "Not set"}
              </dd>
              {"distance_km" in viewingCar && (
                <>
                  <dt>Distance</dt>
                  <dd>{viewingCar.distance_km.toFixed(2)} km away</dd>
                </>
              )}
            </dl>
            <div className="form-actions">
              {role === "customer" && viewingCar.status === "available" && (
                <Link
                  to={`/my-rentals/new?carId=${viewingCar.id}`}
                  className="btn primary"
                >
                  Order
                </Link>
              )}
              <button className="btn" onClick={() => setViewingCar(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------- Remove Confirmation Modal ---------- */}
      {deletingCar && (
        <div className="modal-backdrop" onClick={() => setDeletingCar(null)}>
          <div className="card modal" onClick={(e) => e.stopPropagation()}>
            <h2>Remove Vehicle?</h2>
            <p>
              Are you sure you want to remove{" "}
              <strong>
                {deletingCar.brand} {deletingCar.model} ({deletingCar.plate})
              </strong>
              ? Vehicles with existing reservations cannot be deleted.
            </p>
            <div className="form-actions">
              <button className="btn" onClick={() => setDeletingCar(null)}>
                Cancel
              </button>
              <button
                className="btn danger"
                onClick={confirmDeleteCar}
                disabled={deleting}
              >
                {deleting ? "Removing..." : "Confirm Remove"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}