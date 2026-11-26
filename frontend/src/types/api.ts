export interface Category {
  id: number;
  name: string;
  slug: string;
}

export interface MenuItem {
  id: number;
  category_id: number;
  name: string;
  description?: string;
  price_cents: number;
  currency: string;
  dietary_tags: string[];
  image_url?: string;
  is_available: boolean;
}

export interface Menu {
  categories: (Category & { items: MenuItem[] })[];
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
