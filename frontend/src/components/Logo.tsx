import { Link } from "react-router-dom";
import Plate from "./Plate";

// Brand of the UI mock-up: the name on a licence plate ("ratai" = wheels).
export default function Logo({ to, claim = "Car rental" }: { to: string; claim?: string }) {
  return (
    <Link to={to} className="logo" aria-label="Car rental, home">
      <Plate value="RATAI" band="LT" />
      {claim && <span className="logo__claim">{claim}</span>}
    </Link>
  );
}
