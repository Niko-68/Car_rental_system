import { useCallback, useEffect, useState } from "react";
import MaintenanceForm from "../components/MaintenanceForm";
import type { CarOption, MaintenanceFormValues } from "../components/MaintenanceForm";
import { api } from "../api";

// Same shape as MaintenanceOut in the backend (schemas.py)
type MaintenanceRow = {
  id: number;
  car_id: number;
  maintenance_date: string;
  next_maintenance: string | null;
  maintenance_type: string;
  phase: "planned" | "in_progress" | "done"; // planned = future, in_progress = from the day, done = button
  car: CarOption;
};

const PHASE_LABEL = { planned: "Planned", in_progress: "In progress", done: "Done" } as const;
const PHASE_CLASS = { planned: "badge", in_progress: "badge progress", done: "badge ok" } as const;

const typeLabel = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export default function Maintenance() {
  const [rows, setRows] = useState<MaintenanceRow[]>([]);
  const [cars, setCars] = useState<CarOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      setPageError("");
      const [m, c] = await Promise.all([
        api<MaintenanceRow[]>("/maintenances"),
        api<CarOption[]>("/cars"),
      ]);
      setRows(m);
      setCars(c);
    } catch (e) {
      setPageError(e instanceof Error ? e.message : "Loading failed.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const closeForm = () => {
    setFormOpen(false);
    setFormError("");
  };

  const handleSubmit = async (values: MaintenanceFormValues) => {
    setSaving(true);
    setFormError("");
    try {
      await api("/maintenances", {
        method: "POST",
        body: JSON.stringify({ ...values, next_maintenance: values.next_maintenance || null }),
      });
      closeForm();
      await load(); // the list now comes from the database
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "Could not save the maintenance.");
    } finally {
      setSaving(false);
    }
  };

  const handleDone = async (m: MaintenanceRow) => {
    try {
      await api(`/maintenances/${m.id}/done`, { method: "PATCH" });
      await load();
    } catch (e) {
      setPageError(e instanceof Error ? e.message : "Could not update the maintenance.");
    }
  };

  const handleDelete = async (m: MaintenanceRow) => {
    if (!window.confirm(`Delete this ${m.maintenance_type} maintenance for ${m.car.brand} ${m.car.model}?`)) return;
    try {
      await api(`/maintenances/${m.id}`, { method: "DELETE" });
      await load();
    } catch (e) {
      setPageError(e instanceof Error ? e.message : "Could not delete.");
    }
  };

  return (
    <>
      <div className="page-header">
        <h1>Maintenance</h1>
        <button className="btn primary" onClick={() => setFormOpen(true)}>+ Add maintenance</button>
      </div>

      {pageError && <p className="form-error">{pageError}</p>}

      <table className="table">
        <thead>
          <tr>
            <th>#</th>
            <th>Car</th>
            <th>Type</th>
            <th>Date</th>
            <th>Next</th>
            <th>Status</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {!loading && rows.length === 0 && (
            <tr>
              <td colSpan={7} className="empty">No maintenance yet.</td>
            </tr>
          )}
          {rows.map((m) => (
            <tr key={m.id}>
              <td>{m.id}</td>
              <td>{m.car.brand} {m.car.model} ({m.car.plate})</td>
              <td>{typeLabel(m.maintenance_type)}</td>
              <td className="nowrap">{m.maintenance_date}</td>
              <td className="nowrap">{m.next_maintenance ?? "—"}</td>
              <td>
                <span className={PHASE_CLASS[m.phase]}>{PHASE_LABEL[m.phase]}</span>
              </td>
              <td>
                <div className="row-actions">
                  {m.phase === "in_progress" && (
                    <button className="btn small primary" onClick={() => handleDone(m)}>Mark as done</button>
                  )}
                  <button className="btn small danger" onClick={() => handleDelete(m)}>Delete</button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {formOpen && (
        <MaintenanceForm
          cars={cars}
          error={formError}
          saving={saving}
          onSubmit={handleSubmit}
          onCancel={closeForm}
        />
      )}
    </>
  );
}
