import { Outlet } from "react-router-dom";
import SiteShell from "./SiteShell";
import StaffShell from "./StaffShell";
import { getRole, isStaff } from "../auth";

// Signed-in pages: staff get the sidebar frame, customers the same top header as the public site.
export default function UserLayout({ bleed = false }: { bleed?: boolean }) {
  const role = getRole() ?? "customer"; // RequireRole guarantees a signed-in user
  if (isStaff(role)) {
    return (
      <StaffShell>
        <Outlet />
      </StaffShell>
    );
  }
  return (
    <SiteShell>
      <main className={bleed ? "main main--full site-main" : "main main--public site-main"}>
        <Outlet />
      </main>
    </SiteShell>
  );
}
