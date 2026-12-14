import CustomerHome from "./CustomerHome";
import StaffDashboard from "./StaffDashboard";
import { getRole, isStaff } from "../auth";

// Page shown after logging in (/welcome): the staff dashboard or the customer home page.
export default function Welcome() {
  return isStaff(getRole()) ? <StaffDashboard /> : <CustomerHome />;
}
