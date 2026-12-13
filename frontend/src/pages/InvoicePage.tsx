import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { invoicesApi } from "../data/invoicesApi";
import type { InvoiceCalculation, InvoiceDraft } from "../data/invoicesApi";

// InvoicePage («boundary» of Generate PDF invoice). The calculation, the extra fee rules and the
// PDF are done by the backend (GenerateInvoiceController + PDF Generation Service).

// Return data typed by the employee (ReturnReport in the class diagram)
type ReturnForm = {
  date: string;
  time: string;
  km: string;
  fuelFull: boolean;
  damageDescription: string;
  damageFee: string;
};

const euros = (x: string | number) => `${Number(x).toFixed(2)} €`;
const message = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

// Status names of the use case specification
const STATUS_LABEL: Record<string, string> = { picked_up: "active", completed: "returned" };

function formFrom(d: InvoiceDraft): ReturnForm {
  const r = d.return_report;
  return {
    date: (r?.returned_at ?? d.agreed_return).slice(0, 10),
    time: (r?.returned_at ?? d.agreed_return).slice(11, 16),
    km: r ? String(r.kilometer_at_return) : "",
    fuelFull: r?.fuel_full ?? true,
    damageDescription: r?.damage_description ?? "",
    damageFee: r ? String(Number(r.damage_fee)) : "0",
  };
}

function InvoiceTable({ calc }: { calc: InvoiceCalculation }) {
  const balance = Number(calc.balance);
  return (
    <table className="table">
      <thead>
        <tr>
          <th>Description</th>
          <th>Quantity</th>
          <th>Unit price</th>
          <th>Amount</th>
        </tr>
      </thead>
      <tbody>
        {calc.lines.map((l) => (
          <tr key={l.fee_type}>
            <td>{l.description}</td>
            <td>{l.quantity}</td>
            <td className="nowrap">{euros(l.unit_price)}</td>
            <td className="nowrap">{euros(l.amount)}</td>
          </tr>
        ))}
        <tr className="subtotal-row">
          <td colSpan={3}>Subtotal</td>
          <td className="nowrap">{euros(calc.subtotal)}</td>
        </tr>
        <tr>
          <td colSpan={3}>VAT {Number(calc.vat_percent)} %</td>
          <td className="nowrap">{euros(calc.tax_amount)}</td>
        </tr>
        <tr className="total-row">
          <td colSpan={3}>Total</td>
          <td className="nowrap">{euros(calc.total_amount)}</td>
        </tr>
        <tr>
          <td colSpan={3}>Already paid</td>
          <td className="nowrap">{euros(calc.paid_amount)}</td>
        </tr>
        <tr className="subtotal-row">
          <td colSpan={3}>{balance >= 0 ? "Balance due" : "To refund"}</td>
          <td className="nowrap">{euros(Math.abs(balance))}</td>
        </tr>
      </tbody>
    </table>
  );
}

export default function InvoicePage() {
  const { id } = useParams();
  const orderId = Number(id);

  const [draft, setDraft] = useState<InvoiceDraft | null>(null);
  const [form, setForm] = useState<ReturnForm | null>(null);
  const [editingReturn, setEditingReturn] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");

  const applyDraft = (d: InvoiceDraft) => {
    setDraft(d);
    setForm(formFrom(d));
  };

  // Load order and return report (+ the calculated invoice when the return data is complete)
  useEffect(() => {
    let cancelled = false;
    invoicesApi
      .open(orderId)
      .then((d) => !cancelled && applyDraft(d))
      .catch((e) => !cancelled && setError(message(e, "Could not load the order.")))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [orderId]);

  if (loading) return <p>Loading order…</p>;

  if (!draft || !form) {
    return (
      <>
        <h1>Order not found</h1>
        {error && <p className="form-error">{error}</p>}
        <Link to="/orders" className="btn">Back to orders</Link>
      </>
    );
  }

  const set = <K extends keyof ReturnForm>(key: K, value: ReturnForm[K]) => {
    setForm((f) => (f ? { ...f, [key]: value } : f));
    setFormError("");
  };

  // Hand-over of the car (Order management): needed before the car can be returned
  const handlePickup = async () => {
    setBusy(true);
    setError("");
    try {
      await invoicesApi.recordPickup(orderId);
      applyDraft(await invoicesApi.open(orderId));
    } catch (e) {
      setError(message(e, "Could not record the pickup."));
    } finally {
      setBusy(false);
    }
  };

  // Validate return data, save the return report and show the preview
  const handleSaveReturn = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (form.date < draft.start_date) {
      setFormError("The return date cannot be before the start of the rental.");
      return;
    }
    if (Number(form.damageFee) > 0 && !form.damageDescription.trim()) {
      setFormError("Describe the damage.");
      return;
    }
    setBusy(true);
    setFormError("");
    try {
      applyDraft(await invoicesApi.saveReturnData(orderId, {
        returned_at: `${form.date}T${form.time}:00`,
        kilometer_at_return: Number(form.km),
        fuel_full: form.fuelFull,
        damage_description: form.damageDescription.trim(),
        damage_fee: Number(form.damageFee),
      }));
      setEditingReturn(false);
    } catch (err) {
      setFormError(message(err, "Could not save the return data."));
    } finally {
      setBusy(false);
    }
  };

  // Confirm: invoice number, PDF Generation Service, PDF stored, invoice saved, order closed
  const handleConfirm = async () => {
    setBusy(true);
    setError("");
    try {
      applyDraft(await invoicesApi.generate(orderId));
    } catch (e) {
      setError(message(e, "The PDF could not be generated."));
    } finally {
      setBusy(false);
    }
  };

  const handleDownload = async () => {
    setError("");
    try {
      await invoicesApi.downloadPdf(orderId, `${draft.invoice?.invoice_number ?? `invoice-${orderId}`}.pdf`);
    } catch (e) {
      setError(message(e, "Could not download the PDF."));
    }
  };

  const showForm = draft.stage === "return_data" || (draft.stage === "preview" && editingReturn);
  const report = draft.return_report;
  const statusLabel = draft.stage === "closed" ? "closed" : STATUS_LABEL[draft.status] ?? draft.status;

  return (
    <>
      <div className="page-header">
        <h1>Invoice for order #{draft.reservation_id}</h1>
        <Link to="/orders" className="btn">Back to orders</Link>
      </div>

      <dl className="details">
        <dt>Customer</dt>
        <dd>{draft.customer_name} ({draft.customer_email})</dd>
        <dt>Car</dt>
        <dd>{draft.car}</dd>
        <dt>Rental</dt>
        <dd>
          {draft.start_date} → {draft.end_date} (return before {draft.agreed_return.slice(11, 16)})
        </dd>
        <dt>Price</dt>
        <dd>{euros(draft.total_price)} ({draft.paid ? "paid" : "not paid"})</dd>
        <dt>Order status</dt>
        <dd>{statusLabel}</dd>
        {report && !showForm && (
          <>
            <dt>Returned</dt>
            <dd>
              {report.returned_at.slice(0, 10)} {report.returned_at.slice(11, 16)} · {report.kilometer_at_return} km ·
              tank {report.fuel_full ? "full" : "not full"}
              {Number(report.damage_fee) > 0 && ` · damage: ${report.damage_description} (${euros(report.damage_fee)})`}
            </dd>
          </>
        )}
      </dl>

      {error && <p className="form-error">{error}</p>}

      {draft.stage === "not_ready" && <p>{draft.message} Only orders whose car has been returned can be invoiced.</p>}

      {draft.stage === "pickup" && (
        <>
          <p>{draft.message}</p>
          <button className="btn" onClick={handlePickup} disabled={busy}>
            {busy ? "Saving…" : "Record pickup (car handed over)"}
          </button>
        </>
      )}

      {showForm && (
        <form className="card" onSubmit={handleSaveReturn}>
          <h2>Return data</h2>

          <label>
            Return date
            <input type="date" min={draft.start_date} value={form.date} onChange={(e) => set("date", e.target.value)} required />
          </label>

          <label>
            Return time
            <input type="time" value={form.time} onChange={(e) => set("time", e.target.value)} required />
          </label>

          <label>
            Kilometres at return {!report && `(at least ${draft.car_kilometer})`}
            <input
              type="number"
              min={report ? 0 : draft.car_kilometer}
              value={form.km}
              onChange={(e) => set("km", e.target.value)}
              required
            />
          </label>

          <label>
            Fuel tank
            <select value={form.fuelFull ? "full" : "notFull"} onChange={(e) => set("fuelFull", e.target.value === "full")}>
              <option value="full">Full</option>
              <option value="notFull">Not full</option>
            </select>
          </label>

          <label>
            Damage (leave empty if none)
            <input value={form.damageDescription} onChange={(e) => set("damageDescription", e.target.value)} />
          </label>

          <label>
            Damage cost (€)
            <input type="number" min={0} step="0.01" value={form.damageFee} onChange={(e) => set("damageFee", e.target.value)} required />
          </label>

          {formError && <p className="form-error">{formError}</p>}

          <div className="form-actions">
            {editingReturn && (
              <button type="button" className="btn" onClick={() => { setEditingReturn(false); setForm(formFrom(draft)); }}>
                Cancel
              </button>
            )}
            <button type="submit" className="btn primary" disabled={busy}>
              {busy ? "Calculating…" : "Calculate invoice"}
            </button>
          </div>
        </form>
      )}

      {draft.stage === "preview" && !editingReturn && draft.calculation && (
        <>
          <h2>Invoice preview</h2>
          <InvoiceTable calc={draft.calculation} />
          <div className="form-actions invoice-actions">
            <button className="btn" onClick={() => setEditingReturn(true)} disabled={busy}>Edit return data</button>
            <button className="btn primary" onClick={handleConfirm} disabled={busy}>
              {busy ? "Generating PDF…" : "Confirm and generate PDF"}
            </button>
          </div>
        </>
      )}

      {draft.stage === "closed" && draft.calculation && (
        <>
          <h2>Invoice {draft.invoice?.invoice_number}</h2>
          <InvoiceTable calc={draft.calculation} />
          <p className="success">
            PDF generated on {draft.invoice?.issue_date}. The order is closed.
          </p>
          <div className="form-actions invoice-actions">
            <button className="btn primary" onClick={handleDownload}>Download PDF</button>
          </div>
        </>
      )}
    </>
  );
}
