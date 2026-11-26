const API_BASE = process.env.NEXT_PUBLIC_API_URL;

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