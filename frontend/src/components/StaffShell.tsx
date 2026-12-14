import { useState } from "react";
import type { ReactNode } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import Icon from "./Icon";
import type { IconName } from "./Icon";
import Logo from "./Logo";
import { logoutSession, getRole, getUser, menuFor, ROLE_NAME } from "../auth";
import { initials } from "../format";
import { useSessionVersion } from "../useSession";

// Frame of the staff pages (employee, admin): dark sidebar with the menu; Profile + Log out at the bottom.
const ICON_OF: Record<string, IconName> = {
  "/welcome": "dashboard",
  "/cars": "car",
  "/listings": "tag",
  "/maintenance": "wrench",
  "/orders": "clipboard",
  "/users": "users",
};

export default function StaffShell({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  useSessionVersion(); // new name after editing the profile
  const role = getRole() ?? "employee";
  const user = getUser();
  const name = typeof user?.name === "string" ? user.name : "";
  const lastName = typeof user?.last_name === "string" ? user.last_name : "";
  const close = () => setMenuOpen(false);

  const logout = async () => {
    await logoutSession();
    navigate("/");
  };

  return (
    <div className={`staff-shell${menuOpen ? " is-menu-open" : ""}`}>
      <header className="staff-topbar">
        <button type="button" aria-label="Open the menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}>
          <Icon name="menu" />
        </button>
        <Logo to="/welcome" claim="Staff portal" />
      </header>

      <aside className="sidebar" aria-label="Staff menu">
        <Logo to="/welcome" claim="Staff portal" />
        <nav className="sidebar__nav">
          {menuFor(role).map((i) => (
            <NavLink key={i.to} to={i.to} end={i.to === "/welcome"} onClick={close}>
              <Icon name={ICON_OF[i.to] ?? "dashboard"} />
              {i.label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar__user">
          <div className="row">
            <span className="avatar" aria-hidden="true">{initials(name, lastName)}</span>
            <div>
              <span className="sidebar__user-name">{name} {lastName}</span>
              <small>{ROLE_NAME[role]}</small>
            </div>
          </div>
          <div className="sidebar__links">
            <NavLink to="/profile" onClick={close}><Icon name="user" />Profile</NavLink>
            <button type="button" onClick={logout}><Icon name="logout" />Log out</button>
          </div>
        </div>
      </aside>
      {menuOpen && <div className="sidebar-scrim" onClick={close} aria-hidden="true" />}

      <div className="staff-main">
        <main className="main staff-content">{children}</main>
      </div>
    </div>
  );
}
