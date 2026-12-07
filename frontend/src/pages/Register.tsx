import { useState } from "react";
import type { FormEvent } from "react";



const API_URL: string = import.meta.env.VITE_API_URL ?? "http://localhost:8000";
const MIN_AGE = 18;

type Props = {
  /** Called when the user clicks "Continue" after the account is created. */
  onSuccess?: () => void;
  /** Where the "Sign in" link points. */
  loginPath?: string;
};

type Fields = {
  name: string;
  lastName: string;
  email: string;
  password: string;
  confirmPassword: string;
  birthdate: string;
  country: string;
  city: string;
  street: string;
  houseNbr: string;
};

type Errors = Partial<Record<keyof Fields, string>>;

const EMPTY: Fields = {
  name: "",
  lastName: "",
  email: "",
  password: "",
  confirmPassword: "",
  birthdate: "",
  country: "",
  city: "",
  street: "",
  houseNbr: "",
};

function ageOn(birthdate: string): number {
  const b = new Date(birthdate);
  const today = new Date();
  let age = today.getFullYear() - b.getFullYear();
  const m = today.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < b.getDate())) age--;
  return age;
}

function validate(f: Fields, withAddress: boolean): Errors {
  const e: Errors = {};
  if (!f.name.trim()) e.name = "First name is required.";
  if (!f.lastName.trim()) e.lastName = "Last name is required.";
  if (!f.email.trim()) e.email = "Email is required.";
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)) e.email = "Enter a valid email address.";
  if (f.password.length < 6) e.password = "Password must be at least 6 characters.";
  if (f.confirmPassword !== f.password) e.confirmPassword = "Passwords do not match.";
  if (!f.birthdate) e.birthdate = "Date of birth is required.";
  else if (new Date(f.birthdate) > new Date()) e.birthdate = "Date of birth cannot be in the future.";
  else if (ageOn(f.birthdate) < MIN_AGE) e.birthdate = `You must be at least ${MIN_AGE} years old to rent a car.`;
  if (withAddress) {
    if (!f.country.trim()) e.country = "Country is required.";
    if (!f.city.trim()) e.city = "City is required.";
    if (!f.street.trim()) e.street = "Street is required.";
    if (!f.houseNbr.trim()) e.houseNbr = "House number is required.";
  }
  return e;
}

async function readError(res: Response): Promise<string> {
  if (res.status === 409) return "An account with this email already exists.";
  try {
    const body = await res.json();
    const detail = body?.detail;
    if (typeof detail === "string") return detail;
    if (Array.isArray(detail)) {
      return detail
        .map((d: { loc?: (string | number)[]; msg?: string }) => `${(d.loc ?? []).slice(1).join(".")}: ${d.msg}`)
        .join(" · ");
    }
  } catch {
    /* response was not JSON */
  }
  return `Request failed (${res.status}). Please try again.`;
}

export default function Register({ onSuccess, loginPath = "/login" }: Props) {
  const [f, setF] = useState<Fields>(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [withAddress, setWithAddress] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState("");
  const [createdName, setCreatedName] = useState<string | null>(null);

  const set = (key: keyof Fields) => (ev: React.ChangeEvent<HTMLInputElement>) => {
    setF((prev) => ({ ...prev, [key]: ev.target.value }));
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  async function handleSubmit(ev: FormEvent) {
    ev.preventDefault();
    setServerError("");
    const found = validate(f, withAddress);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setSubmitting(true);
    try {
      const res = await fetch(`${API_URL}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: f.name.trim(),
          last_name: f.lastName.trim(),
          email: f.email.trim(),
          password: f.password,
          birthdate: f.birthdate,
          address: withAddress
            ? {
                country: f.country.trim(),
                city: f.city.trim(),
                street: f.street.trim(),
                house_nbr: f.houseNbr.trim(),
              }
            : null,
        }),
      });
      if (!res.ok) {
        setServerError(await readError(res));
        return;
      }
      const data = await res.json();
      try {
        localStorage.setItem("token", data.access_token);
        localStorage.setItem("user", JSON.stringify(data.user));
      } catch {
        /* storage unavailable: the user can still sign in manually */
      }
      setCreatedName(data.user?.name ?? f.name.trim());
    } catch {
      setServerError("Cannot reach the server. Check that the backend is running.");
    } finally {
      setSubmitting(false);
    }
  }

  if (createdName !== null) {
    return (
      <main className="register-page">
        <section className="register-card register-success" role="status">
          <div className="register-check" aria-hidden="true">✓</div>
          <h1>Welcome, {createdName}!</h1>
          <p className="register-subtitle">Your account has been created and you are signed in.</p>
          <button
            type="button"
            className="register-button"
            onClick={() => (onSuccess ? onSuccess() : window.location.assign("/"))}
          >
            Continue
          </button>
        </section>
      </main>
    );
  }

  const field = (
    key: keyof Fields,
    label: string,
    opts: { type?: string; autoComplete?: string; placeholder?: string; max?: string } = {},
  ) => (
    <div className={`register-field${errors[key] ? " has-error" : ""}`}>
      <label htmlFor={`reg-${key}`}>{label}</label>
      <input
        id={`reg-${key}`}
        name={key}
        type={opts.type ?? "text"}
        value={f[key]}
        onChange={set(key)}
        autoComplete={opts.autoComplete}
        placeholder={opts.placeholder}
        max={opts.max}
        aria-invalid={errors[key] ? true : undefined}
        aria-describedby={errors[key] ? `reg-${key}-error` : undefined}
      />
      {errors[key] && (
        <span className="register-error" id={`reg-${key}-error`}>
          {errors[key]}
        </span>
      )}
    </div>
  );

  const today = new Date().toISOString().slice(0, 10);

  return (
    <main className="register-page">
      <section className="register-card">
        <h1>Create your account</h1>
        <p className="register-subtitle">Sign up to browse cars and book your next rental.</p>

        {serverError && (
          <div className="register-alert" role="alert">
            {serverError}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate>
          <div className="register-row">
            {field("name", "First name", { autoComplete: "given-name" })}
            {field("lastName", "Last name", { autoComplete: "family-name" })}
          </div>

          {field("email", "Email", { type: "email", autoComplete: "email", placeholder: "you@example.com" })}
          {field("birthdate", "Date of birth", { type: "date", autoComplete: "bday", max: today })}

          <div className="register-row">
            <div className={`register-field${errors.password ? " has-error" : ""}`}>
              <label htmlFor="reg-password">Password</label>
              <div className="register-password">
                <input
                  id="reg-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  value={f.password}
                  onChange={set("password")}
                  autoComplete="new-password"
                  aria-invalid={errors.password ? true : undefined}
                  aria-describedby={errors.password ? "reg-password-error" : undefined}
                />
                <button
                  type="button"
                  className="register-toggle"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
              {errors.password && (
                <span className="register-error" id="reg-password-error">
                  {errors.password}
                </span>
              )}
            </div>
            {field("confirmPassword", "Confirm password", {
              type: showPassword ? "text" : "password",
              autoComplete: "new-password",
            })}
          </div>

          <label className="register-check-label">
            <input
              type="checkbox"
              checked={withAddress}
              onChange={(e) => setWithAddress(e.target.checked)}
            />
            Add my address (optional)
          </label>

          {withAddress && (
            <fieldset className="register-address">
              <legend>Address</legend>
              <div className="register-row">
                {field("country", "Country", { autoComplete: "country-name" })}
                {field("city", "City", { autoComplete: "address-level2" })}
              </div>
              <div className="register-row register-row-street">
                {field("street", "Street", { autoComplete: "address-line1" })}
                {field("houseNbr", "House no.")}
              </div>
            </fieldset>
          )}

          <button type="submit" className="register-button" disabled={submitting}>
            {submitting ? "Creating account…" : "Create account"}
          </button>
        </form>

        <p className="register-footer">
          Already have an account? <a href={loginPath}>Login</a>
        </p>
      </section>
    </main>
  );
}