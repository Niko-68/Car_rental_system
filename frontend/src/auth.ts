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

export function saveSession(token: string, user: unknown) {
  try {
    localStorage.setItem("token", token);
    localStorage.setItem("user", JSON.stringify(user));
  } catch { /* storage unavailable */ }
}

export function clearSession() {
  try {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
  } catch { /* storage unavailable */ }
}

export function getRole(): Role | null {
  if (!getToken()) return null;
  return getUser()?.role ?? null;
}

export const isStaff = (role: Role | null) => role === "employee" || role === "admin";

// Menu of each role (the logo already leads to /welcome)
export type MenuItem = { label: string; to: string };

export function menuFor(role: Role): MenuItem[] {
  if (role === "customer") {
    return [
      { label: "👤 Profile", to: "/profile" },
      { label: "Cars", to: "/cars" },
      { label: "My rentals", to: "/my-rentals" },
    ];
  }
  const staff: MenuItem[] = [
    { label: "Cars", to: "/cars" },
    { label: "Listings", to: "/listings" },
    { label: "Maintenance", to: "/maintenance" },
    { label: "Orders", to: "/orders" },
    { label: "Users", to: "/users" }, // View user: employees too (create/edit/remove: admin)
  ];
  return staff;
}
