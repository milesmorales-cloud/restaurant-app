export interface Category {
  id: number;
  name: string;
  slug: string;
  display_order: number;
  is_active: boolean;
  items: MenuItem[];
}

export interface MenuItem {
  id: number;
  name: string;
  price_cents: number;
  currency: string;
  dietary_tags: string[];
  is_available: boolean;
  image_url?: string | null;
}

export interface Menu {
  menu: Category[];
}

export interface AvailableSlot {
  start: string;
  end: string;
  table_id: number;
  table_number: string;
}

export interface Reservation {
  id: number;
  table_id: number;
  table_number: string;
  customer_name: string;
  customer_phone: string;
  customer_email?: string;
  party_size: number;
  reservation_start: string;
  reservation_end: string;
  status: string;
  special_requests?: string;
  decline_reason?: string | null;
  suggested_slots?: AvailableSlot[];
  access_token?: string;
  created_at: string;
}

export interface DeclineReservationRequest {
  reason?: string;
}

// Order Types
export type OrderType = "pickup" | "delivery" | "reservation_preorder";

export interface OrderItemIn {
  menu_item_id: number;
  quantity: number;
}

export interface OrderCreate {
  order_type: OrderType;
  customer_name: string;
  customer_phone: string;
  customer_email?: string;
  delivery_address?: string;
  reservation_id?: number;
  items: OrderItemIn[];
  notes?: string;
}

export interface OrderItemOut {
  id: number;
  menu_item_id: number;
  quantity: number;
  unit_price_cents: number;
  line_total_cents: number;
}

export interface OrderOut {
  id: number;
  order_type: OrderType;
  status: string;
  customer_name: string;
  customer_phone: string;
  customer_email?: string;
  delivery_address?: string;
  reservation_id?: number;
  total_cents: number;
  currency: string;
  notes?: string;
  estimated_minutes?: number | null;
  confirmed_at?: string | null;
  void_reason?: string | null;
  created_at: string;
  items: OrderItemOut[];
  feedback?: OrderFeedbackOut | null;
  access_token?: string;
}

export interface OrderFeedbackOut {
  id: number;
  order_id: number;
  rating: number;
  comment: string;
  acknowledged_by_id?: number | null;
  acknowledged_at?: string | null;
  created_at: string;
}

// Cart Types
export interface CartItem {
  menu_item_id: number;
  name: string;
  price_cents: number;
  currency: string;
  quantity: number;
  image_url?: string | null;
  dietary_tags?: string[];
}

export interface CartState {
  items: CartItem[];
  reservationId?: number;
}

// Staff & Counter Types
export interface StaffAuth {
  token: string;
  role: "admin" | "counterman" | string;
  username: string;
}

export interface CounterOrderItem {
  id: number;
  menu_item_id: number;
  item_name?: string | null;
  quantity: number;
  unit_price_cents: number;
  line_total_cents: number;
}

export interface CounterOrder {
  id: number;
  order_type: "pickup" | "delivery" | "reservation_preorder";
  status: "pending" | "confirmed" | "preparing" | "ready" | "completed" | "cancelled";
  customer_name: string;
  customer_phone: string;
  customer_email?: string | null;
  delivery_address?: string | null;
  reservation_id?: number | null;
  total_cents: number;
  currency: string;
  notes?: string | null;
  estimated_minutes?: number | null;
  confirmed_by_id?: number | null;
  confirmed_at?: string | null;
  void_reason?: string | null;
  created_at: string;
  receipt_number?: string | null;
  items: CounterOrderItem[];
}

export interface CounterReservation {
  id: number;
  table_id: number;
  table_number: string;
  customer_name: string;
  customer_phone: string;
  customer_email?: string | null;
  party_size: number;
  reservation_start: string;
  reservation_end: string;
  status: string;
  special_requests?: string | null;
  decline_reason?: string | null;
  suggested_slots?: AvailableSlot[];
  preorders?: CounterOrder[];
}

// Admin & Financial Dashboard Types
export interface AdminCategory {
  id: number;
  name: string;
  slug: string;
  display_order: number;
  is_active: boolean;
}

export interface AdminCategoryCreate {
  name: string;
  slug?: string;
  display_order?: number;
  is_active?: boolean;
}

export interface AdminCategoryUpdate {
  name?: string;
  slug?: string;
  display_order?: number;
  is_active?: boolean;
}

export interface AdminMenuItem {
  id: number;
  category_id: number;
  category_name?: string | null;
  name: string;
  description?: string | null;
  price_cents: number;
  cost_cents: number;
  currency: string;
  dietary_tags: string[];
  image_url?: string | null;
  is_available: boolean;
  created_at?: string;
}

export interface AdminMenuItemCreate {
  category_id: number;
  name: string;
  description?: string;
  price_cents: number;
  cost_cents?: number;
  currency?: string;
  dietary_tags?: string[];
  image_url?: string;
  is_available?: boolean;
}

export interface AdminMenuItemUpdate {
  category_id?: number;
  name?: string;
  description?: string;
  price_cents?: number;
  cost_cents?: number;
  currency?: string;
  dietary_tags?: string[];
  image_url?: string;
  is_available?: boolean;
}

export interface FinanceSummary {
  date: string;
  gross_revenue_cents: number;
  cogs_cents: number;
  gross_profit_cents: number;
  expenses_cents: number;
  net_profit_cents: number;
  receipt_count: number;
  voided_count: number;
  voided_amount_cents: number;
}

export interface DailyExpenseItem {
  id: number;
  expense_date: string;
  category: string;
  description?: string | null;
  amount_cents: number;
  recorded_by_id: number;
  recorded_by_username?: string | null;
  created_at: string;
}

export interface DailyExpenseCreate {
  category: string;
  amount_cents: number;
  description?: string;
  expense_date?: string;
}

export interface AdminReceipt {
  id: number;
  receipt_number: string;
  order_id: number;
  order_status: string;
  confirmed_by_id: number;
  confirmed_by_username: string;
  total_cents: number;
  total_cost_cents: number;
  void_reason?: string | null;
  issued_at: string;
}

export interface AdminAuditLog {
  id: number;
  actor_id: number;
  actor_username: string;
  action: string;
  entity_type: string;
  entity_id: number;
  details?: string | null;
  created_at: string;
}

export interface ImageUploadResponse {
  url: string;
  filename: string;
}

export interface CounterMenuItemOut {
  id: number;
  category_id: number;
  category_name: string;
  name: string;
  price_cents: number;
  currency: string;
  is_available: boolean;
}

export interface CounterMenuItemsOut {
  items: CounterMenuItemOut[];
}

export interface ToggleAvailabilityRequest {
  is_available: boolean;
}


export interface CounterFeedbackOut {
  id: number;
  order_id: number;
  customer_name: string;
  order_type: string;
  item_names: string[];
  rating: number;
  comment: string;
  acknowledged_at?: string | null;
  acknowledged_by?: string | null;
}

// ==========================================
// Multi-currency display (customer-facing only)
// TZS (price_cents) remains the single source of truth.
// ==========================================

export type SupportedCurrency = "TZS" | "USD" | "EUR" | "GBP" | "KES" | "ZAR";

export const SUPPORTED_CURRENCIES: SupportedCurrency[] = [
  "TZS",
  "USD",
  "EUR",
  "GBP",
  "KES",
  "ZAR",
];

export interface CurrencyRatesResponse {
  base: string;
  rates: Record<string, number>;
  updated_at: string;
  source: string;
  is_fallback: boolean;
}

export interface CurrencyContextValue {
  currency: SupportedCurrency;
  setCurrency: (code: SupportedCurrency) => void;
  supportedCurrencies: SupportedCurrency[];
  formatPrice: (cents: number) => string;
  isForeign: boolean;
  rates: Record<string, number>;
  isLoading: boolean;
}
