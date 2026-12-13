// Generate PDF invoice: calls to the backend (routers/invoices.py = GenerateInvoiceController).
import { api } from "../api";
import { API_URL, getToken } from "../auth";

// Which step of the use case the order is in
export type InvoiceStage = "not_ready" | "pickup" | "return_data" | "preview" | "closed";

export type ReturnReport = {
  returned_at: string; // "YYYY-MM-DDTHH:MM:SS"
  kilometer_at_return: number;
  fuel_full: boolean;
  damage_description: string | null;
  damage_fee: string;
};

// One line of the invoice: the rental or an extra fee
export type InvoiceLine = {
  fee_type: "rental" | "lateReturn" | "refuel" | "damage";
  description: string;
  quantity: number;
  unit_price: string;
  amount: string;
};

export type InvoiceCalculation = {
  lines: InvoiceLine[];
  base_amount: string;
  extra_fees: string;
  subtotal: string;
  vat_percent: string;
  tax_amount: string;
  total_amount: string;
  paid_amount: string;
  balance: string; // > 0 still to pay, < 0 to refund
};

export type InvoiceDraft = {
  reservation_id: number;
  status: string;
  stage: InvoiceStage;
  message: string | null;
  customer_name: string;
  customer_email: string;
  car: string;
  car_kilometer: number;
  start_date: string;
  end_date: string;
  agreed_return: string;
  total_price: string;
  paid: boolean;
  return_report: ReturnReport | null;
  calculation: InvoiceCalculation | null;
  invoice: { invoice_number: string; issue_date: string; pdf_generated: boolean } | null;
};

// Return data typed by the employee
export type ReturnData = {
  returned_at: string;
  kilometer_at_return: number;
  fuel_full: boolean;
  damage_description: string;
  damage_fee: number;
};

export const invoicesApi = {
  open: (id: number) => api<InvoiceDraft>(`/invoices/${id}`),

  saveReturnData: (id: number, data: ReturnData) =>
    api<InvoiceDraft>(`/invoices/${id}/return-report`, { method: "PUT", body: JSON.stringify(data) }),

  generate: (id: number) => api<InvoiceDraft>(`/invoices/${id}/generate`, { method: "POST" }),

  // Hand-over of the car (endpoint of Order management, reservations.py)
  recordPickup: (id: number) => api(`/reservations/${id}/pickup`, { method: "POST" }),

  // The PDF needs the token, so it is downloaded with fetch and saved from a blob
  downloadPdf: async (id: number, fileName: string) => {
    const token = getToken();
    const res = await fetch(`${API_URL}/invoices/${id}/pdf`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      throw new Error(typeof data?.detail === "string" ? data.detail : `Request failed (${res.status}).`);
    }
    const url = URL.createObjectURL(await res.blob());
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  },
};
