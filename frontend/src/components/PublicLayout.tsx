import { Outlet } from "react-router-dom";
import SiteShell from "./SiteShell";

// Public pages (visitors). "bleed": the page draws its own full-width sections (home page).
export default function PublicLayout({ bleed = false }: { bleed?: boolean }) {
  return (
    <SiteShell>
      <main className={bleed ? "main main--full site-main" : "main main--public site-main"}>
        <Outlet />
      </main>
    </SiteShell>
  );
}
