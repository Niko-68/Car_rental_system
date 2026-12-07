
import { API_URL, getToken } from "../auth";

export async function orderRequest<T>(
    path: string,
    options: RequestInit = {}
): Promise<T> {
    const token = getToken();

    const headers = new Headers(options.headers);
    headers.set("Content-Type", "application/json");

    if (token) {
        headers.set("Authorization", `Bearer ${token}`);
    }

    const response = await fetch(`${API_URL}${path}`, {
        ...options,
        headers,
    });

    if (!response.ok) {
        const error = await response.json().catch(() => null);

        throw new Error(
            typeof error?.detail === "string"
                ? error.detail
                : `Request failed (${response.status})`
        );
    }

    return response.json() as Promise<T>;
}


export type Listing = {
    id: number;
    price: string | number;
    description: string | null;
    status: string;
    car: {
        id: number;
        brand: string;
        model: string;
        year: number;
        plate: string;
        status: string;
    };
};

export type Payment = {
    id: number;
    status: string;
    amount: string | number;
    method: string;
    currency: string;
};

export type Order = {
    id: number;
    customer_id: number;
    listing_id: number;
    start_date: string;
    end_date: string;
    status: string;
    total_price: string | number;
    pickup_location: string | null;
    return_location: string | null;
    cancellation_reason: string | null;
    notes: string | null;
    listing: Listing;
    payments: Payment[];
    customer: {
        user: {
            name: string;
            last_name: string;
            email: string;
        };
    };
};

export type OrderDetails = {
    start_date: string;
    end_date: string;
    pickup_location: string;
    return_location: string;
    notes: string;
};

export type CreateOrderData = OrderDetails & {
    listing_id: number;
};

export const ordersApi = {
    getPaymentPreview: (id: number) =>
        orderRequest<{
            reservation_id: number;
            amount: string;
            currency: string;
        }>(`/reservations/${id}/payment-preview`),
    getListings: () =>
        orderRequest<Listing[]>("/listings"),

    getOrders: () =>
        orderRequest<Order[]>("/reservations"),

    getOrder: (id: number) =>
        orderRequest<Order>(`/reservations/${id}`),

    createOrder: (data: CreateOrderData) =>
        orderRequest<Order>("/reservations", {
            method: "POST",
            body: JSON.stringify(data),
        }),

    updateOrder: (id: number, data: OrderDetails) =>
        orderRequest<Order>(`/reservations/${id}`, {
            method: "PUT",
            body: JSON.stringify(data),
        }),

    cancelOrder: (id: number, reason: string) =>
        orderRequest<Order>(`/reservations/${id}/cancel`, {
            method: "POST",
            body: JSON.stringify({ reason }),
        }),

    approveOrder: (id: number) =>
        orderRequest<Order>(`/reservations/${id}/approve`, {
            method: "POST",
        }),

    processPayment: (
        id: number,
        method: string,
        scenario: string = "approved"
        ) =>
        orderRequest<Order>(`/reservations/${id}/pay`, {
            method: "POST",
            body: JSON.stringify({
                method,
                provider: "simulated",
                scenario,
            }),
        }),
};
