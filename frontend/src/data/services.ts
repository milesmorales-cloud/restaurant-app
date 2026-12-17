export interface ServiceItem {
  id: string;
  title: string;
  tag: string;
  description: string;
  image: string;
  href?: string;
  actionText: string;
  isComingSoon?: boolean;
  colSpan?: string;
}

export const SERVICES: ServiceItem[] = [
  {
    id: "dine-in",
    title: "Dine-In Experience",
    tag: "Courtyard & Hall",
    description:
      "Savor wood-fired dishes, fresh seafood, and gentle Indian Ocean breezes in our open-air dining courtyard.",
    image: "/images/service-dine-in.jpg",
    href: "/menu",
    actionText: "View Dining Menu",
    colSpan: "lg:col-span-2",
  },
  {
    id: "reservations",
    title: "Table Reservations",
    tag: "Instant Confirmation",
    description:
      "Reserve your intimate dinner, celebration, or business gathering with real-time seating availability.",
    image: "/images/service-reserve.jpg",
    href: "/reserve",
    actionText: "Book a Table",
    colSpan: "lg:col-span-2",
  },
  {
    id: "takeaway",
    title: "Takeaway & Pickup",
    tag: "Curated Box Service",
    description:
      "Order ahead for prompt counter pickup. Packed in insulated containers to preserve temperature and texture.",
    image: "/images/service-takeaway.jpg",
    href: "/menu",
    actionText: "Order for Pickup",
    colSpan: "lg:col-span-2",
  },
  {
    id: "delivery",
    title: "Peninsula Delivery",
    tag: "Msasani & Masaki",
    description:
      "Enjoy our full Mediterranean menu delivered swiftly and securely to your residence or workplace.",
    image: "/images/service-delivery.jpg",
    href: "/menu",
    actionText: "Order Delivery",
    colSpan: "lg:col-span-3",
  },
  {
    id: "hotel",
    title: "Boutique Coastal Stays",
    tag: "Coming Late 2026",
    description:
      "Private seaside guest suites overlooking the peninsula bay. Overnight hospitality, room service, and sunrise breakfasts.",
    image: "/images/service-hotel.jpg",
    actionText: "Preview Coming Soon",
    isComingSoon: true,
    colSpan: "lg:col-span-3",
  },
];