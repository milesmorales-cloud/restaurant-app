"use client";

import { formatPrice, resolveImageUrl } from "@/lib/api";
import type { MenuItem } from "@/types/api";
import { useCart } from "@/context/CartContext";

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
  const fallbackImageUrl = CATEGORY_IMAGES[categorySlug] || CATEGORY_IMAGES.starters;
  // Use item.image_url if available (resolved via API), otherwise fallback to category image
  const imageUrl = resolveImageUrl(item.image_url) ?? fallbackImageUrl;

  const { items, addItem, updateQuantity, removeItem } = useCart();

  const cartItem = items.find((i) => i.menu_item_id === item.id);
  const quantity = cartItem?.quantity || 0;
  const isInCart = quantity > 0;
  const isUnavailable = !item.is_available;

  const handleAdd = () => {
    if (isUnavailable) return;
    addItem({
      menu_item_id: item.id,
      name: item.name,
      price_cents: item.price_cents,
      currency: item.currency,
      dietary_tags: item.dietary_tags,
      image_url: item.image_url,
    });
  };

  const handleIncrement = () => {
    updateQuantity(item.id, quantity + 1);
  };

  const handleDecrement = () => {
    if (quantity <= 1) {
      removeItem(item.id);
    } else {
      updateQuantity(item.id, quantity - 1);
    }
  };

  return (
    <article className={`group bg-surface-elevated border border-border rounded-xl overflow-hidden transition-shadow hover:shadow-md ${isUnavailable ? "opacity-60" : ""}`}>
      <div className="aspect-[4/3] relative overflow-hidden">
        <img
          src={imageUrl}
          alt=""
          className={`w-full h-full object-cover transition-transform duration-500 group-hover:scale-105 ${isUnavailable ? "opacity-50 grayscale" : ""}`}
          loading="lazy"
        />
        {isInCart && !isUnavailable && (
          <div className="absolute bottom-3 right-3 bg-white/90 backdrop-blur-sm rounded-full px-4 py-1.5 shadow-md flex items-center gap-3">
            <button
              onClick={handleDecrement}
              className="w-7 h-7 rounded-full border border-border flex items-center justify-center hover:bg-stone-100 transition-colors text-ink active:scale-[0.95] transition-transform duration-100"
              aria-label={`Decrease quantity of ${item.name}`}
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M20 12H4" />
              </svg>
            </button>
            <span className="font-display tabular-nums font-medium text-ink w-8 text-center">{quantity}</span>
            <button
              onClick={handleIncrement}
              className="w-7 h-7 rounded-full border border-border flex items-center justify-center hover:bg-stone-100 transition-colors text-ink active:scale-[0.95] transition-transform duration-100"
              aria-label={`Increase quantity of ${item.name}`}
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
              </svg>
            </button>
          </div>
        )}
      </div>
      <div className="p-5">
        <div className="flex items-start justify-between gap-4 mb-3">
          <h3 className={`font-display text-lg font-medium flex-1 pr-4 ${isUnavailable ? "text-ink-muted" : "text-ink"}`}>
            {item.name}
          </h3>
          <span className={`font-display tabular-nums text-lg font-medium whitespace-nowrap ${isUnavailable ? "text-ink-muted" : "text-accent"}`}>
            {formatPrice(item.price_cents, item.currency)}
          </span>
        </div>
        {item.dietary_tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mb-4" aria-label="Dietary tags">
            {item.dietary_tags.map((tag) => (
              <span
                key={tag}
                className={`px-2 py-0.5 text-xs font-medium rounded-full ${DIETARY_COLORS[tag] || "bg-stone-100 text-stone-800"} ${isUnavailable ? "opacity-50" : ""}`}
              >
                {DIETARY_LABELS[tag] || tag}
              </span>
            ))}
          </div>
        )}
        <div className="pt-2">
          {isInCart ? (
            <div className="flex items-center gap-3">
              <button
                onClick={handleDecrement}
                disabled={isUnavailable}
                className="flex-1 h-10 rounded-lg border border-border flex items-center justify-center hover:bg-stone-100 disabled:opacity-50 transition-colors text-ink font-medium active:scale-[0.95] transition-transform duration-100"
                aria-label={`Remove ${item.name} from order`}
              >
                <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M20 12H4" />
                </svg>
                Remove
              </button>
              <button
                onClick={handleIncrement}
                disabled={isUnavailable}
                className="flex-1 h-10 rounded-lg border border-accent bg-accent text-white flex items-center justify-center hover:bg-accent-hover disabled:opacity-50 transition-colors font-medium active:scale-[0.95] transition-transform duration-100"
                aria-label={`Add another ${item.name}`}
              >
                Add Another
                <svg className="w-4 h-4 ml-1" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                </svg>
              </button>
            </div>
          ) : (
            <button
              onClick={handleAdd}
              disabled={isUnavailable}
              className={`w-full h-10 rounded-lg font-medium transition-colors ${isUnavailable
                ? "bg-stone-200 text-stone-500 cursor-not-allowed"
                : "bg-accent text-white hover:bg-accent-hover active:scale-[0.98] transition-transform duration-100"}`}
              aria-label={isUnavailable ? `${item.name} is unavailable` : `Add ${item.name} to order`}
            >
              {isUnavailable ? "Unavailable" : "Add to Order"}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}