// Labels and badge colours of the order (reservation) statuses, as shown on the welcome pages.
export const ORDER_STATUS: Record<string, { label: string; badge: string }> = {
  pending: { label: "Waiting for confirmation", badge: "badge--warn" },
  confirmed: { label: "Confirmed", badge: "badge--info" },
  picked_up: { label: "On the road", badge: "badge--ok" },
  completed: { label: "Returned", badge: "badge--neutral" },
  rejected: { label: "Rejected", badge: "badge--danger" },
  cancelled: { label: "Cancelled", badge: "badge--neutral" },
};
