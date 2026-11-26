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
