import { useState } from "react";
import type { FormEvent } from "react";

export type CarOption = { id: number; brand: string; model: string; plate: string };

export type MaintenanceType = "routine" | "inspection" | "repair";

export type MaintenanceFormValues = {
  car_id: number;
  maintenance_type: MaintenanceType;
  maintenance_date: string; // YYYY-MM-DD
  next_maintenance: string; // YYYY-MM-DD or "" (optional)
};

type Props = {
  cars: CarOption[];
  error?: string;
  saving?: boolean;
  onSubmit: (values: MaintenanceFormValues) => void;
  onCancel: () => void;
};

export default function MaintenanceForm({ cars, error, saving, onSubmit, onCancel }: Props) {
  const [values, setValues] = useState<MaintenanceFormValues>({
    car_id: cars[0]?.id ?? 0,
    maintenance_type: "routine",
    maintenance_date: new Date().toISOString().slice(0, 10),
    next_maintenance: "",
  });

  const set = <K extends keyof MaintenanceFormValues>(key: K, value: MaintenanceFormValues[K]) =>
    setValues((v) => ({ ...v, [key]: value }));

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    onSubmit(values);
  };

  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <form className="card modal" onSubmit={handleSubmit} onClick={(e) => e.stopPropagation()}>
        <h2>Add maintenance</h2>

        <label>
          Car
          <select value={values.car_id} onChange={(e) => set("car_id", Number(e.target.value))} required>
            {cars.map((c) => (
              <option key={c.id} value={c.id}>{c.brand} {c.model} ({c.plate})</option>
            ))}
          </select>
        </label>

        <label>
          Type
          <select value={values.maintenance_type} onChange={(e) => set("maintenance_type", e.target.value as MaintenanceType)}>
            <option value="routine">Routine</option>
            <option value="inspection">Inspection</option>
            <option value="repair">Repair</option>
          </select>
        </label>

        <label>
          Date
          <input type="date" min={new Date().toISOString().slice(0, 10)} value={values.maintenance_date} onChange={(e) => set("maintenance_date", e.target.value)} required />
        </label>

        <label>
          Next maintenance (optional)
          <input type="date" min={values.maintenance_date} value={values.next_maintenance} onChange={(e) => set("next_maintenance", e.target.value)} />
        </label>

        <p style={{ margin: 0, fontSize: "0.85rem" }}>
          The maintenance becomes "In progress" on its date; you then mark it as done.
          Employees receive an e-mail reminder 7 days before.
        </p>

        {error && <p className="form-error">{error}</p>}

        <div className="form-actions">
          <button type="button" className="btn" onClick={onCancel}>Cancel</button>
          <button type="submit" className="btn primary" disabled={saving || cars.length === 0}>
            {saving ? "Saving…" : "Add"}
          </button>
        </div>
      </form>
    </div>
  );
}
