import type { ReactNode } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import Icon from "./Icon";
import type { IconName } from "./Icon";
import Logo from "./Logo";
import { logoutSession, getRole, getUser, isStaff, menuFor, ROLE_NAME } from "../auth";
import { initials } from "../format";
import { useSessionVersion } from "../useSession";

// Frame of the public pages and of the customer pages (top header, footer, tab bar on phones).
type NavItem = { label: string; to: string; icon: IconName; short?: string };

const VISITOR_NAV: NavItem[] = [
  { label: "Browse cars", to: "/browse", icon: "car", short: "Browse" },
  { label: "Description", to: "/description", icon: "info" },
  { label: "Rules", to: "/rules", icon: "book" },
];
const ICON_OF: Record<string, IconName> = { "/browse": "car", "/cars": "locate", "/my-rentals": "clipboard" };
const SHORT_OF: Record<string, string> = { "/browse": "Browse", "/cars": "Nearest", "/my-rentals": "Rentals" };

export default function SiteShell({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  useSessionVersion(); // new name after editing the profile
  const role = getRole();
  const user = getUser();
  const nav: NavItem[] =
    role === "customer"
      ? menuFor(role).map((i) => ({ ...i, icon: ICON_OF[i.to] ?? "car", short: SHORT_OF[i.to] }))
      : VISITOR_NAV;
  const name = typeof user?.name === "string" ? user.name : "";
  const lastName = typeof user?.last_name === "string" ? user.last_name : "";

  const logout = async () => {
    await logoutSession();
    navigate("/");
  };

  return (
    <div className="public-shell">
      <header className="site-header">
        <div className="container site-header__inner">
          <Logo to={role ? "/welcome" : "/"} />
          <nav className="site-nav" aria-label="Main">
            {nav.map((i) => (
              <NavLink key={i.to} to={i.to}>{i.label}</NavLink>
            ))}
          </nav>
          <div className="site-header__account">
            {role ? (
              <>
                <span className="account-name">
                  <span className="avatar" aria-hidden="true">{initials(name, lastName)}</span>
                  <span style={{
                    display: "flex",
                    flexDirection: "column",
                    lineHeight: 1.3
                  }}>
                    <strong>{`${name} ${lastName}`.trim() || ROLE_NAME[role]}</strong>
                    <small style={{ opacity: 0.75 }}>
                      {ROLE_NAME[role]}
                    </small>
                  </span>
                </span>
                {isStaff(role) && (
                  <NavLink to="/welcome" className="btn btn--ghost hide-on-phone">Staff portal</NavLink>
                )}
                <NavLink to="/profile" className="btn btn--ghost" aria-label="My profile">
                  <Icon name="user" /> <span className="hide-on-phone">Profile</span>
                </NavLink>
                <button type="button" className="btn btn--ghost" onClick={logout} aria-label="Log out">
                  <Icon name="logout" /> <span className="hide-on-phone">Log out</span>
                </button>
              </>
            ) : (
              <>
                <NavLink to="/login" className="btn btn--ghost">Log in</NavLink>
                <NavLink to="/register" className="btn btn--primary">Create account</NavLink>
              </>
            )}
          </div>
        </div>
      </header>

      {children}

      <footer className="site-footer">
        <div className="container site-footer__inner">
          <span>RATAI car rental · <NavLink to="/description">About us</NavLink> · <NavLink to="/rules">Rental rules</NavLink></span>
          <span>
            P170B114 Fundamentals of Information Systems, KTU 2026 · Car photos:{" "}
            <a href="https://unsplash.com/license" target="_blank" rel="noreferrer">Unsplash</a>
          </span>
        </div>
      </footer>

      <nav className="tabbar" aria-label="Main (phone)">
        <NavLink to={role ? "/welcome" : "/"} end><Icon name="home" />Home</NavLink>
        {nav.filter((i) => i.short).map((i) => (
          <NavLink key={i.to} to={i.to}><Icon name={i.icon} />{i.short}</NavLink>
        ))}
        {role ? (
          <NavLink to="/profile"><Icon name="user" />Profile</NavLink>
        ) : (
          <NavLink to="/login"><Icon name="login" />Log in</NavLink>
        )}
      </nav>
    </div>
  );
}
