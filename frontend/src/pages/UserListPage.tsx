import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import UserForm from "../components/UserForm";
import { getRole, getUser } from "../auth";
import { ROLE_LABEL, usersApi } from "../data/usersApi";
import type { Role, UserDetails, UserFormValues, UserRow } from "../data/usersApi";

// UserListPage («boundary» of View user, Create user and Edit user)
const message = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

export default function UserListPage() {
  const isAdmin = getRole() === "admin"; // employees can only view users
  const myId = getUser()?.id;
  const location = useLocation();

  const [users, setUsers] = useState<UserRow[]>([]);
  const [search, setSearch] = useState("");
  const [role, setRole] = useState<Role | "">("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  // message sent by the details page after removing a user
  const [info, setInfo] = useState<string>((location.state as { message?: string } | null)?.message ?? "");
  const [reloadKey, setReloadKey] = useState(0);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<UserDetails | null>(null); // null => creating a new user
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  // Search matching users in the backend (300 ms after the last key pressed)
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      usersApi
        .search(search, role)
        .then((list) => {
          if (cancelled) return;
          setUsers(list);
          setError("");
        })
        .catch((e) => !cancelled && setError(message(e, "Could not load the users.")))
        .finally(() => !cancelled && setLoading(false));
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [search, role, reloadKey]);

  const openCreate = () => {
    setEditing(null);
    setFormError("");
    setFormOpen(true);
  };

  // The form needs the full data of the user (date of birth, address)
  const openEdit = async (id: number) => {
    setError("");
    try {
      setEditing(await usersApi.get(id));
      setFormError("");
      setFormOpen(true);
    } catch (e) {
      setError(message(e, "Could not load the user."));
    }
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditing(null);
  };

  const handleSubmit = async (values: UserFormValues) => {
    setSaving(true);
    setFormError("");
    try {
      const saved = editing ? await usersApi.update(editing.id, values) : await usersApi.create(values);
      setInfo(`User ${saved.name} ${saved.last_name} ${editing ? "updated" : "created"}.`);
      closeForm();
      setReloadKey((k) => k + 1); // reload the list from the database
    } catch (e) {
      setFormError(message(e, "Could not save the user."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="page-header">
        <h1>Users</h1>
        {isAdmin && <button className="btn primary" onClick={openCreate}>+ Create user</button>}
      </div>

      <div className="filters">
        <input
          className="search"
          type="search"
          placeholder="Search by name or email"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select className="select" value={role} onChange={(e) => setRole(e.target.value as Role | "")}>
          <option value="">All roles</option>
          <option value="customer">Customers</option>
          <option value="employee">Employees</option>
          <option value="admin">Admins</option>
        </select>
      </div>

      {info && <p className="success">{info}</p>}
      {error && <p className="form-error">{error}</p>}

      <table className="table">
        <thead>
          <tr>
            <th>#</th>
            <th>Name</th>
            <th>Email</th>
            <th>Role</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {loading && (
            <tr>
              <td colSpan={5} className="empty">Loading users…</td>
            </tr>
          )}
          {!loading && users.length === 0 && (
            <tr>
              <td colSpan={5} className="empty">No users found.</td>
            </tr>
          )}
          {!loading && users.map((u) => (
            <tr key={u.id}>
              <td>{u.id}</td>
              <td>{u.name} {u.last_name}</td>
              <td>{u.email}</td>
              <td><span className={u.role === "customer" ? "badge" : "badge ok"}>{ROLE_LABEL[u.role]}</span></td>
              <td>
                <div className="row-actions">
                  <Link to={`/users/${u.id}`} className="btn small">View</Link>
                  {isAdmin && <button className="btn small" onClick={() => openEdit(u.id)}>Edit</button>}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {formOpen && (
        <UserForm
          key={editing?.id ?? "new"} // the form starts from zero every time it is opened for another user
          user={editing ?? undefined}
          isSelf={editing?.id === myId}
          error={formError}
          saving={saving}
          onSubmit={handleSubmit}
          onCancel={closeForm}
        />
      )}
    </>
  );
}
