// Session helpers: token + user are stored in localStorage by Login / Register.
export const API_URL: string = import.meta.env.VITE_API_URL ?? "http://localhost:8000";

export type Role = "customer" | "employee" | "admin";
export type SessionUser = { id?: number; name?: string; role?: Role } & Record<string, unknown>;

export function getToken(): string | null {
  try { return localStorage.getItem("token"); } catch { return null; }
}

export function getUser(): SessionUser | null {
  try {
    const raw = localStorage.getItem("user");
    return raw ? (JSON.parse(raw) as SessionUser) : null;
  } catch { return null; }
}

// Header and sidebar listen to this event to show the new name after "Edit my profile".
export const SESSION_EVENT = "car-rental-session";

export function saveSession(token: string, user: unknown) {
  try {
    localStorage.setItem("token", token);
    localStorage.setItem("user", JSON.stringify(user));
  } catch { /* storage unavailable */ }
  window.dispatchEvent(new Event(SESSION_EVENT));
}

export function clearSession() {
  try {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
  } catch { /* storage unavailable */ }
  window.dispatchEvent(new Event(SESSION_EVENT));
}

export function getRole(): Role | null {
  if (!getToken()) return null;
  return getUser()?.role ?? null;
}

export const isStaff = (role: Role | null) => role === "employee" || role === "admin";

// Menu of each role (shown as the header links of customers and the sidebar of the staff).
// "Profile" is not in the menu: it is the button next to "Log out" for the 3 roles.
export type MenuItem = { label: string; to: string };

export function menuFor(role: Role): MenuItem[] {
  if (role === "customer") {
    return [
      { label: "Browse cars", to: "/browse" },
      { label: "Nearest car", to: "/cars" },
      { label: "My rentals", to: "/my-rentals" },
    ];
  }
  return [
    { label: "Dashboard", to: "/welcome" },
    { label: "Cars", to: "/cars" },
    { label: "Listings", to: "/listings" },
    { label: "Maintenance", to: "/maintenance" },
    { label: "Orders", to: "/orders" },
    { label: "Users", to: "/users" }, // View user: employees too (create/edit/remove: admin)
  ];
}

export const ROLE_NAME: Record<Role, string> = { customer: "Customer", employee: "Employee", admin: "Admin" };

type AccessClaims = { sub?: string; exp?: number };

function accessClaims(token: string): AccessClaims {
  try {
    const part = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(part.padEnd(Math.ceil(part.length / 4) * 4, "=")));
  } catch { return {}; }
}

function accessExpiring(token: string): boolean {
  const exp = accessClaims(token).exp;
  return typeof exp !== "number" || exp * 1000 <= Date.now() + 5000;
}

function sameUser(a: string, b: string): boolean {
  const sub = accessClaims(a).sub;
  return typeof sub === "string" && sub === accessClaims(b).sub;
}

let refreshInFlight: Promise<string | null> | null = null;
const REFRESH_LOCK = "car-rental-refresh-session";

async function performRefresh(previousToken: string): Promise<string | null> {
  const current = getToken();
  if (!current) return null;
  if (!sameUser(current, previousToken)) throw new Error("Session changed. Please retry.");
  if (current !== previousToken && !accessExpiring(current)) return current;

  const res = await fetch(`${API_URL}/auth/refresh`, {
    method: "POST",
    credentials: "include",
  });
  if (res.status === 401 || res.status === 403) {
    if (getToken() === current) clearSession();
    return null;
  }
  if (!res.ok) throw new Error("Could not refresh the session. Please try again.");
  const data = await res.json();
  if (typeof data.access_token !== "string" || !sameUser(current, data.access_token) || !data.user) {
    throw new Error("Invalid session response. Please sign in again.");
  }
  if (getToken() !== current) throw new Error("Session changed. Please retry.");
  saveSession(data.access_token, data.user);
  return data.access_token;
}

function refreshAccessToken(previousToken: string): Promise<string | null> {
  if (refreshInFlight) return refreshInFlight;
  const run = () => performRefresh(previousToken);
  const work = navigator.locks ? navigator.locks.request(REFRESH_LOCK, run) : run();
  refreshInFlight = work.finally(() => { refreshInFlight = null; });
  return refreshInFlight;
}

function expiredSession(): never {
  clearSession();
  window.location.assign("/login");
  throw new Error("Session expired. Please sign in again.");
}

export async function authenticatedFetch(url: string, options: RequestInit = {}): Promise<Response> {
  // Never send the bearer token to a third-party host.
  if (new URL(url, API_URL).origin !== new URL(API_URL).origin) {
    throw new Error("Invalid API origin.");
  }
  const original = getToken();
  let token = original;
  if (token && accessExpiring(token)) {
    token = await refreshAccessToken(token);
    if (!token) return expiredSession();
    if (original && !sameUser(original, token)) throw new Error("Session changed. Please retry.");
  }

  const send = (access: string | null) => {
    const headers = new Headers(options.headers);
    if (access) headers.set("Authorization", `Bearer ${access}`);
    else headers.delete("Authorization");
    return fetch(url, { ...options, headers });
  };

  let res = await send(token);
  if (res.status === 401 && token) {
    const refreshed = await refreshAccessToken(token);
    if (!refreshed) return expiredSession();
    if (!sameUser(token, refreshed)) throw new Error("Session changed. Please retry.");
    res = await send(refreshed); // retry once only
    if (res.status === 401 && getToken() === refreshed) return expiredSession();
  }
  return res;
}

export async function logoutSession(): Promise<void> {
  if (refreshInFlight) await refreshInFlight.catch(() => null);
  const revoke = async () => {
    try {
      const res = await fetch(`${API_URL}/auth/logout`, {
        method: "POST",
        credentials: "include",
      });
      if (!res.ok) throw new Error("Logout request failed");
    } catch {
      window.alert("Signed out on this device, but the server could not revoke the refresh token. Sign in again when it is available.");
    } finally { clearSession(); }
  };
  if (navigator.locks) await navigator.locks.request(REFRESH_LOCK, revoke);
  else await revoke();
}
