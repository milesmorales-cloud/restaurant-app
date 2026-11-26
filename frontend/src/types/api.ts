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
  created_at: string;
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
  created_at: string;
  items: OrderItemOut[];
}

// Cart Types
export interface CartItem {
  menu_item_id: number;
  name: string;
  price_cents: number;
  currency: string;
  quantity: number;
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
  preorders?: CounterOrder[];
}
