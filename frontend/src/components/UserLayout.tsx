import { Link, Outlet, useNavigate } from "react-router-dom";
import Dropdown from "./Dropdown";
import { clearSession, getRole, menuFor } from "../auth";

export default function UserLayout() {
  const navigate = useNavigate();
  const role = getRole() ?? "customer"; // RequireRole guarantees a signed-in user

  const handleLogout = () => {
    clearSession();
    navigate("/");
  };

  return (
    <>
      <header className="header">
        <Link to="/welcome" className="logo">Car Rental</Link>
        <div className="header-actions">
          <button className="btn" onClick={handleLogout}>Logout</button>
          <Dropdown
            label="Menu"
            items={menuFor(role)}
          />
        </div>
      </header>
      <main className="main">
        <Outlet />
      </main>
    </>
  );
}