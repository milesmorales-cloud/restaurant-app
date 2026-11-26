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
  const res = await fetch(`${API_BASE}/api/menu`);
  return res.json();
}

export async function fetchAvailability(date: string, partySize: number) {
  const res = await fetch(`${API_BASE}/api/reservations/availability?date=${date}&party_size=${partySize}`);
  return res.json();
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
