import { CounterOrder, CounterReservation } from "@/types/api";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";


export const formatPrice = (cents: number, currency: string) => {
  return new Intl.NumberFormat("en-TZ", {
    style: "currency",
    currency: currency,
  }).format(cents / 100);
};

export const formatEatTime = (isoString: string) => {
  return new Date(isoString).toLocaleTimeString("en-TZ", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Dar_es_Salaam",
  });
};

export async function fetchMenu() {
  try {
    const res = await fetch(`${API_BASE}/api/menu/`);
    if (!res.ok) throw new Error("Failed to fetch menu");
    const data = await res.json();
    return data;
  } catch (error) {
    console.error("Menu fetch error:", error);
    return { menu: [] };
  }
}

export async function fetchAvailability(date: string, partySize: number) {
  try {
    const res = await fetch(`${API_BASE}/api/reservations/availability?date=${date}&party_size=${partySize}`);
    if (!res.ok) return { slots: [] };
    return res.json();
  } catch (error) {
    console.error("Availability fetch error:", error);
    return { slots: [] };
  }
}

export async function createReservation(data: {
  table_id: number;
  customer_name: string;
  customer_phone: string;
  party_size: number;
  reservation_start: string;
  reservation_end: string;
}) {
  const res = await fetch(`${API_BASE}/api/reservations/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw await res.json();
  return res.json();
}

export async function cancelReservation(id: number) {
  const res = await fetch(`${API_BASE}/api/reservations/${id}/cancel`, {
    method: "PATCH",
  });
  if (!res.ok) throw await res.json();
  return res.json();
}

// Order API
export async function createOrder(data: {
  order_type: string;
  customer_name: string;
  customer_phone: string;
  customer_email?: string;
  delivery_address?: string;
  reservation_id?: number;
  items: { menu_item_id: number; quantity: number }[];
  notes?: string;
}) {
  const res = await fetch(`${API_BASE}/api/orders/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const error = await res.json();
    throw new Error(error.detail || "Failed to create order");
  }
  return res.json();
}

export async function fetchOrder(orderId: number) {
  const res = await fetch(`${API_BASE}/api/orders/${orderId}`);
  if (!res.ok) {
    if (res.status === 404) return null;
    throw new Error("Failed to fetch order");
  }
  return res.json();
}

export async function cancelOrder(orderId: number) {
  const res = await fetch(`${API_BASE}/api/orders/${orderId}/cancel`, {
    method: "PATCH",
  });
  if (!res.ok) {
    const error = await res.json();
    throw new Error(error.detail || "Failed to cancel order");
  }
  return res.json();
}

// Staff Authentication & Counter API
export interface StaffAuthData {
  token: string;
  role: string;
  username: string;
}

export function getStaffAuth(): StaffAuthData | null {
  if (typeof window === "undefined") return null;
  const token = localStorage.getItem("staff_token");
  const role = localStorage.getItem("staff_role");
  const username = localStorage.getItem("staff_username");
  if (!token || !role) return null;
  return { token, role, username: username || "" };
}

export function setStaffAuth(data: StaffAuthData): void {
  if (typeof window === "undefined") return;
  localStorage.setItem("staff_token", data.token);
  localStorage.setItem("staff_role", data.role);
  localStorage.setItem("staff_username", data.username);
}

export function clearStaffAuth(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem("staff_token");
  localStorage.removeItem("staff_role");
  localStorage.removeItem("staff_username");
}

export async function loginStaff(credentials: { username: string; password: string }): Promise<StaffAuthData> {
  const res = await fetch(`${API_BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(credentials),
  });
  if (!res.ok) {
    const error = await res.json().catch(() => ({ detail: "Login failed" }));
    throw new Error(error.detail || "Authentication failed");
  }
  const data = await res.json();
  const authData: StaffAuthData = {
    token: data.access_token,
    role: data.role,
    username: data.username,
  };
  setStaffAuth(authData);
  return authData;
}

function getAuthHeader(): Record<string, string> {
  const auth = getStaffAuth();
  if (!auth?.token) {
    throw new Error("Staff unauthenticated");
  }
  return {
    Authorization: `Bearer ${auth.token}`,
    "Content-Type": "application/json",
  };
}

export async function fetchCounterOrders(status?: string): Promise<CounterOrder[]> {
  const url = new URL(`${API_BASE}/api/counter/orders`);
  if (status) {
    url.searchParams.set("status", status);
  }
  const res = await fetch(url.toString(), {
    headers: getAuthHeader(),
  });
  if (!res.ok) {
    if (res.status === 401) {
      clearStaffAuth();
      throw new Error("Session expired. Please log in again.");
    }
    const err = await res.json().catch(() => ({ detail: "Failed to fetch orders" }));
    throw new Error(err.detail || "Failed to fetch orders");
  }
  const data = await res.json();
  return data.orders || [];
}

export async function confirmCounterOrder(orderId: number, estimatedMinutes: number): Promise<CounterOrder> {
  const res = await fetch(`${API_BASE}/api/counter/orders/${orderId}/confirm`, {
    method: "POST",
    headers: getAuthHeader(),
    body: JSON.stringify({ estimated_minutes: estimatedMinutes }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Failed to confirm order" }));
    throw new Error(err.detail || "Failed to confirm order");
  }
  return res.json();
}

export async function updateCounterOrderStatus(
  orderId: number,
  status: "preparing" | "ready" | "completed"
): Promise<CounterOrder> {
  const res = await fetch(`${API_BASE}/api/counter/orders/${orderId}/status`, {
    method: "PATCH",
    headers: getAuthHeader(),
    body: JSON.stringify({ status }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Failed to update status" }));
    throw new Error(err.detail || "Failed to update status");
  }
  return res.json();
}

export async function voidCounterOrder(orderId: number, reason: string): Promise<CounterOrder> {
  const res = await fetch(`${API_BASE}/api/counter/orders/${orderId}/void`, {
    method: "POST",
    headers: getAuthHeader(),
    body: JSON.stringify({ reason }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Failed to void order" }));
    throw new Error(err.detail || "Failed to void order");
  }
  return res.json();
}

export async function fetchCounterReservations(date?: string): Promise<CounterReservation[]> {
  const url = new URL(`${API_BASE}/api/counter/reservations`);
  if (date) {
    url.searchParams.set("date", date);
  }
  const res = await fetch(url.toString(), {
    headers: getAuthHeader(),
  });
  if (!res.ok) {
    if (res.status === 401) {
      clearStaffAuth();
      throw new Error("Session expired. Please log in again.");
    }
    const err = await res.json().catch(() => ({ detail: "Failed to fetch reservations" }));
    throw new Error(err.detail || "Failed to fetch reservations");
  }
  return res.json();
}
