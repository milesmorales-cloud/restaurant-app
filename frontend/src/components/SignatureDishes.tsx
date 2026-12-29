"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { resolveImageUrl, fetchMenu } from "@/lib/api";
import { useCurrency } from "@/context/CurrencyContext";
import type { MenuItem } from "@/types/api";

const FALLBACK_DISHES: (MenuItem & { description?: string; fallbackImage: string })[] = [
  {
    id: 1,
    name: "Grilled Fish Fillet",
    description: "Fresh coastal snapper grilled over wood embers with zesty lemon, sea salt & garden za'atar herbs.",
    price_cents: 4800000,
    currency: "TZS",
    dietary_tags: ["gluten-free", "seafood"],
    is_available: true,
    image_url: null,
    fallbackImage: "/images/coastal-snapper.jpg",
  },
  {
    id: 2,
    name: "Lamb Tagine",
    description: "Slow-cooked tender lamb with sweet apricots, toasted almonds and aromatic spices over spiced couscous.",
    price_cents: 4200000,
    currency: "TZS",
    dietary_tags: ["gluten-free"],
    is_available: true,
    image_url: null,
    fallbackImage: "/images/lamb-tagine.jpg",
  },
  {
    id: 3,
    name: "Grilled Halloumi & Mezze Platter",
    description: "Golden halloumi, roasted garlic hummus, marinated Kalamata olives, and stone-baked warm pita.",
    price_cents: 2200000,
    currency: "TZS",
    dietary_tags: ["vegetarian"],
    is_available: true,
    image_url: null,
    fallbackImage: "/images/mezze-platter.jpg",
  },
  {
    id: 4,
    name: "Tandoori Spiced Chicken",
    description: "Char-grilled free-range chicken marinated in spiced Greek yogurt and saffron, served with basmati.",
    price_cents: 3800000,
    currency: "TZS",
    dietary_tags: ["gluten-free", "dairy-free"],
    is_available: true,
    image_url: null,
    fallbackImage: "/images/tandoori-chicken.jpg",
  },
];

const DIETARY_CLASSES: Record<string, string> = {
  vegan: "bg-emerald-50 text-emerald-800 border-emerald-200/60",
  vegetarian: "bg-green-50 text-green-800 border-green-200/60",
  "gluten-free": "bg-amber-50 text-amber-800 border-amber-200/60",
  "dairy-free": "bg-blue-50 text-blue-800 border-blue-200/60",
  seafood: "bg-cyan-50 text-cyan-800 border-cyan-200/60",
};

interface SignatureDishesProps {
  initialDishes?: MenuItem[];
}

export function SignatureDishes({ initialDishes }: SignatureDishesProps) {
  const { formatPrice } = useCurrency();
  const [dishes, setDishes] = useState<(MenuItem & { description?: string; fallbackImage?: string })[]>(
    initialDishes && initialDishes.length > 0 ? initialDishes : FALLBACK_DISHES
  );

  useEffect(() => {
    // If no initial dishes provided, attempt to fetch live from backend API
    if (!initialDishes || initialDishes.length === 0) {
      let isMounted = true;
      fetchMenu()
        .then((data) => {
          if (!isMounted) return;
          if (data && data.menu && data.menu.length > 0) {
            // Flatten and pick up to 4 available standout items
            const allItems: MenuItem[] = [];
            for (const category of data.menu) {
              if (category.items) {
                allItems.push(...category.items);
              }
            }
            const availableItems = allItems.filter((i) => i.is_available);
            if (availableItems.length >= 3) {
              setDishes(availableItems.slice(0, 4));
            }
          }
        })
        .catch(() => {
          // Gracefully keep fallback dishes if offline
        });

      return () => {
        isMounted = false;
      };
    }
  }, [initialDishes]);

  return (
    <section className="py-20 px-6 max-w-7xl mx-auto">
      <div className="flex flex-col md:flex-row md:items-end justify-between mb-12 gap-4">
        <div>
          <p className="text-xs font-semibold tracking-[0.25em] uppercase text-accent mb-2">
            Chef&apos;s Recommendations
          </p>
          <h2 className="font-display text-3xl sm:text-4xl md:text-5xl font-medium tracking-tight text-ink">
            Signature Dishes
          </h2>
          <p className="mt-3 text-ink-muted text-base max-w-xl font-light">
            Each plate blends traditional coastal Swahili spice profiles with timeless Mediterranean wood-fired techniques.
          </p>
        </div>
        <Link
          href="/menu"
          className="group inline-flex items-center gap-2 text-sm font-semibold text-accent hover:text-accent-hover transition-colors whitespace-nowrap self-start md:self-end"
        >
          <span>View Full Menu</span>
          <span className="transition-transform duration-300 group-hover:translate-x-1">→</span>
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 sm:gap-8">
        {dishes.map((dish, idx) => {
          const fallback = FALLBACK_DISHES[idx % FALLBACK_DISHES.length]?.fallbackImage || "/images/coastal-snapper.jpg";
          const rawUrl = resolveImageUrl(dish.image_url);
          const imgSrc = rawUrl || dish.fallbackImage || fallback;

          return (
            <article
              key={dish.id || idx}
              className="group flex flex-col bg-surface-elevated border border-border rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-all duration-300 hover:-translate-y-1"
            >
              {/* Image Container with fixed aspect ratio */}
              <div className="relative aspect-[4/3] w-full overflow-hidden bg-stone-100">
                <Image
                  src={imgSrc}
                  alt={dish.name}
                  fill
                  sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                  className="object-cover transition-transform duration-300 group-hover:scale-105"
                  loading="lazy"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent opacity-40 group-hover:opacity-20 transition-opacity" />

                {/* Dietary badges */}
                <div className="absolute top-3 left-3 flex flex-wrap gap-1.5 z-10">
                  {dish.dietary_tags?.slice(0, 2).map((tag) => (
                    <span
                      key={tag}
                      className={`text-[10px] font-medium tracking-wider uppercase px-2 py-0.5 rounded-full border shadow-xs backdrop-blur-xs ${
                        DIETARY_CLASSES[tag] || "bg-stone-50/90 text-stone-700 border-stone-200"
                      }`}
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>

              {/* Content */}
              <div className="flex flex-col flex-grow p-5 sm:p-6 justify-between">
                <div>
                  <h3 className="font-display text-xl font-medium text-ink group-hover:text-accent transition-colors leading-snug">
                    {dish.name}
                  </h3>
                  <p className="mt-2 text-xs sm:text-sm text-ink-muted leading-relaxed line-clamp-2 font-light">
                    {dish.description || "Crafted fresh with seasonal local produce and coastal spices."}
                  </p>
                </div>

                <div className="mt-5 pt-4 border-t border-border/80 flex items-center justify-between">
                  <span className="font-sans font-semibold text-base text-ink tabular-nums">
                    {formatPrice(dish.price_cents)}
                  </span>
                  <Link
                    href="/menu"
                    className="text-xs font-medium text-accent hover:text-accent-hover tracking-wide underline-offset-4 hover:underline"
                  >
                    Order Now →
                  </Link>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Mobile view full menu button */}
      <div className="mt-10 text-center sm:hidden">
        <Link
          href="/menu"
          className="inline-flex items-center justify-center w-full px-6 py-3.5 rounded-xl border border-border bg-surface-elevated text-sm font-medium text-ink shadow-xs"
        >
          View Full Menu (All Categories) →
        </Link>
      </div>
    </section>
  );
}
