// "My profile" (/profile) for the three roles: personal details and address of the signed-in user
// (GET / PUT /auth/me). The button is next to "Log out" in the header (customers) or the sidebar (staff).
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router-dom";
import Icon from "../components/Icon";
import { api } from "../api";
import { getToken, isStaff, ROLE_NAME, saveSession } from "../auth";
import type { Role } from "../auth";
import { initials } from "../format";

type Address = { country: string; city: string; street: string; house_nbr: string };
type Me = { id: number; name: string; last_name: string; email: string; role: Role; address: Address | null };
type Form = { name: string; last_name: string } & Address;

const EMPTY: Form = { name: "", last_name: "", country: "", city: "", street: "", house_nbr: "" };
const ADDRESS_KEYS = ["country", "city", "street", "house_nbr"] as const;
const ROLE_TEXT: Record<Role, string> = {
  customer: "You can book cars and follow your rentals and invoices.",
  employee: "You manage the fleet, the listings, the orders and the maintenance.",
  admin: "You can do everything an employee does and also manage the user accounts.",
};

export default function Profile() {
  const [me, setMe] = useState<Me | null>(null);
  const [form, setForm] = useState<Form>(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<keyof Form, string>>>({});
  const [loadError, setLoadError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  const fill = (u: Me) => {
    setMe(u);
    setForm({ name: u.name, last_name: u.last_name, ...(u.address ?? { country: "", city: "", street: "", house_nbr: "" }) });
  };

  useEffect(() => {
    api<Me>("/auth/me").then(fill).catch((e: Error) => setLoadError(e.message));
  }, []);

  const set = (key: keyof Form, value: string) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
    setSaved(false);
    setSaveError("");
  };

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const found: Partial<Record<keyof Form, string>> = {};
    if (!form.name.trim()) found.name = "Enter your first name.";
    if (!form.last_name.trim()) found.last_name = "Enter your last name.";
    const someAddress = ADDRESS_KEYS.some((k) => form[k].trim());
    if (someAddress) ADDRESS_KEYS.forEach((k) => { if (!form[k].trim()) found[k] = "Complete the address or leave it all empty."; });
    if (me?.address && !someAddress) found.country = "The address cannot be removed, only changed.";
    setErrors(found);
    if (Object.keys(found).length) return;

    setSaving(true);
    try {
      const body: Record<string, unknown> = { name: form.name.trim(), last_name: form.last_name.trim() };
      if (someAddress) body.address = Object.fromEntries(ADDRESS_KEYS.map((k) => [k, form[k].trim()]));
      const updated = await api<Me>("/auth/me", { method: "PUT", body: JSON.stringify(body) });
      fill(updated);
      const token = getToken();
      if (token) saveSession(token, updated); // header / sidebar show the new name
      setSaved(true);
    } catch (err) {
      setSaveError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  if (loadError) return <p className="alert alert--danger" role="alert">{loadError}</p>;
  if (!me) return <div className="loading"><span className="spinner" /> Loading your profile…</div>;

  const field = (key: keyof Form, label: string, autoComplete: string) => (
    <label className="field">
      <span className="field__label">{label}</span>
      <input className="input" value={form[key]} autoComplete={autoComplete} aria-invalid={Boolean(errors[key]) || undefined}
        onChange={(e) => set(key, e.target.value)} />
      {errors[key] && <span className="field__error">{errors[key]}</span>}
    </label>
  );

  return (
    <>
      <div className="page-head">
        <div className="page-head__text">
          <h1>My profile</h1>
          <p>Your personal details. They appear on your orders and invoices.</p>
        </div>
      </div>

      <div className="profile-grid">
        <form className="panel" onSubmit={submit} noValidate>
          <div className="panel__head"><h2>Personal details</h2></div>
          <div className="panel__body stack">
            {saved && <p className="alert alert--ok" role="status"><Icon name="circleCheck" />Your profile was saved.</p>}
            {saveError && <p className="alert alert--danger" role="alert"><Icon name="alert" />{saveError}</p>}
            <div className="form-grid">
              {field("name", "First name", "given-name")}
              {field("last_name", "Last name", "family-name")}
              <label className="field span-2">
                <span className="field__label">Email</span>
                <input className="input" value={me.email} readOnly />
                <span className="field__hint">The email is your login. Ask an administrator to change it.</span>
              </label>
            </div>
            <fieldset className="fieldset">
              <legend>Address <span className="field__optional small">(optional)</span></legend>
              <div className="form-grid">
                {field("street", "Street", "address-line1")}
                {field("house_nbr", "House number", "address-line2")}
                {field("city", "City", "address-level2")}
                {field("country", "Country", "country-name")}
              </div>
            </fieldset>
            <div className="form-actions form-actions--start">
              <button type="submit" className="btn btn--primary" disabled={saving}>
                {saving ? <span className="spinner" /> : <Icon name="save" />} Save changes
              </button>
            </div>
          </div>
        </form>

        <aside className="panel">
          <div className="panel__body profile-card">
            <span className="avatar avatar--large" aria-hidden="true">{initials(me.name, me.last_name)}</span>
            <div>
              <h2>{me.name} {me.last_name}</h2>
              <p className="muted small">{me.email}</p>
            </div>
            <span className={`badge ${me.role === "customer" ? "badge--info" : "badge--ok"}`}>{ROLE_NAME[me.role]}</span>
            <p className="muted small">{ROLE_TEXT[me.role]}</p>
            {isStaff(me.role) ? (
              <Link to="/welcome" className="btn btn--secondary btn--block"><Icon name="dashboard" /> Dashboard</Link>
            ) : (
              <Link to="/my-rentals" className="btn btn--secondary btn--block"><Icon name="clipboard" /> My rentals</Link>
            )}
          </div>
        </aside>
      </div>
    </>
  );
}
