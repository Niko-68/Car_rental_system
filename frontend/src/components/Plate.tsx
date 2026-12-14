// Licence plate chip (white plate with the blue EU band), as in the UI mock-up.
export default function Plate({ value, large, band = "" }: { value: string; large?: boolean; band?: string }) {
  return (
    <span className={`plate${large ? " plate--large" : ""}`} aria-label={`Plate ${value}`}>
      <span className="plate__band" aria-hidden="true">{band}</span>
      <span className="plate__text">{value}</span>
    </span>
  );
}
