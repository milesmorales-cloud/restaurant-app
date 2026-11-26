"use client";

import { formatPrice } from "@/lib/api";
import type { MenuItem } from "@/types/api";

interface DishCardProps {
  item: MenuItem;
  categorySlug: string;
}

const DIETARY_LABELS: Record<string, string> = {
  vegan: "Vegan",
  vegetarian: "Vegetarian",
  "gluten-free": "Gluten-Free",
  "dairy-free": "Dairy-Free",
  seafood: "Seafood",
};

const DIETARY_COLORS: Record<string, string> = {
  vegan: "bg-emerald-100 text-emerald-800",
  vegetarian: "bg-green-100 text-green-800",
  "gluten-free": "bg-amber-100 text-amber-800",
  "dairy-free": "bg-blue-100 text-blue-800",
  seafood: "bg-sky-100 text-sky-800",
};

const CATEGORY_IMAGES: Record<string, string> = {
  starters: "https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?w=400&h=300&fit=crop&crop=center",
  mains: "https://images.unsplash.com/photo-1544025162-d76694265947?w=400&h=300&fit=crop&crop=center",
  drinks: "https://images.unsplash.com/photo-1551024506-0bccd828d307?w=400&h=300&fit=crop&crop=center",
  desserts: "https://images.unsplash.com/photo-1571877227200-a0d98ea607e9?w=400&h=300&fit=crop&crop=center",
};

export function DishCard({ item, categorySlug }: DishCardProps) {
  const imageUrl = CATEGORY_IMAGES[categorySlug] || CATEGORY_IMAGES.starters;

  return (
    <article className="group bg-surface-elevated border border-border rounded-xl overflow-hidden transition-shadow hover:shadow-md">
      <div className="aspect-[4/3] relative overflow-hidden">
        <img
          src={imageUrl}
          alt=""
          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
          loading="lazy"
        />
        {!item.is_available && (
          <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
            <span className="px-3 py-1 bg-unavailable text-white text-xs font-medium rounded-full">
              Unavailable
            </span>
          </div>
        )}
      </div>
      <div className="p-5">
        <div className="flex items-start justify-between gap-4 mb-3">
          <h3 className="font-display text-lg font-medium text-ink flex-1 pr-4">
            {item.name}
          </h3>
          <span className="font-display tabular-nums text-lg font-medium text-accent whitespace-nowrap">
            {formatPrice(item.price_cents, item.currency)}
          </span>
        </div>
        {item.dietary_tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5" aria-label="Dietary tags">
            {item.dietary_tags.map(tag => (
              <span
                key={tag}
                className={`px-2 py-0.5 text-xs font-medium rounded-full ${DIETARY_COLORS[tag] || "bg-stone-100 text-stone-800"}`}
              >
                {DIETARY_LABELS[tag] || tag}
              </span>
            ))}
          </div>
        )}
      </div>
    </article>
  );
}