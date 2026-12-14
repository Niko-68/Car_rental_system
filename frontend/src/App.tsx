import { Routes, Route, useNavigate } from "react-router-dom";
import RequireRole from "./components/RequireRole";
import PublicLayout from "./components/PublicLayout";
import UserLayout from "./components/UserLayout";
import WelcomePage from "./pages/WelcomePage"; // home of the visitors, with the car search
import Login from "./pages/Login";
import Welcome from "./pages/Welcome"; // after login: staff dashboard or customer home
import Profile from "./pages/Profile";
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
import ListingsPage from "./pages/ListingsPage";
import ListingDetailsPage from "./pages/ListingDetailsPage";
import ListingManagementPage from "./pages/ListingManagementPage";
import ListingForm from "./pages/ListingForm";

function RegisterRoute() {
  const navigate = useNavigate();
  return <Register onSuccess={() => navigate("/welcome")} />;
}

export default function App() {
  return (
    <Routes>
      {/* public pages (the header adapts when someone is signed in) */}
      <Route element={<PublicLayout bleed />}>
        <Route path="/" element={<WelcomePage />} />
      </Route>
      <Route element={<PublicLayout />}>
        <Route path="/login" element={<Login />} />
        <Route path="/description" element={<Description />} />
        <Route path="/rules" element={<Rules />} />
        <Route path="/register" element={<RegisterRoute />} />
        {/* Listing management: catalogue + listing details (everybody) */}
        <Route path="/browse" element={<ListingsPage />} />
        <Route path="/browse/:id" element={<ListingDetailsPage />} />
      </Route>

      {/* every signed-in user: welcome page (customer home / staff dashboard) */}
      <Route element={<UserLayout bleed />}>
        <Route element={<RequireRole />}>
          <Route path="/welcome" element={<Welcome />} />
        </Route>
      </Route>

      <Route element={<UserLayout />}>
        {/* every signed-in user */}
        <Route element={<RequireRole />}>
          <Route path="/cars" element={<Cars />} />
          <Route path="/profile" element={<Profile />} />
        </Route>

        {/* customer */}
        <Route element={<RequireRole roles={["customer"]} />}>
          <Route path="/my-rentals" element={<MyRentalsPage />} />
          <Route path="/my-rentals/new" element={<OrdersForm />} />
          <Route path="/my-rentals/:id" element={<OrderDetailsPage />} />
          <Route path="/my-rentals/:id/edit" element={<OrderEditForm />} />
          <Route path="/my-rentals/:id/payment" element={<PaymentPage />} />
        </Route>

        {/* employee + admin */}
        <Route element={<RequireRole roles={["employee", "admin"]} />}>
          <Route path="/listings" element={<ListingManagementPage />} />
          <Route path="/listings/new" element={<ListingForm />} />
          <Route path="/listings/:id/edit" element={<ListingForm />} />
          <Route path="/maintenance" element={<Maintenance />} />
          <Route path="/orders" element={<OrderManagementPage />} />
          <Route path="/orders/:id/invoice" element={<InvoicePage />} />
          {/* View user: employee + admin. Create / Edit / Remove user: admin only (buttons + backend) */}
          <Route path="/users" element={<UserListPage />} />
          <Route path="/users/:id" element={<UserDetailsPage />} />
        </Route>
      </Route>
    </Routes>
  );
}
