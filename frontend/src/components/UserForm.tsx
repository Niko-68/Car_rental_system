import { useState } from "react";
import type { CSSProperties, FormEvent } from "react";
import { ROLE_LABEL } from "../data/usersApi";
import type { Address, Role, UserDetails, UserFormValues } from "../data/usersApi";

// UserForm («boundary» of Create user and Edit user): admin only
type Props = {
  user?: UserDetails; // present => edit mode
  isSelf?: boolean; // the admin is editing their own account: the role cannot change
  error?: string; // message returned by the backend (e.g. email already used)
  saving?: boolean;
  onSubmit: (values: UserFormValues) => void;
  onCancel: () => void;
};

const MIN_AGE = 18; // same rule as the registration page
const EMPTY_ADDRESS: Address = { country: "", city: "", street: "", house_nbr: "" };
const twoColumns: CSSProperties = { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 };

function localDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
const TODAY = localDate(new Date());

function ageOn(birthdate: string): number {
  const b = new Date(birthdate);
  const today = new Date();
  let age = today.getFullYear() - b.getFullYear();
  const m = today.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < b.getDate())) age--;
  return age;
}

export default function UserForm({ user, isSelf = false, error, saving, onSubmit, onCancel }: Props) {
  const isEdit = Boolean(user);
  const [name, setName] = useState(user?.name ?? "");
  const [lastName, setLastName] = useState(user?.last_name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [role, setRole] = useState<Role>(user?.role ?? "employee");
  const [birthdate, setBirthdate] = useState(user?.birthdate ?? "");
  const [password, setPassword] = useState(""); // only when creating a user
  const [withAddress, setWithAddress] = useState(Boolean(user?.address));
  const [address, setAddress] = useState<Address>(user?.address ?? EMPTY_ADDRESS);
  const [localError, setLocalError] = useState("");

  // A customer stays a customer and staff stays staff (they are different tables)
  const roleOptions: Role[] = !isEdit ? ["customer", "employee", "admin"]
    : user?.role === "customer" ? ["customer"] : ["employee", "admin"];
  const roleLocked = isSelf || roleOptions.length === 1;

  const setAddressField = (key: keyof Address, value: string) =>
    setAddress((a) => ({ ...a, [key]: value }));

  // Validate user data (the browser already checks required fields and the email format)
  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLocalError("");
    if (role === "customer") {
      if (!birthdate) return setLocalError("The date of birth is required for a customer.");
      if (birthdate > TODAY) return setLocalError("The date of birth cannot be in the future.");
      if (ageOn(birthdate) < MIN_AGE) return setLocalError(`A customer must be at least ${MIN_AGE} years old.`);
    }
    if (!isEdit && password.length < 6) return setLocalError("The password must have at least 6 characters.");
    onSubmit({
      name: name.trim(),
      last_name: lastName.trim(),
      email: email.trim(),
      role,
      birthdate: role === "customer" ? birthdate : "",
      address: withAddress
        ? {
            country: address.country.trim(),
            city: address.city.trim(),
            street: address.street.trim(),
            house_nbr: address.house_nbr.trim(),
          }
        : null,
      ...(isEdit ? {} : { password }),
    });
  };

  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <form className="card modal" onSubmit={handleSubmit} onClick={(e) => e.stopPropagation()}>
        <h2>{isEdit ? "Edit user" : "Create user"}</h2>

        <div style={twoColumns}>
          <label>
            First name
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required />
          </label>
          <label>
            Last name
            <input value={lastName} onChange={(e) => setLastName(e.target.value)} maxLength={100} required />
          </label>
        </div>

        <label>
          Email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>

        <label>
          Role
          <select value={role} onChange={(e) => setRole(e.target.value as Role)} disabled={roleLocked}>
            {roleOptions.map((r) => (
              <option key={r} value={r}>{ROLE_LABEL[r]}</option>
            ))}
          </select>
        </label>
        {isEdit && roleLocked && (
          <p style={{ margin: "-10px 0 0", fontSize: "0.82rem" }}>
            {isSelf ? "You cannot change your own role." : "A customer cannot become staff."}
          </p>
        )}

        {role === "customer" && (
          <label>
            Date of birth
            <input type="date" max={TODAY} value={birthdate} onChange={(e) => setBirthdate(e.target.value)} required />
          </label>
        )}

        {!isEdit && (
          <label>
            Password
            <input
              type="password"
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              required
            />
          </label>
        )}

        <label style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <input type="checkbox" checked={withAddress} onChange={(e) => setWithAddress(e.target.checked)} />
          Address
        </label>

        {withAddress && (
          <>
            <div style={twoColumns}>
              <label>
                Country
                <input value={address.country} onChange={(e) => setAddressField("country", e.target.value)} required />
              </label>
              <label>
                City
                <input value={address.city} onChange={(e) => setAddressField("city", e.target.value)} required />
              </label>
            </div>
            <div style={{ ...twoColumns, gridTemplateColumns: "1fr 110px" }}>
              <label>
                Street
                <input value={address.street} onChange={(e) => setAddressField("street", e.target.value)} required />
              </label>
              <label>
                House no.
                <input value={address.house_nbr} onChange={(e) => setAddressField("house_nbr", e.target.value)} required />
              </label>
            </div>
          </>
        )}

        {(localError || error) && <p className="form-error">{localError || error}</p>}

        <div className="form-actions">
          <button type="button" className="btn" onClick={onCancel}>Cancel</button>
          <button type="submit" className="btn primary" disabled={saving}>
            {saving ? "Saving…" : isEdit ? "Save" : "Create"}
          </button>
        </div>
      </form>
    </div>
  );
}
