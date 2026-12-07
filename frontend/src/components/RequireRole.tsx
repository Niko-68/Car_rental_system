import { Navigate, Outlet } from "react-router-dom";
import { getRole } from "../auth";
import type { Role } from "../auth";

// Route guard: not signed in -> /login, wrong role -> /welcome
export default function RequireRole({ roles }: { roles?: Role[] }) {
  const role = getRole();
  if (!role) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(role)) return <Navigate to="/welcome" replace />;
  return <Outlet />;
}
