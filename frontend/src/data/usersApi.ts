// User management (View / Create / Edit / Remove user): calls to the backend (routers/users.py).
import { api } from "../api";

export type Role = "customer" | "employee" | "admin";

export const ROLE_LABEL: Record<Role, string> = {
  customer: "Customer",
  employee: "Employee",
  admin: "Admin",
};

export type Address = {
  country: string;
  city: string;
  street: string;
  house_nbr: string;
};

// One row of the user list
export type UserRow = {
  id: number;
  name: string;
  last_name: string;
  email: string;
  role: Role;
};

// One order of the rental history
export type Rental = {
  id: number;
  car: string;
  start_date: string;
  end_date: string;
  total_price: string;
  status: string;
  is_open: boolean; // booked, rented, or returned and waiting for the final invoice
  invoiced: boolean;
};

export type UserDetails = UserRow & {
  birthdate: string | null; // customers only
  customer_since: string | null;
  address: Address | null;
  rentals: Rental[];
  open_orders: number;
};

// What the user form sends (the password only when creating)
export type UserFormValues = {
  name: string;
  last_name: string;
  email: string;
  role: Role;
  birthdate: string; // "" for staff
  address: Address | null;
  password?: string;
};

function body(values: UserFormValues) {
  return JSON.stringify({
    ...values,
    birthdate: values.role === "customer" ? values.birthdate : null,
  });
}

export const usersApi = {
  search: (search: string, role: Role | "") => {
    const params = new URLSearchParams();
    if (search.trim()) params.set("search", search.trim());
    if (role) params.set("role", role);
    return api<UserRow[]>(`/users?${params.toString()}`);
  },

  get: (id: number) => api<UserDetails>(`/users/${id}`),

  create: (values: UserFormValues) =>
    api<UserDetails>("/users", { method: "POST", body: body(values) }),

  update: (id: number, values: UserFormValues) =>
    api<UserDetails>(`/users/${id}`, { method: "PUT", body: body(values) }),

  remove: (id: number) => api<void>(`/users/${id}`, { method: "DELETE" }),
};
