import { Routes, Route, useNavigate } from "react-router-dom";
import RequireRole from "./components/RequireRole";
import PublicLayout from "./components/PublicLayout";
import UserLayout from "./components/UserLayout";
import WelcomePage from "./pages/WelcomePage"; // Home + car search for unregistered users
import Login from "./pages/Login";
import Welcome from "./pages/Welcome";
import SimplePage from "./pages/SimplePage";
import Maintenance from "./pages/Maintenance";
import Cars from "./pages/Cars";
import UserListPage from "./pages/UserListPage";
import UserDetailsPage from "./pages/UserDetailsPage";
import OrderManagementPage from "./pages/OrderManagementPage";
import InvoicePage from "./pages/InvoicePage";
import Register from "./pages/Register";
import Description from "./pages/Description";
import Rules from "./pages/Rules";
import MyRentalsPage from "./pages/MyRentalsPage";
import OrdersForm from "./pages/OrdersForm";
import OrderDetailsPage from "./pages/OrderDetailsPage";
import OrderEditForm from "./pages/OrderEditForm";
import PaymentPage from "./pages/PaymentPage";

function RegisterRoute() {
  const navigate = useNavigate();
  return <Register onSuccess={() => navigate("/welcome")} />;
}

export default function App() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route path="/" element={<WelcomePage />} />
        <Route path="/login" element={<Login />} />
        <Route path="/description" element={<Description />} />
        <Route path="/rules" element={<Rules />} />
        <Route path="/register" element={<RegisterRoute />} />
      </Route>

      <Route element={<UserLayout />}>
        {/* every signed-in user */}
        <Route element={<RequireRole />}>
          <Route path="/welcome" element={<Welcome />} />
          <Route path="/cars" element={<Cars />} />
        </Route>

        {/* customer */}
        <Route element={<RequireRole roles={["customer"]} />}>
          <Route path="/profile" element={<SimplePage title="My profile" />} />
          <Route path="/my-rentals" element={<MyRentalsPage />} />
          <Route path="/my-rentals/new" element={<OrdersForm />} />
          <Route path="/my-rentals/:id" element={<OrderDetailsPage />} />
          <Route path="/my-rentals/:id/edit" element={<OrderEditForm />} />
        </Route>

        {/* employee + admin */}
        <Route element={<RequireRole roles={["employee", "admin"]} />}>
          <Route path="/listings" element={<SimplePage title="Listings" />} />
          <Route path="/maintenance" element={<Maintenance />} />
          <Route path="/orders" element={<OrderManagementPage />} />
          <Route path="/orders/:id/payment" element={<PaymentPage />} />
          <Route path="/orders/:id/invoice" element={<InvoicePage />} />
          {/* View user: employee + admin. Create / Edit / Remove user: admin only (buttons + backend) */}
          <Route path="/users" element={<UserListPage />} />
          <Route path="/users/:id" element={<UserDetailsPage />} />
        </Route>
      </Route>
    </Routes>
  );
}