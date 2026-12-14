// Listing management (View / Sort / Create / Update / Remove listing): calls to routers/listings.py.
import { api } from "../api";

export type CarStatus = "available" | "rented" | "maintenance";
export type ListingStatus = "draft" | "published" | "unpublished";
export type SortKey = "recommended" | "price-asc" | "price-desc" | "newest";

export const SORT_LABEL: Record<SortKey, string> = {
  recommended: "Recommended for you",
  "price-asc": "Price, lowest first",
  "price-desc": "Price, highest first",
  newest: "Newest models first",
};

export const LISTING_STATUS_LABEL: Record<ListingStatus, string> = {
  draft: "Draft",
  published: "Published",
  unpublished: "Unpublished",
};

export const CAR_STATUS_LABEL: Record<CarStatus, string> = {
  available: "Available",
  rented: "Rented",
  maintenance: "In maintenance",
};

// size filter of the search card and of the catalogue
export const SEAT_OPTIONS = [
  { value: "", label: "Any size" },
  { value: "2", label: "2 seats or more" },
  { value: "4", label: "4 seats or more" },
  { value: "5", label: "5 seats or more" },
  { value: "7", label: "7 seats or more" },
];

export type ListingCar = {
  id: number;
  brand: string;
  model: string;
  year: number;
  seats: number;
  plate: string;
  kilometer: number;
  status: CarStatus;
};

export type Listing = {
  id: number;
  car_id: number;
  created_by: number;
  price: string; // per day, VAT included
  description: string | null;
  status: ListingStatus;
  car: ListingCar;
};

export type BookedRange = { start_date: string; end_date: string };
export type ListingDetails = Listing & { booked: BookedRange[] };
export type ManagedListing = Listing & { active_orders: number; orders: number };

export type CarOption = {
  id: number;
  brand: string;
  model: string;
  year: number;
  seats: number;
  plate: string;
  kilometer: number;
  status: CarStatus;
  published_listing_id: number | null;
};

export type SuggestionProfile = {
  rentals: number;
  brands: string[];
  seats: number[];
  year_from: number | null;
  year_to: number | null;
};

export type BrowseFilters = {
  q?: string;
  brand?: string;
  start?: string;
  end?: string;
  min_seats?: number;
  max_price?: number;
  sort?: SortKey;
};

export type ListingInput = {
  car_id?: number;
  price: number;
  description: string;
  status: ListingStatus;
};

export type RemoveResult = { id: number; result: "deleted" | "archived"; message: string };

function query(filters: BrowseFilters): string {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([k, v]) => {
    if (v !== undefined && v !== "" && v !== null) params.set(k, String(v));
  });
  const s = params.toString();
  return s ? `?${s}` : "";
}

export const listingsApi = {
  browse: (filters: BrowseFilters = {}) => api<Listing[]>(`/listings${query(filters)}`),
  get: (id: number) => api<ListingDetails>(`/listings/${id}`),
  suggestionProfile: () => api<SuggestionProfile>("/listings/suggestion-profile"),
  manage: () => api<ManagedListing[]>("/listings/manage"),
  carOptions: () => api<CarOption[]>("/listings/car-options"),
  create: (data: ListingInput) => api<Listing>("/listings", { method: "POST", body: JSON.stringify(data) }),
  update: (id: number, data: Omit<ListingInput, "car_id">) =>
    api<Listing>(`/listings/${id}`, { method: "PUT", body: JSON.stringify(data) }),
  setStatus: (id: number, status: ListingStatus) =>
    api<Listing>(`/listings/${id}/status?status=${status}`, { method: "PATCH" }),
  remove: (id: number) => api<RemoveResult>(`/listings/${id}`, { method: "DELETE" }),
};
