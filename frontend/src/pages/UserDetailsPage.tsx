import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import UserForm from "../components/UserForm";
import { getRole, getUser } from "../auth";
import { ROLE_LABEL, usersApi } from "../data/usersApi";
import type { Rental, UserDetails, UserFormValues } from "../data/usersApi";

// UserDetailsPage («boundary» of View user and Remove user)
const message = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);
const euros = (x: string) => `${Number(x).toFixed(2)} €`;

// Names of the use case specification: picked_up = active, completed = returned, + invoice = closed
function statusLabel(r: Rental): string {
  if (r.status === "picked_up") return "active";
  if (r.status === "completed") return r.invoiced ? "closed" : "returned";
  return r.status;
}

export default function UserDetailsPage() {
  const { id } = useParams(); // the :id of the URL, ex: /users/3 => "3"
  const navigate = useNavigate();
  const isAdmin = getRole() === "admin";
  const myId = getUser()?.id;

  const [user, setUser] = useState<UserDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [removing, setRemoving] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  // User details and rental history
  useEffect(() => {
    let cancelled = false;
    usersApi
      .get(Number(id))
      .then((u) => !cancelled && setUser(u))
      .catch((e) => !cancelled && setError(message(e, "Could not load the user.")))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (loading) return <p>Loading user…</p>;

  if (!user) {
    return (
      <>
        <h1>User not found</h1>
        {error && <p className="form-error">{error}</p>}
        <Link to="/users" className="btn">Back to users</Link>
      </>
    );
  }

  const fullName = `${user.name} ${user.last_name}`;

  const handleRemove = async () => {
    setError("");
    setInfo("");
    // A user with active orders (booked, rented or waiting for the invoice) cannot be removed
    if (user.open_orders > 0) {
      setError(`${fullName} has ${user.open_orders} active order(s) and cannot be removed.`);
      return;
    }
    if (!window.confirm(`Remove the user ${fullName}?`)) return;
    setRemoving(true);
    try {
      await usersApi.remove(user.id); // the backend checks the orders again
      navigate("/users", { state: { message: `User ${fullName} removed.` } });
    } catch (e) {
      setError(message(e, "Could not remove the user."));
      setRemoving(false);
    }
  };

  const handleEdit = async (values: UserFormValues) => {
    setSaving(true);
    setFormError("");
    try {
      setUser(await usersApi.update(user.id, values));
      setFormOpen(false);
      setError("");
      setInfo("User updated.");
    } catch (e) {
      setFormError(message(e, "Could not save the user."));
    } finally {
      setSaving(false);
    }
  };

  const address = user.address
    ? `${user.address.street} ${user.address.house_nbr}, ${user.address.city}, ${user.address.country}`
    : "—";

  return (
    <>
      <div className="page-header">
        <h1>{fullName}</h1>
        <div className="row-actions">
          <Link to="/users" className="btn">Back to users</Link>
          {isAdmin && (
            <button className="btn" onClick={() => { setFormError(""); setFormOpen(true); }}>Edit user</button>
          )}
          {isAdmin && user.id !== myId && (
            <button className="btn danger" onClick={handleRemove} disabled={removing}>
              {removing ? "Removing…" : "Remove user"}
            </button>
          )}
        </div>
      </div>

      {info && <p className="success">{info}</p>}
      {error && <p className="form-error">{error}</p>}

      <dl className="details">
        <dt>Email</dt>
        <dd>{user.email}</dd>
        <dt>Role</dt>
        <dd>{ROLE_LABEL[user.role]}</dd>
        {user.role === "customer" && (
          <>
            <dt>Date of birth</dt>
            <dd>{user.birthdate}</dd>
            <dt>Customer since</dt>
            <dd>{user.customer_since?.slice(0, 10)}</dd>
          </>
        )}
        <dt>Address</dt>
        <dd>{address}</dd>
      </dl>

      {user.role === "customer" && (
        <>
          <h2>Rental history</h2>
          <table className="table">
            <thead>
              <tr>
                <th>Order</th>
                <th>Car</th>
                <th>From</th>
                <th>To</th>
                <th>Total</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {user.rentals.length === 0 && (
                <tr>
                  <td colSpan={6} className="empty">No rentals yet.</td>
                </tr>
              )}
              {user.rentals.map((r) => (
                <tr key={r.id}>
                  <td>{r.id}</td>
                  <td>{r.car}</td>
                  <td className="nowrap">{r.start_date}</td>
                  <td className="nowrap">{r.end_date}</td>
                  <td className="nowrap">{euros(r.total_price)}</td>
                  <td>
                    <span className={r.is_open ? "badge warn" : r.invoiced ? "badge ok" : "badge"}>{statusLabel(r)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {formOpen && (
        <UserForm
          user={user}
          isSelf={user.id === myId}
          error={formError}
          saving={saving}
          onSubmit={handleEdit}
          onCancel={() => setFormOpen(false)}
        />
      )}
    </>
  );
}
