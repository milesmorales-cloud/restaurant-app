import {
  CounterOrder,
  CounterReservation,
  FinanceSummary,
  DailyExpenseItem,
  DailyExpenseCreate,
  AdminReceipt,
  AdminAuditLog,
  AdminCategory,
  AdminCategoryCreate,
  AdminCategoryUpdate,
  AdminMenuItem,
  AdminMenuItemCreate,
  AdminMenuItemUpdate,
  ImageUploadResponse,
  CounterMenuItemOut,
  ToggleAvailabilityRequest,
  OrderFeedbackOut,
  CounterFeedbackOut,
  CurrencyRatesResponse,
  Reservation,
  DeclineReservationRequest,
} from "@/types/api";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

export const formatPrice = (cents: number, currency: string = "TZS") => {
  return new Intl.NumberFormat("en-TZ", {
    style: "currency",
    currency: currency,
  }).format(cents / 100);
};

export async function fetchCurrencyRates(): Promise<CurrencyRatesResponse> {
  const res = await fetch(`${API_BASE}/api/currency/rates`);
  if (!res.ok) throw new Error(`Failed to fetch currency rates (HTTP ${res.status})`);
  return res.json();
}

export const formatEatTime = (isoString: string) => {
  return new Date(isoString).toLocaleTimeString("en-TZ", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Dar_es_Salaam",
  });
};

export async function fetchMenu() {
  const res = await fetch(`${API_BASE}/api/menu/`);
  if (!res.ok) throw new Error(`Failed to fetch menu (HTTP ${res.status})`);
  return res.json();
}

export async function fetchAvailability(date: string, partySize: number) {
  const res = await fetch(`${API_BASE}/api/reservations/availability?date=${date}&party_size=${partySize}`);
  if (!res.ok) throw new Error(`Failed to fetch availability (HTTP ${res.status})`);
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

export async function cancelReservation(id: number, token: string) {
  const res = await fetch(`${API_BASE}/api/reservations/${id}/cancel`, {
    method: "PATCH",
    headers: { "X-Access-Token": token },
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

export async function fetchOrder(orderId: number, token: string) {
  const res = await fetch(`${API_BASE}/api/orders/${orderId}`, {
    headers: { "X-Access-Token": token },
  });
  if (!res.ok) {
    if (res.status === 404) return null;
    throw new Error("Failed to fetch order");
  }
  return res.json();
}

export async function cancelOrder(orderId: number, token: string) {
  const res = await fetch(`${API_BASE}/api/orders/${orderId}/cancel`, {
    method: "PATCH",
    headers: { "X-Access-Token": token },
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

type StaffRole = "admin" | "counterman";

function getStorageKeys(role: StaffRole) {
  return {
    token: `staff_auth_${role}_token`,
    role: `staff_auth_${role}_role`,
    username: `staff_auth_${role}_username`,
  };
}

export function getStaffAuth(role?: StaffRole): StaffAuthData | null {
  if (typeof window === "undefined") return null;
  
  if (role) {
    const keys = getStorageKeys(role);
    const token = localStorage.getItem(keys.token);
    const storedRole = localStorage.getItem(keys.role);
    const username = localStorage.getItem(keys.username);
    if (!token || !storedRole) return null;
    return { token, role: storedRole, username: username || "" };
  }
  
  // Fallback: check both roles (for backward compatibility)
  const adminAuth = getStaffAuth("admin");
  if (adminAuth) return adminAuth;
  const counterAuth = getStaffAuth("counterman");
  return counterAuth;
}

export function setStaffAuth(data: StaffAuthData): void {
  if (typeof window === "undefined") return;
  const role = data.role as StaffRole;
  const keys = getStorageKeys(role);
  localStorage.setItem(keys.token, data.token);
  localStorage.setItem(keys.role, data.role);
  localStorage.setItem(keys.username, data.username);
}

export function clearStaffAuth(role?: StaffRole): void {
  if (typeof window === "undefined") return;
  
  if (role) {
    const keys = getStorageKeys(role);
    localStorage.removeItem(keys.token);
    localStorage.removeItem(keys.role);
    localStorage.removeItem(keys.username);
    return;
  }
  
  // Clear both if no role specified (for backward compatibility)
  clearStaffAuth("admin");
  clearStaffAuth("counterman");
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

export async function logoutStaff(role: StaffRole): Promise<void> {
  const token = getStaffAuth(role)?.token;
  if (token) {
    try {
      await fetch(`${API_BASE}/api/auth/logout`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(5000),
      });
    } catch {
      // Server unreachable; still sign out on this device.
    }
  }
  clearStaffAuth(role);
}

function getAuthHeader(role?: StaffRole): Record<string, string> {
  const auth = getStaffAuth(role);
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
    headers: getAuthHeader("counterman"),
  });
  if (!res.ok) {
    if (res.status === 401) {
      clearStaffAuth("counterman");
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
    headers: getAuthHeader("counterman"),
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
    headers: getAuthHeader("counterman"),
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
    headers: getAuthHeader("counterman"),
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
    headers: getAuthHeader("counterman"),
  });
  if (!res.ok) {
    if (res.status === 401) {
      clearStaffAuth("counterman");
      throw new Error("Session expired. Please log in again.");
    }
    const err = await res.json().catch(() => ({ detail: "Failed to fetch reservations" }));
    throw new Error(err.detail || "Failed to fetch reservations");
  }
  return res.json();
}

// ==========================================
// Public Reservation API
// ==========================================

export async function fetchReservation(id: number, token: string): Promise<Reservation | null> {
  const res = await fetch(`${API_BASE}/api/reservations/${id}`, {
    headers: { "X-Access-Token": token },
  });
  if (!res.ok) {
    if (res.status === 404) return null;
    throw new Error("Failed to fetch reservation");
  }
  return res.json();
}

// ==========================================
// Counter Reservation Approval API
// ==========================================

export async function approveReservation(id: number): Promise<Reservation> {
  const res = await fetch(`${API_BASE}/api/counter/reservations/${id}/approve`, {
    method: "POST",
    headers: getAuthHeader("counterman"),
  });
  if (!res.ok) {
    if (res.status === 401) {
      clearStaffAuth("counterman");
      throw new Error("Session expired. Please log in again.");
    }
    const err = await res.json().catch(() => ({ detail: "Failed to approve reservation" }));
    throw new Error(err.detail || "Failed to approve reservation");
  }
  return res.json();
}

export async function declineReservation(id: number, reason?: string): Promise<Reservation> {
  const res = await fetch(`${API_BASE}/api/counter/reservations/${id}/decline`, {
    method: "POST",
    headers: getAuthHeader("counterman"),
    body: JSON.stringify({ reason } as DeclineReservationRequest),
  });
  if (!res.ok) {
    if (res.status === 401) {
      clearStaffAuth("counterman");
      throw new Error("Session expired. Please log in again.");
    }
    const err = await res.json().catch(() => ({ detail: "Failed to decline reservation" }));
    throw new Error(err.detail || "Failed to decline reservation");
  }
  return res.json();
}

// ==========================================
// Admin Controller API
// ==========================================

export async function fetchAdminFinanceSummary(date?: string): Promise<FinanceSummary> {
  const url = new URL(`${API_BASE}/api/admin/finance/summary`);
  if (date) url.searchParams.set("date", date);
  const res = await fetch(url.toString(), { headers: getAuthHeader("admin") });
  if (!res.ok) {
    if (res.status === 401) {
      clearStaffAuth("admin");
      throw new Error("Session expired. Please log in again.");
    }
    const err = await res.json().catch(() => ({ detail: "Failed to fetch finance summary" }));
    throw new Error(err.detail || "Failed to fetch finance summary");
  }
  return res.json();
}

export async function fetchAdminExpenses(date?: string): Promise<DailyExpenseItem[]> {
  const url = new URL(`${API_BASE}/api/admin/expenses`);
  if (date) url.searchParams.set("date", date);
  const res = await fetch(url.toString(), { headers: getAuthHeader("admin") });
  if (!res.ok) {
    if (res.status === 401) {
      clearStaffAuth("admin");
      throw new Error("Session expired. Please log in again.");
    }
    const err = await res.json().catch(() => ({ detail: "Failed to fetch expenses" }));
    throw new Error(err.detail || "Failed to fetch expenses");
  }
  return res.json();
}

export async function createAdminExpense(data: DailyExpenseCreate): Promise<DailyExpenseItem> {
  const res = await fetch(`${API_BASE}/api/admin/expenses`, {
    method: "POST",
    headers: getAuthHeader("admin"),
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Failed to create expense" }));
    throw new Error(err.detail || "Failed to create expense");
  }
  return res.json();
}

export async function deleteAdminExpense(id: number): Promise<{ message: string; id: number }> {
  const res = await fetch(`${API_BASE}/api/admin/expenses/${id}`, {
    method: "DELETE",
    headers: getAuthHeader("admin"),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Failed to delete expense" }));
    throw new Error(err.detail || "Failed to delete expense");
  }
  return res.json();
}

export async function fetchAdminReceipts(date?: string): Promise<AdminReceipt[]> {
  const url = new URL(`${API_BASE}/api/admin/receipts`);
  if (date) url.searchParams.set("date", date);
  const res = await fetch(url.toString(), { headers: getAuthHeader("admin") });
  if (!res.ok) {
    if (res.status === 401) {
      clearStaffAuth("admin");
      throw new Error("Session expired. Please log in again.");
    }
    const err = await res.json().catch(() => ({ detail: "Failed to fetch receipts" }));
    throw new Error(err.detail || "Failed to fetch receipts");
  }
  return res.json();
}

export async function fetchAdminAuditLogs(limit: number = 50): Promise<AdminAuditLog[]> {
  const url = new URL(`${API_BASE}/api/admin/audit-logs`);
  url.searchParams.set("limit", limit.toString());
  const res = await fetch(url.toString(), { headers: getAuthHeader("admin") });
  if (!res.ok) {
    if (res.status === 401) {
      clearStaffAuth("admin");
      throw new Error("Session expired. Please log in again.");
    }
    const err = await res.json().catch(() => ({ detail: "Failed to fetch audit logs" }));
    throw new Error(err.detail || "Failed to fetch audit logs");
  }
  return res.json();
}

export async function fetchAdminCategories(): Promise<AdminCategory[]> {
  const res = await fetch(`${API_BASE}/api/admin/categories`, { headers: getAuthHeader("admin") });
  if (!res.ok) {
    if (res.status === 401) {
      clearStaffAuth("admin");
      throw new Error("Session expired. Please log in again.");
    }
    const err = await res.json().catch(() => ({ detail: "Failed to fetch categories" }));
    throw new Error(err.detail || "Failed to fetch categories");
  }
  return res.json();
}

export async function createAdminCategory(data: AdminCategoryCreate): Promise<AdminCategory> {
  const res = await fetch(`${API_BASE}/api/admin/categories`, {
    method: "POST",
    headers: getAuthHeader("admin"),
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Failed to create category" }));
    throw new Error(err.detail || "Failed to create category");
  }
  return res.json();
}

export async function updateAdminCategory(id: number, data: AdminCategoryUpdate): Promise<AdminCategory> {
  const res = await fetch(`${API_BASE}/api/admin/categories/${id}`, {
    method: "PATCH",
    headers: getAuthHeader("admin"),
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Failed to update category" }));
    throw new Error(err.detail || "Failed to update category");
  }
  return res.json();
}

export async function fetchAdminMenuItems(): Promise<AdminMenuItem[]> {
  const res = await fetch(`${API_BASE}/api/admin/menu/items`, { headers: getAuthHeader("admin") });
  if (!res.ok) {
    if (res.status === 401) {
      clearStaffAuth("admin");
      throw new Error("Session expired. Please log in again.");
    }
    const err = await res.json().catch(() => ({ detail: "Failed to fetch menu items" }));
    throw new Error(err.detail || "Failed to fetch menu items");
  }
  return res.json();
}

export async function createAdminMenuItem(data: AdminMenuItemCreate): Promise<AdminMenuItem> {
  const res = await fetch(`${API_BASE}/api/admin/menu/items`, {
    method: "POST",
    headers: getAuthHeader("admin"),
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Failed to create menu item" }));
    throw new Error(err.detail || "Failed to create menu item");
  }
  return res.json();
}

export async function updateAdminMenuItem(id: number, data: AdminMenuItemUpdate): Promise<AdminMenuItem> {
  const res = await fetch(`${API_BASE}/api/admin/menu/items/${id}`, {
    method: "PATCH",
    headers: getAuthHeader("admin"),
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Failed to update menu item" }));
    throw new Error(err.detail || "Failed to update menu item");
  }
  return res.json();
}

// ==========================================
// Admin Menu Controller API (Milestone 7 Part 2)
// ==========================================

export async function uploadMenuImage(file: File): Promise<ImageUploadResponse> {
  const auth = getStaffAuth("admin");
  if (!auth?.token) throw new Error("Staff unauthenticated");

  const formData = new FormData();
  formData.append("file", file);

  const res = await fetch(`${API_BASE}/api/admin/upload-image`, {
    method: "POST",
    headers: { Authorization: `Bearer ${auth.token}` },
    body: formData,
  });
  if (!res.ok) {
    if (res.status === 401) {
      clearStaffAuth("admin");
      throw new Error("Session expired. Please log in again.");
    }
    const err = await res.json().catch(() => ({ detail: "Failed to upload image" }));
    throw new Error(err.detail || "Failed to upload image");
  }
  return res.json();
}

export async function fetchAdminMenu(): Promise<AdminMenuItem[]> {
  const res = await fetch(`${API_BASE}/api/admin/menu`, { headers: getAuthHeader("admin") });
  if (!res.ok) {
    if (res.status === 401) {
      clearStaffAuth("admin");
      throw new Error("Session expired. Please log in again.");
    }
    const err = await res.json().catch(() => ({ detail: "Failed to fetch admin menu" }));
    throw new Error(err.detail || "Failed to fetch admin menu");
  }
  return res.json();
}

export async function deleteAdminCategory(id: number): Promise<{ message: string }> {
  const res = await fetch(`${API_BASE}/api/admin/categories/${id}`, {
    method: "DELETE",
    headers: getAuthHeader("admin"),
  });
  if (!res.ok) {
    if (res.status === 401) {
      clearStaffAuth("admin");
      throw new Error("Session expired. Please log in again.");
    }
    const err = await res.json().catch(() => ({ detail: "Failed to delete category" }));
    throw new Error(err.detail || "Failed to delete category");
  }
  return res.json();
}

export async function deleteAdminMenuItem(id: number): Promise<{ message: string }> {
  const res = await fetch(`${API_BASE}/api/admin/menu/items/${id}`, {
    method: "DELETE",
    headers: getAuthHeader("admin"),
  });
  if (!res.ok) {
    if (res.status === 401) {
      clearStaffAuth("admin");
      throw new Error("Session expired. Please log in again.");
    }
    const err = await res.json().catch(() => ({ detail: "Failed to delete menu item" }));
    // For 409, the backend returns structured error with detail
    throw new Error(err.detail || "Failed to delete menu item");
  }
  return res.json();
}

// ==========================================
// Counter Menu Stock API
// ==========================================

export async function fetchCounterMenu(): Promise<CounterMenuItemOut[]> {
  const res = await fetch(`${API_BASE}/api/counter/menu`, { headers: getAuthHeader("counterman") });
  if (!res.ok) {
    if (res.status === 401) {
      clearStaffAuth("counterman");
      throw new Error("Session expired. Please log in again.");
    }
    const err = await res.json().catch(() => ({ detail: "Failed to fetch counter menu" }));
    throw new Error(err.detail || "Failed to fetch counter menu");
  }
  const data = await res.json();
  return data.items || [];
}

export async function toggleCounterItemAvailability(
  itemId: number,
  isAvailable: boolean
): Promise<CounterMenuItemOut> {
  const res = await fetch(`${API_BASE}/api/counter/menu/items/${itemId}/availability`, {
    method: "PATCH",
    headers: getAuthHeader("counterman"),
    body: JSON.stringify({ is_available: isAvailable } as ToggleAvailabilityRequest),
  });
  if (!res.ok) {
    if (res.status === 401) {
      clearStaffAuth("counterman");
      throw new Error("Session expired. Please log in again.");
    }
    const err = await res.json().catch(() => ({ detail: "Failed to toggle availability" }));
    throw new Error(err.detail || "Failed to toggle availability");
  }
  return res.json();
}

// ==========================================
// Utility
// ==========================================

export function resolveImageUrl(url?: string | null): string | null {
  if (!url) return null;
  if (url.startsWith("http://") || url.startsWith("https://")) return url;
  if (url.startsWith("/images/")) return url;
  if (url.startsWith("/uploads/")) return `${API_BASE}${url}`;
  return url;
}

export async function submitOrderFeedback(orderId: number, token: string, rating: number, comment: string): Promise<OrderFeedbackOut> {
  const res = await fetch(`${API_BASE}/api/orders/${orderId}/feedback`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Access-Token": token },
    body: JSON.stringify({ rating, comment }),
  });
  if (!res.ok) throw new Error("Failed to submit feedback");
  return res.json();
}

export async function fetchCounterFeedback(): Promise<CounterFeedbackOut[]> {
  const res = await fetch(`${API_BASE}/api/counter/feedback`, { headers: getAuthHeader("counterman") });
  if (!res.ok) throw new Error("Failed to fetch feedback");
  return res.json();
}

export async function acknowledgeFeedback(id: number): Promise<CounterFeedbackOut> {
  const res = await fetch(`${API_BASE}/api/counter/feedback/${id}/acknowledge`, {
    method: "PATCH",
    headers: getAuthHeader("counterman"),
  });
  if (!res.ok) throw new Error("Failed to acknowledge feedback");
  return res.json();
}
