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
