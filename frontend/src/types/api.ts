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